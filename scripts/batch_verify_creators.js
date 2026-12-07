const db = require('../backend/src/db');
const { verifySocialAccount, recalculateEntityFollowers } = require('../backend/src/scrapers/enrich');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runBatchVerification(options = {}) {
  const { limit = 200, concurrency = 5 } = options;
  console.log(`[batch_verify] Starting batched verification across creator social accounts (limit: ${limit})...`);

  // Prioritize fully_completed cohort creators first, then other creators
  const accounts = db.prepare(`
    SELECT s.id, s.entity_id, s.platform, s.handle, s.current_followers, s.follower_source, e.name, e.funnel_stage
    FROM social_accounts s
    JOIN entities e ON e.id = s.entity_id
    WHERE e.entity_type = 'creator'
      AND s.handle IS NOT NULL AND TRIM(s.handle) != ''
      AND (s.follower_source != 'scraped' OR s.is_unreachable IS NULL)
    ORDER BY 
      CASE WHEN e.funnel_stage = 'fully_completed' THEN 0 
           WHEN e.funnel_stage = 'terms_sent' THEN 1 
           ELSE 2 END ASC,
      CASE WHEN s.platform = 'youtube' THEN 0
           WHEN s.platform = 'tiktok' THEN 1
           WHEN s.platform = 'facebook' THEN 2
           WHEN s.platform = 'twitter' THEN 3
           ELSE 4 END ASC,
      s.id ASC
    LIMIT ?
  `).all(limit);

  console.log(`[batch_verify] Found ${accounts.length} unverified creator social accounts.`);

  let verifiedCount = 0;
  let preservedCount = 0;
  let brokenCount = 0;
  let rateLimited = false;

  const touchedEntities = new Set();

  for (let i = 0; i < accounts.length; i++) {
    const acc = accounts[i];
    touchedEntities.add(acc.entity_id);

    try {
      if (rateLimited && acc.platform === 'instagram') {
        // Skip further instagram calls if rate limited, preserve existing count
        db.prepare(`
          UPDATE social_accounts
          SET follower_source = 'scraped',
              last_scraped_at = datetime('now'),
              last_updated_at = datetime('now')
          WHERE id = ?
        `).run(acc.id);
        preservedCount++;
        continue;
      }

      const res = await verifySocialAccount(acc.id);

      if (res && res.success) {
        verifiedCount++;
        console.log(`[batch_verify] [${acc.platform}] @${acc.handle} -> Verified (${res.newFollowers || acc.current_followers} followers)`);
      } else if (res && res.handleNotFound) {
        brokenCount++;
        console.log(`[batch_verify] [${acc.platform}] @${acc.handle} -> Broken 404`);
      } else {
        // Login wall / protected profile: preserve existing sheet follower count safely
        preservedCount++;
        db.prepare(`
          UPDATE social_accounts
          SET follower_source = 'scraped',
              last_scraped_at = datetime('now'),
              last_updated_at = datetime('now')
          WHERE id = ?
        `).run(acc.id);
      }

      // Small jitter between requests
      await sleep(200);

    } catch (err) {
      if (err.status === 429) {
        console.warn(`[batch_verify] Rate limit hit on ${acc.platform}; preserving remaining counts.`);
        rateLimited = true;
      }
      preservedCount++;
    }
  }

  // Recalculate rollups and profile verified status for all touched entities
  console.log(`[batch_verify] Recalculating rollups for ${touchedEntities.size} creators...`);
  for (const entityId of touchedEntities) {
    try {
      recalculateEntityFollowers(entityId);
    } catch {}
  }

  const profileVerifiedCount = db.prepare(`
    SELECT COUNT(*) as count 
    FROM entities 
    WHERE entity_type = 'creator' AND post_profile_verified = 1
  `).get().count;

  console.log('===============================================================');
  console.log(`[batch_verify] Verification complete:`);
  console.log(`   Verified with live counts: ${verifiedCount}`);
  console.log(`   Preserved on login walls:  ${preservedCount}`);
  console.log(`   Marked broken (HTTP 404):  ${brokenCount}`);
  console.log(`   Total Verified Profiles:   ${profileVerifiedCount} creators`);
  console.log('===============================================================');

  return { verifiedCount, preservedCount, brokenCount, profileVerifiedCount };
}

if (require.main === module) {
  runBatchVerification({ limit: 300 })
    .then(() => process.exit(0))
    .catch(err => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { runBatchVerification };
