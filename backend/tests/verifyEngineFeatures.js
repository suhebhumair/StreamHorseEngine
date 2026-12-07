const { test, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Run isolated against a temporary copy of network.db so production data is untouched
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'streamhorse-verify-engine-'));
const tempDbPath = path.join(tempRoot, 'network.db');
const tempBackupDir = path.join(tempRoot, 'backups');
const sourceDbPath = path.resolve(__dirname, '../data/network.db');
if (fs.existsSync(sourceDbPath)) {
  fs.copyFileSync(sourceDbPath, tempDbPath);
}
process.env.STREAMHORSE_DB_PATH = tempDbPath;
process.env.STREAMHORSE_BACKUP_DIR = tempBackupDir;

const express = require('express');
const db = require('../src/db');
const routes = require('../src/routes');
const { syncFromSheet } = require('../src/sync');
const { WORLD_ORDER } = require('../src/scrapers/youtube_worlds');
const {
  getAIClient,
  stripContactPII,
  sanitizeVideoForPrompt,
  enrichCurationObservationsWithGemini,
  generateAIScriptWithGemini,
  WORLD_TO_CHANNEL
} = require('../src/services/geminiEngine');
const { generateOverarchingRefreshBlog, generateWorldSpecificBlog } = require('../src/blog_generator');
const { formatContentToGutenberg } = require('../src/services/wpPublisher');
const { syncCollaboratorMedia, getSyndicationQueue, generateAdaptedCaptions } = require('../src/services/collabSyndicator');

after(() => {
  try { db.close(); } catch (_) {}
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

function invokeRoute(method, url, body = {}) {
  return new Promise((resolve, reject) => {
    const req = {
      method: method.toUpperCase(),
      url,
      originalUrl: `/api${url}`,
      path: url.split('?')[0],
      headers: { 'content-type': 'application/json' },
      query: {},
      body
    };
    const res = {
      statusCode: 200,
      setHeader() {},
      status(code) { this.statusCode = code; return this; },
      json(payload) { resolve({ status: this.statusCode, body: payload }); return this; },
      send(payload) { resolve({ status: this.statusCode, body: payload }); return this; }
    };
    routes.handle(req, res, (err) => {
      if (err) reject(err);
      else resolve({ status: 404, body: { error: 'Not matched' } });
    });
  });
}

const SAMPLE_VIDEOS = WORLD_ORDER.map((world, idx) => ({
  world_name: world,
  video_id: `vid_${String(idx).padStart(7, '0')}`,
  video_title: `${world} Training Session #${idx + 1} with Horse`,
  video_description: `Detailed walkthrough for ${world} channel horses. Contact private.email@example.com or 555-867-5309 for inquiries.`,
  channel_name: `${world} Creator`,
  channel_url: `https://www.youtube.com/@${world.toLowerCase()}creator`
}));

test('Part 2.1: Native Gemini LLM Engine, Editorial Framing, List Modes & PII Stripping', async () => {
  // Verify PII stripping prior to Gemini calls
  const sanitized = sanitizeVideoForPrompt(SAMPLE_VIDEOS[0]);
  assert.strictEqual(sanitized.video_description.includes('private.email@example.com'), false, 'Email PII must be stripped');
  assert.strictEqual(sanitized.video_description.includes('555-867-5309'), false, 'Phone PII must be stripped');
  assert.ok(sanitized.video_description.includes('[contact protected]'));
  assert.ok(sanitized.video_description.includes('[phone protected]'));
  assert.strictEqual(stripContactPII('call (859) 555-0199 or rider@barn.org'), 'call [phone protected] or [contact protected]');

  // Test Curation Grounding Insights (with GEMINI_API_KEY from .env if reachable, or graceful fallback)
  const aiClientReady = Boolean(getAIClient());
  const obsMap = await enrichCurationObservationsWithGemini(SAMPLE_VIDEOS.slice(0, 2), { useGemini: aiClientReady });
  assert.ok(obsMap[SAMPLE_VIDEOS[0].video_id]?.observation);
  console.log(`[verifyEngineFeatures] GEMINI_API_KEY loaded: ${aiClientReady} | Curation engine: ${obsMap[SAMPLE_VIDEOS[0].video_id].engine_used}`);

  // Test Ranked Countdown Mode (live if reachable, otherwise automatic fallback)
  const rankedScript = await generateAIScriptWithGemini(SAMPLE_VIDEOS, '2026-W49', { listMode: 'ranked' });
  assert.ok(rankedScript.markdown.includes('StreamHorse World'), 'Script must use StreamHorse World branding');
  assert.ok(rankedScript.markdown.includes('Life Channel'), 'Script must reference official Life Channel');
  assert.ok(rankedScript.markdown.includes('Train Channel'), 'Script must reference official Train Channel');
  assert.ok(rankedScript.markdown.includes('AI Review Reminder:'), 'Script must include human review reminder');
  assert.ok(rankedScript.markdown.includes('#10: LIFE CHANNEL'), 'Ranked mode must count down from #10');
  assert.strictEqual(rankedScript.list_mode, 'ranked');

  // Test Unranked Spotlight Mode
  const unrankedScript = await generateAIScriptWithGemini(SAMPLE_VIDEOS, '2026-W49', { listMode: 'unranked' });
  assert.ok(unrankedScript.markdown.includes('StreamHorse World'));
  assert.ok(unrankedScript.markdown.toLowerCase().includes('in no particular order'));
  assert.ok(unrankedScript.markdown.includes('SPOTLIGHT:'));
  assert.strictEqual(unrankedScript.list_mode, 'unranked');

  // Test Overarching & World Blogs
  const overarching = await generateOverarchingRefreshBlog(SAMPLE_VIDEOS, '2026-W49', { listMode: 'unranked', useGemini: false });
  assert.ok(overarching.html.includes('StreamHorse World'));
  assert.ok(overarching.markdown.includes('Trending Stories Across StreamHorse World'));

  const worldBlog = await generateWorldSpecificBlog('Train', SAMPLE_VIDEOS.filter(v => v.world_name === 'Train'), '2026-W49', { listMode: 'ranked', useGemini: false });
  assert.ok(worldBlog.title.includes(WORLD_TO_CHANNEL.Train));
});

test('Part 2.2: Multi-Platform Creator Discovery & Deduplication (POST /api/discover/creators)', async () => {
  const existingHandle = db.prepare(`
    SELECT handle FROM social_accounts
    WHERE handle IS NOT NULL AND TRIM(handle) != ''
    LIMIT 1
  `).get();

  const dupHandle = existingHandle?.handle || 'equestrian_existing_dup';
  const freshHandle = `fresh_qa_discover_${Date.now()}`;

  const res = await invokeRoute('POST', '/discover/creators', {
    platforms: ['instagram', 'tiktok', 'youtube'],
    minFollowers: 500,
    allowLiveSearch: false,
    candidates: [
      {
        name: 'Duplicate Existing Creator QA',
        primary_platform: 'instagram',
        handle: dupHandle,
        followers: 35000,
        total_posts: 80,
        world_name: 'Train',
        bio: 'Dressage and horse training everyday'
      },
      {
        name: 'Fresh Equestrian QA Talent',
        primary_platform: 'tiktok',
        handle: freshHandle,
        followers: 28000,
        total_posts: 90,
        world_name: 'Life',
        bio: 'Daily barn routine, horse care, and training vlogs'
      }
    ]
  });

  assert.strictEqual(res.status, 200);
  assert.ok(res.body.excludedDuplicates >= 1, 'Existing CRM handle must be deduplicated');
  assert.ok(res.body.stagedNew >= 1, 'Fresh non-CRM candidate must stage in discovered_creators');

  const staged = db.prepare("SELECT * FROM discovered_creators WHERE LOWER(handle) = LOWER(?)").get(freshHandle);
  assert.ok(staged, 'Candidate should exist in discovered_creators staging table');
  assert.strictEqual(staged.status, 'pending_review');

  const inEntities = db.prepare('SELECT id FROM entities WHERE LOWER(name) = LOWER(?)').get('Fresh Equestrian QA Talent');
  assert.strictEqual(inEntities, undefined, 'Staged candidate must NOT auto-merge into entities before human approval');
});

test('Part 2.3: Public Funnel Sync Lock Protection (manual_lock = 1)', async () => {
  const testEmail = `qa-lock-${Date.now()}@streamhorse.tv`;
  const headers = ['Timestamp', 'Name', 'Email', 'Address: Street, City, Zip Code, Country, State', 'KEY'];
  const row = ['2026-12-01 09:00:00', 'QA Locked Rider', testEmail, '10 Main St, Ocala, 34471, USA, FL', 'PURPLE'];

  await syncFromSheet([headers, row]);
  const ent = db.prepare('SELECT * FROM entities WHERE email = ?').get(testEmail);
  assert.ok(ent);

  const lockRes = await invokeRoute('PUT', `/entities/${ent.id}/funnel`, {
    color: 'BLUE',
    agreed_terms: 1,
    funnel_notes: 'Locked admin progression',
    manual_lock: 1
  });
  assert.strictEqual(lockRes.status, 200);

  await syncFromSheet([headers, ['2026-12-01 09:00:00', 'Stale Overwrite Name', testEmail, '10 Main St, Ocala, 34471, USA, FL', 'PURPLE']]);
  const afterSync = db.prepare('SELECT * FROM entities WHERE id = ?').get(ent.id);
  assert.strictEqual(afterSync.name, 'QA Locked Rider');
  assert.strictEqual(afterSync.funnel_stage, 'fully_completed');
  assert.strictEqual(afterSync.manual_lock, 1);
});

test('Part 2.4: WordPress Gutenberg Ad Injection & Collaborator Syndication Connectors', async () => {
  const sampleHtml = '<p>P1</p><p>P2</p><p>P3</p><p>P4</p><p>P5</p><p>P6</p><div class="video-container"><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></div>';
  const gutenberg = formatContentToGutenberg(sampleHtml);
  assert.ok(gutenberg.includes('[streamhorse_ad_slot_1]'), 'Ad slot 1 must inject after Paragraph 2');
  assert.ok(gutenberg.includes('[streamhorse_ad_slot_2]'), 'Ad slot 2 must inject after Paragraph 5');
  assert.ok(gutenberg.includes('<!-- wp:embed'), 'YouTube iframe must convert to Gutenberg embed block');
  assert.ok(gutenberg.indexOf('[streamhorse_ad_slot_1]') < gutenberg.indexOf('<p>P3</p>'));
  assert.ok(
    gutenberg.indexOf('[streamhorse_ad_slot_2]') > gutenberg.indexOf('<p>P5</p>') &&
    gutenberg.indexOf('[streamhorse_ad_slot_2]') < gutenberg.indexOf('<p>P6</p>'),
    'Ad slot 2 must inject immediately after Paragraph 5'
  );

  const syncRes = await syncCollaboratorMedia();
  assert.strictEqual(syncRes.success, true);
  const queue = getSyndicationQueue();
  assert.ok(Array.isArray(queue) && queue.length > 0);

  const captions = await generateAdaptedCaptions({
    creatorName: 'Test Eventing Rider',
    creatorHandle: 'eventing_star',
    worldName: 'Compete',
    channelName: 'Compete Channel',
    originalCaption: 'Cross country gallop session preparation'
  });
  assert.ok(captions.threads.length > 0 && captions.threads.length <= 500, 'Threads caption must be <= 500 chars');
  assert.ok((captions.threads.match(/#/g) || []).length <= 1, 'Threads caption must have at most 1 hashtag');
  assert.ok(captions.x.length > 0 && captions.x.length <= 280, 'X caption must be <= 280 chars');
  assert.ok(captions.youtube_shorts.includes('#Shorts'), 'YouTube Shorts caption must include #Shorts');
});

test('Part 2.5: GET /api/entities Directory API Latency (<40ms warm)', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api', routes);

  // Measure via real HTTP loopback if permitted by runtime environment, otherwise warm route invocation
  let canBindLoopback = true;
  let server = null;
  try {
    server = app.listen(0);
    const port = server.address().port;
    await fetch(`http://127.0.0.1:${port}/api/entities?scope=roster`);
    const t0 = performance.now();
    const res = await fetch(`http://127.0.0.1:${port}/api/entities?scope=roster`);
    const ms = performance.now() - t0;
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.entities));
    assert.ok(ms < 40, `Warm GET /api/entities took ${ms.toFixed(1)}ms, expected < 40ms`);
    console.log(`[verifyEngineFeatures] HTTP GET /api/entities warm latency: ${ms.toFixed(2)}ms (${data.entities.length} rows)`);
  } catch (err) {
    if (/EACCES|fetch failed/i.test(err.message) || /EACCES/i.test(err?.cause?.code || '')) {
      canBindLoopback = false;
    } else {
      throw err;
    }
  } finally {
    if (server) server.close();
  }

  if (!canBindLoopback) {
    await invokeRoute('GET', '/entities?scope=roster');
    const t0 = performance.now();
    const res = await invokeRoute('GET', '/entities?scope=roster');
    const ms = performance.now() - t0;
    assert.strictEqual(res.status, 200);
    assert.ok(ms < 40, `Route GET /api/entities took ${ms.toFixed(1)}ms, expected < 40ms`);
    console.log(`[verifyEngineFeatures] Direct route GET /api/entities warm latency: ${ms.toFixed(2)}ms`);
  }
});
