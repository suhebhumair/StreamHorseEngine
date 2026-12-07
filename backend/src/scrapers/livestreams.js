const db = require('../db');
const { passesEquineGate, deriveWorldTags } = require('../parser');
const { isChannelBlocked } = require('./youtube_worlds');
const { DESKTOP_USER_AGENTS } = require('./constants');

const PREMIER_EQUESTRIAN_FEEDS = [
  {
    stream_id: 'premier_fei_jumping',
    title: 'FEI Jumping World Cup™ Live: Grand Prix Championship',
    channel_or_organizer: 'FEI TV / ClipMyHorse.TV',
    platform: 'FEI TV',
    stream_url: 'https://www.clipmyhorse.tv/en_US/live',
    thumbnail_url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80',
    world_name: 'Compete',
    viewer_count: 4200,
    scheduled_start: new Date(Date.now() + 3600000 * 2).toISOString(),
    start_time: new Date(Date.now() + 3600000 * 2).toISOString(),
    end_time: new Date(Date.now() + 3600000 * 5).toISOString(),
    status: 'upcoming'
  },
  {
    stream_id: 'premier_us_polo_open',
    title: 'U.S. Open Polo Championship®: Semifinal Matches Live',
    channel_or_organizer: 'United States Polo Association (USPA)',
    platform: 'US Polo Assn',
    stream_url: 'https://www.uspolo.org/video',
    thumbnail_url: 'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=800&q=80',
    world_name: 'Compete',
    viewer_count: 1850,
    scheduled_start: new Date().toISOString(),
    start_time: new Date(Date.now() - 1800000).toISOString(),
    end_time: new Date(Date.now() + 7200000).toISOString(),
    status: 'live'
  },
  {
    stream_id: 'premier_prorodeo_cowboy',
    title: 'PRCA ProRodeo Tour Live: Bareback, Saddle Bronc & Bull Riding',
    channel_or_organizer: 'The Cowboy Channel / PRCA ProRodeo',
    platform: 'ProRodeo',
    stream_url: 'https://www.cowboychannelplus.com',
    thumbnail_url: 'https://images.unsplash.com/photo-1518467166778-b88f373ffec7?auto=format&fit=crop&w=800&q=80',
    world_name: 'Work',
    viewer_count: 6300,
    scheduled_start: new Date().toISOString(),
    start_time: new Date(Date.now() - 3600000).toISOString(),
    end_time: new Date(Date.now() + 5400000).toISOString(),
    status: 'live'
  },
  {
    stream_id: 'premier_bloodhorse_racing',
    title: 'BloodHorse Live: Graded Stakes Racing & Morning Works',
    channel_or_organizer: 'BloodHorse / Keeneland Broadcast',
    platform: 'BloodHorse',
    stream_url: 'https://www.bloodhorse.com',
    thumbnail_url: 'https://images.unsplash.com/photo-1566251037378-5e04e3bec343?auto=format&fit=crop&w=800&q=80',
    world_name: 'Compete',
    viewer_count: 2450,
    scheduled_start: new Date(Date.now() + 3600000 * 6).toISOString(),
    start_time: new Date(Date.now() + 3600000 * 6).toISOString(),
    end_time: new Date(Date.now() + 3600000 * 9).toISOString(),
    status: 'upcoming'
  },
  {
    stream_id: 'premier_dressage_masterclass',
    title: 'Grand Prix Dressage Invitational: Freestyle Under the Lights',
    channel_or_organizer: 'World Equestrian Center (WEC)',
    platform: 'ClipMyHorse',
    stream_url: 'https://worldequestriancenter.com',
    thumbnail_url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80',
    world_name: 'Train',
    viewer_count: 3100,
    scheduled_start: new Date(Date.now() + 3600000 * 18).toISOString(),
    start_time: new Date(Date.now() + 3600000 * 18).toISOString(),
    end_time: new Date(Date.now() + 3600000 * 22).toISOString(),
    status: 'upcoming'
  }
];

function seedStarterLivestreams() {
  const insertStmt = db.prepare(`
    INSERT INTO livestreams (
      stream_id, title, channel_or_organizer, platform, stream_url, thumbnail_url,
      world_name, viewer_count, scheduled_start, start_time, end_time, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(stream_id) DO UPDATE SET
      title = excluded.title,
      viewer_count = excluded.viewer_count,
      status = excluded.status,
      updated_at = datetime('now')
  `);

  for (const item of PREMIER_EQUESTRIAN_FEEDS) {
    insertStmt.run(
      item.stream_id,
      item.title,
      item.channel_or_organizer,
      item.platform,
      item.stream_url,
      item.thumbnail_url,
      item.world_name,
      item.viewer_count,
      item.scheduled_start,
      item.start_time,
      item.end_time,
      item.status
    );
  }
}

/**
 * Parses live or upcoming video renderers from YouTube search results HTML
 */
function parseYouTubeLiveRenderers(html) {
  const streams = [];
  try {
    const jsonMatch = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/i) ||
                      html.match(/window\["ytInitialData"\]\s*=\s*(\{[\s\S]*?\});<\/script>/i);
    if (!jsonMatch) return streams;

    const data = JSON.parse(jsonMatch[1]);
    const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

    for (const sec of sections) {
      const items = sec?.itemSectionRenderer?.contents || [];
      for (const item of items) {
        const vr = item?.videoRenderer;
        if (!vr || !vr.videoId) continue;

        const videoId = vr.videoId;
        const title = vr.title?.runs?.map(r => r.text).join('') || vr.title?.simpleText || '';
        const channelName = vr.ownerText?.runs?.[0]?.text || vr.longBylineText?.runs?.[0]?.text || '';
        const channelId = vr.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '';

        // Check if stream is actually LIVE or UPCOMING
        const badges = (vr.badges || []).map(b => b?.metadataBadgeRenderer?.label || b?.metadataBadgeRenderer?.style || '');
        const isLiveBadge = badges.some(b => String(b).toUpperCase().includes('LIVE'));
        const upcomingEventData = vr.upcomingEventData;
        const isUpcoming = !!upcomingEventData || badges.some(b => String(b).toUpperCase().includes('UPCOMING'));

        if (!isLiveBadge && !isUpcoming) continue;

        // Equine gate & blocklist filter
        if (!passesEquineGate(title) && !passesEquineGate(channelName)) continue;
        if (isChannelBlocked(channelId) || isChannelBlocked(channelName)) continue;

        const streamUrl = `https://www.youtube.com/watch?v=${videoId}`;
        const thumbs = vr.thumbnail?.thumbnails || [];
        const thumbUrl = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        // Extract viewer count
        let viewerCount = 0;
        const viewText = vr.viewCountText?.runs?.map(r => r.text).join('') || vr.viewCountText?.simpleText || '';
        const vMatch = viewText.match(/([\d,.]+)/);
        if (vMatch) {
          viewerCount = parseInt(vMatch[1].replace(/,/g, ''), 10) || 0;
        }

        let scheduledStart = new Date().toISOString();
        if (upcomingEventData?.startTime) {
          scheduledStart = new Date(parseInt(upcomingEventData.startTime, 10) * 1000).toISOString();
        }

        const worldTags = deriveWorldTags(title);
        const worldName = worldTags.split(',')[0].trim() || 'Compete';

        streams.push({
          stream_id: videoId,
          title,
          channel_or_organizer: channelName,
          platform: 'YouTube Live',
          stream_url: streamUrl,
          thumbnail_url: thumbUrl,
          world_name: worldName,
          viewer_count: viewerCount,
          scheduled_start: scheduledStart,
          start_time: isLiveBadge ? new Date().toISOString() : scheduledStart,
          end_time: null,
          status: isLiveBadge ? 'live' : 'upcoming'
        });
      }
    }
  } catch (err) {
    console.warn('[livestreams] Parsing error:', err.message);
  }
  return streams;
}

/**
 * Scrapes live and upcoming streams from YouTube Live queries
 */
async function scrapeYouTubeLiveQueries() {
  const queries = [
    'https://www.youtube.com/results?search_query=equestrian+horse+live&sp=EgJAAQ%253D%253D',
    'https://www.youtube.com/results?search_query=horse+jumping+live&sp=EgJAAQ%253D%253D',
    'https://www.youtube.com/results?search_query=rodeo+live&sp=EgJAAQ%253D%253D',
    'https://www.youtube.com/results?search_query=equestrian+championship+live&sp=EgJABQ%253D%253D'
  ];

  const results = [];
  const ua = DESKTOP_USER_AGENTS[0];

  for (const q of queries) {
    try {
      const res = await fetch(q, {
        headers: {
          'User-Agent': ua,
          'Accept-Language': 'en-US,en;q=0.9'
        },
        signal: AbortSignal.timeout(8000)
      });
      if (res.ok) {
        const html = await res.text();
        const parsed = parseYouTubeLiveRenderers(html);
        results.push(...parsed);
      }
    } catch (err) {
      console.warn(`[livestreams] Fetch error for query ${q}:`, err.message);
    }
  }

  return results;
}

/**
 * Main scraper refresh: runs scraper and stores live + upcoming broadcasts
 */
async function refreshLivestreams() {
  console.log('[livestreams] Refreshing equestrian livestreams...');
  seedStarterLivestreams();

  const scraped = await scrapeYouTubeLiveQueries();
  let inserted = 0;

  const insertStmt = db.prepare(`
    INSERT INTO livestreams (
      stream_id, title, channel_or_organizer, platform, stream_url, thumbnail_url,
      world_name, viewer_count, scheduled_start, start_time, end_time, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(stream_id) DO UPDATE SET
      title = excluded.title,
      viewer_count = excluded.viewer_count,
      status = excluded.status,
      updated_at = datetime('now')
  `);

  for (const s of scraped) {
    try {
      insertStmt.run(
        s.stream_id,
        s.title,
        s.channel_or_organizer,
        s.platform,
        s.stream_url,
        s.thumbnail_url,
        s.world_name,
        s.viewer_count,
        s.scheduled_start,
        s.start_time,
        s.end_time,
        s.status
      );
      inserted++;
    } catch {}
  }

  const all = getLivestreams();
  return {
    success: true,
    totalStreams: all.livestreams.length,
    scrapedCount: inserted,
    counts: all.counts
  };
}

/**
 * Returns stored live and upcoming streams with filtering
 */
function getLivestreams(filters = {}) {
  // Ensure table has seeds
  const totalCount = db.prepare('SELECT COUNT(*) as c FROM livestreams').get().c;
  if (totalCount === 0) {
    seedStarterLivestreams();
  }

  const { platform, status, world_name } = filters;
  const conditions = [];
  const params = [];

  if (platform && platform !== 'All') {
    conditions.push('platform LIKE ?');
    params.push(`%${platform.trim()}%`);
  }
  if (status && status !== 'all') {
    conditions.push('status = ?');
    params.push(status.trim().toLowerCase());
  }
  if (world_name && world_name !== 'All') {
    conditions.push('world_name = ?');
    params.push(world_name.trim());
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // Order: 'live' first by viewer_count DESC, then 'upcoming' by scheduled_start ASC
  const query = `
    SELECT * FROM livestreams
    ${whereClause}
    ORDER BY (CASE WHEN status = 'live' THEN 1 WHEN status = 'upcoming' THEN 2 ELSE 3 END) ASC,
             (CASE WHEN status = 'live' THEN viewer_count ELSE 0 END) DESC,
             scheduled_start ASC
  `;

  const rows = db.prepare(query).all(...params);

  const counts = {
    total: db.prepare('SELECT COUNT(*) as c FROM livestreams').get().c,
    live: db.prepare("SELECT COUNT(*) as c FROM livestreams WHERE status = 'live'").get().c,
    upcoming: db.prepare("SELECT COUNT(*) as c FROM livestreams WHERE status = 'upcoming'").get().c
  };

  return {
    livestreams: rows,
    counts
  };
}

module.exports = {
  PREMIER_EQUESTRIAN_FEEDS,
  seedStarterLivestreams,
  refreshLivestreams,
  getLivestreams,
  scrapeYouTubeLiveQueries,
  parseYouTubeLiveRenderers
};
