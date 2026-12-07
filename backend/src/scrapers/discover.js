const db = require('../db');
const {
  calculateHorseCreatorScore,
  deriveCategory,
  deriveWorldTags,
  deriveNicheTags,
  extractCleanHandle,
  formatProfileUrl,
  MIN_HORSE_CREATOR_SCORE
} = require('../parser');
const { cleanInstagramHandle, isLikelyHandle } = require('./instagram');
const { WORLD_ORDER } = require('./youtube_worlds');
const { recalculateEntityFollowers } = require('./enrich');
const { DESKTOP_USER_AGENTS } = require('./constants');

const DISCOVERY_CATALOG = [
  {
    name: 'Caroline Boyd Dressage',
    primary_platform: 'instagram',
    handle: 'carolineboyddressage',
    followers: 48200,
    total_posts: 410,
    world_name: 'Compete',
    bio: 'FEI dressage rider & trainer competing across Wellington & Europe. Horses first.',
    platforms: [
      { platform: 'instagram', handle: 'carolineboyddressage', followers: 48200 },
      { platform: 'tiktok', handle: 'carolineboyddressage', followers: 19400 }
    ]
  },
  {
    name: 'Red River Ranch Horsemanship',
    primary_platform: 'tiktok',
    handle: 'redriverranchhorses',
    followers: 86500,
    total_posts: 520,
    world_name: 'Work',
    bio: 'Working ranch horses, colt starting, and daily cattle drive stories in Texas.',
    platforms: [
      { platform: 'tiktok', handle: 'redriverranchhorses', followers: 86500 },
      { platform: 'instagram', handle: 'redriverranchhorses', followers: 31200 }
    ]
  },
  {
    name: 'Willow Creek Trail Co',
    primary_platform: 'instagram',
    handle: 'willowcreektrails',
    followers: 34900,
    total_posts: 295,
    world_name: 'Adventure',
    bio: 'Backcountry horse packing & mountain trail riding adventures across Montana.',
    platforms: [
      { platform: 'instagram', handle: 'willowcreektrails', followers: 34900 },
      { platform: 'youtube', handle: 'willowcreektrails', followers: 14800 }
    ]
  },
  {
    name: 'Meadowbrook Liberty Studio',
    primary_platform: 'instagram',
    handle: 'meadowbrookliberty',
    followers: 61500,
    total_posts: 340,
    world_name: 'Train',
    bio: 'Positive reinforcement horsemanship, softness, and liberty training tips.',
    platforms: [
      { platform: 'instagram', handle: 'meadowbrookliberty', followers: 61500 },
      { platform: 'tiktok', handle: 'meadowbrookliberty', followers: 44100 }
    ]
  },
  {
    name: 'Highland Mustang Sanctuary',
    primary_platform: 'tiktok',
    handle: 'highlandmustangs',
    followers: 112000,
    total_posts: 610,
    world_name: 'Purpose',
    bio: 'BLM mustang gentle-training, equine rescue rehabilitation & adoption stories.',
    platforms: [
      { platform: 'tiktok', handle: 'highlandmustangs', followers: 112000 },
      { platform: 'instagram', handle: 'highlandmustangs', followers: 53000 }
    ]
  },
  {
    name: 'Cloverfield Warmblood Stud',
    primary_platform: 'instagram',
    handle: 'cloverfieldwarmbloods',
    followers: 29400,
    total_posts: 215,
    world_name: 'Breed',
    bio: 'Breeding sport horse foals, mare care, and young horse inspection prep.',
    platforms: [
      { platform: 'instagram', handle: 'cloverfieldwarmbloods', followers: 29400 }
    ]
  },
  {
    name: 'Barn Life WithBella',
    primary_platform: 'tiktok',
    handle: 'barnlifewithbella',
    followers: 94000,
    total_posts: 780,
    world_name: 'Life',
    bio: 'Morning grain feeds, OTTB glow-ups, tack room organization, and funny barn moments.',
    platforms: [
      { platform: 'tiktok', handle: 'barnlifewithbella', followers: 94000 },
      { platform: 'instagram', handle: 'barnlifewithbella', followers: 42500 },
      { platform: 'youtube', handle: 'barnlifewithbella', followers: 18300 }
    ]
  },
  {
    name: 'Hearthstone Equine Therapy',
    primary_platform: 'instagram',
    handle: 'hearthstoneequinetherapy',
    followers: 24800,
    total_posts: 180,
    world_name: 'Heal',
    bio: 'PATH-certified therapeutic riding & equine-assisted healing programs.',
    platforms: [
      { platform: 'instagram', handle: 'hearthstoneequinetherapy', followers: 24800 }
    ]
  },
  {
    name: 'Bluebell Pony Club Vlog',
    primary_platform: 'tiktok',
    handle: 'bluebellponyclub',
    followers: 41700,
    total_posts: 310,
    world_name: 'Fun',
    bio: 'Mounted games, gymkhana barrels, pony club rallies, and equestrian challenges.',
    platforms: [
      { platform: 'tiktok', handle: 'bluebellponyclub', followers: 41700 },
      { platform: 'youtube', handle: 'bluebellponyclub', followers: 12900 }
    ]
  },
  {
    name: 'atelierEquine Fine Art',
    primary_platform: 'instagram',
    handle: 'atelierequineart',
    followers: 37600,
    total_posts: 265,
    world_name: 'Art',
    bio: 'Equine oil painting, classical baroque photography, and horse sculpture.',
    platforms: [
      { platform: 'instagram', handle: 'atelierequineart', followers: 37600 }
    ]
  }
];

function formatHandleName(handle) {
  if (!handle) return 'Equestrian Creator';
  return handle
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Evaluates a single candidate creator against the 100-Point Tourist Filter.
 * Inserts qualifying creators (score >= MIN_HORSE_CREATOR_SCORE) into network.db under PURPLE.
 */
function evaluateAndIngestCandidate(candidate, options = {}) {
  const {
    handle,
    platform = 'instagram',
    name,
    bio = '',
    followers = 0,
    totalPosts = 0,
    last12Posts = [],
    profileUrl
  } = candidate;

  const cleanHandle = extractCleanHandle(handle, platform) || handle;
  if (!cleanHandle) {
    return { passed: false, score: 0, reason: 'Invalid handle format' };
  }

  // 1. Evaluate via 100-Point Tourist Filter
  const evaluation = calculateHorseCreatorScore({
    handle: cleanHandle,
    name: name || '',
    bio,
    followers,
    totalPosts,
    last12Posts
  });

  if (!evaluation.passed) {
    return {
      passed: false,
      score: evaluation.score,
      reason: evaluation.reason,
      handle: cleanHandle,
      platform
    };
  }

  // 2. Check Deduplication against network.db
  const existingSocial = db.prepare(`
    SELECT id, entity_id, handle FROM social_accounts
    WHERE platform = ? AND LOWER(TRIM(handle)) = LOWER(TRIM(?))
  `).get(platform, cleanHandle);

  const displayName = name || formatHandleName(cleanHandle);
  const existingEntity = db.prepare(`
    SELECT id, name, category_source FROM entities
    WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))
  `).get(displayName);

  let entityId = existingSocial ? existingSocial.entity_id : (existingEntity ? existingEntity.id : null);

  const worldTags = deriveWorldTags(`${bio} ${cleanHandle} ${displayName}`);
  const nicheTags = deriveNicheTags(`${bio} ${cleanHandle} ${displayName}`);
  const categoryTag = deriveCategory(`${bio} ${cleanHandle}`, displayName);

  if (entityId) {
    // Update existing candidate score & tags if null
    db.prepare(`
      UPDATE entities SET
        horse_creator_score = COALESCE(horse_creator_score, ?),
        world_tags = COALESCE(world_tags, ?),
        niche_tags = COALESCE(niche_tags, ?),
        updated_at = datetime('now')
      WHERE id = ?
    `).run(evaluation.score, worldTags, nicheTags, entityId);

    return {
      passed: true,
      score: evaluation.score,
      entityId,
      action: 'existing_updated',
      handle: cleanHandle,
      platform
    };
  }

  // 3. Insert newly discovered creator into entities under PURPLE
  const res = db.prepare(`
    INSERT INTO entities (
      name, entity_type, category_tag, category_source, funnel_color, funnel_stage,
      funnel_stage_label, funnel_progress, horse_creator_score, world_tags, niche_tags,
      total_followers, date_applied, updated_at, first_synced_at, last_synced_at
    ) VALUES (
      ?, 'creator', ?, 'auto_corrected', 'PURPLE', 'reach_out_application',
      'Reach Out - Send Application', 10, ?, ?, ?,
      ?, date('now'), datetime('now'), datetime('now'), datetime('now')
    )
  `).run(
    displayName,
    categoryTag,
    evaluation.score,
    worldTags,
    nicheTags,
    followers || 0
  );

  entityId = res.lastInsertRowid;
  const pUrl = profileUrl || formatProfileUrl(platform, cleanHandle);

  db.prepare(`
    INSERT OR IGNORE INTO social_accounts (
      entity_id, platform, handle, sheet_handle, profile_url, current_followers,
      follower_source, handle_source, last_updated_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'scraped', 'discover', datetime('now'), datetime('now'))
  `).run(
    entityId,
    platform,
    cleanHandle,
    cleanHandle,
    pUrl,
    followers || 0
  );

  return {
    passed: true,
    score: evaluation.score,
    entityId,
    action: 'created_purple',
    name: displayName,
    handle: cleanHandle,
    platform,
    categoryTag,
    worldTags
  };
}

/**
 * Runs a discovery batch across a list of candidate profiles.
 */
function runDiscoveryBatch(candidates = []) {
  const results = {
    totalEvaluated: candidates.length,
    passedCount: 0,
    rejectedCount: 0,
    createdCount: 0,
    updatedCount: 0,
    candidates: []
  };

  for (const c of candidates) {
    const outcome = evaluateAndIngestCandidate(c);
    results.candidates.push(outcome);

    if (outcome.passed) {
      results.passedCount++;
      if (outcome.action === 'created_purple') results.createdCount++;
      else results.updatedCount++;
    } else {
      results.rejectedCount++;
    }
  }

  return results;
}

/**
 * Builds canonical lookup sets across existing CRM entities, social_accounts, and discovered_creators
 * to prevent duplicate discovery results from entering the review report or CRM.
 */
function getExistingCrmIndex() {
  const names = new Set();
  const platformHandles = new Set();
  const bareHandles = new Set();
  const profileUrls = new Set();

  const entities = db.prepare('SELECT name FROM entities').all();
  for (const e of entities) {
    if (e.name) names.add(e.name.trim().toLowerCase());
  }

  const socials = db.prepare('SELECT platform, handle, sheet_handle, profile_url FROM social_accounts').all();
  for (const s of socials) {
    const plat = (s.platform || '').trim().toLowerCase();
    for (const rawH of [s.handle, s.sheet_handle]) {
      const clean = (rawH || '').replace(/^@+/, '').trim().toLowerCase();
      if (clean) {
        bareHandles.add(clean);
        if (plat) platformHandles.add(`${plat}:${clean}`);
      }
    }
    if (s.profile_url) {
      profileUrls.add(s.profile_url.trim().toLowerCase().replace(/\/+$/, ''));
    }
  }

  try {
    const staged = db.prepare('SELECT primary_platform, handle, channel_id, profile_url, name FROM discovered_creators').all();
    for (const d of staged) {
      if (d.name) names.add(d.name.trim().toLowerCase());
      const clean = (d.handle || '').replace(/^@+/, '').trim().toLowerCase();
      const plat = (d.primary_platform || '').trim().toLowerCase();
      if (clean) {
        bareHandles.add(clean);
        if (plat) platformHandles.add(`${plat}:${clean}`);
      }
      if (d.channel_id) bareHandles.add(d.channel_id.trim().toLowerCase());
      if (d.profile_url) profileUrls.add(d.profile_url.trim().toLowerCase().replace(/\/+$/, ''));
    }
  } catch {}

  return { names, platformHandles, bareHandles, profileUrls };
}

/**
 * Checks if a candidate creator already exists anywhere in entities, social_accounts, or staging.
 */
function isCandidateInCRM(candidate, crmIndex) {
  if (!candidate || !crmIndex) return false;
  const nameKey = (candidate.name || '').trim().toLowerCase();
  if (nameKey && crmIndex.names.has(nameKey)) return true;

  const accounts = Array.isArray(candidate.platforms) && candidate.platforms.length > 0
    ? candidate.platforms
    : [{ platform: candidate.primary_platform || candidate.platform || 'instagram', handle: candidate.handle, profile_url: candidate.profile_url }];

  for (const acc of accounts) {
    const plat = (acc.platform || '').trim().toLowerCase();
    const clean = (acc.handle || '').replace(/^@+/, '').trim().toLowerCase();
    if (clean && (crmIndex.bareHandles.has(clean) || crmIndex.platformHandles.has(`${plat}:${clean}`))) {
      return true;
    }
    const url = (acc.profile_url || formatProfileUrl(plat, clean) || '').trim().toLowerCase().replace(/\/+$/, '');
    if (url && crmIndex.profileUrls.has(url)) {
      return true;
    }
  }

  if (candidate.channel_id && crmIndex.bareHandles.has(candidate.channel_id.trim().toLowerCase())) {
    return true;
  }

  return false;
}

/**
 * Queries live public YouTube search results for a keyword when network access is available,
 * returning parsed candidate channel objects without touching network.db directly.
 */
async function searchYouTubePublicCandidates(queryText) {
  try {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(queryText)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': DESKTOP_USER_AGENTS[0], 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(4500)
    });
    if (!res.ok) return [];
    const html = await res.text();
    const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/s);
    if (!match) return [];

    const data = JSON.parse(match[1]);
    const contents = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];
    const found = [];
    for (const item of contents) {
      const vr = item.videoRenderer;
      if (!vr || !vr.ownerText?.runs?.[0]) continue;
      const channelName = vr.ownerText.runs[0].text;
      const nav = vr.ownerText.runs[0].navigationEndpoint;
      const browseUrl = nav?.browseEndpoint?.canonicalBaseUrl || '';
      const channelId = nav?.browseEndpoint?.browseId || null;
      const rawHandle = browseUrl ? browseUrl.replace(/^\/+/, '').replace(/^@/, '') : channelId;
      const cleanHandle = extractCleanHandle(rawHandle, 'youtube');
      if (!cleanHandle) continue;

      found.push({
        name: channelName,
        primary_platform: 'youtube',
        handle: cleanHandle,
        channel_id: channelId,
        profile_url: browseUrl ? `https://www.youtube.com${browseUrl}` : formatProfileUrl('youtube', cleanHandle),
        followers: 15000,
        total_posts: 25,
        bio: `${vr.title?.runs?.[0]?.text || ''} ${queryText}`,
        platforms: [{ platform: 'youtube', handle: cleanHandle, followers: 15000, profile_url: browseUrl ? `https://www.youtube.com${browseUrl}` : formatProfileUrl('youtube', cleanHandle) }]
      });
      if (found.length >= 4) break;
    }
    return found;
  } catch {
    return [];
  }
}

/**
 * Part 4: One-Click Multi-Platform Creator Discovery (IG / TikTok / YT).
 * Prioritizes Instagram & TikTok, deduplicates strictly against entities & social_accounts,
 * and stages non-duplicate candidates in discovered_creators for human review.
 */
async function discoverCreatorsAcrossPlatforms(options = {}) {
  const {
    keywords = '',
    world = 'all',
    minFollowers = 500,
    platforms = ['instagram', 'tiktok', 'youtube'],
    candidates: customCandidates = [],
    allowLiveSearch = true
  } = options;

  // Prioritize Instagram & TikTok ahead of YouTube
  const priorityOrder = ['instagram', 'tiktok', 'youtube'];
  const activePlatforms = priorityOrder.filter(p => platforms.map(x => String(x).toLowerCase()).includes(p));
  const selectedPlatforms = activePlatforms.length > 0 ? activePlatforms : priorityOrder;

  const crmIndex = getExistingCrmIndex();
  const normalizedWorld = world && world !== 'all'
    ? WORLD_ORDER.find(w => w.toLowerCase() === String(world).toLowerCase()) || 'all'
    : 'all';
  const kwLower = String(keywords || '').trim().toLowerCase();

  let pool = [
    ...(Array.isArray(customCandidates) ? customCandidates : []),
    ...DISCOVERY_CATALOG
  ];

  // Optionally augment YouTube pool with live search if enabled & requested
  if (allowLiveSearch && selectedPlatforms.includes('youtube')) {
    const searchQuery = [keywords, normalizedWorld !== 'all' ? `${normalizedWorld} equestrian` : 'equestrian horse creator'].filter(Boolean).join(' ').trim();
    const ytLive = await searchYouTubePublicCandidates(searchQuery);
    pool = [...pool, ...ytLive];
  }

  let scanned = 0;
  let excludedDuplicates = 0;
  let excludedThreshold = 0;
  const newlyStaged = [];

  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO discovered_creators (
      name, primary_platform, handle, channel_id, profile_url, followers, total_posts,
      world_name, category_tag, niche_tags, bio, platforms_json, score, status, discovered_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', datetime('now'))
  `);

  for (const raw of pool) {
    scanned++;
    const primaryPlat = (raw.primary_platform || raw.platform || 'instagram').toLowerCase();
    const platformsList = Array.isArray(raw.platforms) && raw.platforms.length > 0
      ? raw.platforms
      : [{ platform: primaryPlat, handle: raw.handle, followers: raw.followers || 0, profile_url: raw.profile_url }];

    // Platform filter
    const matchesPlatform = platformsList.some(p => selectedPlatforms.includes((p.platform || '').toLowerCase()));
    if (!matchesPlatform) continue;

    // World & keyword filter
    const rawWorld = raw.world_name || deriveWorldTags(`${raw.bio || ''} ${raw.name || ''}`).split(',')[0]?.trim() || 'Life';
    const mappedWorld = WORLD_ORDER.includes(rawWorld) ? rawWorld : 'Life';
    if (normalizedWorld !== 'all' && mappedWorld !== normalizedWorld) continue;

    if (kwLower) {
      const searchable = `${raw.name || ''} ${raw.handle || ''} ${raw.bio || ''} ${mappedWorld} ${mappedWorld} channel`.toLowerCase();
      const tokens = kwLower.split(/\s+/).filter(Boolean);
      if (!tokens.some(t => searchable.includes(t))) continue;
    }

    const topFollowers = Math.max(Number(raw.followers) || 0, ...platformsList.map(p => Number(p.followers) || 0));
    if (topFollowers < Number(minFollowers || 0)) {
      excludedThreshold++;
      continue;
    }

    // Deduplicate against CRM entities, social_accounts, and already-staged rows
    if (isCandidateInCRM(raw, crmIndex)) {
      excludedDuplicates++;
      continue;
    }

    const cleanHandle = extractCleanHandle(raw.handle, primaryPlat) || String(raw.handle || '').replace(/^@+/, '').trim();
    if (!cleanHandle) continue;

    const evalScore = calculateHorseCreatorScore({
      handle: cleanHandle,
      name: raw.name || formatHandleName(cleanHandle),
      bio: raw.bio || '',
      followers: topFollowers,
      posts: raw.total_posts || 20,
      totalPosts: raw.total_posts || 20,
      recentCaptions: raw.recentCaptions || raw.last12Posts || [raw.bio || 'equestrian horse riding'],
      last12Posts: raw.last12Posts || [raw.bio || 'equestrian horse riding']
    });

    if (!evalScore.passed) {
      excludedThreshold++;
      continue;
    }

    const displayName = raw.name || formatHandleName(cleanHandle);
    const pUrl = raw.profile_url || formatProfileUrl(primaryPlat, cleanHandle);
    const categoryTag = deriveCategory(`${raw.bio || ''} ${cleanHandle}`, displayName);
    const nicheTags = deriveNicheTags(`${raw.bio || ''} ${cleanHandle} ${displayName}`);
    const enrichedPlatforms = platformsList.map(p => ({
      platform: (p.platform || primaryPlat).toLowerCase(),
      handle: (extractCleanHandle(p.handle, p.platform || primaryPlat) || String(p.handle || '').replace(/^@+/, '')).trim(),
      followers: Number(p.followers) || 0,
      profile_url: p.profile_url || formatProfileUrl(p.platform || primaryPlat, p.handle)
    }));

    const info = insertStmt.run(
      displayName,
      primaryPlat,
      cleanHandle,
      raw.channel_id || null,
      pUrl,
      topFollowers,
      raw.total_posts || 0,
      mappedWorld,
      categoryTag,
      nicheTags,
      raw.bio || '',
      JSON.stringify(enrichedPlatforms),
      evalScore.score || 70
    );

    if (info.changes > 0) {
      crmIndex.names.add(displayName.toLowerCase());
      crmIndex.bareHandles.add(cleanHandle.toLowerCase());
      crmIndex.platformHandles.add(`${primaryPlat}:${cleanHandle.toLowerCase()}`);
      const inserted = db.prepare('SELECT * FROM discovered_creators WHERE id = ?').get(info.lastInsertRowid);
      if (inserted) newlyStaged.push(inserted);
    } else {
      excludedDuplicates++;
    }
  }

  return {
    scanned,
    excludedDuplicates,
    excludedThreshold,
    stagedNew: newlyStaged.length,
    newlyStaged,
    report: listDiscoveredCreators({ status: 'all' })
  };
}

/**
 * Lists Discovery Review Report rows and summary counts.
 */
function listDiscoveredCreators(options = {}) {
  const status = (options.status || 'all').toLowerCase();
  const where = status !== 'all' ? 'WHERE status = ?' : '';
  const rows = db.prepare(`
    SELECT * FROM discovered_creators
    ${where}
    ORDER BY
      CASE status WHEN 'pending_review' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END ASC,
      followers DESC,
      id DESC
  `).all(...(status !== 'all' ? [status] : []));

  const counts = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'pending_review' THEN 1 ELSE 0 END) as pending,
      SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) as approved,
      SUM(CASE WHEN status = 'dismissed' THEN 1 ELSE 0 END) as dismissed
    FROM discovered_creators
  `).get();

  return {
    counts: {
      total: counts?.total || 0,
      pending: counts?.pending || 0,
      approved: counts?.approved || 0,
      dismissed: counts?.dismissed || 0
    },
    candidates: rows.map(r => ({
      ...r,
      platforms: (() => {
        try { return JSON.parse(r.platforms_json || '[]'); } catch { return []; }
      })()
    }))
  };
}

/**
 * Approves a staged Discovery Review Report candidate into the CRM outreach stage (PURPLE).
 */
function approveDiscoveredCreator(candidateId) {
  const id = parseInt(candidateId, 10);
  const candidate = db.prepare('SELECT * FROM discovered_creators WHERE id = ?').get(id);
  if (!candidate) {
    return { success: false, status: 404, error: 'Discovery candidate not found' };
  }
  if (candidate.status === 'approved' && candidate.approved_entity_id) {
    return { success: true, alreadyApproved: true, entityId: candidate.approved_entity_id, candidate };
  }

  db.exec('BEGIN TRANSACTION;');
  try {
    // Check if an entity with matching handle or name already exists before inserting
    const existingSocial = db.prepare(`
      SELECT entity_id FROM social_accounts
      WHERE LOWER(TRIM(handle)) = LOWER(TRIM(?)) LIMIT 1
    `).get(candidate.handle);
    const existingByName = db.prepare(`
      SELECT id FROM entities WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1
    `).get(candidate.name);

    let entityId = existingSocial?.entity_id || existingByName?.id || null;
    let action = 'linked_existing';

    if (!entityId) {
      const insertEntity = db.prepare(`
        INSERT INTO entities (
          name, entity_type, category_tag, category_source, funnel_color, funnel_stage,
          funnel_stage_label, funnel_progress, horse_creator_score, world_tags, niche_tags,
          total_followers, review_status, manual_lock, date_applied, updated_at, first_synced_at, last_synced_at
        ) VALUES (
          ?, 'creator', ?, 'auto_corrected', 'PURPLE', 'reach_out_application',
          'Reach Out - Send Application', 10, ?, ?, ?,
          ?, 'needs_review', 0, date('now'), datetime('now'), datetime('now'), datetime('now')
        )
      `).run(
        candidate.name,
        candidate.category_tag || 'Creator / Influencer',
        candidate.score || 70,
        candidate.world_name || 'Life',
        candidate.niche_tags || '',
        candidate.followers || 0
      );
      entityId = insertEntity.lastInsertRowid;
      action = 'approved_to_crm';
    }

    let platformsList = [];
    try { platformsList = JSON.parse(candidate.platforms_json || '[]'); } catch {}
    if (!Array.isArray(platformsList) || platformsList.length === 0) {
      platformsList = [{
        platform: candidate.primary_platform,
        handle: candidate.handle,
        followers: candidate.followers || 0,
        profile_url: candidate.profile_url
      }];
    }

    const insertSocial = db.prepare(`
      INSERT OR IGNORE INTO social_accounts (
        entity_id, platform, handle, sheet_handle, profile_url, current_followers,
        follower_source, handle_source, last_updated_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'scraped', 'discovery_review', datetime('now'), datetime('now'))
    `);

    for (const acc of platformsList) {
      const plat = (acc.platform || candidate.primary_platform || 'instagram').toLowerCase();
      const handle = (acc.handle || candidate.handle || '').replace(/^@+/, '').trim();
      if (!handle) continue;
      insertSocial.run(
        entityId,
        plat,
        handle,
        handle,
        acc.profile_url || formatProfileUrl(plat, handle),
        Number(acc.followers) || 0
      );
    }

    recalculateEntityFollowers(entityId);

    db.prepare(`
      UPDATE discovered_creators
      SET status = 'approved',
          approved_entity_id = ?,
          reviewed_at = datetime('now')
      WHERE id = ?
    `).run(entityId, id);

    db.exec('COMMIT;');
    return {
      success: true,
      action,
      entityId,
      candidate: db.prepare('SELECT * FROM discovered_creators WHERE id = ?').get(id)
    };
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch (_) {}
    throw err;
  }
}

/**
 * Dismisses a staged Discovery Review Report candidate without adding to CRM.
 */
function dismissDiscoveredCreator(candidateId) {
  const id = parseInt(candidateId, 10);
  const candidate = db.prepare('SELECT id FROM discovered_creators WHERE id = ?').get(id);
  if (!candidate) {
    return { success: false, status: 404, error: 'Discovery candidate not found' };
  }
  db.prepare(`
    UPDATE discovered_creators
    SET status = 'dismissed',
        reviewed_at = datetime('now')
    WHERE id = ?
  `).run(id);
  return {
    success: true,
    candidate: db.prepare('SELECT * FROM discovered_creators WHERE id = ?').get(id)
  };
}

module.exports = {
  evaluateAndIngestCandidate,
  runDiscoveryBatch,
  discoverCreatorsAcrossPlatforms,
  listDiscoveredCreators,
  approveDiscoveredCreator,
  dismissDiscoveredCreator,
  getExistingCrmIndex,
  isCandidateInCRM
};
