const db = require('../db');
const { scrapeInstagramFollowers, isLikelyHandle } = require('./instagram');

const DELAY_MS = Number(process.env.SCRAPE_DELAY_MS) || 2500;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let running = false;

function recalculateEntityFollowers(entityId) {
  const sumRow = db.prepare(`
    SELECT COALESCE(SUM(current_followers), 0) as total
    FROM social_accounts
    WHERE entity_id = ?
  `).get(entityId);

  if (sumRow && sumRow.total > 0) {
    db.prepare(`
      UPDATE entities
      SET total_followers = ?
      WHERE id = ?
    `).run(sumRow.total, entityId);
  }
}

async function verifyInstagramAccount(identifier) {
  let account;
  if (typeof identifier === 'number') {
    account = db.prepare("SELECT * FROM social_accounts WHERE id = ?").get(identifier)
      || db.prepare("SELECT * FROM social_accounts WHERE entity_id = ? AND platform = 'instagram'").get(identifier);
  } else if (typeof identifier === 'string') {
    const clean = identifier.replace(/^@/, '').trim();
    account = db.prepare("SELECT * FROM social_accounts WHERE platform = 'instagram' AND LOWER(handle) = LOWER(?)").get(clean);
  }
  if (!account || !account.handle) {
    return { success: false, reason: 'Account not found or no handle' };
  }

  if (!isLikelyHandle(account.handle)) {
    return { success: false, reason: 'Invalid handle: ' + account.handle };
  }

  const liveCount = await scrapeInstagramFollowers(account.handle);
  if (!liveCount) {
    return { success: false, reason: 'Could not fetch live followers from Instagram', handle: account.handle };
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
    handle: account.handle,
    differed,
    oldFollowers,
    newFollowers: liveCount,
    entityId: account.entity_id,
    entityName: updatedEntity ? updatedEntity.name : null,
    entityTotalFollowers: updatedEntity ? updatedEntity.total_followers : null
  };
}

async function verifyDiscrepantInstagramAccounts(limit = 20) {
  const accounts = db.prepare(`
    SELECT id, entity_id, handle, current_followers
    FROM social_accounts
    WHERE platform = 'instagram'
      AND handle IS NOT NULL
      AND TRIM(handle) != ''
    ORDER BY current_followers DESC
    LIMIT ?
  `).all(limit);

  const results = [];
  for (const acc of accounts) {
    if (!isLikelyHandle(acc.handle)) continue;
    try {
      const res = await verifyInstagramAccount(acc.id);
      results.push(res);
      await sleep(1200);
    } catch (err) {
      results.push({ success: false, handle: acc.handle, error: err.message });
      if (err.status === 429) break;
    }
  }
  return results;
}

async function enrichInstagramFollowers() {
  if (running) {
    console.warn('[enrich] Instagram enrichment already running; skipping overlapping job');
    return { skipped: true, scraped: 0, failed: 0, updated: 0 };
  }

  running = true;
  const stats = { scraped: 0, failed: 0, updated: 0, skippedInvalid: 0 };

  try {
    const accounts = db.prepare(`
      SELECT id, entity_id, handle, current_followers
      FROM social_accounts
      WHERE platform = 'instagram'
        AND handle IS NOT NULL
        AND TRIM(handle) != ''
    `).all();

    console.log('[enrich] Starting Instagram scrape for ' + accounts.length + ' accounts');

    for (let i = 0; i < accounts.length; i++) {
      const account = accounts[i];

      if (!isLikelyHandle(account.handle)) {
        stats.skippedInvalid++;
        continue;
      }

      if (i > 0) await sleep(DELAY_MS);

      try {
        const liveCount = await scrapeInstagramFollowers(account.handle);
        stats.scraped++;

        if (!liveCount) {
          stats.failed++;
          continue;
        }

        db.prepare(`
          UPDATE social_accounts
          SET current_followers = ?,
              follower_source = 'scraped',
              last_scraped_at = datetime('now'),
              last_updated_at = datetime('now')
          WHERE id = ?
        `).run(liveCount, account.id);

        recalculateEntityFollowers(account.entity_id);
        stats.updated++;
        console.log('[enrich] @' + account.handle + ' -> ' + liveCount);
      } catch (err) {
        stats.failed++;
        if (err.status === 429) {
          console.warn('[enrich] Rate limited; backing off 10s before continuing');
          await sleep(10000);
        }
      }
    }

    console.log('[enrich] Instagram scrape complete:', stats);
    return stats;
  } finally {
    running = false;
  }
}

module.exports = {
  enrichInstagramFollowers,
  recalculateEntityFollowers,
  verifyInstagramAccount,
  verifyDiscrepantInstagramAccounts
};
