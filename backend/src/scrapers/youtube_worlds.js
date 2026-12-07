const path = require('path');
const db = require('../db');
const {
  TEN_WORLDS_RULES,
  deriveWorldTags,
  deriveNicheTags,
  passesEquineGate,
  computeHorseCreatorScore
} = require('../parser');
const { cleanYouTubeHandle } = require('./youtube');
const { DESKTOP_USER_AGENTS } = require('./constants');
const {
  enrichCurationObservationsWithGemini,
  buildGroundedFallbackObservation,
  isGenericFillerText,
  stripPromoAndBoilerplate
} = require('../services/geminiEngine');
const seedVideos = require('../../data/seed_videos.json');
const verifiedDiscoveryCatalog = require('../../data/verified_discovery_catalog.json');

const WORLD_ORDER = [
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

const WORLDS = WORLD_ORDER;

const WORLD_SEARCH_QUERIES = {
  Compete: [
    'showjumping competition equestrian',
    'dressage grand prix horse',
    'cross country eventing horse'
  ],
  Fun: [
    'funny horse moments',
    'liberty horse tricks',
    'trick riding horse stunts'
  ],
  Train: [
    'colt starting groundwork horse',
    'problem horse natural horsemanship',
    'dressage training horse'
  ],
  Work: [
    'ranch horse cattle work',
    'working cow horse roping',
    'farrier shoeing draft horse'
  ],
  Life: [
    'horse barn routine stable vlog',
    'equestrian day in my life stable routine',
    'owning a horse daily routine'
  ],
  Breed: [
    'newborn foal first steps mare',
    'warmblood breeding stallion inspection',
    'horse foaling birth watch'
  ],
  Adventure: [
    'horseback pack trip wilderness',
    'beach horseback ride galloping',
    'mountain trail ride horse'
  ],
  Purpose: [
    'mustang horse gentling blm',
    'rescue horse rehabilitation journey',
    'saving horse transformation'
  ],
  Heal: [
    'equine bodywork myofascial release',
    'horse chiropractic adjustment',
    'equine therapy hippotherapy'
  ],
  Art: [
    'equine cinema horses liberty',
    'andalusian horse classical dressage film',
    'black stallion liberty art'
  ]
};

// Flatten verified discovery catalog into DISCOVERY_STARTER_POOL
const DISCOVERY_STARTER_POOL = [];
for (const [w, list] of Object.entries(verifiedDiscoveryCatalog || {})) {
  for (const item of list) {
    DISCOVERY_STARTER_POOL.push({
      ...item,
      source_type: 'discovery'
    });
  }
}

function getCurrentWeekBatch() {
  const d = new Date();
  const year = d.getFullYear();
  const firstDay = new Date(year, 0, 1);
  const pastDays = (d - firstDay) / 86400000;
  const weekNum = Math.ceil((pastDays + firstDay.getDay() + 1) / 7);
  return `${year}-W${String(weekNum).padStart(2, '0')}`;
}

/**
 * Checks whether a channel is in blocked_channels table
 */
function isChannelBlocked(channelIdOrName) {
  if (!channelIdOrName) return false;
  const clean = String(channelIdOrName).trim().toLowerCase();

  const found = db.prepare(`
    SELECT id FROM blocked_channels
    WHERE LOWER(channel_id_or_handle) = ? OR LOWER(channel_name) = ?
  `).get(clean, clean);

  return !!found;
}

const ESTABLISHED_TRUSTED_NETWORKS = [
  'horse & country',
  'horse and country',
  'clipmyhorse',
  'clipmyhorse.tv',
  'clipmyhorsetv',
  'fei',
  'usef',
  'equisport',
  'horse tv',
  'global champions',
  'longines',
  'world of showjumping',
  'aqha',
  'usdf',
  'britishequestrian',
  'racing post',
  'tvg',
  'nyra',
  'churchill downs',
  'keeneland',
  'bloodhorse'
];

/**
 * Verifies whether a YouTube channel or creator already exists anywhere in the CRM
 * (entities or social_accounts), is blocked, or is an established equestrian network.
 * The 40% Discovery pool must NEVER include any channel that matches this function!
 */
function isChannelInCRM(channelId, channelName, channelUrl) {
  if (!channelId && !channelName && !channelUrl) return false;
  const cleanId = (cleanYouTubeHandle(channelId) || '').toLowerCase().trim();
  const cleanName = String(channelName || '').toLowerCase().trim();

  // 0. Check established major equestrian broadcast networks and federations
  for (const net of ESTABLISHED_TRUSTED_NETWORKS) {
    if (cleanName.includes(net) || cleanId.includes(net.replace(/[\s&.]+/g, ''))) {
      return true;
    }
  }

  // 1. Check blocked channels
  if (isChannelBlocked(cleanId) || isChannelBlocked(cleanName)) return true;

  // 2. Check entities table by creator name (or is_trusted_source)
  if (cleanName) {
    const foundEntity = db.prepare('SELECT id, is_trusted_source FROM entities WHERE LOWER(TRIM(name)) = ? OR LOWER(TRIM(name)) LIKE ?').get(cleanName, `%${cleanName}%`);
    if (foundEntity) return true;
  }

  // 3. Check social_accounts table by handle, sheet_handle, or profile_url
  if (cleanId) {
    const foundSocial = db.prepare(`
      SELECT id FROM social_accounts
      WHERE platform IN ('youtube', 'yt')
        AND (LOWER(TRIM(handle)) = ? OR LOWER(TRIM(sheet_handle)) = ? OR LOWER(profile_url) LIKE ?)
    `).get(cleanId, cleanId, `%${cleanId}%`);
    if (foundSocial) return true;
  }

  if (channelUrl) {
    const cleanUrl = channelUrl.toLowerCase().trim();
    const foundUrl = db.prepare(`
      SELECT id FROM social_accounts
      WHERE platform IN ('youtube', 'yt')
        AND (LOWER(profile_url) = ? OR profile_url LIKE ?)
    `).get(cleanUrl, `%${cleanUrl}%`);
    if (foundUrl) return true;
  }

  return false;
}

/**
 * Categorize Strictly Per Video (Zero Creator-Level Bias).
 */
function categorizeVideoWorld(title = '', description = '') {
  const combined = `${title} ${description}`.trim();
  if (!combined) return 'Life';

  for (const { world, pattern } of TEN_WORLDS_RULES) {
    if (pattern.test(combined)) {
      return world;
    }
  }
  return 'Life';
}

/**
 * Live fetch real video metadata (title, description, view_count) written by the creator.
 */
async function fetchRealYouTubeVideoMetadata(videoId) {
  if (!videoId || videoId.length !== 11) return null;
  const ua = DESKTOP_USER_AGENTS[0] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
  const out = { title: null, description: null, viewCount: null, author: null };

  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      headers: {
        'User-Agent': ua,
        'Accept-Language': 'en-US,en;q=0.9',
        'Cookie': 'CONSENT=YES+cb.20210328-17-p0.en+FX+417'
      },
      signal: AbortSignal.timeout(5500)
    });
    if (res.ok) {
      const html = await res.text();
      const playerMatch = html.match(/ytInitialPlayerResponse\s*=\s*(\{[\s\S]*?\});/);
      if (playerMatch) {
        try {
          const player = JSON.parse(playerMatch[1]);
          const details = player?.videoDetails;
          if (details) {
            if (details.title && String(details.title).trim()) {
              out.title = String(details.title).trim();
            }
            if (details.shortDescription && String(details.shortDescription).trim()) {
              out.description = String(details.shortDescription).trim();
            }
            if (details.viewCount !== undefined && details.viewCount !== null) {
              const vc = parseInt(String(details.viewCount).replace(/[^\d]/g, ''), 10);
              if (Number.isFinite(vc) && vc > 0) out.viewCount = vc;
            }
            if (details.author && String(details.author).trim()) {
              out.author = String(details.author).trim();
            }
          }
        } catch {}
      }

      if (!out.description) {
        const metaMatch = html.match(/<meta\s+(?:name|property)=["'](?:og:)?description["']\s+content=["']([^"']+)["']/i);
        if (metaMatch && metaMatch[1] && metaMatch[1].trim()) {
          out.description = metaMatch[1].trim();
        }
      }
    }
  } catch {}

  // Lightweight oEmbed fallback if title wasn't extracted
  if (!out.title) {
    try {
      const oeRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
        { signal: AbortSignal.timeout(4000) }
      );
      if (oeRes.ok) {
        const oe = await oeRes.json();
        if (oe?.title) out.title = String(oe.title).trim();
        if (oe?.author_name && !out.author) out.author = String(oe.author_name).trim();
      }
    } catch {}
  }

  return (out.title || out.description || out.viewCount) ? out : null;
}

async function fetchRealVideoDescription(videoId) {
  const meta = await fetchRealYouTubeVideoMetadata(videoId);
  return meta?.description || null;
}

function needsMetadataHydration(video) {
  if (!video || !video.video_id || String(video.video_id).length !== 11) return false;
  const desc = String(video.video_description || '').trim();
  const hasPlaceholderView = !video.view_count || Number(video.view_count) === 50000;
  const hasBoilerplateDesc =
    !desc ||
    desc.length < 12 ||
    isGenericFillerText(desc) ||
    /presents\s+".+"\.\s*a compelling look/i.test(desc) ||
    /amazon storefront:|vlog channel:/i.test(desc);
  return hasPlaceholderView || hasBoilerplateDesc;
}

/**
 * Hydrates real YouTube titles, descriptions, and view counts with bounded concurrency
 * for videos carrying synthetic/boilerplate metadata, and persists to youtube_buckets.
 */
async function hydrateRealVideoMetadata(videos = [], concurrency = 5) {
  if (!Array.isArray(videos) || videos.length === 0) return videos;
  const targets = videos.filter(needsMetadataHydration);
  if (targets.length === 0) return videos;

  const updateStmt = db.prepare(`
    UPDATE youtube_buckets
    SET video_title = COALESCE(?, video_title),
        video_description = COALESCE(?, video_description),
        view_count = CASE WHEN ? IS NOT NULL AND ? > 0 THEN ? ELSE view_count END
    WHERE video_id = ?
  `);

  for (let i = 0; i < targets.length; i += concurrency) {
    const chunk = targets.slice(i, i + concurrency);
    await Promise.all(
      chunk.map(async (v) => {
        const meta = await fetchRealYouTubeVideoMetadata(v.video_id);
        if (!meta) return;
        const cleanedDesc = meta.description ? stripPromoAndBoilerplate(meta.description) || meta.description : null;
        const finalDesc =
          cleanedDesc && cleanedDesc.length >= 10
            ? cleanedDesc
            : isGenericFillerText(v.video_description)
            ? ''
            : null;

        if (meta.title) v.video_title = meta.title;
        if (finalDesc !== null) v.video_description = finalDesc;
        if (meta.viewCount) v.view_count = meta.viewCount;

        try {
          updateStmt.run(
            meta.title || null,
            finalDesc,
            meta.viewCount || null,
            meta.viewCount || null,
            meta.viewCount || null,
            v.video_id
          );
        } catch {}
      })
    );
  }

  return videos;
}

/**
 * Purge Boilerplate Filler & Synthesize Real Specifics from Title & Video Description.
 */
function generateStorylineInsight({ title = '', channelName = '', world = '', description = '', videoDescription = '' }) {
  const desc = (videoDescription || description || '').trim();
  const text = `${title} ${desc}`.toLowerCase();

  let baseScore = 7;
  const taskKeywords = [
    'snowstorm', 'rescue', 'first ride', 'emergency', 'healing', 'journey',
    'saving', 'challenge', 'championship', 'transformation', 'wild', 'mustang',
    'restoring', 'gentling', 'rehab', 'cattle drive', 'training', 'milestone',
    'grand prix', 'dressage', 'olympic', 'colt', 'foal'
  ];
  const narrativeMatches = taskKeywords.filter(k => text.includes(k)).length;
  baseScore += Math.min(3, narrativeMatches);

  if (text.includes('compilation') || text.includes('shorts') || text.includes('tiktok')) {
    baseScore = Math.max(4, baseScore - 1);
  }
  const cleanScore = Math.min(10, Math.max(5, baseScore));

  const observation = buildGroundedFallbackObservation({
    video_title: title,
    channel_name: channelName,
    world_name: world,
    video_description: desc
  });

  return {
    score: cleanScore,
    observation
  };
}

/**
 * Returns filtered combined pool of verified seed and discovery videos.
 */
function getCuratedSeedPool() {
  const combined = [...seedVideos, ...DISCOVERY_STARTER_POOL];
  return combined.filter(v => {
    if (!v.video_id || v.video_id.length !== 11) return false;
    if (isChannelBlocked(v.channel_id) || isChannelBlocked(v.channel_name)) return false;
    const cleanChan = (v.channel_name || '').toLowerCase();
    if (cleanChan.includes('sunny') || cleanChan.includes('horseglobal') || cleanChan.includes('humane society')) return false;
    if (!passesEquineGate(v.video_title) && !passesEquineGate(v.channel_name)) return false;
    return true;
  });
}

/**
 * Scrapes live equestrian videos for a world from YouTube search results with robust safe JSON parsing.
 */
async function scrapeWorldVideosFromYouTube(worldName) {
  const queries = WORLD_SEARCH_QUERIES[worldName] || [`equestrian ${worldName.toLowerCase()} horse`];
  const scrapedVideos = [];
  const ua = DESKTOP_USER_AGENTS[0] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  for (const q of queries) {
    if (scrapedVideos.length >= 15) break;
    try {
      const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
      const res = await fetch(url, {
        headers: {
          'User-Agent': ua,
          'Accept-Language': 'en-US,en;q=0.9',
          'Cookie': 'CONSENT=YES+cb.20210328-17-p0.en+FX+417'
        },
        signal: AbortSignal.timeout(6000)
      });
      if (!res.ok) continue;

      const html = await res.text();
      let data = null;

      const idx = html.indexOf('ytInitialData');
      if (idx !== -1) {
        const start = html.indexOf('{', idx);
        const end = html.indexOf('</script>', start);
        if (start !== -1 && end !== -1) {
          let jsonStr = html.slice(start, end).trim();
          if (jsonStr.endsWith(';')) jsonStr = jsonStr.slice(0, -1).trim();
          try {
            data = JSON.parse(jsonStr);
          } catch (err) {}
        }
      }

      if (!data) {
        const regexMatch = html.match(/ytInitialData\s*=\s*(\{[\s\S]*?\});\s*(?:var|<\/script>)/);
        if (regexMatch) {
          try {
            data = JSON.parse(regexMatch[1]);
          } catch (e2) {}
        }
      }

      if (!data) continue;

      const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

      const addVideoRenderer = (vr) => {
        if (!vr || !vr.videoId || vr.videoId.length !== 11) return;
        const title = vr.title?.runs?.map(r => r.text).join('') || vr.title?.simpleText || '';
        const channelName = vr.ownerText?.runs?.[0]?.text || vr.longBylineText?.runs?.[0]?.text || '';
        if (!title || !channelName) return;

        // Equine gate & blocklist filter
        if (!passesEquineGate(title) && !passesEquineGate(channelName)) return;
        if (isChannelBlocked(channelName)) return;

        const channelNav = vr.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl ||
                           vr.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '';
        const channelId = channelNav || `@${channelName.replace(/[^a-zA-Z0-9._]/g, '')}`;
        if (isChannelBlocked(channelId)) return;

        const channelUrl = channelNav?.startsWith('/')
          ? `https://www.youtube.com${channelNav}`
          : (channelId.startsWith('@') ? `https://www.youtube.com/${channelId}` : `https://www.youtube.com/channel/${channelId}`);

        let desc = vr.detailedMetadataSnippets?.[0]?.snippetText?.runs?.map(r => r.text).join('') ||
                   vr.descriptionSnippet?.runs?.map(r => r.text).join('') || '';
        desc = stripPromoAndBoilerplate(desc);

        const viewsText = vr.viewCountText?.simpleText || vr.viewCountText?.runs?.map(r => r.text).join('') || '0';
        const views = parseInt(viewsText.replace(/[^0-9]/g, ''), 10) || 0;

        const inCRM = isChannelInCRM(channelId, channelName, channelUrl);
        const sourceType = inCRM ? 'trusted' : 'discovery';

        if (!scrapedVideos.some(v => v.video_id === vr.videoId)) {
          scrapedVideos.push({
            world_name: worldName,
            video_id: vr.videoId,
            video_title: title,
            channel_id: channelId,
            channel_name: channelName,
            channel_url: channelUrl,
            source_type: sourceType,
            view_count: views,
            like_count: Math.round(views * 0.04) || 2000,
            thumbnail_url: `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
            video_description: desc
          });
        }
      };

      for (const s of sections) {
        const items = s?.itemSectionRenderer?.contents || [];
        for (const it of items) {
          if (it?.videoRenderer) addVideoRenderer(it.videoRenderer);
          if (it?.shelfRenderer) {
            const shelfItems = it.shelfRenderer?.content?.verticalListRenderer?.items ||
                               it.shelfRenderer?.content?.expandedShelfContentsRenderer?.items || [];
            for (const sit of shelfItems) {
              if (sit?.videoRenderer) addVideoRenderer(sit.videoRenderer);
            }
          }
        }
      }
    } catch (err) {
      console.warn(`[youtube_worlds] Safe scrape notice for query "${q}":`, err.message);
    }
  }

  return scrapedVideos;
}

/**
 * Enforces Channel Diversity (5 distinct channels) and exact 3 Trusted / 2 Discovery split for a single world.
 */
function balanceWorldDisplay(worldName, weekBatch = getCurrentWeekBatch()) {
  const normHandle = (id, name) => (cleanYouTubeHandle(id) || name || '').toLowerCase().trim();

  // 1. Demote excess if > 3 trusted or > 2 discovery
  const dispTrusted = db.prepare(`
    SELECT id, channel_id, channel_name, status FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week') AND source_type = 'trusted'
    ORDER BY (CASE WHEN status = 'starred_for_week' THEN 1 ELSE 2 END) ASC, id ASC
  `).all(worldName, weekBatch);

  if (dispTrusted.length > 3) {
    const unstarred = dispTrusted.filter(v => v.status !== 'starred_for_week');
    for (let i = 0; i < dispTrusted.length - 3 && i < unstarred.length; i++) {
      db.prepare("UPDATE youtube_buckets SET status = 'queued' WHERE id = ?").run(unstarred[i].id);
    }
  }

  const dispDiscovery = db.prepare(`
    SELECT id, channel_id, channel_name, status FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week') AND source_type = 'discovery'
    ORDER BY (CASE WHEN status = 'starred_for_week' THEN 1 ELSE 2 END) ASC, id ASC
  `).all(worldName, weekBatch);

  if (dispDiscovery.length > 2) {
    const unstarred = dispDiscovery.filter(v => v.status !== 'starred_for_week');
    for (let i = 0; i < dispDiscovery.length - 2 && i < unstarred.length; i++) {
      db.prepare("UPDATE youtube_buckets SET status = 'queued' WHERE id = ?").run(unstarred[i].id);
    }
  }

  // 2. Promote trusted until 3
  let currentDisp = db.prepare(`
    SELECT id, channel_id, channel_name, source_type, status FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
    ORDER BY (CASE WHEN status = 'starred_for_week' THEN 1 ELSE 2 END) ASC, id ASC
  `).all(worldName, weekBatch);

  let currentTrusted = currentDisp.filter(v => v.source_type === 'trusted');
  if (currentTrusted.length < 3) {
    const needed = 3 - currentTrusted.length;
    const currentChannels = new Set(currentDisp.map(v => normHandle(v.channel_id, v.channel_name)));

    const queuedTrusted = db.prepare(`
      SELECT id, channel_id, channel_name FROM youtube_buckets
      WHERE world_name = ? AND week_batch = ? AND status = 'queued' AND source_type = 'trusted'
      ORDER BY id ASC
    `).all(worldName, weekBatch);

    let promoted = 0;
    for (const q of queuedTrusted) {
      if (promoted >= needed) break;
      const ch = normHandle(q.channel_id, q.channel_name);
      if (!currentChannels.has(ch)) {
        db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE id = ?").run(q.id);
        currentChannels.add(ch);
        promoted++;
      }
    }
    if (promoted < needed) {
      for (const q of queuedTrusted) {
        if (promoted >= needed) break;
        const isDisp = db.prepare("SELECT status FROM youtube_buckets WHERE id = ?").get(q.id)?.status === 'displayed';
        if (!isDisp) {
          db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE id = ?").run(q.id);
          promoted++;
        }
      }
    }
  }

  // 3. Promote discovery until 2
  currentDisp = db.prepare(`
    SELECT id, channel_id, channel_name, source_type, status FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
    ORDER BY (CASE WHEN status = 'starred_for_week' THEN 1 ELSE 2 END) ASC, id ASC
  `).all(worldName, weekBatch);

  let currentDiscovery = currentDisp.filter(v => v.source_type === 'discovery');
  if (currentDiscovery.length < 2) {
    const needed = 2 - currentDiscovery.length;
    const currentChannels = new Set(currentDisp.map(v => normHandle(v.channel_id, v.channel_name)));

    const queuedDiscovery = db.prepare(`
      SELECT id, channel_id, channel_name FROM youtube_buckets
      WHERE world_name = ? AND week_batch = ? AND status = 'queued' AND source_type = 'discovery'
      ORDER BY id ASC
    `).all(worldName, weekBatch);

    let promoted = 0;
    for (const q of queuedDiscovery) {
      if (promoted >= needed) break;
      const ch = normHandle(q.channel_id, q.channel_name);
      if (!currentChannels.has(ch)) {
        db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE id = ?").run(q.id);
        currentChannels.add(ch);
        promoted++;
      }
    }
    if (promoted < needed) {
      for (const q of queuedDiscovery) {
        if (promoted >= needed) break;
        const isDisp = db.prepare("SELECT status FROM youtube_buckets WHERE id = ?").get(q.id)?.status === 'displayed';
        if (!isDisp) {
          db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE id = ?").run(q.id);
          promoted++;
        }
      }
    }
  }

  // 4. Enforce Channel Diversity among displayed (all 5 must have distinct channels)
  currentDisp = db.prepare(`
    SELECT id, channel_id, channel_name, source_type, status FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
    ORDER BY (CASE WHEN status = 'starred_for_week' THEN 1 ELSE 2 END) ASC, id ASC
  `).all(worldName, weekBatch);

  const seen = new Set();
  for (const v of currentDisp) {
    const ch = normHandle(v.channel_id, v.channel_name);
    if (seen.has(ch) && v.status !== 'starred_for_week') {
      const queuedPool = db.prepare(`
        SELECT id, channel_id, channel_name FROM youtube_buckets
        WHERE world_name = ? AND week_batch = ? AND status = 'queued' AND source_type = ?
        ORDER BY id ASC
      `).all(worldName, weekBatch, v.source_type);

      const replacement = queuedPool.find(q => !seen.has(normHandle(q.channel_id, q.channel_name)));
      if (replacement) {
        db.prepare("UPDATE youtube_buckets SET status = 'queued' WHERE id = ?").run(v.id);
        db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE id = ?").run(replacement.id);
        seen.add(normHandle(replacement.channel_id, replacement.channel_name));
      }
    } else {
      seen.add(ch);
    }
  }

  // 5. Ensure clean descriptions and storyline insights on all displayed cards
  const finalDisp = db.prepare(`
    SELECT id, video_title, channel_name, world_name, video_description, llm_observation FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
  `).all(worldName, weekBatch);

  for (const row of finalDisp) {
    let desc = row.video_description || '';
    if (isGenericFillerText(desc) || /amazon storefront:|vlog channel:/i.test(desc)) {
      desc = stripPromoAndBoilerplate(desc);
      db.prepare("UPDATE youtube_buckets SET video_description = ? WHERE id = ?").run(desc, row.id);
    }
    if (!row.llm_observation || row.llm_observation.toLowerCase().includes('boilerplate') || isGenericFillerText(row.llm_observation) || /amazon storefront:|vlog channel:/i.test(row.llm_observation)) {
      const insight = generateStorylineInsight({
        title: row.video_title,
        channelName: row.channel_name,
        world: row.world_name,
        description: desc,
        videoDescription: desc
      });
      db.prepare("UPDATE youtube_buckets SET storyline_score = ?, llm_observation = ? WHERE id = ?").run(insight.score, insight.observation, row.id);
    }
  }
}

/**
 * Audits and enforces 100% CRM segregation for Discovery cards.
 * If any row in youtube_buckets has source_type = 'discovery' but matches a CRM entity/account,
 * it is automatically reclassified to 'trusted'.
 */
function auditAndEnforceDiscoverySegregation(weekBatch = getCurrentWeekBatch()) {
  try {
    const discoveryRows = db.prepare(`
      SELECT id, channel_id, channel_name, channel_url FROM youtube_buckets WHERE source_type = 'discovery'
    `).all();

    const updateToTrusted = db.prepare("UPDATE youtube_buckets SET source_type = 'trusted' WHERE id = ?");

    for (const row of discoveryRows) {
      if (isChannelInCRM(row.channel_id, row.channel_name, row.channel_url)) {
        updateToTrusted.run(row.id);
      }
    }
  } catch (err) {
    console.warn('[youtube_worlds] Discovery segregation audit warning:', err.message);
  }
}

/**
 * Synchronously seeds verified real fallback videos for a single world, ensuring
 * exactly 3 Trusted, 2 Discovery displayed and at least 10 reserve videos in queue.
 */
function seedWorldVideos(worldName, weekBatch = getCurrentWeekBatch()) {
  const EMBED_RESTRICTED = [
    'RosZ3X_jHRk', 'aASS-342kdo', 'kJufRW0Ep9w', 'NMuN2h9ORjU',
    'hl44NWE49Fo', 'IdshaJyZYo0', 'lNN6Zc--yCI', '76CPD67JBuA'
  ];
  const placeholders = EMBED_RESTRICTED.map(() => '?').join(',');
  try {
    db.prepare(`
      DELETE FROM youtube_buckets
      WHERE length(video_id) != 11
         OR video_id LIKE '%fresh%'
         OR LOWER(channel_name) LIKE '%sunnyacres%'
         OR video_id IN (${placeholders})
    `).run(...EMBED_RESTRICTED);
  } catch (err) {}

  const insertStmt = db.prepare(`
    INSERT INTO youtube_buckets (
      world_name, video_id, video_title, channel_id, channel_name, channel_url,
      source_type, view_count, like_count, published_at, duration_seconds,
      thumbnail_url, storyline_score, llm_observation, video_description, status, week_batch
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, datetime('now'), 600,
      ?, ?, ?, ?, 'queued', ?
    )
    ON CONFLICT(video_id) DO UPDATE SET
      week_batch = excluded.week_batch,
      world_name = excluded.world_name,
      source_type = excluded.source_type,
      video_description = COALESCE(excluded.video_description, youtube_buckets.video_description),
      storyline_score = COALESCE(excluded.storyline_score, youtube_buckets.storyline_score),
      llm_observation = COALESCE(excluded.llm_observation, youtube_buckets.llm_observation)
  `);

  // 1. Add verified trusted videos from seedVideos
  const trustedFallback = seedVideos.filter(v => v.world_name === worldName);
  for (const item of trustedFallback) {
    if (isChannelBlocked(item.channel_id) || isChannelBlocked(item.channel_name)) continue;
    const desc = (item.video_description && !isGenericFillerText(item.video_description))
      ? stripPromoAndBoilerplate(item.video_description)
      : '';
    const insight = generateStorylineInsight({
      title: item.video_title,
      channelName: item.channel_name,
      world: worldName,
      description: desc,
      videoDescription: desc
    });
    insertStmt.run(
      worldName,
      item.video_id,
      item.video_title,
      item.channel_id,
      item.channel_name,
      item.channel_url,
      'trusted',
      item.view_count || 50000,
      item.like_count || 2500,
      item.thumbnail_url || `https://i.ytimg.com/vi/${item.video_id}/hqdefault.jpg`,
      insight.score,
      insight.observation,
      desc,
      weekBatch
    );
  }

  // 2. Add verified discovery videos from verifiedDiscoveryCatalog
  const discoveryFallback = (verifiedDiscoveryCatalog[worldName] || []);
  for (const item of discoveryFallback) {
    if (isChannelBlocked(item.channel_id) || isChannelBlocked(item.channel_name)) continue;
    const inCRM = isChannelInCRM(item.channel_id, item.channel_name, item.channel_url);
    const st = inCRM ? 'trusted' : 'discovery';
    const desc = (item.video_description && !isGenericFillerText(item.video_description))
      ? stripPromoAndBoilerplate(item.video_description)
      : '';
    const insight = generateStorylineInsight({
      title: item.video_title,
      channelName: item.channel_name,
      world: worldName,
      description: desc,
      videoDescription: desc
    });
    insertStmt.run(
      worldName,
      item.video_id,
      item.video_title,
      item.channel_id,
      item.channel_name,
      item.channel_url,
      st,
      item.view_count || 50000,
      item.like_count || 2500,
      item.thumbnail_url || `https://i.ytimg.com/vi/${item.video_id}/hqdefault.jpg`,
      insight.score,
      insight.observation,
      desc,
      weekBatch
    );
  }

  auditAndEnforceDiscoverySegregation(weekBatch);
  balanceWorldDisplay(worldName, weekBatch);

  return { success: true, world: worldName };
}

/**
 * Auto-replenishes videos for a world:
 * 1. Seeds verified fallback catalog immediately.
 * 2. Attempts live YouTube scraper to discover fresh candidate videos.
 * 3. Guarantees 5 displayed (3 Trusted / 2 Discovery) + at least 10 queued reserve videos.
 */
async function seedOrScrapeWorldVideos(worldName, weekBatch = getCurrentWeekBatch()) {
  if (!WORLDS.includes(worldName)) {
    throw new Error(`Invalid World: ${worldName}`);
  }

  seedWorldVideos(worldName, weekBatch);

  // Background/live scrape attempt to fetch fresh videos from YouTube
  try {
    const liveScraped = await scrapeWorldVideosFromYouTube(worldName);
    if (liveScraped && liveScraped.length > 0) {
      const insertStmt = db.prepare(`
        INSERT INTO youtube_buckets (
          world_name, video_id, video_title, channel_id, channel_name, channel_url,
          source_type, view_count, like_count, published_at, duration_seconds,
          thumbnail_url, storyline_score, llm_observation, video_description, status, week_batch
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, datetime('now'), 600,
          ?, ?, ?, ?, 'queued', ?
        )
        ON CONFLICT(video_id) DO UPDATE SET
          week_batch = excluded.week_batch,
          world_name = excluded.world_name,
          source_type = excluded.source_type
      `);
      for (const item of liveScraped) {
        if (isChannelBlocked(item.channel_id) || isChannelBlocked(item.channel_name)) continue;
        const desc = (item.video_description && !isGenericFillerText(item.video_description))
          ? stripPromoAndBoilerplate(item.video_description)
          : '';
        const insight = generateStorylineInsight({
          title: item.video_title,
          channelName: item.channel_name,
          world: worldName,
          description: desc,
          videoDescription: desc
        });
        insertStmt.run(
          worldName,
          item.video_id,
          item.video_title,
          item.channel_id,
          item.channel_name,
          item.channel_url,
          item.source_type,
          item.view_count || 50000,
          item.like_count || 2500,
          item.thumbnail_url || `https://i.ytimg.com/vi/${item.video_id}/hqdefault.jpg`,
          insight.score,
          insight.observation,
          desc,
          weekBatch
        );
      }
      balanceWorldDisplay(worldName, weekBatch);
    }
  } catch (err) {
    console.warn(`[youtube_worlds] Safe scrape notice for ${worldName}:`, err.message);
  }

  try {
    await enrichWorldVideosWithGemini(worldName, weekBatch, { useGemini: true });
  } catch {}

  return { success: true, world: worldName };
}

/**
 * Seeds and initializes the 10 Worlds youtube_buckets queue with real, verified videos.
 */
function seedCurationQueue(weekBatch = getCurrentWeekBatch()) {
  const FAKE_LEGACY_IDS = [
    'VicRos_fn01', 'FrlyFw_hl01', 'Fl0cArt_e02', 'BbPrem_tr01', 'ChrRae_lf01',
    'Hambl_pr_01', 'Fl0cArt_e01', 'EqTher_hl01', 'Recyc_wk_01', 'PayLor_ad01',
    'W_gKjB0u_d0', 'X8vLqT9_k1A', 'q9kL2mR4vXy', 'b7Np8wX3qZ1', 'm4Kl9wP2xY8',
    'v7Rt5nL8kP3', 'd8Qm3vX7zW2', 'k2Pl8rN4xY6', 'w9Nr4kL8qX1', 'x5Vm2pT7zL9',
    'j7Kp9vR3wX2', 't4Lq8mN2yP5', 'h8Nl3xW7vK2', 'c5Pq9vR2kX8', 'y6Rm4tL8wP1',
    'n3Kq7vX9zW5', 's8Pl2vN4xK7', 'r5Wq8tL2mP9', 'z4Kl9rV7wN2', 'g8Np3xL6vR1',
    'RosZ3X_jHRk', 'aASS-342kdo', 'kJufRW0Ep9w', 'NMuN2h9ORjU', 'hl44NWE49Fo',
    'IdshaJyZYo0', 'lNN6Zc--yCI', '76CPD67JBuA'
  ];
  const placeholders = FAKE_LEGACY_IDS.map(() => '?').join(',');
  try {
    db.prepare(`
      DELETE FROM youtube_buckets
      WHERE length(video_id) != 11
         OR video_id LIKE '%fresh%'
         OR LOWER(channel_name) LIKE '%sunnyacres%'
         OR video_id IN (${placeholders})
    `).run(...FAKE_LEGACY_IDS);
  } catch (err) {
    console.warn('[youtube_worlds] Mock purge warning:', err.message);
  }

  for (const world of WORLDS) {
    seedWorldVideos(world, weekBatch);
  }

  const count = db.prepare(`SELECT COUNT(*) as c FROM youtube_buckets WHERE week_batch = ?`).get(weekBatch).c;

  return {
    success: true,
    seeded: count,
    seeded_count: count,
    weekBatch
  };
}

/**
 * Returns the current display state of all 10 Worlds for a week batch,
 * auto-replenishing any world that has < 15 videos or missing split, and enforcing
 * 5 distinct channels per world and 3 Trusted / 2 Discovery split.
 */
function getBucketsForAllWorlds(weekBatch = getCurrentWeekBatch()) {
  db.prepare("UPDATE youtube_buckets SET week_batch = ? WHERE week_batch != ? AND status IN ('displayed', 'queued')").run(weekBatch, weekBatch);
  auditAndEnforceDiscoverySegregation(weekBatch);

  for (const world of WORLDS) {
    const totalCount = db.prepare(`
      SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ?
    `).get(world, weekBatch).c;

    const activeCount = db.prepare(`
      SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
    `).get(world, weekBatch).c;

    const queuedCount = db.prepare(`
      SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ? AND status = 'queued'
    `).get(world, weekBatch).c;

    const trustedCount = db.prepare(`
      SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ? AND source_type = 'trusted'
    `).get(world, weekBatch).c;

    const discoveryCount = db.prepare(`
      SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ? AND source_type = 'discovery'
    `).get(world, weekBatch).c;

    if (totalCount < 15 || activeCount < 5 || queuedCount < 10 || trustedCount < 3 || discoveryCount < 2) {
      seedWorldVideos(world, weekBatch);
    }
    balanceWorldDisplay(world, weekBatch);
  }

  const results = {};

  for (const world of WORLDS) {
    let displayed = db.prepare(`
      SELECT * FROM youtube_buckets
      WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
      ORDER BY (CASE WHEN status = 'starred_for_week' THEN 1 ELSE 2 END) ASC,
               (CASE WHEN source_type = 'trusted' THEN 1 ELSE 2 END) ASC,
               id ASC
      LIMIT 5
    `).all(world, weekBatch);

    const queuedCount = db.prepare(`
      SELECT COUNT(*) as count FROM youtube_buckets
      WHERE world_name = ? AND week_batch = ? AND status = 'queued'
    `).get(world, weekBatch).count;

    const trustedCount = displayed.filter(v => v.source_type === 'trusted').length;
    const discoveryCount = displayed.filter(v => v.source_type === 'discovery').length;

    results[world] = {
      world,
      displayed,
      queuedCount,
      trustedCount,
      discoveryCount,
      splitLabel: `${trustedCount} Trusted / ${discoveryCount} Discovery`
    };
  }

  return {
    weekBatch,
    worlds: results
  };
}

const get10WorldsDisplay = getBucketsForAllWorlds;

/**
 * Shuffles unstarred videos for a single World bucket from its backup queue.
 * Guarantees auto-replenishment when queue or world is low/empty.
 */
function refreshWorldBatch(worldName, weekBatch = getCurrentWeekBatch()) {
  if (!WORLDS.includes(worldName)) {
    throw new Error(`Invalid World: ${worldName}`);
  }

  db.prepare("UPDATE youtube_buckets SET week_batch = ? WHERE world_name = ? AND week_batch != ? AND status IN ('displayed', 'queued')").run(weekBatch, worldName, weekBatch);

  let totalCount = db.prepare(`
    SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ?
  `).get(worldName, weekBatch).c;

  let activeCount = db.prepare(`
    SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
  `).get(worldName, weekBatch).c;

  let queuedCount = db.prepare(`
    SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ? AND status = 'queued'
  `).get(worldName, weekBatch).c;

  let trustedCount = db.prepare(`
    SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ? AND source_type = 'trusted'
  `).get(worldName, weekBatch).c;

  let discoveryCount = db.prepare(`
    SELECT COUNT(*) as c FROM youtube_buckets WHERE world_name = ? AND week_batch = ? AND source_type = 'discovery'
  `).get(worldName, weekBatch).c;

  // Auto-replenish if bucket is empty or low
  if (totalCount < 15 || activeCount < 5 || queuedCount < 10 || trustedCount < 3 || discoveryCount < 2) {
    seedWorldVideos(worldName, weekBatch);
  }

  auditAndEnforceDiscoverySegregation(weekBatch);

  let activeDisplayed = db.prepare(`
    SELECT id, video_id, status, channel_id, channel_name, source_type FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
    ORDER BY id ASC
    LIMIT 5
  `).all(worldName, weekBatch);

  if (activeDisplayed.length < 5) {
    balanceWorldDisplay(worldName, weekBatch);
    activeDisplayed = db.prepare(`
      SELECT id, video_id, status, channel_id, channel_name, source_type FROM youtube_buckets
      WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
      ORDER BY id ASC
      LIMIT 5
    `).all(worldName, weekBatch);
  }

  const unstarredTrusted = activeDisplayed.filter(v => v.status === 'displayed' && v.source_type === 'trusted');
  const unstarredDiscovery = activeDisplayed.filter(v => v.status === 'displayed' && v.source_type === 'discovery');

  let availableTrusted = db.prepare(`
    SELECT id, channel_id, channel_name, source_type FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status = 'queued' AND source_type = 'trusted'
    ORDER BY id ASC
  `).all(worldName, weekBatch);

  let availableDiscovery = db.prepare(`
    SELECT id, channel_id, channel_name, source_type FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status = 'queued' AND source_type = 'discovery'
    ORDER BY id ASC
  `).all(worldName, weekBatch);

  // If queues are low, replenish before swapping
  if (availableTrusted.length < unstarredTrusted.length || availableDiscovery.length < unstarredDiscovery.length) {
    seedWorldVideos(worldName, weekBatch);

    availableTrusted = db.prepare(`
      SELECT id, channel_id, channel_name, source_type FROM youtube_buckets
      WHERE world_name = ? AND week_batch = ? AND status = 'queued' AND source_type = 'trusted'
      ORDER BY id ASC
    `).all(worldName, weekBatch);

    availableDiscovery = db.prepare(`
      SELECT id, channel_id, channel_name, source_type FROM youtube_buckets
      WHERE world_name = ? AND week_batch = ? AND status = 'queued' AND source_type = 'discovery'
      ORDER BY id ASC
    `).all(worldName, weekBatch);
  }

  let swapped = 0;

  // Swap trusted candidates
  for (let i = 0; i < unstarredTrusted.length && i < availableTrusted.length; i++) {
    const oldVid = unstarredTrusted[i];
    const newVid = availableTrusted[i];
    db.prepare("UPDATE youtube_buckets SET status = 'queued' WHERE id = ?").run(oldVid.id);
    db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE id = ?").run(newVid.id);
    swapped++;
  }

  // Swap discovery candidates
  for (let i = 0; i < unstarredDiscovery.length && i < availableDiscovery.length; i++) {
    const oldVid = unstarredDiscovery[i];
    const newVid = availableDiscovery[i];
    db.prepare("UPDATE youtube_buckets SET status = 'queued' WHERE id = ?").run(oldVid.id);
    db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE id = ?").run(newVid.id);
    swapped++;
  }

  balanceWorldDisplay(worldName, weekBatch);

  const displayData = getBucketsForAllWorlds(weekBatch).worlds[worldName];
  let returnedVideos = displayData?.displayed || [];

  if (returnedVideos.length < 5) {
    seedWorldVideos(worldName, weekBatch);
    balanceWorldDisplay(worldName, weekBatch);
    const retryDisplay = getBucketsForAllWorlds(weekBatch).worlds[worldName];
    returnedVideos = retryDisplay?.displayed || [];
  }

  return {
    success: true,
    status: 'success',
    world: worldName,
    swappedCount: swapped,
    videos: returnedVideos,
    display: displayData
  };
}

/**
 * Uses Gemini (GEMINI_API_KEY) to synthesize specific, title/description-grounded phrases
 * and observations for the active displayed/starred videos in a given World channel.
 */
async function enrichWorldVideosWithGemini(worldName, weekBatch = getCurrentWeekBatch(), options = {}) {
  if (!WORLDS.includes(worldName)) {
    throw new Error(`Invalid World: ${worldName}`);
  }
  const active = db.prepare(`
    SELECT id, video_id, video_title, video_description, channel_name, channel_url, world_name, llm_observation
    FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status IN ('displayed', 'starred_for_week')
    ORDER BY id ASC
    LIMIT 5
  `).all(worldName, weekBatch);

  if (active.length === 0) {
    return { success: true, world: worldName, updatedCount: 0, observations: {} };
  }

  try {
    await hydrateRealVideoMetadata(active, 5);
  } catch (hydErr) {
    console.warn(`[youtube_worlds] Metadata hydration warning for ${worldName}:`, hydErr.message);
  }

  const enrichedMap = await enrichCurationObservationsWithGemini(active, options);
  const updateStmt = db.prepare('UPDATE youtube_buckets SET llm_observation = ? WHERE video_id = ?');
  let updatedCount = 0;

  for (const row of active) {
    const entry = enrichedMap[row.video_id];
    if (entry?.observation) {
      updateStmt.run(entry.observation, row.video_id);
      updatedCount++;
    }
  }

  return {
    success: true,
    world: worldName,
    updatedCount,
    observations: enrichedMap
  };
}

/**
 * Toggles a video's starred status for the weekly refresh.
 */
function starVideoForWeek(videoId) {
  const video = db.prepare('SELECT * FROM youtube_buckets WHERE video_id = ?').get(videoId);
  if (!video) throw new Error(`Video not found: ${videoId}`);

  const newStatus = video.status === 'starred_for_week' ? 'displayed' : 'starred_for_week';
  db.prepare('UPDATE youtube_buckets SET status = ? WHERE id = ?').run(newStatus, video.id);

  return {
    success: true,
    videoId,
    status: newStatus,
    isStarred: newStatus === 'starred_for_week'
  };
}

/**
 * Swaps a single card out with a queued replacement from the same World.
 */
function swapSingleCard(videoId) {
  const video = db.prepare('SELECT * FROM youtube_buckets WHERE video_id = ?').get(videoId);
  if (!video) throw new Error(`Video not found: ${videoId}`);

  auditAndEnforceDiscoverySegregation(video.week_batch);

  let replacement = db.prepare(`
    SELECT * FROM youtube_buckets
    WHERE world_name = ? AND week_batch = ? AND status = 'queued' AND source_type = ?
    ORDER BY id ASC
    LIMIT 1
  `).get(video.world_name, video.week_batch, video.source_type);

  if (!replacement) {
    replacement = db.prepare(`
      SELECT * FROM youtube_buckets
      WHERE world_name = ? AND week_batch = ? AND status = 'queued'
      ORDER BY id ASC
      LIMIT 1
    `).get(video.world_name, video.week_batch);
  }

  if (!replacement) {
    const recycled = db.prepare(`
      SELECT id FROM youtube_buckets
      WHERE world_name = ? AND status = 'rejected'
      ORDER BY id ASC
      LIMIT 1
    `).get(video.world_name);

    if (recycled) {
      db.prepare("UPDATE youtube_buckets SET status = 'queued' WHERE id = ?").run(recycled.id);
      replacement = db.prepare('SELECT * FROM youtube_buckets WHERE id = ?').get(recycled.id);
    }
  }

  if (!replacement) {
    replacement = db.prepare(`
      SELECT * FROM youtube_buckets
      WHERE world_name = ? AND id != ? AND status NOT IN ('starred_for_week', 'archived_in_world')
      ORDER BY id ASC
      LIMIT 1
    `).get(video.world_name, video.id);
  }

  if (replacement) {
    db.prepare("UPDATE youtube_buckets SET status = 'queued' WHERE id = ?").run(video.id);
    db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE id = ?").run(replacement.id);
    replacement = db.prepare('SELECT * FROM youtube_buckets WHERE id = ?').get(replacement.id);
  } else {
    replacement = video;
  }

  return {
    success: true,
    previousVideoId: videoId,
    newVideo: replacement,
    new_video: replacement
  };
}

/**
 * Promotes a 40% Discovery channel into entities under PURPLE (reach_out_application).
 */
function promoteDiscoveryChannelToCRM(videoId) {
  const video = db.prepare('SELECT * FROM youtube_buckets WHERE video_id = ?').get(videoId);
  if (!video) throw new Error(`Video not found: ${videoId}`);

  const handle = video.channel_id || video.channel_name.replace(/[^a-zA-Z0-9._]/g, '');

  const existingEntity = db.prepare('SELECT id, name FROM entities WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))').get(video.channel_name);
  if (existingEntity) {
    return {
      success: true,
      alreadyExisted: true,
      entityId: existingEntity.id,
      name: existingEntity.name
    };
  }

  const worldTags = video.world_name;
  const nicheTags = deriveNicheTags(video.video_title);

  const res = db.prepare(`
    INSERT INTO entities (
      name, entity_type, category_tag, category_source, funnel_color, funnel_stage,
      funnel_stage_label, funnel_progress, world_tags, niche_tags, horse_creator_score,
      date_applied, updated_at, first_synced_at, last_synced_at
    ) VALUES (
      ?, 'creator', 'Creator / Influencer', 'auto_corrected', 'PURPLE', 'reach_out_application',
      'Reach Out - Send Application', 10, ?, ?, 80,
      date('now'), datetime('now'), datetime('now'), datetime('now')
    )
  `).run(
    video.channel_name,
    worldTags,
    nicheTags
  );

  const entityId = res.lastInsertRowid;

  db.prepare(`
    INSERT OR IGNORE INTO social_accounts (
      entity_id, platform, handle, sheet_handle, profile_url, current_followers,
      follower_source, handle_source, last_updated_at, updated_at
    ) VALUES (?, 'youtube', ?, ?, ?, ?, 'scraped', 'discovery_promotion', datetime('now'), datetime('now'))
  `).run(
    entityId,
    handle,
    handle,
    video.channel_url || `https://www.youtube.com/@${handle}`,
    video.view_count || 0
  );

  return {
    success: true,
    entityId,
    name: video.channel_name,
    handle,
    channelUrl: video.channel_url
  };
}

module.exports = {
  WORLD_ORDER,
  WORLDS,
  getCurrentWeekBatch,
  seedCurationQueue,
  enrichWorldVideosWithGemini,
  get10WorldsDisplay,
  getBucketsForAllWorlds,
  seedWorldVideos,
  seedOrScrapeWorldVideos,
  scrapeWorldVideosFromYouTube,
  refreshWorldBatch,
  starVideoForWeek,
  swapSingleCard,
  promoteDiscoveryChannelToCRM,
  generateStorylineInsight,
  fetchRealVideoDescription,
  fetchRealYouTubeVideoMetadata,
  hydrateRealVideoMetadata,
  categorizeVideoWorld,
  isChannelBlocked,
  isChannelInCRM,
  auditAndEnforceDiscoverySegregation,
  DISCOVERY_STARTER_POOL
};
