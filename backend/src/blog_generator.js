const db = require('./db');
const { WORLDS, getCurrentWeekBatch, hydrateRealVideoMetadata } = require('./scrapers/youtube_worlds');
const {
  WORLD_TO_CHANNEL,
  AI_WORLD_VISUAL_PROMPTS,
  HUMAN_REVIEW_REMINDER,
  sleep,
  PACING_DELAY_MS,
  sanitizeVideoForPrompt,
  buildGroundedFallbackObservation,
  generateStudioSummariesBatch,
  generateRoundupAndScriptBatch,
  generateWorldBlogsBatch,
  formatScriptFromParsed,
  generateAIScriptWithGemini,
  generateOverarchingBlogWithGemini,
  generateWorldBlogWithGemini
} = require('./services/geminiEngine');

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Dynamically queries 3 high-scoring starred or displayed videos from OTHER channels
 * in StreamHorse World to cross-pollinate traffic across the 10 Channels.
 */
function generateDynamicTrendingStories(currentWorld = null, weekBatch = getCurrentWeekBatch()) {
  let crossWorldVideos = [];
  try {
    const whereClause = currentWorld
      ? "WHERE world_name != ? AND week_batch = ? AND status IN ('starred_for_week', 'displayed')"
      : "WHERE week_batch = ? AND status IN ('starred_for_week', 'displayed')";
    const params = currentWorld ? [currentWorld, weekBatch] : [weekBatch];

    const candidates = db
      .prepare(`
        SELECT world_name, video_id, video_title, channel_name, channel_url, thumbnail_url, storyline_score, view_count, status
        FROM youtube_buckets
        ${whereClause}
        ORDER BY (CASE WHEN status = 'starred_for_week' THEN 2 ELSE 1 END) DESC, storyline_score DESC, view_count DESC
      `)
      .all(...params);

    const seenWorlds = new Set();
    for (const c of candidates) {
      if (!seenWorlds.has(c.world_name) && crossWorldVideos.length < 3) {
        seenWorlds.add(c.world_name);
        crossWorldVideos.push(c);
      }
    }
  } catch (err) {
    console.warn('[blog] Error fetching dynamic cross-channel trending stories:', err.message);
  }

  if (crossWorldVideos.length < 3) {
    const fallbackDefaults = [
      {
        world_name: 'Compete',
        video_id: 'Compete_01',
        video_title: 'Championship Rhythm: What Grand Prix Jumpers Look For in the Arena',
        channel_name: 'FEI Jumping Classics',
        channel_url: 'https://streamhorse.tv/compete',
        thumbnail_url: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=800&q=80'
      },
      {
        world_name: 'Train',
        video_id: 'Train_01',
        video_title: 'The Soft Feel: Rewiring Connection Through Micro-Groundwork',
        channel_name: 'Horsemanship Masters',
        channel_url: 'https://streamhorse.tv/train',
        thumbnail_url: 'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=800&q=80'
      },
      {
        world_name: 'Adventure',
        video_id: 'Adventure_01',
        video_title: 'Desert Shadows: Galloping the Red Sea Coastal Dunes',
        channel_name: 'Global Trail Expeditions',
        channel_url: 'https://streamhorse.tv/adventure',
        thumbnail_url: 'https://images.unsplash.com/photo-1518467166778-b88f373ffec7?auto=format&fit=crop&w=800&q=80'
      }
    ];

    for (const f of fallbackDefaults) {
      if (crossWorldVideos.length < 3 && (!currentWorld || f.world_name !== currentWorld)) {
        crossWorldVideos.push(f);
      }
    }
  }

  return crossWorldVideos;
}

/**
 * Builds the HTML for the dynamic Trending Stories retention footer.
 */
function generateDynamicTrendingStoriesHtml(currentWorld = null, weekBatch = getCurrentWeekBatch()) {
  const stories = generateDynamicTrendingStories(currentWorld, weekBatch);
  const worldColors = {
    Compete: '#4f46e5',
    Fun: '#db2777',
    Train: '#059669',
    Work: '#d97706',
    Life: '#0d9488',
    Breed: '#7c3aed',
    Adventure: '#16a34a',
    Purpose: '#dc2626',
    Heal: '#0891b2',
    Art: '#8b5cf6'
  };

  const cardsHtml = stories
    .map(s => {
      const badgeColor = worldColors[s.world_name] || '#4f46e5';
      const channelLabel = WORLD_TO_CHANNEL[s.world_name] || `${s.world_name} Channel`;
      const link = `https://www.youtube.com/watch?v=${encodeURIComponent(s.video_id)}`;
      const thumb = escapeHtml(
        s.thumbnail_url || 'https://images.unsplash.com/photo-1553284965-83fd3e82fa5a?auto=format&fit=crop&w=800&q=80'
      );
      const safeTitle = escapeHtml(s.video_title);
      const safeChannel = escapeHtml(s.channel_name || 'StreamHorse Creator');
      return `
    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.05); display: flex; flex-direction: column;">
      <a href="${link}" target="_blank" rel="noopener" style="text-decoration: none; color: inherit; display: block;">
        <div style="height: 120px; overflow: hidden; background: #0f172a; position: relative;">
          <img src="${thumb}" alt="${safeTitle}" style="width: 100%; height: 100%; object-fit: cover; display: block;" />
          <span style="position: absolute; top: 8px; left: 8px; background: ${badgeColor}; color: #ffffff; font-size: 10px; font-weight: 800; padding: 3px 8px; border-radius: 4px; text-transform: uppercase; letter-spacing: 0.05em;">${escapeHtml(
        channelLabel
      )}</span>
        </div>
        <div style="padding: 12px; flex: 1; display: flex; flex-direction: column; justify-content: space-between;">
          <h4 style="margin: 0 0 6px; font-size: 13px; font-weight: 700; line-height: 1.4; color: #1e293b;">${safeTitle}</h4>
          <p style="margin: 0 0 8px; font-size: 11px; color: #64748b;">${safeChannel}</p>
          <span style="font-size: 11px; font-weight: 600; color: #4f46e5;">Explore Story &rarr;</span>
        </div>
      </a>
    </div>`;
    })
    .join('\n');

  return `
<!-- Trending Stories on StreamHorseTV (Retention Footer) -->
<div class="streamhorse-trending-stories" style="margin-top: 48px; padding: 24px; border-top: 2px solid #e2e8f0; background-color: #f8fafc; border-radius: 12px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; flex-wrap: wrap; gap: 8px;">
    <div>
      <h3 style="margin: 0; font-size: 18px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em;">Trending Stories Across StreamHorse World</h3>
      <p style="font-size: 12px; color: #64748b; margin: 4px 0 0;">Cross-pollinated highlights from our other official channels in StreamHorse World:</p>
    </div>
    <span style="font-size: 11px; font-weight: 700; background: #e0e7ff; color: #4338ca; padding: 4px 10px; border-radius: 9999px;">Week ${weekBatch}</span>
  </div>
  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px;">
${cardsHtml}
  </div>
  <div style="text-align: center; margin-top: 22px;">
    <a href="https://streamhorse.tv" target="_blank" rel="noopener" style="display: inline-block; padding: 9px 22px; background: #4f46e5; color: #ffffff; font-size: 12px; font-weight: 700; border-radius: 6px; text-decoration: none;">Watch More Free in StreamHorse World &rarr;</a>
  </div>
</div>
`;
}

/**
 * Builds the Markdown for the dynamic Trending Stories retention footer.
 */
function generateDynamicTrendingStoriesMd(currentWorld = null, weekBatch = getCurrentWeekBatch()) {
  const stories = generateDynamicTrendingStories(currentWorld, weekBatch);
  let md = `\n\n---\n\n## Trending Stories Across StreamHorse World (Week ${weekBatch})\n\n`;
  stories.forEach(s => {
    const channelLabel = WORLD_TO_CHANNEL[s.world_name] || `${s.world_name} Channel`;
    const link = `https://www.youtube.com/watch?v=${s.video_id}`;
    md += `- **[${channelLabel}]** [${s.video_title}](${link}) by ${s.channel_name || 'StreamHorse'}\n`;
  });
  md += `\nExplore more free across [StreamHorse World](https://streamhorse.tv).\n`;
  return md;
}

function getWinningVideosForWeek(weekBatch = getCurrentWeekBatch()) {
  const winningVideos = [];
  for (const world of WORLDS) {
    let selected = db
      .prepare(`
        SELECT * FROM youtube_buckets
        WHERE world_name = ? AND week_batch = ? AND status = 'starred_for_week'
        LIMIT 1
      `)
      .get(world, weekBatch);

    if (!selected) {
      selected = db
        .prepare(`
          SELECT * FROM youtube_buckets
          WHERE world_name = ? AND week_batch = ? AND status = 'displayed'
          ORDER BY id ASC
          LIMIT 1
        `)
        .get(world, weekBatch);
    }

    if (selected) {
      winningVideos.push(selected);
    }
  }
  return winningVideos;
}

/**
 * Assembles the Overarching Weekly Refresh Blog HTML + Markdown from AI data (or grounded fallback).
 */
function assembleOverarchingBlog(selectedVideos, weekBatch, listMode, aiData, engineUsed) {
  const isRanked = listMode === 'ranked';
  const title = isRanked
    ? `StreamHorse Weekly Top Picks: 10 Must-Watch Equestrian Videos (${weekBatch})`
    : `StreamHorse Weekly Spotlight: 10 Must-Watch Equestrian Videos (${weekBatch})`;

  const leadText =
    aiData?.lead_paragraph ||
    (isRanked
      ? `Every week in <strong>StreamHorse World</strong>, we explore the expansive realm of horses across our 10 official channels: <strong>Life Channel</strong>, <strong>Compete Channel</strong>, <strong>Fun Channel</strong>, <strong>Work Channel</strong>, <strong>Adventure Channel</strong>, <strong>Train Channel</strong>, <strong>Breed Channel</strong>, <strong>Art Channel</strong>, <strong>Heal Channel</strong>, and <strong>Purpose Channel</strong>. Here are our official 10 winning selections for this week.`
      : `Welcome to <strong>StreamHorse World</strong>. This week, our editorial team is spotlighting 10 standout videos across our 10 official channels—presented in no particular order—celebrating authentic horsemanship, remarkable athletes, and dedicated creators.`);

  let htmlBody = `
<div class="streamhorse-blog-post">
  <h1>${title}</h1>
  <p class="streamhorse-meta">Curated by the StreamHorseTV Editorial Team | Published for Week ${weekBatch} | Mode: ${
    isRanked ? 'Top 10 Countdown' : 'Curated Spotlight'
  }</p>
  <p class="streamhorse-lead" style="font-size: 16px; line-height: 1.6; color: #334155; margin-bottom: 24px; border-left: 3px solid #4f46e5; padding-left: 14px;">${leadText}</p>
`;

  let mdBody = `# ${title}\n\n*Curated by the StreamHorseTV Editorial Team | Published for Week ${weekBatch} | Mode: ${
    isRanked ? 'Top 10 Countdown' : 'Curated Spotlight'
  }*\n\n${leadText}\n\n---\n\n`;

  selectedVideos.forEach((v, idx) => {
    const channelName = WORLD_TO_CHANNEL[v.world_name] || `${v.world_name} Channel`;
    const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(v.video_id)}`;
    const videoWatchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(v.video_id)}`;
    const channelUrl = v.channel_url || `https://www.youtube.com/@${v.channel_id || ''}`;
    const safeTitle = escapeHtml(v.video_title);
    const safeChannel = escapeHtml(v.channel_name);
    const safeChannelUrl = escapeHtml(channelUrl);
    const cleanOverview = sanitizeVideoForPrompt(v).video_description;
    const realDesc = cleanOverview
      ? `<p style="color: #475569; font-size: 13px; margin: 10px 0;"><strong>Overview:</strong> ${escapeHtml(
          cleanOverview
        )}</p>`
      : '';
    const observation =
      (aiData?.observations && aiData.observations[idx]) ||
      v.llm_observation ||
      buildGroundedFallbackObservation(v);

    const itemHeader = isRanked
      ? `${idx + 1}. ${channelName} — "${v.video_title}"`
      : `Spotlight: ${channelName} — "${v.video_title}"`;

    htmlBody += `
  <section class="streamhorse-video-entry" style="margin-bottom: 40px;">
    <h2>${escapeHtml(itemHeader)}</h2>
    <p><strong>Channel:</strong> <a href="${safeChannelUrl}" target="_blank" rel="noopener">${safeChannel}</a> | <strong>Source:</strong> ${
      v.source_type === 'trusted' ? 'StreamHorse Trusted Network' : 'Global Discovery'
    }</p>
    <div class="video-container" style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; max-width: 100%; margin: 16px 0; border-radius: 8px;">
      <iframe src="${embedUrl}" title="${safeTitle}" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border:0;" allowfullscreen></iframe>
    </div>
    ${realDesc}
    <blockquote style="border-left: 4px solid #4f46e5; padding-left: 16px; margin: 12px 0; font-style: italic; color: #334155;">
      <strong>The StreamHorse Observation:</strong> "${escapeHtml(observation)}"
    </blockquote>
    <p><a href="${videoWatchUrl}" target="_blank" rel="noopener" style="color: #4f46e5; font-weight: bold;">&rarr; Watch "${safeTitle}" on YouTube</a></p>
  </section>
`;

    mdBody += `### ${itemHeader}\n\n`;
    mdBody += `- **Channel:** [${v.channel_name}](${channelUrl})\n`;
    mdBody += `- **Source:** ${v.source_type === 'trusted' ? 'StreamHorse Trusted Network' : 'Global Discovery'}\n`;
    if (cleanOverview) {
      mdBody += `- **Overview:** ${cleanOverview}\n`;
    }
    mdBody += `\n> **The StreamHorse Observation:** "${observation}"\n\n`;
    mdBody += `[Watch Video on YouTube](${videoWatchUrl})\n\n---\n\n`;
  });

  htmlBody += generateDynamicTrendingStoriesHtml(null, weekBatch) + '\n</div>';
  mdBody += generateDynamicTrendingStoriesMd(null, weekBatch);

  return {
    week_batch: weekBatch,
    blog_type: 'top_10_refresh',
    world_name: null,
    title,
    html_content: htmlBody,
    markdown_content: mdBody,
    html: htmlBody,
    markdown: mdBody,
    list_mode: listMode,
    engine_used: engineUsed
  };
}

/**
 * Assembles a single World-Specific Channel Blog HTML + Markdown from AI data (or grounded fallback).
 */
function assembleWorldBlog(worldName, rollingVideos, weekBatch, listMode, aiData, engineUsed) {
  const isRanked = listMode === 'ranked';
  const channelName = WORLD_TO_CHANNEL[worldName] || `${worldName} Channel`;

  const title = isRanked
    ? `The ${channelName}: Top 10 Curated Videos for Equine Lovers (${weekBatch})`
    : `The ${channelName}: 10 Curated Spotlights for Equine Lovers (${weekBatch})`;

  const leadText =
    aiData?.lead_paragraph ||
    `Welcome to the <strong>${channelName}</strong> inside <strong>StreamHorse World</strong>. This curated ${
      isRanked ? 'collection' : 'spotlight (in no particular order)'
    } highlights 10 essential videos from our rolling library, celebrating the authentic stories, skilled practitioners, and dedicated creators within this realm of horsemanship.`;

  let htmlBody = `
<div class="streamhorse-blog-post">
  <h1>${title}</h1>
  <p class="streamhorse-meta">StreamHorse World Channel Spotlight: <strong>${channelName}</strong> | Batch ${weekBatch}</p>
  <p class="streamhorse-lead" style="font-size: 16px; line-height: 1.6; color: #334155; margin-bottom: 24px; border-left: 3px solid #4f46e5; padding-left: 14px;">${leadText}</p>
`;

  let mdBody = `# ${title}\n\n*StreamHorse World Channel Spotlight: **${channelName}** | Batch ${weekBatch}*\n\n${leadText}\n\n---\n\n`;

  (rollingVideos || []).forEach((v, idx) => {
    const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(v.video_id)}`;
    const videoWatchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(v.video_id)}`;
    const channelUrl = v.channel_url || `https://www.youtube.com/@${v.channel_id || ''}`;
    const safeTitle = escapeHtml(v.video_title);
    const safeChannel = escapeHtml(v.channel_name);
    const safeChannelUrl = escapeHtml(channelUrl);
    const cleanOverview = sanitizeVideoForPrompt(v).video_description;
    const realDesc = cleanOverview
      ? `<p style="color: #475569; font-size: 13px; margin: 8px 0;"><strong>Overview:</strong> ${escapeHtml(
          cleanOverview
        )}</p>`
      : '';
    const insight =
      (aiData?.insights && aiData.insights[idx]) ||
      v.llm_observation ||
      buildGroundedFallbackObservation(v);

    const entryHeader = isRanked
      ? `<h3>${idx + 1}. "${safeTitle}" by ${safeChannel}</h3>`
      : `<h3>Spotlight: "${safeTitle}" by ${safeChannel}</h3>`;

    htmlBody += `
  <section class="streamhorse-video-entry" style="margin-bottom: 32px;">
    ${entryHeader}
    <div class="video-container" style="position: relative; padding-bottom: 56.25%; height: 0; overflow: hidden; max-width: 100%; margin: 14px 0; border-radius: 8px;">
      <iframe src="${embedUrl}" title="${safeTitle}" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border:0;" allowfullscreen></iframe>
    </div>
    ${realDesc}
    <p><strong>StreamHorse Insight:</strong> ${escapeHtml(insight)}</p>
    <p><a href="${videoWatchUrl}" target="_blank" rel="noopener" style="color: #4f46e5; font-weight: 600;">Watch "${safeTitle}" on YouTube &rarr;</a> | <a href="${safeChannelUrl}" target="_blank" rel="noopener" style="color: #4f46e5;">Visit ${safeChannel} &rarr;</a></p>
  </section>
`;

    mdBody += isRanked
      ? `### ${idx + 1}. "${v.video_title}" by ${v.channel_name}\n\n`
      : `### Spotlight: "${v.video_title}" by ${v.channel_name}\n\n`;
    if (cleanOverview) {
      mdBody += `**Overview:** ${cleanOverview}\n\n`;
    }
    mdBody += `**StreamHorse Insight:** ${insight}\n\n`;
    mdBody += `[Watch on YouTube](${videoWatchUrl}) | [Visit Channel](${channelUrl})\n\n---\n\n`;
  });

  htmlBody += generateDynamicTrendingStoriesHtml(worldName, weekBatch) + '\n</div>';
  mdBody += generateDynamicTrendingStoriesMd(worldName, weekBatch);

  return {
    week_batch: weekBatch,
    blog_type: 'world_specific',
    world_name: worldName,
    title,
    html_content: htmlBody,
    markdown_content: mdBody,
    html: htmlBody,
    markdown: mdBody,
    list_mode: listMode,
    engine_used: engineUsed
  };
}

/**
 * 1. Generates the Overarching Weekly Refresh Blog
 */
async function generateOverarchingRefreshBlog(selectedVideos, weekBatch = getCurrentWeekBatch(), options = {}) {
  const listMode = options.listMode === 'unranked' ? 'unranked' : 'ranked';
  const useGemini = options.useGemini !== false;

  if (typeof selectedVideos === 'string' || !Array.isArray(selectedVideos)) {
    const wb = typeof selectedVideos === 'string' ? selectedVideos : weekBatch;
    weekBatch = wb;
    selectedVideos = getWinningVideosForWeek(weekBatch);
  }

  let aiData = null;
  let engineUsed = 'template_fallback';
  if (useGemini) {
    try {
      const res = await generateOverarchingBlogWithGemini(selectedVideos, weekBatch, { listMode });
      aiData = res.parsed;
      engineUsed = res.engineUsed;
    } catch (err) {
      console.warn('[blog] Overarching blog Gemini enhancement fallback:', err.message);
    }
  }

  return assembleOverarchingBlog(selectedVideos, weekBatch, listMode, aiData, engineUsed);
}

/**
 * 2. Generates World-Specific Blogs (1 for each of the 10 Channels)
 */
async function generateWorldSpecificBlog(worldName, rollingVideos, weekBatch = getCurrentWeekBatch(), options = {}) {
  const listMode = options.listMode === 'unranked' ? 'unranked' : 'ranked';
  const useGemini = options.useGemini !== false;

  if (typeof rollingVideos === 'string' || !Array.isArray(rollingVideos)) {
    const wb = typeof rollingVideos === 'string' ? rollingVideos : weekBatch;
    weekBatch = wb;
    rollingVideos = db
      .prepare(`
        SELECT * FROM youtube_buckets
        WHERE world_name = ? AND (status IN ('displayed', 'starred_for_week', 'archived_in_world'))
        ORDER BY id DESC LIMIT 10
      `)
      .all(worldName);
    if (!rollingVideos || rollingVideos.length === 0) {
      rollingVideos = getWinningVideosForWeek(weekBatch).filter(v => v.world_name === worldName);
    }
  }

  let aiData = null;
  let engineUsed = 'template_fallback';
  if (useGemini) {
    try {
      const res = await generateWorldBlogWithGemini(worldName, rollingVideos, weekBatch, { listMode });
      aiData = res.parsed;
      engineUsed = res.engineUsed;
    } catch (err) {
      console.warn(`[blog] World blog Gemini enhancement fallback for ${worldName}:`, err.message);
    }
  }

  return assembleWorldBlog(worldName, rollingVideos, weekBatch, listMode, aiData, engineUsed);
}

/**
 * 3. Generates the 5-Minute AI Countdown/Spotlight Show Script
 */
async function generateAICountdownShowScript(selectedVideos, weekBatch = getCurrentWeekBatch(), options = {}) {
  if (typeof selectedVideos === 'string' || !Array.isArray(selectedVideos)) {
    const wb = typeof selectedVideos === 'string' ? selectedVideos : weekBatch;
    weekBatch = wb;
    selectedVideos = getWinningVideosForWeek(weekBatch);
  }
  return await generateAIScriptWithGemini(selectedVideos, weekBatch, options);
}

/**
 * 4. Master Push-Button: Generate All 11 Articles & AI Script in 4 Fast Batched Calls
 * Target runtime: 15-25 seconds (instead of 12 slow sequential calls).
 */
async function generateAll11BlogsAndScript(weekBatch = getCurrentWeekBatch(), options = {}) {
  const startTime = Date.now();
  const listMode = options.listMode || options.list_mode || 'ranked';
  const useGemini = options.useGemini !== false;
  console.log(
    `[blog] Generating 11 Blogs + AI Show Script in 4 batched calls for Week ${weekBatch} (mode: ${listMode}, gemini: ${useGemini})...`
  );

  // Gather the 10 selected winning videos (1 per World/Channel in canonical order)
  const winningVideos = [];
  const worldBuckets = {};

  for (const world of WORLDS) {
    let selected = db
      .prepare(`
        SELECT * FROM youtube_buckets
        WHERE world_name = ? AND week_batch = ? AND status = 'starred_for_week'
        LIMIT 1
      `)
      .get(world, weekBatch);

    if (!selected) {
      selected = db
        .prepare(`
          SELECT * FROM youtube_buckets
          WHERE world_name = ? AND week_batch = ? AND status = 'displayed'
          ORDER BY id ASC
          LIMIT 1
        `)
        .get(world, weekBatch);
    }

    if (selected) {
      winningVideos.push(selected);
    }

    const rollingList = db
      .prepare(`
        SELECT * FROM youtube_buckets
        WHERE world_name = ? AND (status IN ('displayed', 'starred_for_week', 'archived_in_world'))
        ORDER BY id DESC
        LIMIT 10
      `)
      .all(world);

    worldBuckets[world] = rollingList.length > 0 ? rollingList : selected ? [selected] : [];
  }

  // Hydrate real YouTube metadata for winning videos if still carrying synthetic boilerplate or 50K placeholder
  try {
    await hydrateRealVideoMetadata(winningVideos, 5);
  } catch (hydErr) {
    console.warn('[blog] Winning video metadata hydration notice:', hydErr.message);
  }

  let fallbackTriggered = false;
  let fallbackReason = null;
  const usedModels = [];

  // CALL 1: Grounded 1-2 sentence summaries for the 10 starred/winning videos
  const call1 = await generateStudioSummariesBatch(winningVideos, { useGemini });
  if (call1.modelUsed && call1.modelUsed !== 'template_fallback') usedModels.push(call1.modelUsed);
  if (call1.fallbackTriggered) {
    fallbackTriggered = true;
    fallbackReason = call1.fallbackReason || 'Template fallback used';
  }
  const summariesByVideoId = call1.summaries || {};

  // Persist grounded summaries back to youtube_buckets so cards match
  try {
    const updateObsStmt = db.prepare('UPDATE youtube_buckets SET llm_observation = ? WHERE video_id = ?');
    for (const v of winningVideos) {
      if (summariesByVideoId[v.video_id]) {
        v.llm_observation = summariesByVideoId[v.video_id];
        updateObsStmt.run(summariesByVideoId[v.video_id], v.video_id);
      }
    }
  } catch {}

  if (useGemini) await sleep(PACING_DELAY_MS);

  // CALL 2: Combined Overarching Refresh Blog + 5-Minute Spoken Script
  const call2 = await generateRoundupAndScriptBatch(winningVideos, weekBatch, {
    listMode,
    useGemini,
    summariesByVideoId
  });
  if (call2.modelUsed && call2.modelUsed !== 'template_fallback') usedModels.push(call2.modelUsed);
  if (call2.fallbackTriggered) {
    fallbackTriggered = true;
    fallbackReason = fallbackReason || call2.fallbackReason || 'Template fallback used';
  }

  if (useGemini) await sleep(PACING_DELAY_MS);

  // CALL 3: First 5 World Channel Blogs (Life, Compete, Fun, Work, Adventure)
  const firstFiveWorlds = WORLDS.slice(0, 5);
  const call3 = await generateWorldBlogsBatch(firstFiveWorlds, worldBuckets, weekBatch, {
    listMode,
    useGemini
  });
  if (call3.modelUsed && call3.modelUsed !== 'template_fallback') usedModels.push(call3.modelUsed);
  if (call3.fallbackTriggered) {
    fallbackTriggered = true;
    fallbackReason = fallbackReason || call3.fallbackReason || 'Template fallback used';
  }

  if (useGemini) await sleep(PACING_DELAY_MS);

  // CALL 4: Last 5 World Channel Blogs (Train, Breed, Art, Heal, Purpose)
  const lastFiveWorlds = WORLDS.slice(5, 10);
  const call4 = await generateWorldBlogsBatch(lastFiveWorlds, worldBuckets, weekBatch, {
    listMode,
    useGemini
  });
  if (call4.modelUsed && call4.modelUsed !== 'template_fallback') usedModels.push(call4.modelUsed);
  if (call4.fallbackTriggered) {
    fallbackTriggered = true;
    fallbackReason = fallbackReason || call4.fallbackReason || 'Template fallback used';
  }

  const generatedList = [];
  const primaryEngine = usedModels[usedModels.length - 1] || 'template_fallback';

  // Assemble 1: Overarching Refresh Blog
  const overarching = assembleOverarchingBlog(
    winningVideos,
    weekBatch,
    listMode,
    call2.overarchingData,
    call2.modelUsed || primaryEngine
  );
  generatedList.push(overarching);

  // Assemble 2-11: 10 World-Specific Blogs in canonical order
  const combinedWorldAi = {
    ...(call3.blogsByWorld || {}),
    ...(call4.blogsByWorld || {})
  };
  for (const world of WORLDS) {
    const aiWorldData = combinedWorldAi[world] || combinedWorldAi[`${world} Channel`] || null;
    const engineForWorld = firstFiveWorlds.includes(world)
      ? call3.modelUsed || primaryEngine
      : call4.modelUsed || primaryEngine;
    const worldBlog = assembleWorldBlog(
      world,
      worldBuckets[world] || [],
      weekBatch,
      listMode,
      aiWorldData,
      aiWorldData ? engineForWorld : 'template_fallback'
    );
    generatedList.push(worldBlog);
  }

  // Assemble 12: 5-Minute AI Countdown/Spotlight Show Script
  const cleanWinning = winningVideos.map(sanitizeVideoForPrompt);
  const showScript = formatScriptFromParsed(
    call2.scriptData,
    cleanWinning,
    weekBatch,
    listMode,
    call2.modelUsed || primaryEngine
  );
  generatedList.push(showScript);

  // Persist into generated_blogs table
  const deleteExistingBlog = db.prepare(`
    DELETE FROM generated_blogs
    WHERE week_batch = ? AND blog_type = ? AND COALESCE(world_name, '') = COALESCE(?, '')
  `);
  const insertBlog = db.prepare(`
    INSERT INTO generated_blogs (
      week_batch, blog_type, world_name, title, html_content, markdown_content, list_mode, engine_used, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  db.exec('BEGIN TRANSACTION;');
  try {
    for (const item of generatedList) {
      deleteExistingBlog.run(item.week_batch, item.blog_type, item.world_name || '');
      insertBlog.run(
        item.week_batch,
        item.blog_type,
        item.world_name,
        item.title,
        item.html_content,
        item.markdown_content,
        item.list_mode || listMode,
        item.engine_used || primaryEngine
      );
    }
    db.exec('COMMIT;');
  } catch (dbErr) {
    db.exec('ROLLBACK;');
    throw dbErr;
  }

  // Archive previous starred videos
  try {
    db.prepare(`
      UPDATE youtube_buckets
      SET status = 'archived_in_world'
      WHERE status = 'starred_for_week' AND week_batch != ?
    `).run(weekBatch);
  } catch (archErr) {
    console.warn('[blog] Archive warning:', archErr.message);
  }

  const durationMs = Date.now() - startTime;
  const allFallback = usedModels.length === 0;
  const anyFallback = Boolean(fallbackTriggered) || allFallback;
  console.log(
    `[blog] Generated ${generatedList.length} blogs/scripts in ${(durationMs / 1000).toFixed(2)}s (model: ${primaryEngine}, fallback: ${anyFallback}).`
  );

  return {
    status: 'success',
    success: true,
    weekBatch,
    listMode,
    totalGenerated: generatedList.length,
    total_generated: generatedList.length,
    modelUsed: primaryEngine,
    durationMs,
    fallbackTriggered: anyFallback,
    fallbackReason: anyFallback ? fallbackReason : call2.failoverReason || call1.failoverReason || null,
    blogs: generatedList
  };
}

module.exports = {
  AI_WORLD_VISUAL_PROMPTS,
  WORLD_TO_CHANNEL,
  getWinningVideosForWeek,
  generateDynamicTrendingStories,
  generateDynamicTrendingStoriesHtml,
  generateDynamicTrendingStoriesMd,
  assembleOverarchingBlog,
  assembleWorldBlog,
  generateOverarchingRefreshBlog,
  generateWorldSpecificBlog,
  generateAICountdownShowScript,
  generateAll11BlogsAndScript
};
