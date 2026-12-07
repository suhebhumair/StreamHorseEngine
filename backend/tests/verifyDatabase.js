const fs = require('fs');
const path = require('path');
const sqlite = require('node:sqlite');
const db = require('../src/db');
const { WORLD_ORDER } = require('../src/scrapers/youtube_worlds');

const CANONICAL_WORLD_ORDER = [
  'Life',
  'Compete',
  'Fun',
  'Work',
  'Adventure',
  'Train',
  'Breed',
  'Art',
  'Heal',
  'Purpose'
];

async function runDatabaseVerificationAudit() {
  const rootDir = path.resolve(__dirname, '../..');
  const backupsDir = path.resolve(rootDir, 'backups');
  if (!fs.existsSync(backupsDir)) {
    fs.mkdirSync(backupsDir, { recursive: true });
  }

  const snapshotPath = path.join(backupsDir, 'streamhorse_handoff_ready.db');

  // 1. Checkpoint WAL frames gently and save portable snapshot via SQLite Backup API
  let walResult = null;
  try {
    walResult = db.prepare('PRAGMA wal_checkpoint(PASSIVE)').all();
  } catch (err) {
    walResult = [{ error: err.message }];
  }

  await sqlite.backup(db, snapshotPath);
  const snapshotStats = fs.statSync(snapshotPath);

  // Verify snapshot integrity immediately
  const snapDb = new sqlite.DatabaseSync(snapshotPath, { readOnly: true });
  let snapshotIntegrity = 'unknown';
  try {
    const ic = snapDb.prepare('PRAGMA quick_check').get();
    snapshotIntegrity = ic?.quick_check || Object.values(ic || {})[0] || 'ok';
  } finally {
    snapDb.close();
  }

  // 2. Gather Entity & Cohort Metrics
  const totalEntities = db.prepare('SELECT COUNT(*) as c FROM entities').get().c;
  const rosterCount = db.prepare(`SELECT COUNT(*) as c FROM entities WHERE ${db.SCOPE_ROSTER_SQL}`).get().c;
  const archiveCount = db.prepare(`SELECT COUNT(*) as c FROM entities WHERE ${db.SCOPE_ARCHIVE_SQL}`).get().c;
  const creatorCount = db.prepare("SELECT COUNT(*) as c FROM entities WHERE entity_type = 'creator'").get().c;
  const partnerCount = db.prepare("SELECT COUNT(*) as c FROM entities WHERE entity_type = 'partner'").get().c;
  const fullyCompletedCount = db.prepare("SELECT COUNT(*) as c FROM entities WHERE entity_type = 'creator' AND funnel_stage = 'fully_completed'").get().c;

  // Status tier breakdown matching routes.js logic
  const completeVerificationEntities = db.prepare(`
    SELECT COUNT(*) as c FROM entities
    WHERE id NOT IN (SELECT entity_id FROM social_accounts WHERE is_unreachable = 1 OR follower_source != 'scraped')
      AND id IN (SELECT DISTINCT entity_id FROM social_accounts)
  `).get().c;

  const needsReviewEntities = db.prepare(`
    SELECT COUNT(*) as c FROM entities
    WHERE id IN (SELECT entity_id FROM social_accounts WHERE is_unreachable = 1 OR follower_source != 'scraped')
       OR id NOT IN (SELECT DISTINCT entity_id FROM social_accounts)
  `).get().c;

  const brokenEntities = db.prepare(`
    SELECT COUNT(*) as c FROM entities
    WHERE id IN (SELECT entity_id FROM social_accounts WHERE is_unreachable = 1)
  `).get().c;

  const totalSocialAccounts = db.prepare('SELECT COUNT(*) as c FROM social_accounts').get().c;
  const liveSocialAccounts = db.prepare("SELECT COUNT(*) as c FROM social_accounts WHERE follower_source = 'scraped' AND (is_unreachable = 0 OR is_unreachable IS NULL)").get().c;
  const brokenSocialAccounts = db.prepare('SELECT COUNT(*) as c FROM social_accounts WHERE is_unreachable = 1').get().c;
  const liveSocialEntities = db.prepare(`
    SELECT COUNT(DISTINCT entity_id) as c FROM social_accounts
    WHERE follower_source = 'scraped' AND (is_unreachable = 0 OR is_unreachable IS NULL)
  `).get().c;

  // 3. 10 Worlds Canonical Ordering & Curation Depth
  const worldOrderMatches = JSON.stringify(WORLD_ORDER) === JSON.stringify(CANONICAL_WORLD_ORDER);
  const worldBreakdown = CANONICAL_WORLD_ORDER.map((w) => {
    const counts = db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status IN ('displayed', 'starred_for_week') THEN 1 ELSE 0 END) as active,
        SUM(CASE WHEN status = 'starred_for_week' THEN 1 ELSE 0 END) as starred,
        SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END) as queued
      FROM youtube_buckets
      WHERE world_name = ?
    `).get(w);
    return { world: w, total: counts.total || 0, active: counts.active || 0, starred: counts.starred || 0, queued: counts.queued || 0 };
  });

  // 4. Geographic & Follower Reach Integrity
  const geoStats = db.prepare(`
    SELECT
      SUM(CASE WHEN city IS NOT NULL AND TRIM(city) != '' THEN 1 ELSE 0 END) as withCity,
      SUM(CASE WHEN state_region IS NOT NULL AND TRIM(state_region) != '' THEN 1 ELSE 0 END) as withStateRegion,
      SUM(CASE WHEN country IS NOT NULL AND TRIM(country) != '' THEN 1 ELSE 0 END) as withCountry,
      SUM(CASE WHEN total_followers IS NOT NULL AND total_followers >= 0 THEN 1 ELSE 0 END) as validFollowers,
      SUM(CASE WHEN total_followers < 0 OR typeof(total_followers) NOT IN ('integer', 'real', 'null') THEN 1 ELSE 0 END) as corruptFollowers,
      COALESCE(SUM(total_followers), 0) as sumTotalFollowers
    FROM entities
  `).get();

  const followerDriftRows = db.prepare(`
    SELECT COUNT(*) as c
    FROM entities e
    LEFT JOIN (
      SELECT entity_id, COALESCE(SUM(current_followers), 0) as calc_total
      FROM social_accounts
      GROUP BY entity_id
    ) sa ON sa.entity_id = e.id
    WHERE e.total_followers != COALESCE(sa.calc_total, 0)
      AND EXISTS (SELECT 1 FROM social_accounts WHERE entity_id = e.id)
  `).get().c;

  // 5. Structural Anomaly Checks
  const orphanSocialAccounts = db.prepare(`
    SELECT COUNT(*) as c FROM social_accounts
    WHERE entity_id NOT IN (SELECT id FROM entities)
  `).get().c;

  const duplicateCanonicalUrls = db.prepare(`
    SELECT LOWER(TRIM(RTRIM(profile_url, '/'))) as norm_url, COUNT(DISTINCT entity_id) as entity_count
    FROM social_accounts
    WHERE profile_url IS NOT NULL AND TRIM(profile_url) != ''
    GROUP BY LOWER(TRIM(RTRIM(profile_url, '/')))
    HAVING COUNT(DISTINCT entity_id) > 1
  `).all();

  const malformedSocialUrls = db.prepare(`
    SELECT COUNT(*) as c FROM social_accounts
    WHERE profile_url IS NOT NULL AND TRIM(profile_url) != ''
      AND LOWER(TRIM(profile_url)) NOT LIKE 'http://%'
      AND LOWER(TRIM(profile_url)) NOT LIKE 'https://%'
  `).get().c;

  const malformedWebsites = db.prepare(`
    SELECT COUNT(*) as c FROM entities
    WHERE website_url IS NOT NULL AND TRIM(website_url) != '' AND TRIM(website_url) != '-'
      AND LOWER(TRIM(website_url)) NOT LIKE 'http://%'
      AND LOWER(TRIM(website_url)) NOT LIKE 'https://%'
  `).get().c;

  const brokenManualLocks = db.prepare(`
    SELECT COUNT(*) as c FROM entities
    WHERE manual_lock IS NULL OR manual_lock NOT IN (0, 1)
  `).get().c;

  const lockedCount = db.prepare('SELECT COUNT(*) as c FROM entities WHERE manual_lock = 1').get().c;

  // Build Check Matrix
  const checks = [
    {
      name: 'Portable SQLite Backup Created (`backups/streamhorse_handoff_ready.db`)',
      passed: fs.existsSync(snapshotPath) && snapshotStats.size > 0 && snapshotIntegrity === 'ok',
      detail: `${(snapshotStats.size / (1024 * 1024)).toFixed(2)} MB (quick_check: ${snapshotIntegrity})`
    },
    {
      name: 'Directory Entity Volume & Status Breakdown Reconciliation',
      passed: totalEntities >= 3500 && completeVerificationEntities + needsReviewEntities === totalEntities,
      detail: `${totalEntities} total (${completeVerificationEntities} Complete Verification + ${needsReviewEntities} Needs Review; ${liveSocialEntities} w/ Live Social telemetry)`
    },
    {
      name: '10 Worlds Canonical Sequence (`WORLD_ORDER`)',
      passed: worldOrderMatches && worldBreakdown.every(w => w.total > 0),
      detail: CANONICAL_WORLD_ORDER.join(' -> ')
    },
    {
      name: 'Location & Follower Integrity (Zero Corrupt Reach)',
      passed: (geoStats.corruptFollowers || 0) === 0,
      detail: `${geoStats.withCity} cities, ${geoStats.withStateRegion} state/regions, ${geoStats.withCountry} countries, ${geoStats.corruptFollowers || 0} corrupt followers`
    },
    {
      name: 'Orphaned `social_accounts` Rows',
      passed: orphanSocialAccounts === 0,
      detail: `${orphanSocialAccounts} orphaned rows`
    },
    {
      name: 'Duplicate Canonical URLs Across Distinct Entities',
      passed: duplicateCanonicalUrls.length === 0,
      detail: duplicateCanonicalUrls.length === 0
        ? '0 cross-entity duplicate profile URLs'
        : `${duplicateCanonicalUrls.length} shared canonical URLs flagged for review`
    },
    {
      name: 'Malformed URLs (`social_accounts` / `entities.website_url`)',
      passed: malformedSocialUrls === 0 && malformedWebsites === 0,
      detail: `${malformedSocialUrls} social URLs, ${malformedWebsites} website URLs non-HTTP(S)`
    },
    {
      name: 'Manual Lock Flag Integrity (`manual_lock` in {0, 1})',
      passed: brokenManualLocks === 0,
      detail: `${lockedCount} locked entities verified (${brokenManualLocks} invalid flags)`
    }
  ];

  // Print clean console audit table
  console.log('\n=== STREAMHORSE DATABASE INTEGRITY & VERIFICATION AUDIT ===');
  console.table(checks.map(c => ({
    Check: c.name,
    Status: c.passed ? 'PASS' : 'WARN/FAIL',
    Details: c.detail
  })));

  console.log('\nStatus Breakdown:');
  console.table([
    { Metric: 'Total Entities', Count: totalEntities },
    { Metric: 'Creator & Partner Roster', Count: rosterCount },
    { Metric: 'Greater Business Archive', Count: archiveCount },
    { Metric: 'Creators (cohort) / Partners', Count: `${creatorCount} / ${partnerCount}` },
    { Metric: 'Fully Completed Creators', Count: fullyCompletedCount },
    { Metric: 'Complete Verification (Entities)', Count: completeVerificationEntities },
    { Metric: 'Live Social Status (Entities / Accounts)', Count: `${liveSocialEntities} / ${liveSocialAccounts}` },
    { Metric: 'Needs Review (Entities / Broken 404 Accounts)', Count: `${needsReviewEntities} (${brokenEntities} broken entities, ${brokenSocialAccounts} 404 accounts)` }
  ]);

  // Write DATA_VERIFICATION_AUDIT.md
  const auditMdLines = [
    '# StreamHorse Engine — Data Verification & Integrity Audit',
    '',
    `**Generated:** ${new Date().toISOString()}  `,
    `**Live Database:** \`backend/data/network.db\`  `,
    `**Portable Snapshot:** \`backups/streamhorse_handoff_ready.db\` (${(snapshotStats.size / (1024 * 1024)).toFixed(2)} MB, SQLite \`quick_check=${snapshotIntegrity}\`)  `,
    '',
    '---',
    '',
    '## 1. Automated Integrity Audit Checklist',
    '',
    '| Verification Check | Status | Observed Result |',
    '| :--- | :---: | :--- |',
    ...checks.map(c => `| ${c.name} | ${c.passed ? 'PASS' : 'WARN'} | ${c.detail} |`),
    '',
    '---',
    '',
    '## 2. Directory & Status Breakdown',
    '',
    '| Category / Status Tier | Count | Notes |',
    '| :--- | :---: | :--- |',
    `| **Total Directory Entities** | **${totalEntities.toLocaleString()}** | ${creatorCount.toLocaleString()} creators, ${partnerCount.toLocaleString()} partners |`,
    `| **Creator & Partner Roster** | **${rosterCount.toLocaleString()}** | Active creators + active partners |`,
    `| **Greater Business Archive** | **${archiveCount.toLocaleString()}** | Businesses & legacy brands |`,
    `| **Fully Completed Creators** | **${fullyCompletedCount.toLocaleString()}** | Agreed terms / completed onboarding |`,
    `| **Complete Verification** | **${completeVerificationEntities.toLocaleString()}** | All connected accounts live-scraped & reachable |`,
    `| **Live Social Status (Active Telemetry)** | **${liveSocialEntities.toLocaleString()} entities** (${liveSocialAccounts.toLocaleString()} / ${totalSocialAccounts.toLocaleString()} accounts) | Live verified follower telemetry on file |`,
    `| **Needs Review** | **${needsReviewEntities.toLocaleString()}** | Unverified sheet data, missing socials, or broken links (${brokenEntities} entities / ${brokenSocialAccounts} HTTP 404 accounts) |`,
    `| **Manual Admin Locks (\`manual_lock = 1\`)** | **${lockedCount.toLocaleString()}** | Protected against sheet sync overwrites |`,
    '',
    '---',
    '',
    '## 3. Geographic & Audience Reach Coverage',
    '',
    `- **City Populated:** ${geoStats.withCity.toLocaleString()} entities`,
    `- **State / Region Populated:** ${geoStats.withStateRegion.toLocaleString()} entities`,
    `- **Country Populated:** ${geoStats.withCountry.toLocaleString()} entities`,
    `- **Valid Non-Negative Followers:** ${geoStats.validFollowers.toLocaleString()} / ${totalEntities.toLocaleString()} entities (Combined Total: ${Number(geoStats.sumTotalFollowers || 0).toLocaleString()})`,
    `- **Corrupt / Negative Follower Values:** ${geoStats.corruptFollowers || 0}`,
    `- **Entities with Sheet-Reported vs Summed Social Drift:** ${followerDriftRows} *(non-blocking; preserved where accounts were not live-overwritten)*`,
    '',
    '---',
    '',
    '## 4. Canonical 10 Worlds Curation Sequence Audit',
    '',
    `**Sequence Verified:** \`${CANONICAL_WORLD_ORDER.join(' → ')}\` (${worldOrderMatches ? 'PASS' : 'MISMATCH'})`,
    '',
    '| Order | StreamHorse World / Channel | Total Rows | Active (Displayed + Starred) | Starred | Queued Reserve |',
    '| :---: | :--- | :---: | :---: | :---: | :---: |',
    ...worldBreakdown.map((w, idx) => `| ${idx + 1} | **${w.world} Channel** | ${w.total} | ${w.active} | ${w.starred} | ${w.queued} |`),
    '',
    '---',
    '',
    '## 5. Cross-Entity Duplicate Canonical URL Check',
    '',
    duplicateCanonicalUrls.length === 0
      ? '- **0 cross-entity duplicate social URLs detected.**'
      : [
          `- **${duplicateCanonicalUrls.length} canonical social URLs** appear across multiple entity IDs (reported read-only; no automatic destructive deletes performed):`,
          ...duplicateCanonicalUrls.slice(0, 15).map(d => `  - \`${d.norm_url}\` (${d.entity_count} entities)`)
        ].join('\n'),
    ''
  ];

  const auditPath = path.join(rootDir, 'DATA_VERIFICATION_AUDIT.md');
  fs.writeFileSync(auditPath, auditMdLines.join('\n'), 'utf8');
  console.log(`\nSaved verification audit report to: ${auditPath}`);
  console.log(`Saved portable database snapshot to: ${snapshotPath}\n`);

  const criticalFailures = checks.filter(c => !c.passed && !c.name.includes('Duplicate Canonical URLs'));
  return {
    passed: criticalFailures.length === 0,
    checks,
    snapshotPath,
    auditPath
  };
}

if (require.main === module) {
  runDatabaseVerificationAudit()
    .then((res) => {
      if (!res.passed) {
        process.exitCode = 1;
      }
    })
    .catch((err) => {
      console.error('[verifyDatabase] Audit failed:', err);
      process.exitCode = 1;
    });
}

module.exports = { runDatabaseVerificationAudit };
