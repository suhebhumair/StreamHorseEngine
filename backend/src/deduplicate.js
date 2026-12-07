const path = require('path');
const db = require('./db');
const { createCohortBackup } = require('./backup');
const { extractCleanHandle, isInvalidHandle } = require('./parser');

const GENERIC_DOMAINS = new Set([
  'facebook.com', 'fb.com', 'instagram.com', 'youtube.com', 'youtu.be',
  'tiktok.com', 'twitter.com', 'x.com', 'linktr.ee', 'linktree.com',
  'beacons.ai', 'bit.ly', 'google.com', 'pinterest.com', 'linkedin.com',
  'amazon.com', 'apple.com', 'spotify.com', 'etsy.com', 'wix.com',
  'squarespace.com', 'wordpress.com', 'weebly.com', 'canva.site', 'stan.store',
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'outlook.com',
  'hotmail.com', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'mac.com',
  'aol.com', 'protonmail.com', 'proton.me', 'zoho.com', 'mail.com'
]);

const GENERIC_HANDLES = new Set([
  'nan', 'n/a', 'none', '@', 'null', 'undefined', 'people', 'pages', 'groups',
  'profile.php', 'home', 'search', 'share', 'reel', 'reels', 'p', 'stories',
  'explore', 'channel', 'c', 'user', 'watch', 'login', 'signup', 'direct',
  'streamhorse', 'streamhorsetv'
]);

function normalizeDomainKey(url) {
  if (!url || typeof url !== 'string') return null;
  let clean = url.trim().toLowerCase();
  if (clean === '-' || clean === 'n/a' || clean === 'none' || clean === 'nan') return null;
  if (!/^https?:\/\//i.test(clean)) clean = 'http://' + clean;
  try {
    const parsed = new URL(clean);
    let host = parsed.hostname.replace(/^www\./, '');
    if (GENERIC_DOMAINS.has(host) || host.length < 4 || host.includes('localhost')) return null;
    return host;
  } catch {
    return null;
  }
}

function normalizeEmailKey(email) {
  if (!email || typeof email !== 'string') return null;
  const clean = email.trim().toLowerCase();
  if (!clean || clean.length < 5 || !clean.includes('@') || clean.includes(' ') || clean.includes('nan') || clean === 'none') {
    return null;
  }
  const parts = clean.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1] || !parts[1].includes('.')) return null;
  return clean;
}

function normalizeHandleKey(platform, handle) {
  if (!handle || typeof handle !== 'string') return null;
  const p = (platform || 'unknown').toLowerCase();
  let clean = extractCleanHandle(handle, p) || handle.trim();
  clean = clean.toLowerCase().replace(/^@+/, '').replace(/\/+$/, '');
  if (!clean || clean.length < 2 || isInvalidHandle(clean) || GENERIC_HANDLES.has(clean)) {
    return null;
  }
  // Exclude common domain names polluting handle column
  if (clean.includes('facebook') || clean.includes('instagram') || clean.includes('youtube') || clean.includes('twitter') || clean.includes('tiktok')) {
    return null;
  }
  return `${p}:${clean}`;
}

function normalizeNameKey(name, entityType = 'creator') {
  if (!name || typeof name !== 'string') return null;
  let clean = name.trim().toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // strip accents
    .replace(/\b(inc|llc|ltd|corp|corporation|co|company|enterprises|associates|stables|farm)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
  if (clean.length < 4) return null;
  return `${(entityType || 'creator').toLowerCase()}:${clean}`;
}

/**
 * Disjoint Set Union (Union-Find) Helper
 */
class UnionFind {
  constructor() {
    this.parent = new Map();
  }

  find(i) {
    if (!this.parent.has(i)) this.parent.set(i, i);
    if (this.parent.get(i) === i) return i;
    const root = this.find(this.parent.get(i));
    this.parent.set(i, root);
    return root;
  }

  union(i, j) {
    const rootI = this.find(i);
    const rootJ = this.find(j);
    if (rootI !== rootJ) {
      this.parent.set(rootI, rootJ);
    }
  }
}

/**
 * Calculates a retention score to deterministically pick the primary entity in a cluster.
 * Highest score wins as primary.
 */
function scoreEntityForPrimary(entity, accounts = []) {
  let score = 0;

  // Manual curator overrides have highest priority
  if (entity.category_source === 'manual') score += 100000;

  // Higher funnel progress wins (e.g. 100% -> 10,000 pts)
  const progress = Number(entity.funnel_progress) || 0;
  score += progress * 100;

  // Key milestones completed
  if (entity.had_first_call) score += 500;
  if (entity.sent_terms) score += 1000;
  if (entity.agreed_terms) score += 5000;
  if (entity.confirmed_requirements) score += 5000;
  if (entity.signed_exclusive) score += 10000;
  if (entity.brand_survey_completed) score += 2000;
  if (entity.post_profile_verified) score += 1000;
  if (entity.post_deliverables_submitted) score += 1000;

  // Original sheet source row presence
  if (entity.source_row_number !== null && entity.source_row_number !== undefined) score += 500;

  // Quality of contact info
  if (entity.website_url && entity.website_url.trim()) score += 200;
  if (entity.email && entity.email.trim()) score += 200;
  if (entity.phone && entity.phone.trim()) score += 100;

  // Number of social accounts and reach
  score += accounts.length * 50;
  score += Math.min(Number(entity.total_followers) || 0, 500);

  // Tiebreaker: Earlier ID gets a fractional boost
  score -= (entity.id * 0.0001);

  return score;
}

/**
 * Executes cross-list deduplication and consolidates duplicates into canonical records.
 */
async function runDeduplication(options = {}) {
  console.log('[deduplicate] Starting Cross-List Deduplication Engine...');

  // 1. Pre-Dedupe Safety Backup
  let backupInfo = null;
  if (options.skipBackup !== true) {
    try {
      console.log('[deduplicate] Creating pre-deduplication safety cohort backup...');
      backupInfo = await createCohortBackup({ trigger: 'pre-deduplication' });
      console.log(`[deduplicate] Backup created: ${backupInfo.backupId}`);
    } catch (bErr) {
      console.warn('[deduplicate] Backup warning (proceeding):', bErr.message);
    }
  }

  // 2. Fetch all entities and social accounts
  const entities = db.prepare('SELECT * FROM entities ORDER BY id ASC').all();
  const accounts = db.prepare('SELECT * FROM social_accounts ORDER BY id ASC').all();
  const initialEntityCount = entities.length;

  const accountsByEntity = new Map();
  accounts.forEach(a => {
    let list = accountsByEntity.get(a.entity_id);
    if (!list) {
      list = [];
      accountsByEntity.set(a.entity_id, list);
    }
    list.push(a);
  });

  // 3. Build Canonical Fingerprints & Group into Union-Find
  const uf = new UnionFind();
  const keyToEntityIds = new Map();

  function registerKey(key, entityId) {
    if (!key) return;
    if (!keyToEntityIds.has(key)) {
      keyToEntityIds.set(key, []);
    }
    keyToEntityIds.get(key).push(entityId);
  }

  for (const e of entities) {
    uf.find(e.id);

    // Key A: Website Domain Key
    const domainKey = normalizeDomainKey(e.website_url);
    if (domainKey) registerKey(`domain:${domainKey}`, e.id);

    // Key B: Email Key
    const emailKey = normalizeEmailKey(e.email);
    if (emailKey) registerKey(`email:${emailKey}`, e.id);

    // Key C: Social Handle Keys across accounts
    const entityAccs = accountsByEntity.get(e.id) || [];
    for (const a of entityAccs) {
      const handleKey = normalizeHandleKey(a.platform, a.handle);
      if (handleKey) registerKey(`social:${handleKey}`, e.id);
    }

    // Key D: Canonical Name + Cohort Type Key
    const nameKey = normalizeNameKey(e.name, e.entity_type);
    if (nameKey) registerKey(`name:${nameKey}`, e.id);
  }

  // Union entities sharing identical canonical keys
  for (const [key, ids] of keyToEntityIds.entries()) {
    if (ids.length > 1) {
      const firstId = ids[0];
      for (let i = 1; i < ids.length; i++) {
        uf.union(firstId, ids[i]);
      }
    }
  }

  // Group entities by cluster root
  const clusterMap = new Map();
  for (const e of entities) {
    const rootId = uf.find(e.id);
    if (!clusterMap.has(rootId)) clusterMap.set(rootId, []);
    clusterMap.get(rootId).push(e);
  }

  const clusters = Array.from(clusterMap.values()).filter(c => c.length > 1);
  console.log(`[deduplicate] Discovered ${clusters.length} duplicate clusters across ${entities.length} entities.`);

  let duplicatesMerged = 0;
  let socialAccountsConsolidated = 0;
  const mergedDetails = [];

  // Prepared statements for merging
  const updateEntityStmt = db.prepare(`
    UPDATE entities SET
      email = COALESCE(NULLIF(?, ''), email),
      phone = COALESCE(NULLIF(?, ''), phone),
      website_url = COALESCE(NULLIF(?, ''), website_url),
      domain_authority = COALESCE(?, domain_authority),
      monthly_pageviews = COALESCE(?, monthly_pageviews),
      industry_sector = COALESCE(NULLIF(?, ''), industry_sector),
      brand_survey = COALESCE(?, brand_survey),
      brand_survey_completed = CASE WHEN ? = 1 OR brand_survey_completed = 1 THEN 1 ELSE 0 END,
      post_profile_verified = CASE WHEN ? = 1 OR post_profile_verified = 1 THEN 1 ELSE 0 END,
      post_deliverables_submitted = CASE WHEN ? = 1 OR post_deliverables_submitted = 1 THEN 1 ELSE 0 END,
      exclusivity_status = CASE
        WHEN ? = 'signed_exclusive' OR exclusivity_status = 'signed_exclusive' THEN 'signed_exclusive'
        WHEN ? = 'interested' OR exclusivity_status = 'interested' THEN 'interested'
        ELSE exclusivity_status
      END,
      business_status = CASE
        WHEN ? = 'defunct' OR business_status = 'defunct' THEN 'defunct'
        WHEN ? = 'needs_review' OR business_status = 'needs_review' THEN 'needs_review'
        ELSE business_status
      END,
      defunct_reason = COALESCE(?, defunct_reason),
      horse_creator_score = CASE WHEN ? > COALESCE(horse_creator_score, 0) THEN ? ELSE horse_creator_score END,
      is_trusted_source = CASE WHEN ? = 1 OR is_trusted_source = 1 THEN 1 ELSE 0 END,
      disciplines = COALESCE(NULLIF(?, ''), disciplines),
      sheet_disciplines = COALESCE(NULLIF(?, ''), sheet_disciplines),
      world_tags = COALESCE(NULLIF(?, ''), world_tags),
      niche_tags = COALESCE(NULLIF(?, ''), niche_tags),
      city = COALESCE(NULLIF(?, ''), city),
      state = COALESCE(NULLIF(?, ''), state),
      country = COALESCE(NULLIF(?, ''), country),
      address_raw = COALESCE(NULLIF(?, ''), address_raw),
      funnel_notes = CASE
        WHEN ? IS NOT NULL AND TRIM(?) != '' AND (funnel_notes IS NULL OR INSTR(funnel_notes, ?) = 0)
        THEN COALESCE(funnel_notes || ' | ' || ?, ?)
        ELSE funnel_notes
      END,
      updated_at = datetime('now')
    WHERE id = ?
  `);

  const deleteEntityStmt = db.prepare('DELETE FROM entities WHERE id = ?');
  const deleteSocialStmt = db.prepare('DELETE FROM social_accounts WHERE id = ?');
  const deleteSocialsForEntityStmt = db.prepare('DELETE FROM social_accounts WHERE entity_id = ?');
  const updateSocialEntityStmt = db.prepare('UPDATE social_accounts SET entity_id = ? WHERE id = ?');
  const updateSocialFollowersStmt = db.prepare('UPDATE social_accounts SET current_followers = ?, follower_source = ? WHERE id = ?');
  const recalcTotalFollowersStmt = db.prepare(`
    UPDATE entities
    SET total_followers = (
      SELECT COALESCE(SUM(current_followers), 0)
      FROM social_accounts
      WHERE entity_id = ?
    )
    WHERE id = ?
  `);

  // 4. Execute Non-Destructive Merges
  db.exec('BEGIN TRANSACTION;');
  try {
    for (const cluster of clusters) {
      // Score each entity in the cluster and pick the primary
      const scored = cluster.map(e => ({
        entity: e,
        score: scoreEntityForPrimary(e, accountsByEntity.get(e.id) || [])
      })).sort((a, b) => b.score - a.score);

      const primary = scored[0].entity;
      const duplicates = scored.slice(1).map(s => s.entity);

      for (const dup of duplicates) {
        // Merge fields from duplicate into primary
        updateEntityStmt.run(
          dup.email,
          dup.phone,
          dup.website_url,
          dup.domain_authority,
          dup.monthly_pageviews,
          dup.industry_sector,
          dup.brand_survey,
          dup.brand_survey_completed,
          dup.post_profile_verified,
          dup.post_deliverables_submitted,
          dup.exclusivity_status,
          dup.exclusivity_status,
          dup.business_status,
          dup.business_status,
          dup.defunct_reason,
          dup.horse_creator_score || 0,
          dup.horse_creator_score || 0,
          dup.is_trusted_source,
          dup.disciplines,
          dup.sheet_disciplines,
          dup.world_tags,
          dup.niche_tags,
          dup.city,
          dup.state,
          dup.country,
          dup.address_raw,
          dup.funnel_notes,
          dup.funnel_notes,
          dup.funnel_notes || '',
          dup.funnel_notes,
          dup.funnel_notes,
          primary.id
        );

        // Re-point or consolidate social accounts
        const primaryAccs = accountsByEntity.get(primary.id) || [];
        const dupAccs = accountsByEntity.get(dup.id) || [];

        for (const da of dupAccs) {
          const matchPrimaryAcc = primaryAccs.find(pa => pa.platform === da.platform);
          if (matchPrimaryAcc) {
            // Both have this platform: preserve highest followers / scraped status
            if ((da.current_followers || 0) > (matchPrimaryAcc.current_followers || 0) && matchPrimaryAcc.handle_source !== 'manual') {
              updateSocialFollowersStmt.run(da.current_followers, da.follower_source || 'sheet', matchPrimaryAcc.id);
            }
            deleteSocialStmt.run(da.id);
          } else {
            // Primary does not have this platform: migrate account to primary
            updateSocialEntityStmt.run(primary.id, da.id);
            primaryAccs.push({ ...da, entity_id: primary.id });
            socialAccountsConsolidated++;
          }
        }

        // Clean up any remaining accounts and delete duplicate entity row
        deleteSocialsForEntityStmt.run(dup.id);
        deleteEntityStmt.run(dup.id);
        duplicatesMerged++;

        mergedDetails.push({
          primaryId: primary.id,
          primaryName: primary.name,
          duplicateId: dup.id,
          duplicateName: dup.name,
          duplicateType: dup.entity_type
        });
      }

      // Recalculate total followers for primary entity
      recalcTotalFollowersStmt.run(primary.id, primary.id);
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    console.error('[deduplicate] Transaction failed, rolled back:', err);
    throw err;
  }

  const finalEntityCount = db.prepare('SELECT COUNT(*) as c FROM entities').get().c;
  const completedCohortCount = db.prepare("SELECT COUNT(*) as c FROM entities WHERE funnel_stage = 'fully_completed'").get().c;

  const summary = {
    success: true,
    backupId: backupInfo ? backupInfo.backupId : null,
    initialEntityCount,
    finalEntityCount,
    duplicatesMerged,
    socialAccountsConsolidated,
    clustersFound: clusters.length,
    completedCohortCount,
    mergedDetails
  };

  console.log('[deduplicate] ========================================');
  console.log(`[deduplicate] Initial Entities:             ${initialEntityCount}`);
  console.log(`[deduplicate] Duplicate Clusters Found:     ${clusters.length}`);
  console.log(`[deduplicate] Duplicates Merged & Purged:   ${duplicatesMerged}`);
  console.log(`[deduplicate] Social Accounts Consolidated: ${socialAccountsConsolidated}`);
  console.log(`[deduplicate] Final Clean Entity Count:     ${finalEntityCount}`);
  console.log(`[deduplicate] Completed Cohort (Target 60-72): ${completedCohortCount}`);
  console.log('[deduplicate] ========================================');

  return summary;
}

if (require.main === module) {
  runDeduplication()
    .then(summary => {
      console.log('[deduplicate] Execution complete.');
      process.exit(0);
    })
    .catch(err => {
      console.error('[deduplicate] Fatal Error:', err);
      process.exit(1);
    });
}

module.exports = {
  runDeduplication,
  normalizeDomainKey,
  normalizeEmailKey,
  normalizeHandleKey,
  normalizeNameKey,
  scoreEntityForPrimary,
  UnionFind,
  GENERIC_DOMAINS,
  GENERIC_HANDLES
};
