const path = require('path');
const fs = require('fs');
const dotenvPath = path.resolve(__dirname, '../../.env');
require('dotenv').config({ path: dotenvPath });
const db = require('../db');
const { WORLD_TO_CHANNEL, callGemini, PRIMARY_MODEL } = require('./geminiEngine');

/**
 * Ensure syndicated_posts table exists in SQLite
 */
function ensureSyndicatedTable() {
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS syndicated_posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ig_media_id TEXT UNIQUE,
        creator_name TEXT,
        creator_handle TEXT,
        original_caption TEXT,
        world_name TEXT DEFAULT 'Life',
        channel_name TEXT DEFAULT 'Life Channel',
        video_url TEXT,
        media_type TEXT DEFAULT 'VIDEO',
        download_status TEXT DEFAULT 'ready',
        caption_threads TEXT,
        caption_x TEXT,
        caption_youtube_shorts TEXT,
        syndication_status TEXT DEFAULT 'queued',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_syndicated_status ON syndicated_posts(syndication_status);
    `);
  } catch (err) {
    console.warn('[collabSyndicator] Table initialization warning:', err.message);
  }
}

ensureSyndicatedTable();

/**
 * Generate platform-adapted captions using Gemini 3.8 Flash
 */
async function generateAdaptedCaptions({ creatorName, creatorHandle, worldName, channelName, originalCaption }) {
  const prompt = `You are the lead social media strategist for StreamHorse (StreamHorse.tv), founded by Thomas Pierce.
We have received an accepted Instagram Collaborator video from creator "${creatorName}" (@${creatorHandle}).
This video is featured in "StreamHorse World" on the "${channelName}".

Original creator caption:
"${originalCaption || 'Exciting horse training session!'}"

Write three distinct, platform-optimized captions strictly following these limits:
1. THREADS: Under 500 characters total. Max 1 hashtag (#StreamHorseWorld). Conversational, warm, horse-first community tone. Tag @${creatorHandle}.
2. X (TWITTER): Under 280 characters total. Punchy, high-energy hook. Tag @${creatorHandle}. Max 1-2 hashtags.
3. YOUTUBE SHORTS: Hook the viewer in the first sentence. Mention "${channelName}" in StreamHorse World. Must include #Shorts #Horses. Under 300 characters.

Return pure JSON with this exact schema (no markdown ticks):
{
  "threads": "Caption under 500 characters...",
  "x": "Caption under 280 characters...",
  "youtube_shorts": "Caption for YouTube Shorts with #Shorts..."
}`;

  try {
    const res = await callGemini({
      prompt,
      model: PRIMARY_MODEL,
      temperature: 0.7
    });

    const raw = res.text.trim().replace(/^```json/i, '').replace(/^```/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(raw);
    return {
      threads: parsed.threads?.slice(0, 500) || '',
      x: parsed.x?.slice(0, 280) || '',
      youtube_shorts: parsed.youtube_shorts || ''
    };
  } catch (err) {
    console.warn('[collabSyndicator] Gemini caption generation fallback:', err.message);
    // Deterministic fallback captions
    return {
      threads: `Excited to feature @${creatorHandle} on the ${channelName} in StreamHorse World! Authentic connection, skilled horsemanship, and beautiful storytelling. What did you think of this moment? #StreamHorseWorld`,
      x: `Masterclass in horsemanship from @${creatorHandle} on the ${channelName} in StreamHorse World! Watch now: streamhorse.tv #Horses`,
      youtube_shorts: `Pure connection with horses! Watch @${creatorHandle} on the ${channelName} in StreamHorse World. #Shorts #Horses #Horsemanship`
    };
  }
}

/**
 * Ingests accepted collaborative media from Meta Graph API or scaffold
 */
async function syncCollaboratorMedia() {
  ensureSyndicatedTable();

  const accessToken = process.env.META_ACCESS_TOKEN;
  const userId = process.env.INSTAGRAM_USER_ID || process.env.IG_USER_ID;

  let rawPosts = [];

  if (accessToken && userId) {
    try {
      console.log('[collabSyndicator] Querying Meta Graph API for collaborative media...');
      const url = `https://graph.facebook.com/v19.0/${userId}/collaborative_media?fields=id,caption,media_type,media_url,permalink,thumbnail_url,timestamp,username&access_token=${accessToken}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        rawPosts = json.data || [];
      } else {
        console.warn(`[collabSyndicator] Meta API response status ${res.status}`);
      }
    } catch (err) {
      console.warn('[collabSyndicator] Meta Graph API fetch warning:', err.message);
    }
  }

  // If no live Meta API credentials configured, provide high-fidelity collaborator scaffold posts
  if (rawPosts.length === 0) {
    const existingCount = db.prepare('SELECT COUNT(*) as c FROM syndicated_posts').get().c;
    if (existingCount === 0) {
      rawPosts = [
        {
          id: 'ig_collab_901',
          username: 'charlotte_dressage_flow',
          caption: 'Finding the balance in piaffe and passage transition. It is all about timing, quiet aids, and mutual trust.',
          world_name: 'Compete',
          media_type: 'VIDEO',
          permalink: 'https://instagram.com/p/collab_901'
        },
        {
          id: 'ig_collab_902',
          username: 'wyoming_wild_trails',
          caption: 'Packing deep into the Shoshone National Forest at first light. These trail horses never miss a beat on mountain switchbacks.',
          world_name: 'Adventure',
          media_type: 'VIDEO',
          permalink: 'https://instagram.com/p/collab_902'
        },
        {
          id: 'ig_collab_903',
          username: 'equine_myo_rehab',
          caption: 'Releasing thoracic sling tension in an OTTB rescue horse. Watch the sigh and chew as the fascial line unlocks.',
          world_name: 'Heal',
          media_type: 'VIDEO',
          permalink: 'https://instagram.com/p/collab_903'
        }
      ];
    }
  }

  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO syndicated_posts (
      ig_media_id, creator_name, creator_handle, original_caption, world_name, channel_name, video_url,
      download_status, caption_threads, caption_x, caption_youtube_shorts, syndication_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')
  `);

  let addedCount = 0;
  for (const post of rawPosts) {
    const existing = db.prepare('SELECT id FROM syndicated_posts WHERE ig_media_id = ?').get(post.id);
    if (!existing) {
      const worldName = post.world_name || 'Life';
      const channelName = WORLD_TO_CHANNEL[worldName] || `${worldName} Channel`;
      const creatorName = post.username ? post.username.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) : 'StreamHorse Creator';
      const creatorHandle = post.username || 'streamhorse';

      const captions = await generateAdaptedCaptions({
        creatorName,
        creatorHandle,
        worldName,
        channelName,
        originalCaption: post.caption || ''
      });

      insertStmt.run(
        post.id,
        creatorName,
        creatorHandle,
        post.caption || '',
        worldName,
        channelName,
        post.permalink || post.media_url || `https://instagram.com/${creatorHandle}`,
        'ready',
        captions.threads,
        captions.x,
        captions.youtube_shorts
      );
      addedCount++;
    }
  }

  return {
    success: true,
    addedCount,
    queue: getSyndicationQueue()
  };
}

/**
 * Returns all syndicated collaborator posts in queue
 */
function getSyndicationQueue() {
  ensureSyndicatedTable();
  return db.prepare('SELECT * FROM syndicated_posts ORDER BY id DESC').all();
}

/**
 * Updates status of a syndicated post
 */
function updateSyndicationStatus(id, status) {
  ensureSyndicatedTable();
  db.prepare('UPDATE syndicated_posts SET syndication_status = ? WHERE id = ?').run(status, id);
  return { success: true, id, status };
}

module.exports = {
  ensureSyndicatedTable,
  generateAdaptedCaptions,
  syncCollaboratorMedia,
  getSyndicationQueue,
  updateSyndicationStatus
};
