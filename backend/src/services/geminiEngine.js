const path = require('path');
const dotenvPath = path.resolve(__dirname, '../../.env');
require('dotenv').config({ path: dotenvPath });

let GoogleGenAI = null;
try {
  const genaiPkg = require('@google/genai');
  GoogleGenAI = genaiPkg.GoogleGenAI;
} catch (err) {
  console.warn('[geminiEngine] @google/genai module not loaded:', err.message);
}

const PRIMARY_MODEL = process.env.GEMINI_PRIMARY_MODEL || 'gemini-3.8-flash';
const FAST_MODEL = process.env.GEMINI_FAST_MODEL || 'gemini-3.5-flash-lite';
const PACING_DELAY_MS = 1200;
const REQUEST_TIMEOUT_MS = 12000;
const PRIMARY_TIMEOUT_MS = 12000;
const FAST_TIMEOUT_MS = 25000;
const MODEL_COOLDOWN_MS = 10 * 60 * 1000; // 10-minute circuit breaker cooldown

const HUMAN_REVIEW_REMINDER =
  'AI Review Reminder: AI can make mistakes and only sees video titles and descriptions. Only details evident in those fields are stated—please have a human review the actual video before recording or publishing.';

// Per-model circuit breaker cooldown timestamps (epoch ms)
const modelCooldownUntil = new Map();

function isModelInCooldown(modelName) {
  const until = modelCooldownUntil.get(modelName);
  if (!until) return false;
  if (Date.now() < until) return true;
  modelCooldownUntil.delete(modelName);
  return false;
}

function setModelCooldown(modelName, reason = 'unavailable', durationMs = MODEL_COOLDOWN_MS) {
  modelCooldownUntil.set(modelName, Date.now() + durationMs);
  const mins = Math.round(durationMs / 60000);
  const fallbackTarget = modelName === PRIMARY_MODEL ? FAST_MODEL : PRIMARY_MODEL;
  console.warn(
    `[geminiEngine] ${reason} on ${modelName} — routing remaining batch directly to ${fallbackTarget} for ${mins}m`
  );
}

function getCooldownStatus() {
  const out = {};
  for (const [m, until] of modelCooldownUntil.entries()) {
    if (Date.now() < until) {
      out[m] = { untilIso: new Date(until).toISOString(), remainingMs: until - Date.now() };
    }
  }
  return out;
}

function clearModelCooldowns() {
  modelCooldownUntil.clear();
}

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
 * Thomas Pierce's Official StreamHorse World & Channel Nomenclature
 */
const WORLD_TO_CHANNEL = {
  Life: 'Life Channel',
  Compete: 'Compete Channel',
  Fun: 'Fun Channel',
  Work: 'Work Channel',
  Adventure: 'Adventure Channel',
  Train: 'Train Channel',
  Breed: 'Breed Channel',
  Art: 'Art Channel',
  Heal: 'Heal Channel',
  Purpose: 'Purpose Channel'
};

const AI_WORLD_VISUAL_PROMPTS = {
  Compete: 'Grand championship stadium at golden hour with national flags flying as horses clear massive oxers in StreamHorse World',
  Fun: 'Vibrant sunlit pasture and playful obstacle course where horses and riders share joyful bond',
  Train: 'Misty round pen at dawn bathed in amber light as horse and trainer achieve perfect soft feel',
  Work: 'Rugged high-country mountain ranch trail where working cow horses navigate steep terrain',
  Life: 'Warm, rustic barn-and-pasture homestead welcoming horses for daily morning turn-out',
  Breed: 'Majestic foaling nursery estate with mares and newborn foals running across lush green paddocks',
  Adventure: 'Endless backcountry wilderness trail opening onto a panoramic canyon at sunrise',
  Purpose: 'Rescued mustangs and sanctuary horses thriving in an open, protected valley',
  Heal: 'Serene, lantern-lit equine therapy meadow with a tranquil restored natural spring',
  Art: 'Cinematic equestrian studio where galloping horses and classical dressage movements blend into living art'
};

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Strip private contact PII (emails/phone numbers) before passing metadata to any AI prompt.
 */
function stripContactPII(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi, '[contact protected]')
    .replace(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g, '[phone protected]');
}

const GENERIC_FILLER_REGEX =
  /a compelling look into authentic|horsemanship skills, and horse-human connection|showcases authentic .+ action and dedication|an extraordinary achievement in storytelling|authentic equestrian storytelling highlighting|showcasing authentic .+ equestrian skills|showcasing authentic .+ equestrian content/i;

function isGenericFillerText(text) {
  return Boolean(text && GENERIC_FILLER_REGEX.test(String(text)));
}

/**
 * Cleans promo/spam noise ("Amazon storefront:", "VLOG CHANNEL:", URLs, boilerplate)
 * from raw YouTube snippets/descriptions before AI prompting or fallback display.
 */
function stripPromoAndBoilerplate(text) {
  if (!text || typeof text !== 'string') return '';
  if (isGenericFillerText(text)) return '';
  return stripContactPII(text)
    .replace(/(?:amazon storefront|shop my amazon|merch store|vlog channel|business inquiries|follow me on|follow us on|subscribe here|check out my)\s*:?[^\n|]*/gi, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/#\w+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Sanitizes a video entity record so no private contact info reaches Gemini
 * and stale generic boilerplate observations are replaced with grounded text.
 */
function sanitizeVideoForPrompt(video) {
  if (!video) return {};
  const worldName = video.world_name || 'Life';
  const cleanedDesc = stripPromoAndBoilerplate(video.video_description || '');
  const rawObs = isGenericFillerText(video.llm_observation)
    ? ''
    : stripPromoAndBoilerplate(video.llm_observation || '');
  return {
    world_name: worldName,
    channel_name: stripContactPII(video.channel_name || 'StreamHorse Creator'),
    channel_url: video.channel_url || '',
    video_id: video.video_id,
    video_title: stripContactPII(video.video_title || 'Equine Feature'),
    video_description: cleanedDesc,
    llm_observation: rawObs,
    streamhorse_channel: WORLD_TO_CHANNEL[worldName] || `${worldName} Channel`
  };
}

let aiClient = null;
function getAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !GoogleGenAI) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

/**
 * Builds an accurate, grounded fallback observation strictly from facts stated
 * in a video's title and description without generic promises or invented claims.
 */
function buildGroundedFallbackObservation(video = {}) {
  const title = stripContactPII(video.video_title || video.title || '').replace(/\s+/g, ' ').trim();
  const channel = stripContactPII(video.channel_name || video.channelName || '').trim();
  const cleanDesc = stripPromoAndBoilerplate(video.video_description || video.description || '');

  const sentences = cleanDesc
    ? cleanDesc
        .split(/(?<=[.!?])\s+/)
        .map(s => s.trim())
        .filter(
          s =>
            s.length > 18 &&
            !isGenericFillerText(s) &&
            !/\b(subscribe|patreon|instagram|tiktok|merch|shop|follow us|link in bio|sponsored|amazon storefront|vlog channel)\b/i.test(
              s
            )
        )
    : [];

  if (sentences.length > 0) {
    let summary = sentences.slice(0, 2).join(' ');
    if (summary.length > 190) summary = summary.slice(0, 187).trim() + '...';
    return summary;
  }

  const cleanTitle = title.replace(/[|•\[\]()]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleanTitle) {
    return `${channel ? `${channel} shares ` : ''}"${cleanTitle}" — watch the clip for full details.`;
  }
  return 'Creator video selected for review — watch the clip to confirm details.';
}

/**
 * Executes a single Gemini request with an AbortController timeout (12s primary, 25s fast model).
 */
async function executeModelCallWithTimeout(ai, modelName, prompt, baseConfig) {
  const timeoutMs = modelName === FAST_MODEL ? FAST_TIMEOUT_MS : PRIMARY_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const attemptConfig = {
    ...baseConfig,
    abortSignal: controller.signal
  };

  // Disable thinking-token overhead on non-lite models where supported
  if (!modelName.includes('lite')) {
    attemptConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  try {
    const requestPromise = ai.models.generateContent({
      model: modelName,
      contents: prompt,
      config: attemptConfig
    });

    const timeoutPromise = new Promise((_, reject) => {
      controller.signal.addEventListener('abort', () => {
        const err = new Error(`Request timed out after ${timeoutMs}ms on ${modelName}`);
        err.isTimeout = true;
        reject(err);
      });
    });

    return await Promise.race([requestPromise, timeoutPromise]);
  } catch (err) {
    // If a model rejects thinkingConfig with 400 INVALID_ARGUMENT, retry immediately once without thinkingConfig
    if (attemptConfig.thinkingConfig && /400|INVALID_ARGUMENT/i.test(err.message || '')) {
      const retryConfig = { ...baseConfig, abortSignal: controller.signal };
      return await ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: retryConfig
      });
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Robust execution with 503/429 10-minute circuit breaker, 12s timeout,
 * and automatic immediate routing to FAST_MODEL (gemini-3.5-flash-lite).
 */
async function callGemini({
  prompt,
  systemInstruction,
  model = PRIMARY_MODEL,
  temperature = 0.65,
  responseMimeType
}) {
  const ai = getAIClient();
  if (!ai) {
    throw new Error('Gemini API client not initialized. GEMINI_API_KEY may be missing.');
  }

  const alternateModel = model === PRIMARY_MODEL ? FAST_MODEL : PRIMARY_MODEL;
  const candidateOrder =
    alternateModel && alternateModel !== model ? [model, alternateModel] : [model];

  // Skip models currently in circuit breaker cooldown (unless all are cooled down)
  let modelsToTry = candidateOrder.filter(m => !isModelInCooldown(m));
  let failoverNote = null;
  if (modelsToTry.length === 0) {
    modelsToTry = [FAST_MODEL];
  } else if (modelsToTry.length < candidateOrder.length) {
    const skipped = candidateOrder.filter(m => isModelInCooldown(m));
    failoverNote = `${skipped.join(', ')} in cooldown`;
  }

  let lastError = null;
  for (const m of modelsToTry) {
    const maxAttempts = m === FAST_MODEL ? 2 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const config = { temperature };
        if (systemInstruction) {
          config.systemInstruction = systemInstruction;
        }
        if (responseMimeType) {
          config.responseMimeType = responseMimeType;
        }

        const response = await executeModelCallWithTimeout(ai, m, prompt, config);
        if (response && response.text) {
          return {
            text: response.text,
            modelUsed: m,
            failoverUsed: m !== model,
            failoverReason: failoverNote
          };
        }
      } catch (err) {
        lastError = err;
        const msg = err?.message || String(err);
        const is503 = /503|UNAVAILABLE|high demand/i.test(msg);
        const is429 = /429|RESOURCE_EXHAUSTED/i.test(msg);
        const isTimeout = Boolean(err?.isTimeout || /aborted|timeout/i.test(msg));
        const isNotFound = /404|NOT_FOUND/i.test(msg);

        if (is503 || is429 || isTimeout) {
          const tag = is503 ? '503' : is429 ? '429' : 'timeout';
          if (m === FAST_MODEL && attempt < maxAttempts) {
            await sleep(1200);
            continue;
          }
          // Never cool down FAST_MODEL so large fallback calls don't bounce back to a broken primary model
          if (m !== FAST_MODEL) {
            setModelCooldown(m, tag, MODEL_COOLDOWN_MS);
          }
          failoverNote = `${tag} on ${m}`;
          break;
        }

        console.warn(`[geminiEngine] Call to ${m} returned error: ${msg}`);
        if (!isNotFound) {
          break;
        }
        break;
      }
    }
  }

  throw lastError || new Error('Gemini generation failed across candidate models');
}

function parseCleanJson(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Generates video-specific grounded phrases & 1-2 sentence observations for YouTube curation
 * using FAST_MODEL with circuit breaker fallback, strictly limited to title + description.
 */
async function enrichCurationObservationsWithGemini(videos = [], options = {}) {
  if (!Array.isArray(videos) || videos.length === 0) return {};
  const cleanVideos = videos.map(sanitizeVideoForPrompt);

  if (options.useGemini === false || !getAIClient()) {
    const out = {};
    for (const v of cleanVideos) {
      out[v.video_id] = {
        observation: buildGroundedFallbackObservation(v),
        specific_phrases: [v.video_title].filter(Boolean),
        engine_used: 'grounded_fallback'
      };
    }
    return out;
  }

  const systemInstruction = `You are an editorial curation assistant for StreamHorse World.
Write a crisp 1-2 sentence grounded summary for each YouTube video using ONLY facts clearly stated in its Video Title and Description.

STRICT GROUNDING RULES:
1. NEVER copy spam/promo snippets like "Amazon storefront:", "VLOG CHANNEL:", "Subscribe", or affiliate links.
2. NEVER write generic filler like "presents a compelling look into authentic equine life".
3. Cite concrete details from the title/description (event, horse/rider name, training focus, location) if present.
4. If the description is empty or promo-only, summarize cleanly from the title without inventing unseen details.`;

  const videoPayload = cleanVideos
    .map(
      (v, i) =>
        `[${i + 1}] id=${v.video_id} | creator="${v.channel_name}" | channel=${v.streamhorse_channel} | title="${v.video_title}" | description="${(
          v.video_description || ''
        ).slice(0, 420)}"`
    )
    .join('\n');

  const prompt = `Return a JSON array with 1-2 sentence grounded summaries for these ${cleanVideos.length} videos:
[
  {
    "video_id": "...",
    "specific_phrases": ["key phrase 1", "key phrase 2"],
    "observation": "1-2 accurate sentences using only facts evident in the title and description."
  }
]

Videos:
${videoPayload}`;

  try {
    const result = await callGemini({
      prompt,
      systemInstruction,
      model: FAST_MODEL,
      temperature: 0.3,
      responseMimeType: 'application/json'
    });
    const parsed = parseCleanJson(result.text);
    const out = {};
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (!item?.video_id || !item?.observation) continue;
        const obsClean = stripPromoAndBoilerplate(item.observation);
        if (!obsClean) continue;
        const phrases = Array.isArray(item.specific_phrases)
          ? item.specific_phrases.filter(Boolean).slice(0, 3)
          : [];
        out[item.video_id] = {
          observation: obsClean,
          specific_phrases: phrases,
          engine_used: result.modelUsed
        };
      }
    }
    for (const v of cleanVideos) {
      if (!out[v.video_id]) {
        out[v.video_id] = {
          observation: buildGroundedFallbackObservation(v),
          specific_phrases: [v.video_title].filter(Boolean),
          engine_used: 'grounded_fallback'
        };
      }
    }
    return out;
  } catch (err) {
    console.warn(`[geminiEngine] Curation observation AI fallback: ${err.message}`);
    const out = {};
    for (const v of cleanVideos) {
      out[v.video_id] = {
        observation: buildGroundedFallbackObservation(v),
        specific_phrases: [v.video_title].filter(Boolean),
        engine_used: 'grounded_fallback'
      };
    }
    return out;
  }
}

/**
 * TRACK A CALL 1: Grounded summaries for the 10 starred/winning videos.
 */
async function generateStudioSummariesBatch(winningVideos = [], options = {}) {
  if (!Array.isArray(winningVideos) || winningVideos.length === 0) {
    return { summaries: {}, modelUsed: 'grounded_fallback', fallbackTriggered: true };
  }
  const cleanVideos = winningVideos.map(sanitizeVideoForPrompt);

  if (options.useGemini === false || !getAIClient()) {
    const summaries = {};
    for (const v of cleanVideos) {
      summaries[v.video_id] = buildGroundedFallbackObservation(v);
    }
    return { summaries, modelUsed: 'template_fallback', fallbackTriggered: true };
  }

  const systemInstruction = `You are an editorial writer for StreamHorse World (StreamHorse.tv), founded by Thomas Pierce.
Generate crisp 1-2 sentence grounded summaries for 10 equestrian YouTube videos.
RULES:
1. Base every summary strictly on the provided Video Title and Description.
2. NEVER echo affiliate/promo text ("Amazon storefront:", "VLOG CHANNEL:", links, merch plugs) or generic boilerplate ("compelling look into authentic...").
3. Match StreamHorse's energetic, horse-first editorial voice without inventing unseen facts.`;

  const prompt = `Summarize each of these ${cleanVideos.length} videos in 1-2 concrete sentences. Return pure JSON object { "summaries": [ { "video_id": "...", "summary": "..." } ] }:

${cleanVideos
  .map(
    (v, i) =>
      `${i + 1}. video_id="${v.video_id}" | ${v.streamhorse_channel} | creator="${v.channel_name}" | title="${v.video_title}" | desc="${(
        v.video_description || ''
      ).slice(0, 420)}"`
  )
  .join('\n')}`;

  try {
    const res = await callGemini({
      prompt,
      systemInstruction,
      model: PRIMARY_MODEL,
      temperature: 0.35,
      responseMimeType: 'application/json'
    });
    const parsed = parseCleanJson(res.text);
    const items = Array.isArray(parsed) ? parsed : parsed?.summaries || [];
    const summaries = {};
    for (const item of items) {
      if (item?.video_id && item?.summary) {
        const cleaned = stripPromoAndBoilerplate(item.summary);
        if (cleaned) summaries[item.video_id] = cleaned;
      }
    }
    for (const v of cleanVideos) {
      if (!summaries[v.video_id]) {
        summaries[v.video_id] = buildGroundedFallbackObservation(v);
      }
    }
    return {
      summaries,
      modelUsed: res.modelUsed,
      fallbackTriggered: false,
      failoverUsed: res.failoverUsed,
      failoverReason: res.failoverReason
    };
  } catch (err) {
    console.warn(`[geminiEngine] Call 1 summaries fallback: ${err.message}`);
    const summaries = {};
    for (const v of cleanVideos) {
      summaries[v.video_id] = buildGroundedFallbackObservation(v);
    }
    return {
      summaries,
      modelUsed: 'template_fallback',
      fallbackTriggered: true,
      fallbackReason: err.message
    };
  }
}

/**
 * TRACK A CALL 2: Combined Overarching Refresh Blog + 5-Minute Spoken Script
 */
async function generateRoundupAndScriptBatch(winningVideos = [], weekBatch, options = {}) {
  const listMode = options.listMode === 'unranked' ? 'unranked' : 'ranked';
  const isRanked = listMode === 'ranked';
  const summariesByVideoId = options.summariesByVideoId || {};
  const cleanVideos = winningVideos.map(v => {
    const s = sanitizeVideoForPrompt(v);
    if (summariesByVideoId[s.video_id]) {
      s.llm_observation = summariesByVideoId[s.video_id];
    }
    return s;
  });

  if (options.useGemini === false || !getAIClient()) {
    return {
      overarchingData: null,
      scriptData: null,
      modelUsed: 'template_fallback',
      fallbackTriggered: true
    };
  }

  const systemInstruction = `You are the lead showrunner and head editorial writer for StreamHorse (StreamHorse.tv), founded by Thomas Pierce.
Generate BOTH the Overarching Weekly Blog AND the 5-Minute YouTube Broadcast Script for "StreamHorse World".

THOMAS PIERCE EDITORIAL RULES:
1. ALWAYS use the official universe name: "StreamHorse World".
2. ALWAYS use exact channel names: "Life Channel", "Compete Channel", "Fun Channel", "Work Channel", "Adventure Channel", "Train Channel", "Breed Channel", "Art Channel", "Heal Channel", "Purpose Channel".
3. TONE: Energetic, educational, horse-first authentic horsemanship—matching StreamHorse's blog and top training video cadence.
4. LIST MODE: ${
    isRanked
      ? 'RANKED COUNTDOWN (#10 down to #1). Build excitement toward #1.'
      : 'UNRANKED SPOTLIGHT ("in no particular order"). Explicitly emphasize in both the blog lead and show open that selections are presented in no particular order.'
  }
5. GROUNDING: Reference ONLY facts clearly present in each video title, creator name, and grounded summary. Never invent breeds, scores, or promo links.`;

  const listBlock = cleanVideos
    .map((v, i) => {
      const rankLabel = isRanked ? `#${10 - i}` : `Spotlight ${i + 1}`;
      return `[${i + 1}] (${rankLabel}) ${v.streamhorse_channel} | Creator: "${v.channel_name}" | Title: "${
        v.video_title
      }" | Summary: "${v.llm_observation || buildGroundedFallbackObservation(v)}"`;
    })
    .join('\n');

  const prompt = `Create the Week ${weekBatch} Roundup Blog + 5-Minute Broadcast Script for these 10 StreamHorse World selections:
${listBlock}

Return pure JSON matching this schema:
{
  "roundup_lead": "3-4 sentence editorial lead introducing StreamHorse World and all 10 channels for Week ${weekBatch}${isRanked ? '' : ' (explicitly in no particular order)'}",
  "roundup_observations": ["2-sentence editorial observation for item 1", "...total 10 items..."],
  "show_title": "StreamHorse World 5-Minute ${isRanked ? 'Countdown' : 'Spotlight'} Show Script — Week ${weekBatch}",
  "show_open": {
    "visual_prompt": "Camera ride visual entering StreamHorse World",
    "anchor_dialogue": "${
      isRanked
        ? '15s energetic host open counting down #10 to #1 across StreamHorse World'
        : '15s energetic host open introducing all 10 channels in no particular order across StreamHorse World'
    }"
  },
  "script_segments": [
    {
      "visual_prompt": "3-5s camera glide into this StreamHorse Channel",
      "host_intro": "8-10s spoken host intro naming the channel, creator, and video title",
      "observation": "5-8s spoken insight grounded in the video summary",
      "cta": "2s call to action"
    }
  ],
  "show_outro": "10s closing signoff returning from StreamHorse World inviting viewers to StreamHorse.tv"
}`;

  try {
    const res = await callGemini({
      prompt,
      systemInstruction,
      model: PRIMARY_MODEL,
      temperature: 0.65,
      responseMimeType: 'application/json'
    });
    const parsed = parseCleanJson(res.text);
    return {
      overarchingData: {
        lead_paragraph: parsed.roundup_lead,
        observations: Array.isArray(parsed.roundup_observations) ? parsed.roundup_observations : []
      },
      scriptData: {
        show_title: parsed.show_title,
        show_open: parsed.show_open,
        segments: Array.isArray(parsed.script_segments) ? parsed.script_segments : [],
        show_outro: { anchor_dialogue: parsed.show_outro }
      },
      modelUsed: res.modelUsed,
      fallbackTriggered: false,
      failoverUsed: res.failoverUsed,
      failoverReason: res.failoverReason
    };
  } catch (err) {
    console.warn(`[geminiEngine] Call 2 roundup+script fallback: ${err.message}`);
    return {
      overarchingData: null,
      scriptData: null,
      modelUsed: 'template_fallback',
      fallbackTriggered: true,
      fallbackReason: err.message
    };
  }
}

/**
 * TRACK A CALLS 3 & 4: Batched 5-World SEO Blog Generation in 1 structured JSON call.
 */
async function generateWorldBlogsBatch(worldNamesSlice = [], worldBucketsMap = {}, weekBatch, options = {}) {
  const listMode = options.listMode === 'unranked' ? 'unranked' : 'ranked';
  const isRanked = listMode === 'ranked';

  if (options.useGemini === false || !getAIClient() || worldNamesSlice.length === 0) {
    return { blogsByWorld: {}, modelUsed: 'template_fallback', fallbackTriggered: true };
  }

  const systemInstruction = `You are the senior equestrian editor for StreamHorse (StreamHorse.tv), founded by Thomas Pierce.
Write rich, horse-first editorial leads and concise 1-2 sentence video insights for ${worldNamesSlice.length} StreamHorse World channels.

RULES:
1. Always frame inside "StreamHorse World" and use exact channel names ("Life Channel", "Compete Channel", etc.).
2. Mode: ${isRanked ? 'Top 10 Ranked Countdown' : 'Unranked Spotlight (in no particular order)'}.
3. Strict factual grounding: use only details evident in each video title and description; never echo spam/affiliate text.`;

  const batchInput = worldNamesSlice
    .map(w => {
      const channelName = WORLD_TO_CHANNEL[w] || `${w} Channel`;
      const vids = (worldBucketsMap[w] || []).slice(0, 10).map(sanitizeVideoForPrompt);
      const vidLines = vids
        .map(
          (v, idx) =>
            `  ${idx + 1}. "${v.video_title}" by ${v.channel_name} | desc: "${(v.video_description || '').slice(0, 180)}"`
        )
        .join('\n');
      return `WORLD: ${w} (${channelName})\n${vidLines}`;
    })
    .join('\n\n');

  const prompt = `For Week ${weekBatch}, generate lead paragraphs and video insights for these ${worldNamesSlice.length} StreamHorse World channels.
Return pure JSON matching:
{
  "worlds": {
    "${worldNamesSlice[0]}": {
      "lead_paragraph": "3-sentence intro for this channel in StreamHorse World",
      "insights": ["1-2 sentence grounded insight per video in order"]
    }
  }
}

Channels & Videos:
${batchInput}`;

  try {
    const res = await callGemini({
      prompt,
      systemInstruction,
      model: PRIMARY_MODEL,
      temperature: 0.6,
      responseMimeType: 'application/json'
    });
    const parsed = parseCleanJson(res.text);
    const worldsObj = parsed?.worlds || parsed || {};
    return {
      blogsByWorld: worldsObj,
      modelUsed: res.modelUsed,
      fallbackTriggered: false,
      failoverUsed: res.failoverUsed,
      failoverReason: res.failoverReason
    };
  } catch (err) {
    console.warn(`[geminiEngine] World batch [${worldNamesSlice.join(', ')}] fallback: ${err.message}`);
    return {
      blogsByWorld: {},
      modelUsed: 'template_fallback',
      fallbackTriggered: true,
      fallbackReason: err.message
    };
  }
}

/**
 * Formats an AI-parsed or pre-generated script object into standardized HTML & Markdown cue cards.
 */
function formatScriptFromParsed(parsed, cleanVideos, weekBatch, listMode, modelUsed) {
  const isRanked = listMode === 'ranked';
  if (!parsed || !Array.isArray(parsed.segments) || parsed.segments.length === 0) {
    return buildDeterministicScript(cleanVideos, weekBatch, listMode);
  }

  const title =
    parsed.show_title ||
    `StreamHorse World 5-Minute ${isRanked ? 'Countdown' : 'Spotlight'} Show Script — Week ${weekBatch}`;
  const openVisual =
    parsed.show_open?.visual_prompt ||
    'The camera swoops into the expansive, AI-animated "StreamHorse World" universe, revealing rolling landscapes connecting all 10 distinct channels under a cinematic sunrise sky.';
  let openDialogue =
    parsed.show_open?.anchor_dialogue ||
    (isRanked
      ? 'Welcome to the StreamHorse World 5-Minute Countdown! This week our camera rides across all ten official channels—from championship show arenas to misty backcountry trails. Ten channels, ten defining moments—let’s count down from number ten to number one!'
      : 'Welcome to StreamHorse World! In no particular order, this week our camera rides across all ten official channels to spotlight ten standout equine stories. Ten channels, ten extraordinary connections—let’s dive in!');
  if (!isRanked && !/in no particular order/i.test(openDialogue)) {
    openDialogue = `In no particular order, ${openDialogue.charAt(0).toLowerCase()}${openDialogue.slice(1)}`;
  }
  const outroDialogue =
    parsed.show_outro?.anchor_dialogue ||
    'That wraps up our journey across StreamHorse World this week! Make sure to subscribe to all of these inspiring creators across our ten channels, and visit StreamHorse.tv to experience StreamHorse World free anytime. Keep your heels down, and we’ll see you next week!';

  const modeLabel = isRanked ? 'Ranked Countdown (#10 to #1)' : 'Unranked Spotlight (In No Particular Order)';
  let scriptHtml = `
<div class="streamhorse-show-script" style="font-family: monospace; line-height: 1.6; padding: 24px; background: #0f172a; color: #f8fafc; border-radius: 12px;">
  <h2 style="color: #6366f1; margin-top: 0;">STREAMHORSE WORLD 5-MINUTE ${isRanked ? 'COUNTDOWN' : 'SPOTLIGHT'} BROADCAST SCRIPT</h2>
  <p><strong>Episode Batch:</strong> ${weekBatch} | <strong>Universe:</strong> StreamHorse World | <strong>Host:</strong> StreamHorse AI Host | <strong>List Mode:</strong> ${modeLabel}</p>
  <div style="background: #1e293b; border: 1px solid rgba(148,163,184,0.2); color: #e2e8f0; padding: 10px 14px; border-radius: 8px; margin: 12px 0; font-size: 12px;">
    <strong>${escapeHtml(HUMAN_REVIEW_REMINDER)}</strong>
  </div>
  <hr style="border-color: #334155; margin: 20px 0;" />

  <h3>[0:00 - 0:15] SHOW OPEN: ENTERING STREAMHORSE WORLD</h3>
  <p><strong>[AI VISUAL / CAMERA RIDE]:</strong> ${escapeHtml(openVisual)}</p>
  <p><strong>ANCHOR (ON CAMERA):</strong> "${escapeHtml(openDialogue)}"</p>
  <hr style="border-color: #334155; margin: 20px 0;" />
`;

  let scriptMd = `# ${title}\n\n**Episode Batch:** ${weekBatch} | **Universe:** StreamHorse World | **Host:** StreamHorse AI Host | **List Mode:** ${modeLabel}\n\n> **${HUMAN_REVIEW_REMINDER}**\n\n---\n\n### [0:00 - 0:15] SHOW OPEN: ENTERING STREAMHORSE WORLD\n**[AI VISUAL / CAMERA RIDE]:** ${openVisual}\n\n**ANCHOR (ON CAMERA):** "${openDialogue}"\n\n---\n\n`;

  cleanVideos.forEach((v, idx) => {
    const seg = parsed.segments[idx] || {};
    const rankNum = isRanked ? 10 - idx : idx + 1;
    const rankHeader = isRanked
      ? `#${rankNum}: ${v.streamhorse_channel.toUpperCase()}`
      : `SPOTLIGHT: ${v.streamhorse_channel.toUpperCase()}`;
    const timeStart = 15 + idx * 28;
    const timeEnd = timeStart + 28;
    const formatSec = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const watchUrl = v.video_id ? `https://www.youtube.com/watch?v=${v.video_id}` : '#';

    const visualPrompt =
      seg.visual_prompt || AI_WORLD_VISUAL_PROMPTS[v.world_name] || 'Cinematic equestrian landscape in StreamHorse World.';
    const hostIntro =
      seg.host_intro ||
      (isRanked
        ? `At #${rankNum} on the ${v.streamhorse_channel}, we feature ${v.channel_name} with '${v.video_title}'.`
        : `Spotlighting the ${v.streamhorse_channel}, in no particular order, we feature ${v.channel_name} with '${v.video_title}'.`);
    const observation = seg.observation || v.llm_observation || buildGroundedFallbackObservation(v);
    const cta = seg.cta || 'Watch the full video on YouTube—link in description.';

    scriptHtml += `
  <h3>[${formatSec(timeStart)} - ${formatSec(timeEnd)}] ${escapeHtml(rankHeader)} — "${escapeHtml(v.video_title)}"</h3>
  <p><strong>1. [CHANNEL REVEAL & AI VISUAL PROMPT] (3–5s):</strong> <em>${escapeHtml(visualPrompt)}</em> [Camera glides into the ${escapeHtml(v.streamhorse_channel)} of StreamHorse World].</p>
  <p><strong>2. [SHOW & CREATOR INTRO] (8–10s):</strong> <strong>HOST (VO):</strong> "${escapeHtml(hostIntro)}"</p>
  <p><strong>3. [CLIP MARKER & MANDATORY CREDIT] (8–10s):</strong> [ROLL CLIP: Mandatory On-Screen Credit &copy; ${escapeHtml(v.channel_name)} | <a href="${watchUrl}" target="_blank" rel="noopener">${watchUrl}</a>]</p>
  <p><strong>4. [THE STREAMHORSE OBSERVATION] (5–8s):</strong> <strong>HOST (VO):</strong> "${escapeHtml(observation)}"</p>
  <p><strong>5. [CALL TO ACTION] (2s):</strong> <strong>HOST (VO):</strong> "${escapeHtml(cta)}"</p>
  <hr style="border-color: #334155; margin: 20px 0;" />
`;

    scriptMd += `### [${formatSec(timeStart)} - ${formatSec(timeEnd)}] ${rankHeader} — "${v.video_title}"\n`;
    scriptMd += `- **1. [CHANNEL REVEAL & AI VISUAL PROMPT] (3–5s):** *${visualPrompt}* (Camera glides into the ${v.streamhorse_channel} of StreamHorse World)\n`;
    scriptMd += `- **2. [SHOW & CREATOR INTRO] (8–10s):** **HOST (VO):** "${hostIntro}"\n`;
    scriptMd += `- **3. [CLIP MARKER & MANDATORY CREDIT] (8–10s):** [ROLL CLIP: Mandatory On-Screen Credit &copy; ${v.channel_name} | ${watchUrl}]\n`;
    scriptMd += `- **4. [THE STREAMHORSE OBSERVATION] (5–8s):** **HOST (VO):** "${observation}"\n`;
    scriptMd += `- **5. [CALL TO ACTION] (2s):** **HOST (VO):** "${cta}"\n\n---\n\n`;
  });

  scriptHtml += `
  <h3>[4:55 - 5:00] SHOW OUTRO: RETURNING FROM STREAMHORSE WORLD</h3>
  <p><strong>ANCHOR (ON CAMERA):</strong> "${escapeHtml(outroDialogue)}"</p>
</div>
`;

  scriptMd += `### [4:55 - 5:00] SHOW OUTRO: RETURNING FROM STREAMHORSE WORLD\n**ANCHOR (ON CAMERA):** "${outroDialogue}"\n`;

  return {
    week_batch: weekBatch,
    blog_type: 'ai_show_script',
    world_name: null,
    title,
    html_content: scriptHtml,
    markdown_content: scriptMd,
    html: scriptHtml,
    markdown: scriptMd,
    list_mode: listMode,
    engine_used: modelUsed
  };
}

/**
 * Generates an energetic 5-minute broadcast countdown or spotlight script using Gemini
 * adhering strictly to Thomas Pierce's branding rules.
 */
async function generateAIScriptWithGemini(selectedVideos, weekBatch, options = {}) {
  const listMode = options.listMode === 'unranked' ? 'unranked' : 'ranked';
  const isRanked = listMode === 'ranked';
  const cleanVideos = selectedVideos.map(sanitizeVideoForPrompt);

  const systemInstruction = `You are the lead showrunner, head broadcast writer, and creative voice for StreamHorse (StreamHorse.tv), founded by Thomas Pierce.
Your job is to generate broadcast cue-card scripts for the weekly 5-Minute YouTube & Teleprompter Show hosted inside "StreamHorse World".

EDITORIAL & BRANDING RULES:
1. ALWAYS use the official universe term: "StreamHorse World".
2. ALWAYS refer to the 10 specific channel names: "Life Channel", "Train Channel", "Work Channel", "Compete Channel", "Fun Channel", "Adventure Channel", "Breed Channel", "Art Channel", "Heal Channel", and "Purpose Channel".
3. TONE: Energetic, educational, horse-first authentic horsemanship.
4. LIST MODE: ${isRanked ? 'RANKED COUNTDOWN (#10 down to #1).' : 'UNRANKED SPOTLIGHT ("in no particular order").'}
5. STRICT GROUNDING: Base every host line ONLY on facts clearly stated in the provided Title and Description.`;

  const videoListText = cleanVideos
    .map((v, i) => {
      const rankNum = isRanked ? 10 - i : i + 1;
      return `[ITEM ${i + 1}]
Rank/Order: ${isRanked ? `#${rankNum}` : 'Spotlight'}
StreamHorse Channel: ${v.streamhorse_channel} (World of ${v.world_name})
Creator Channel: ${v.channel_name}
Video Title: "${v.video_title}"
Video Description: "${(v.video_description || 'No description provided—stick strictly to what is stated in the video title.').slice(0, 420)}"
Existing Grounded Observation: "${v.llm_observation || buildGroundedFallbackObservation(v)}"`;
    })
    .join('\n\n');

  const prompt = `Write the broadcast script for Week ${weekBatch} of the StreamHorse World 5-Minute Broadcast.

Here are the 10 featured selections:
${videoListText}

Generate a JSON object with this exact schema:
{
  "show_title": "StreamHorse World 5-Minute ${isRanked ? 'Countdown' : 'Spotlight'} Show Script — Week ${weekBatch}",
  "show_open": {
    "visual_prompt": "Camera ride visual description into StreamHorse World",
    "anchor_dialogue": "${isRanked ? 'Host spoken script for the first 15 seconds counting down #10 to #1' : 'Host spoken script for the first 15 seconds explicitly introducing the 10 channels in no particular order'}"
  },
  "segments": [
    {
      "visual_prompt": "3-5s visual prompt describing the camera gliding into this channel in StreamHorse World",
      "host_intro": "8-10s host voiceover introducing the creator and video",
      "observation": "5-8s specific takeaway citing concrete phrases from the title/description",
      "cta": "2s call to action"
    }
  ],
  "show_outro": {
    "anchor_dialogue": "Host closing signoff returning from StreamHorse World (4:55 - 5:00)"
  }
}`;

  try {
    const result = await callGemini({
      prompt,
      systemInstruction,
      model: PRIMARY_MODEL,
      temperature: 0.65,
      responseMimeType: 'application/json'
    });
    const parsed = parseCleanJson(result.text);
    return formatScriptFromParsed(parsed, cleanVideos, weekBatch, listMode, result.modelUsed);
  } catch (err) {
    console.warn(`[geminiEngine] AI Script generation failed, falling back to deterministic template: ${err.message}`);
    return buildDeterministicScript(cleanVideos, weekBatch, listMode);
  }
}

/**
 * Deterministic template script engine updated with Thomas Pierce's branding rules.
 */
function buildDeterministicScript(cleanVideos, weekBatch, listMode = 'ranked') {
  const isRanked = listMode === 'ranked';
  const title = `StreamHorse World 5-Minute ${isRanked ? 'Countdown' : 'Spotlight'} Show Script — Week ${weekBatch}`;

  let scriptHtml = `
<div class="streamhorse-show-script" style="font-family: monospace; line-height: 1.6; padding: 24px; background: #0f172a; color: #f8fafc; border-radius: 12px;">
  <h2 style="color: #6366f1; margin-top: 0;">STREAMHORSE WORLD 5-MINUTE ${isRanked ? 'COUNTDOWN' : 'SPOTLIGHT'} (BROADCAST SCRIPT)</h2>
  <p><strong>Episode Batch:</strong> ${weekBatch} | <strong>Universe:</strong> StreamHorse World | <strong>Host:</strong> StreamHorse AI Host | <strong>List Mode:</strong> ${isRanked ? 'Ranked Countdown (#10 to #1)' : 'Unranked Spotlight'}</p>
  <div style="background: #1e293b; border: 1px solid rgba(148,163,184,0.2); color: #e2e8f0; padding: 10px 14px; border-radius: 8px; margin: 12px 0; font-size: 12px;">
    <strong>${escapeHtml(HUMAN_REVIEW_REMINDER)}</strong>
  </div>
  <hr style="border-color: #334155; margin: 20px 0;" />

  <h3>[0:00 - 0:15] SHOW OPEN: ENTERING STREAMHORSE WORLD</h3>
  <p><strong>[AI VISUAL / CAMERA RIDE]:</strong> The camera swoops into the expansive, AI-animated "StreamHorse World" universe. We see rolling landscapes connecting all 10 distinct channels under a cinematic sunrise sky.</p>
  <p><strong>ANCHOR (ON CAMERA):</strong> "${isRanked ? 'Welcome to the StreamHorse World 5-Minute Countdown! This week our camera rides across all ten official channels—from championship show arenas to misty backcountry trails. Ten channels, ten defining moments—let’s count down from number ten to number one!' : 'Welcome to StreamHorse World! In no particular order, this week our camera rides across all ten official channels to spotlight ten standout equine stories. Let’s explore together!'}"</p>
  <hr style="border-color: #334155; margin: 20px 0;" />
`;

  let scriptMd = `# ${title}\n\n**Episode Batch:** ${weekBatch} | **Universe:** StreamHorse World | **Host:** StreamHorse AI Host | **List Mode:** ${isRanked ? 'Ranked Countdown (#10 to #1)' : 'Unranked Spotlight'}\n\n> **${HUMAN_REVIEW_REMINDER}**\n\n---\n\n### [0:00 - 0:15] SHOW OPEN: ENTERING STREAMHORSE WORLD\n**[AI VISUAL / CAMERA RIDE]:** The camera swoops into the expansive, AI-animated "StreamHorse World" universe. We see rolling landscapes connecting all 10 distinct channels under a cinematic sunrise sky.\n\n**ANCHOR (ON CAMERA):** "${isRanked ? 'Welcome to the StreamHorse World 5-Minute Countdown! This week our camera rides across all ten official channels. Ten channels, ten defining moments—let’s count down from number ten to number one!' : 'Welcome to StreamHorse World! In no particular order, this week our camera rides across all ten official channels to spotlight ten standout equine stories.'}"\n\n---\n\n`;

  cleanVideos.forEach((v, idx) => {
    const rankNum = isRanked ? 10 - idx : idx + 1;
    const channelName = v.streamhorse_channel || `${v.world_name} Channel`;
    const rankHeader = isRanked ? `#${rankNum}: ${channelName.toUpperCase()}` : `SPOTLIGHT: ${channelName.toUpperCase()}`;
    const visualPrompt = AI_WORLD_VISUAL_PROMPTS[v.world_name] || 'Cinematic equestrian landscape in StreamHorse World.';
    const timeStart = 15 + idx * 28;
    const timeEnd = timeStart + 28;
    const formatSec = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const watchUrl = `https://www.youtube.com/watch?v=${v.video_id}`;

    const groundedObs = v.llm_observation || buildGroundedFallbackObservation(v);
    scriptHtml += `
  <h3>[${formatSec(timeStart)} - ${formatSec(timeEnd)}] ${escapeHtml(rankHeader)} — "${escapeHtml(v.video_title)}"</h3>
  <p><strong>1. [CHANNEL REVEAL & AI VISUAL PROMPT] (3–5s):</strong> <em>${escapeHtml(visualPrompt)}</em> [Camera glides into the ${escapeHtml(channelName)} of StreamHorse World].</p>
  <p><strong>2. [SHOW & CREATOR INTRO] (8–10s):</strong> <strong>HOST (VO):</strong> "${isRanked ? `At #${rankNum} on the ${escapeHtml(channelName)}, we feature <strong>${escapeHtml(v.channel_name)}</strong> for '${escapeHtml(v.video_title)}'.` : `Spotlighting the ${escapeHtml(channelName)}, in no particular order, we feature <strong>${escapeHtml(v.channel_name)}</strong> for '${escapeHtml(v.video_title)}'.`}"</p>
  <p><strong>3. [CLIP MARKER & MANDATORY CREDIT] (8–10s):</strong> [ROLL CLIP: Mandatory On-Screen Credit &copy; ${escapeHtml(v.channel_name)} | <a href="${watchUrl}" target="_blank" rel="noopener">${watchUrl}</a>]</p>
  <p><strong>4. [THE STREAMHORSE OBSERVATION] (5–8s):</strong> <strong>HOST (VO):</strong> "${escapeHtml(groundedObs)}"</p>
  <p><strong>5. [CALL TO ACTION] (2s):</strong> <strong>HOST (VO):</strong> "Watch the full episode on YouTube—link in description below."</p>
  <hr style="border-color: #334155; margin: 20px 0;" />
`;

    scriptMd += `### [${formatSec(timeStart)} - ${formatSec(timeEnd)}] ${rankHeader} — "${v.video_title}"\n`;
    scriptMd += `- **1. [CHANNEL REVEAL & AI VISUAL PROMPT] (3–5s):** *${visualPrompt}* (Camera glides into the ${channelName} of StreamHorse World)\n`;
    scriptMd += `- **2. [SHOW & CREATOR INTRO] (8–10s):** **HOST (VO):** "${isRanked ? `At #${rankNum} on the ${channelName}, we feature **${v.channel_name}** for '${v.video_title}'.` : `Spotlighting the ${channelName}, in no particular order, we feature **${v.channel_name}** for '${v.video_title}'.`}"\n`;
    scriptMd += `- **3. [CLIP MARKER & MANDATORY CREDIT] (8–10s):** [ROLL CLIP: Mandatory On-Screen Credit &copy; ${v.channel_name} | ${watchUrl}]\n`;
    scriptMd += `- **4. [THE STREAMHORSE OBSERVATION] (5–8s):** **HOST (VO):** "${groundedObs}"\n`;
    scriptMd += `- **5. [CALL TO ACTION] (2s):** **HOST (VO):** "Watch the full episode on YouTube—link in description below."\n\n---\n\n`;
  });

  scriptHtml += `
  <h3>[4:55 - 5:00] SHOW OUTRO: RETURNING FROM STREAMHORSE WORLD</h3>
  <p><strong>ANCHOR (ON CAMERA):</strong> "That brings us to the end of our journey across StreamHorse World this week! Be sure to subscribe to all of these inspiring creators across our ten channels, and visit StreamHorse.tv to explore StreamHorse World free anytime. Keep your heels down, and we’ll see you next week!"</p>
</div>
`;

  scriptMd += `### [4:55 - 5:00] SHOW OUTRO: RETURNING FROM STREAMHORSE WORLD\n**ANCHOR (ON CAMERA):** "That brings us to the end of our journey across StreamHorse World this week! Be sure to subscribe to all of these inspiring creators across our ten channels, and visit StreamHorse.tv to explore StreamHorse World free anytime. Keep your heels down, and we’ll see you next week!"\n`;

  return {
    week_batch: weekBatch,
    blog_type: 'ai_show_script',
    world_name: null,
    title,
    html_content: scriptHtml,
    markdown_content: scriptMd,
    html: scriptHtml,
    markdown: scriptMd,
    list_mode: listMode,
    engine_used: 'template_fallback'
  };
}

/**
 * Generates energetic lead and deep-dive commentary for the Overarching Top 10 Weekly Refresh Article.
 */
async function generateOverarchingBlogWithGemini(selectedVideos, weekBatch, options = {}) {
  const listMode = options.listMode === 'unranked' ? 'unranked' : 'ranked';
  const isRanked = listMode === 'ranked';
  const cleanVideos = selectedVideos.map(sanitizeVideoForPrompt);

  const systemInstruction = `You are the lead editor and head horsemanship writer for StreamHorse (StreamHorse.tv), founded by Thomas Pierce.
Your job is to write the overarching weekly feature article reviewing the top selections across "StreamHorse World".

EDITORIAL & BRANDING RULES:
1. ALWAYS use the official universe term: "StreamHorse World".
2. ALWAYS refer to our 10 official channels: "Life Channel", "Train Channel", "Work Channel", "Compete Channel", "Fun Channel", "Adventure Channel", "Breed Channel", "Art Channel", "Heal Channel", and "Purpose Channel".
3. TONE: Energetic, educational, horse-first authentic horsemanship.
4. LIST MODE: ${isRanked ? 'Ranked Top 10 Countdown' : 'Curated Spotlight (in no particular order)'}.
5. STRICT FACTUAL GROUNDING: Only promise or describe what is explicitly evident in each video's provided Title and Description.`;

  const prompt = `Write the lead editorial introduction and concise 2-sentence expert observations for each of these 10 featured videos in StreamHorse World for Week ${weekBatch}, strictly grounded in each title and description.

Selections:
${cleanVideos.map((v, i) => `${i + 1}. [${v.streamhorse_channel}] "${v.video_title}" by ${v.channel_name} | Description: "${(v.video_description || '').slice(0, 350)}"`).join('\n')}

Output a JSON object with:
{
  "lead_paragraph": "Engaging 3-4 sentence editorial lead introducing StreamHorse World and our 10 official channels this week",
  "observations": ["Observation 1", "...10 items..."]
}`;

  let parsed = null;
  let engineUsed = 'template_fallback';

  try {
    const result = await callGemini({
      prompt,
      systemInstruction,
      model: PRIMARY_MODEL,
      temperature: 0.7,
      responseMimeType: 'application/json'
    });
    engineUsed = result.modelUsed;
    parsed = parseCleanJson(result.text);
  } catch (err) {
    console.warn(`[geminiEngine] Overarching blog AI generation fallback: ${err.message}`);
    parsed = null;
  }

  return { parsed, engineUsed, listMode, isRanked };
}

/**
 * Generates channel deep-dive commentary for a World-Specific Blog.
 */
async function generateWorldBlogWithGemini(worldName, rollingVideos, weekBatch, options = {}) {
  const listMode = options.listMode === 'unranked' ? 'unranked' : 'ranked';
  const channelName = WORLD_TO_CHANNEL[worldName] || `${worldName} Channel`;
  const cleanVideos = (rollingVideos || []).map(sanitizeVideoForPrompt);

  const systemInstruction = `You are the senior equestrian editor for StreamHorse (StreamHorse.tv), founded by Thomas Pierce.
Your job is to write a rich, SEO-optimized feature article dedicated to the "${channelName}" inside "StreamHorse World".

EDITORIAL & BRANDING RULES:
1. Frame the article inside "StreamHorse World", focusing specifically on the "${channelName}".
2. Highlight nuances evident in the videos' titles and descriptions with energetic, educational, horse-first authenticity.
3. STRICT FACTUAL GROUNDING: Only describe or promise what is clearly stated in each video's provided Title and Description; never invent unseen details.`;

  const prompt = `Write an editorial lead paragraph and 2-sentence insights for the 10 videos rolling in the ${channelName} of StreamHorse World (Week ${weekBatch}), strictly grounded in each video's title and description.

Videos:
${cleanVideos.map((v, i) => `${i + 1}. "${v.video_title}" by ${v.channel_name} | Description: "${(v.video_description || '').slice(0, 350)}"`).join('\n')}

Output a JSON object with:
{
  "lead_paragraph": "Engaging 3-4 sentence lead paragraph introducing the ${channelName} in StreamHorse World",
  "insights": ["Insight for video 1", "..."]
}`;

  let parsed = null;
  let engineUsed = 'template_fallback';

  try {
    const result = await callGemini({
      prompt,
      systemInstruction,
      model: PRIMARY_MODEL,
      temperature: 0.7,
      responseMimeType: 'application/json'
    });
    engineUsed = result.modelUsed;
    parsed = parseCleanJson(result.text);
  } catch (err) {
    console.warn(`[geminiEngine] World blog AI generation fallback for ${worldName}: ${err.message}`);
    parsed = null;
  }

  return { parsed, engineUsed, listMode, channelName };
}

module.exports = {
  PRIMARY_MODEL,
  FAST_MODEL,
  PACING_DELAY_MS,
  REQUEST_TIMEOUT_MS,
  MODEL_COOLDOWN_MS,
  HUMAN_REVIEW_REMINDER,
  WORLD_TO_CHANNEL,
  AI_WORLD_VISUAL_PROMPTS,
  sleep,
  stripContactPII,
  stripPromoAndBoilerplate,
  sanitizeVideoForPrompt,
  getAIClient,
  callGemini,
  getCooldownStatus,
  clearModelCooldowns,
  isGenericFillerText,
  buildGroundedFallbackObservation,
  enrichCurationObservationsWithGemini,
  generateStudioSummariesBatch,
  generateRoundupAndScriptBatch,
  generateWorldBlogsBatch,
  formatScriptFromParsed,
  generateAIScriptWithGemini,
  generateOverarchingBlogWithGemini,
  generateWorldBlogWithGemini,
  buildDeterministicScript
};
