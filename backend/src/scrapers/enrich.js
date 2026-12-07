const db = require('../db');
const { scrapeInstagramFollowers, isLikelyHandle, cleanInstagramHandle } = require('./instagram');
const { scrapeTikTokFollowers, cleanTikTokHandle } = require('./tiktok');
const { scrapeYouTubeFollowers, cleanYouTubeHandle } = require('./youtube');
const { scrapeFacebookFollowers, cleanFacebookHandle } = require('./facebook');
const { scrapeTwitterAccount, cleanTwitterHandle } = require('./twitter');

const getRandomDelay = () => {
  const base = Number(process.env.SCRAPE_DELAY_MS) || 2000;
  return base + Math.floor(Math.random() * 1000); // 2.0s - 3.0s jitter
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let running = false;

function recalculateEntityFollowers(entityId) {
  const sumRow = db.prepare(`
    SELECT COALESCE(SUM(current_followers), 0) as total
    FROM social_accounts
    WHERE entity_id = ? AND COALESCE(status, 'active') != 'dead_removed'
  `).get(entityId);

  if (sumRow && sumRow.total >= 0) {
    db.prepare(`
      UPDATE entities
      SET total_followers = ?
      WHERE id = ?
    `).run(sumRow.total, entityId);
  }

  // Automatic post_profile_verified check: set to 1 iff all connected accounts have follower_source = 'scraped' and is_unreachable = 0
  try {
    const accs = db.prepare(`
      SELECT COUNT(*) as total,
             SUM(CASE WHEN follower_source = 'scraped' AND (is_unreachable = 0 OR is_unreachable IS NULL) THEN 1 ELSE 0 END) as verified_count
      FROM social_accounts
      WHERE entity_id = ? AND COALESCE(status, 'active') != 'dead_removed' AND handle IS NOT NULL AND TRIM(handle) != ''
    `).get(entityId);

    const verifiedFlag = (accs && accs.total > 0 && accs.total === accs.verified_count) ? 1 : 0;
    db.prepare(`
      UPDATE entities
      SET post_profile_verified = ?
      WHERE id = ? AND (manual_lock = 0 OR manual_lock IS NULL)
    `).run(verifiedFlag, entityId);
  } catch (err) {
    // Non-blocking
  }
}

/**
 * Verifies an arbitrary handle on a platform live without requiring it to be in DB.
 */
async function verifyHandleLive(platform, rawHandle) {
  if (!platform || !rawHandle) {
    return { success: false, reason: 'Platform and handle are required' };
  }

  const p = platform.toLowerCase();
  let liveCount = null;
  let verifiedActive = false;
  let cleanHandle = null;

  try {
    if (p === 'instagram') {
      cleanHandle = cleanInstagramHandle(rawHandle);
      if (!cleanHandle || !isLikelyHandle(cleanHandle)) {
        return { success: false, reason: `Invalid Instagram handle format: ${rawHandle}` };
      }
      liveCount = await scrapeInstagramFollowers(cleanHandle);
    } else if (p === 'tiktok') {
      cleanHandle = cleanTikTokHandle(rawHandle);
      if (!cleanHandle) return { success: false, reason: `Invalid TikTok handle format: ${rawHandle}` };
      const ttResult = await scrapeTikTokFollowers(cleanHandle);
      if (typeof ttResult === 'number') {
        liveCount = ttResult;
      } else if (ttResult && ttResult.verifiedActive) {
        verifiedActive = true;
      }
    } else if (p === 'youtube') {
      cleanHandle = cleanYouTubeHandle(rawHandle);
      if (!cleanHandle) return { success: false, reason: `Invalid YouTube handle/channel format: ${rawHandle}` };
      const ytResult = await scrapeYouTubeFollowers(cleanHandle);
      if (typeof ytResult === 'number') {
        liveCount = ytResult;
      } else if (ytResult && ytResult.verifiedActive) {
        verifiedActive = true;
      }
    } else if (p === 'facebook') {
      cleanHandle = cleanFacebookHandle(rawHandle);
      if (!cleanHandle) return { success: false, reason: `Invalid Facebook handle format: ${rawHandle}` };
      const fbResult = await scrapeFacebookFollowers(cleanHandle);
      if (typeof fbResult === 'number') {
        liveCount = fbResult;
      } else if (fbResult && fbResult.verifiedActive) {
        verifiedActive = true;
      }
    } else if (p === 'twitter' || p === 'x') {
      cleanHandle = cleanTwitterHandle(rawHandle);
      if (!cleanHandle) return { success: false, reason: `Invalid Twitter/X handle format: ${rawHandle}` };
      const twResult = await scrapeTwitterAccount(cleanHandle);
      if (typeof twResult === 'number') {
        liveCount = twResult;
      } else if (twResult && twResult.verifiedActive) {
        verifiedActive = true;
      }
    } else {
      return { success: false, reason: `Unsupported verification platform: ${platform}` };
    }
  } catch (err) {
    if (err.status === 404) {
      return {
        success: false,
        handleNotFound: true,
        reason: `Handle @${cleanHandle || rawHandle} was not found on ${platform} (HTTP 404). The handle may have changed.`
      };
    }
    return { success: false, reason: err.message || `Error verifying handle on ${platform}` };
  }

  if (liveCount !== null && liveCount !== undefined && liveCount > 0) {
    return {
      success: true,
      platform: p,
      cleanHandle: cleanHandle || rawHandle,
      newFollowers: liveCount,
      verifiedActive: true
    };
  }

  if (verifiedActive) {
    return {
      success: true,
      platform: p,
      cleanHandle: cleanHandle || rawHandle,
      verifiedActive: true,
      note: 'Account profile confirmed active, but public follower count is hidden.'
    };
  }

  return {
    success: false,
    reason: `Could not extract live follower count from ${platform}. The account may be private or protected.`
  };
}

/**
 * Verifies a single social account record in SQLite.
 */
async function verifySocialAccount(identifier, { force = false } = {}) {
  let account;
  if (typeof identifier === 'number') {
    account = db.prepare("SELECT * FROM social_accounts WHERE id = ?").get(identifier);
  } else if (typeof identifier === 'object' && identifier && identifier.id) {
    account = db.prepare("SELECT * FROM social_accounts WHERE id = ?").get(identifier.id);
  } else if (typeof identifier === 'string') {
    const clean = identifier.replace(/^@/, '').trim();
    account = db.prepare("SELECT * FROM social_accounts WHERE LOWER(handle) = LOWER(?)").get(clean);
  }

  if (!account || !account.handle) {
    return { success: false, reason: 'Account not found or has no handle' };
  }

  const platform = (account.platform || '').toLowerCase();
  let liveCount = null;
  let scrapeErr = null;
  let verifiedActive = false;

  try {
    if (platform === 'instagram') {
      const clean = cleanInstagramHandle(account.handle);
      if (!clean || !isLikelyHandle(clean)) {
        return { success: false, reason: 'Invalid Instagram handle format: ' + account.handle };
      }
      liveCount = await scrapeInstagramFollowers(clean);
    } else if (platform === 'tiktok') {
      const clean = cleanTikTokHandle(account.handle);
      const ttResult = await scrapeTikTokFollowers(clean || account.handle);
      if (typeof ttResult === 'number') {
        liveCount = ttResult;
      } else if (ttResult && ttResult.verifiedActive) {
        verifiedActive = true;
      }
    } else if (platform === 'youtube') {
      const clean = cleanYouTubeHandle(account.handle);
      const ytResult = await scrapeYouTubeFollowers(clean || account.handle);
      if (typeof ytResult === 'number') {
        liveCount = ytResult;
      } else if (ytResult && ytResult.verifiedActive) {
        verifiedActive = true;
      }
    } else if (platform === 'facebook') {
      const clean = cleanFacebookHandle(account.handle);
      const fbResult = await scrapeFacebookFollowers(clean || account.handle);
      if (typeof fbResult === 'number') {
        liveCount = fbResult;
      } else if (fbResult && fbResult.verifiedActive) {
        verifiedActive = true;
      }
    } else if (platform === 'twitter' || platform === 'x') {
      const clean = cleanTwitterHandle(account.handle);
      const twResult = await scrapeTwitterAccount(clean || account.handle);
      if (typeof twResult === 'number') {
        liveCount = twResult;
      } else if (twResult && twResult.verifiedActive) {
        verifiedActive = true;
      }
    } else {
      return { success: false, reason: 'Unsupported scraping platform: ' + platform };
    }
  } catch (err) {
    scrapeErr = err;
  }

  // 1. Account not found (404) -> Creator changed handle!
  if (scrapeErr && scrapeErr.status === 404) {
    db.prepare(`
      UPDATE social_accounts
      SET is_unreachable = 1,
          unreachable_reason = ?,
          last_scraped_at = datetime('now'),
          last_updated_at = datetime('now')
      WHERE id = ?
    `).run(`Handle not found (404) - handle may have changed`, account.id);

    return {
      success: false,
      handleNotFound: true,
      platform,
      handle: account.handle,
      reason: `Handle @${account.handle} not found on ${platform} (HTTP 404). The creator may have changed their handle.`,
      currentFollowers: account.current_followers
    };
  }

  // 2. Profile active, but count hidden
  if (!liveCount && verifiedActive) {
    db.prepare(`
      UPDATE social_accounts
      SET follower_source = 'scraped',
          last_scraped_at = datetime('now'),
          last_updated_at = datetime('now'),
          is_unreachable = 0,
          unreachable_reason = NULL
      WHERE id = ?
    `).run(account.id);

    return {
      success: true,
      platform,
      handle: account.handle,
      verifiedActive: true,
      newFollowers: account.current_followers,
      note: 'Profile active and verified, existing follower count preserved.'
    };
  }

  // 3. Scrape failed or empty count
  if (!liveCount) {
    return {
      success: false,
      platform,
      handle: account.handle,
      reason: scrapeErr ? scrapeErr.message : `Could not fetch live followers from ${platform}`,
      currentFollowers: account.current_followers
    };
  }

  // 4. Scrape succeeded with live count
  const oldFollowers = account.current_followers;
  const differed = liveCount !== oldFollowers;

  db.prepare(`
    UPDATE social_accounts
    SET current_followers = ?,
        follower_source = 'scraped',
        last_scraped_at = datetime('now'),
        last_updated_at = datetime('now'),
        is_unreachable = 0,
        unreachable_reason = NULL
    WHERE id = ?
  `).run(liveCount, account.id);

  recalculateEntityFollowers(account.entity_id);

  const updatedEntity = db.prepare("SELECT * FROM entities WHERE id = ?").get(account.entity_id);

  return {
    success: true,
    platform,
    handle: account.handle,
    differed,
    oldFollowers,
    newFollowers: liveCount,
    entityId: account.entity_id,
    entityName: updatedEntity ? updatedEntity.name : null,
    entityTotalFollowers: updatedEntity ? updatedEntity.total_followers : null
  };
}

/**
 * Verifies all social accounts belonging to a specific entity across all platforms.
 * Handles creators with accounts on 1, 2, 3, 4, or 5 platforms with error isolation.
 */
async function verifyEntityAccounts(entityId) {
  const entity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
  if (!entity) {
    return { success: false, reason: 'Entity not found' };
  }

  const accounts = db.prepare(`
    SELECT * FROM social_accounts
    WHERE entity_id = ? AND COALESCE(status, 'active') != 'dead_removed' AND handle IS NOT NULL AND TRIM(handle) != ''
    ORDER BY platform ASC, id ASC
  `).all(entityId);

  if (accounts.length === 0) {
    return {
      success: true,
      message: 'No connected social handles to verify for this entity.',
      entity,
      accounts: []
    };
  }

  const results = [];
  for (let i = 0; i < accounts.length; i++) {
    const acc = accounts[i];
    if (i > 0) await sleep(600); // polite pause between platform requests

    try {
      const res = await verifySocialAccount(acc.id);
      results.push({ accountId: acc.id, platform: acc.platform, handle: acc.handle, ...res });
    } catch (err) {
      results.push({
        accountId: acc.id,
        platform: acc.platform,
        handle: acc.handle,
        success: false,
        reason: err.message
      });
    }
  }

  recalculateEntityFollowers(entityId);
  const updatedEntity = db.prepare('SELECT * FROM entities WHERE id = ?').get(entityId);
  const updatedAccounts = db.prepare('SELECT * FROM social_accounts WHERE entity_id = ? ORDER BY id ASC').all(entityId);

  return {
    success: true,
    entity: updatedEntity,
    accounts: updatedAccounts,
    verificationDetails: results
  };
}

async function verifyInstagramAccount(identifier) {
  return verifySocialAccount(identifier);
}

async function verifyDiscrepantAccounts(platforms = ['youtube', 'tiktok', 'instagram', 'facebook', 'twitter'], limit = 20) {
  const placeholders = platforms.map(() => '?').join(',');
  const accounts = db.prepare(`
    SELECT id, entity_id, platform, handle, current_followers
    FROM social_accounts
    WHERE platform IN (${placeholders})
      AND COALESCE(status, 'active') != 'dead_removed'
      AND handle IS NOT NULL
      AND TRIM(handle) != ''
      AND follower_source != 'scraped'
      AND (current_followers = 0 OR follower_source = 'sheet')
    ORDER BY current_followers ASC, id ASC
    LIMIT ?
  `).all(...platforms, limit);

  const results = [];
  for (const acc of accounts) {
    try {
      const res = await verifySocialAccount(acc.id);
      results.push(res);
      await sleep(1500 + Math.floor(Math.random() * 1000));
    } catch (err) {
      results.push({ success: false, handle: acc.handle, error: err.message });
      if (err.status === 429) break;
    }
  }
  return results;
}

async function verifyDiscrepantInstagramAccounts(limit = 20) {
  return verifyDiscrepantAccounts(['instagram'], limit);
}

async function enrichAllSocialFollowers(platforms = ['youtube', 'tiktok', 'instagram', 'facebook', 'twitter']) {
  if (running) {
    console.warn('[enrich] Social enrichment already running; skipping overlapping job');
    return { skipped: true, scraped: 0, failed: 0, updated: 0 };
  }

  running = true;
  const stats = { scraped: 0, failed: 0, updated: 0, skippedInvalid: 0 };

  try {
    const placeholders = platforms.map(() => '?').join(',');
    const accounts = db.prepare(`
      SELECT id, entity_id, platform, handle, current_followers, follower_source
      FROM social_accounts
      WHERE platform IN (${placeholders})
        AND COALESCE(status, 'active') != 'dead_removed'
        AND handle IS NOT NULL
        AND TRIM(handle) != ''
      ORDER BY current_followers ASC, id ASC
    `).all(...platforms);

    console.log(`[enrich] Starting scrape for ${accounts.length} accounts across [${platforms.join(', ')}]`);

    for (let i = 0; i < accounts.length; i++) {
      const account = accounts[i];

      if (account.platform === 'instagram' && !isLikelyHandle(account.handle)) {
        stats.skippedInvalid++;
        continue;
      }

      if (i > 0) await sleep(getRandomDelay());

      try {
        const res = await verifySocialAccount(account.id);
        if (res.success) {
          stats.scraped++;
          if (res.differed) stats.updated++;
          console.log(`[enrich] ${account.platform} @${account.handle} -> ${res.newFollowers}`);
        } else {
          stats.failed++;
          if (res.handleNotFound) {
            console.log(`[enrich] 404 handle not found: ${account.platform} @${account.handle}`);
          }
        }
      } catch (err) {
        stats.failed++;
        if (err.status === 429) {
          console.warn('[enrich] Rate limited (429); backing off 15s before continuing');
          await sleep(15000);
        } else if (err.status === 302 && account.platform === 'instagram') {
          console.warn('[enrich] Instagram 302 login wall encountered; continuing other platforms');
        }
      }
    }

    console.log('[enrich] Social scrape complete:', stats);
    return stats;
  } finally {
    running = false;
  }
}

async function enrichInstagramFollowers() {
  return enrichAllSocialFollowers(['instagram']);
}

module.exports = {
  enrichAllSocialFollowers,
  enrichInstagramFollowers,
  recalculateEntityFollowers,
  verifySocialAccount,
  verifyEntityAccounts,
  verifyHandleLive,
  verifyInstagramAccount,
  verifyDiscrepantAccounts,
  verifyDiscrepantInstagramAccounts
};
