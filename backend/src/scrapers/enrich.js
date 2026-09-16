const db = require('../db');
const { scrapeInstagramFollowers, isLikelyHandle } = require('./instagram');
const { scrapeTikTokFollowers } = require('./tiktok');
const { scrapeYouTubeFollowers } = require('./youtube');

const getRandomDelay = () => {
  const base = Number(process.env.SCRAPE_DELAY_MS) || 2500;
  return base + Math.floor(Math.random() * 1500); // 2.5s - 4.0s jitter
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let running = false;

function recalculateEntityFollowers(entityId) {
  const sumRow = db.prepare(`
    SELECT COALESCE(SUM(current_followers), 0) as total
    FROM social_accounts
    WHERE entity_id = ?
  `).get(entityId);

  if (sumRow && sumRow.total >= 0) {
    db.prepare(`
      UPDATE entities
      SET total_followers = ?
      WHERE id = ?
    `).run(sumRow.total, entityId);
  }
}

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

  // If follower count is manually locked and force is not set, respect the data provenance lock!
  if (account.follower_source === 'manual' && !force) {
    return {
      success: false,
      reason: 'Follower count is manually locked (data provenance lock active)',
      handle: account.handle,
      currentFollowers: account.current_followers,
      locked: true
    };
  }

  const platform = (account.platform || '').toLowerCase();
  let liveCount = null;
  let scrapeErr = null;

  try {
    if (platform === 'instagram') {
      if (!isLikelyHandle(account.handle)) {
        return { success: false, reason: 'Invalid Instagram handle: ' + account.handle };
      }
      liveCount = await scrapeInstagramFollowers(account.handle);
    } else if (platform === 'tiktok') {
      liveCount = await scrapeTikTokFollowers(account.handle);
    } else if (platform === 'youtube') {
      liveCount = await scrapeYouTubeFollowers(account.handle);
    } else {
      return { success: false, reason: 'Unsupported scraping platform: ' + platform };
    }
  } catch (err) {
    scrapeErr = err;
  }

  if (!liveCount) {
    // Preserve existing sheet count - never overwrite with null or zero
    return {
      success: false,
      reason: scrapeErr ? scrapeErr.message : `Could not fetch live followers from ${platform}`,
      handle: account.handle,
      currentFollowers: account.current_followers
    };
  }

  const oldFollowers = account.current_followers;
  const differed = liveCount !== oldFollowers;

  db.prepare(`
    UPDATE social_accounts
    SET current_followers = ?,
        follower_source = 'scraped',
        last_scraped_at = datetime('now'),
        last_updated_at = datetime('now')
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

async function verifyInstagramAccount(identifier) {
  return verifySocialAccount(identifier);
}

async function verifyDiscrepantAccounts(platforms = ['youtube', 'tiktok', 'instagram'], limit = 20) {
  const placeholders = platforms.map(() => '?').join(',');
  const accounts = db.prepare(`
    SELECT id, entity_id, platform, handle, current_followers
    FROM social_accounts
    WHERE platform IN (${placeholders})
      AND handle IS NOT NULL
      AND TRIM(handle) != ''
      AND follower_source != 'manual'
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
      if (err.status === 429 || err.status === 302) break;
    }
  }
  return results;
}

async function verifyDiscrepantInstagramAccounts(limit = 20) {
  return verifyDiscrepantAccounts(['instagram'], limit);
}

async function enrichAllSocialFollowers(platforms = ['youtube', 'tiktok', 'instagram']) {
  if (running) {
    console.warn('[enrich] Social enrichment already running; skipping overlapping job');
    return { skipped: true, scraped: 0, failed: 0, updated: 0 };
  }

  running = true;
  const stats = { scraped: 0, failed: 0, updated: 0, skippedLocked: 0, skippedInvalid: 0 };

  try {
    const placeholders = platforms.map(() => '?').join(',');
    const accounts = db.prepare(`
      SELECT id, entity_id, platform, handle, current_followers, follower_source
      FROM social_accounts
      WHERE platform IN (${placeholders})
        AND handle IS NOT NULL
        AND TRIM(handle) != ''
      ORDER BY current_followers ASC, id ASC
    `).all(...platforms);

    console.log(`[enrich] Starting scrape for ${accounts.length} accounts across [${platforms.join(', ')}]`);

    for (let i = 0; i < accounts.length; i++) {
      const account = accounts[i];

      // Protect manually locked follower counts
      if (account.follower_source === 'manual') {
        stats.skippedLocked++;
        continue;
      }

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
  verifyInstagramAccount,
  verifyDiscrepantAccounts,
  verifyDiscrepantInstagramAccounts
};
