const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'streamhorse-livestreams-test-'));
const tempDbPath = path.join(tempRoot, 'network.db');
const sourceDbPath = path.resolve(__dirname, '../data/network.db');
if (fs.existsSync(sourceDbPath)) {
  fs.copyFileSync(sourceDbPath, tempDbPath);
}
process.env.STREAMHORSE_DB_PATH = tempDbPath;

const express = require('express');
const routes = require('../src/routes');
const db = require('../src/db');

test.after(() => {
  try { db.close(); } catch (_) {}
  fs.rmSync(tempRoot, { recursive: true, force: true });
});
const {
  WORLDS,
  get10WorldsDisplay,
  isChannelInCRM,
  generateStorylineInsight
} = require('../src/scrapers/youtube_worlds');
const {
  calculateHorseCreatorScore,
  MIN_HORSE_CREATOR_SCORE
} = require('../src/parser');
const {
  generateOverarchingRefreshBlog,
  generateWorldSpecificBlog,
  generateAICountdownShowScript
} = require('../src/blog_generator');

const app = express();
app.use(express.json());
app.use('/api', routes);

test('StreamHorse Engine - Subsystems, Performance & Scraper Validation', async (t) => {
  const server = app.listen(0);
  const port = server.address().port;

  t.after(() => {
    server.close();
  });

  await t.test('Fast Health Endpoint: GET /api/health responds with status ok and uptime', async () => {
    // Warm-up ping
    await fetch(`http://localhost:${port}/api/health`);

    const start = performance.now();
    const res = await fetch(`http://localhost:${port}/api/health`);
    const duration = performance.now() - start;

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.status, 'ok');
    assert.ok(typeof data.uptime === 'number');
    assert.ok(data.timestamp);
    assert.ok(duration < 40, `Warm health check took ${duration}ms, expected < 40ms`);
  });

  await t.test('Fast Batched Directory: GET /api/entities returns entities with mapped accounts', async () => {
    const res = await fetch(`http://localhost:${port}/api/entities?limit=25`);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.entities));
    assert.ok(data.entities.length > 0);
    assert.ok(typeof data.total === 'number');

    // Verify social_accounts are properly populated via batched mapping
    for (const ent of data.entities) {
      assert.ok(Array.isArray(ent.social_accounts), `Entity ${ent.name} missing social_accounts array`);
    }
  });

  await t.test('Livestream Subsystem: GET /api/livestreams and POST /api/livestreams/sync are cleanly deprecated (410)', async () => {
    const res = await fetch(`http://localhost:${port}/api/livestreams`);
    assert.strictEqual(res.status, 410);
    const data = await res.json();
    assert.strictEqual(data.status, 'deprecated');
    assert.ok(data.message.includes('streamHorseScraper'));

    const syncRes = await fetch(`http://localhost:${port}/api/livestreams/sync`, { method: 'POST' });
    assert.strictEqual(syncRes.status, 410);
    const syncData = await syncRes.json();
    assert.strictEqual(syncData.status, 'deprecated');
  });

  await t.test('Task 2: Strict 60/40 Split & 0% CRM Overlap in Discovery Pool', () => {
    const display = get10WorldsDisplay('2026-W45');
    assert.ok(display.worlds);

    for (const world of WORLDS) {
      const worldData = display.worlds[world];
      assert.ok(worldData, `World ${world} missing from display`);
      assert.strictEqual(worldData.displayed.length, 5, `World ${world} must display exactly 5 cards`);

      const trustedCards = worldData.displayed.filter(v => v.source_type === 'trusted');
      const discoveryCards = worldData.displayed.filter(v => v.source_type === 'discovery');

      assert.strictEqual(trustedCards.length, 3, `World ${world} must have 3 trusted cards`);
      assert.strictEqual(discoveryCards.length, 2, `World ${world} must have 2 discovery cards`);

      // Channel Diversity: 5 distinct channels per world
      const channelIds = new Set(worldData.displayed.map(v => (v.channel_id || v.channel_name).toLowerCase()));
      assert.strictEqual(channelIds.size, 5, `World ${world} has duplicate channels: ${worldData.displayed.map(v => v.channel_id)}`);

      // 0% CRM Bleed in Discovery Cards
      for (const disc of discoveryCards) {
        const inCRM = isChannelInCRM(disc.channel_id, disc.channel_name, disc.channel_url);
        assert.strictEqual(
          inCRM,
          false,
          `Discovery card "${disc.video_title}" by "${disc.channel_name}" (${disc.channel_id}) was found in CRM entities/socials!`
        );
      }
    }
  });

  await t.test('Task 3: Real Video Descriptions & Dynamic Narrative Insights', () => {
    const display = get10WorldsDisplay('2026-W45');
    for (const world of WORLDS) {
      for (const video of display.worlds[world].displayed) {
        assert.ok(video.video_description, `Video "${video.video_title}" missing real description`);
        assert.ok(video.video_description.length > 10, `Video description too short for "${video.video_title}"`);
        assert.ok(video.llm_observation, `Video "${video.video_title}" missing storyline insight`);
        assert.strictEqual(
          video.llm_observation.toLowerCase().includes('boilerplate'),
          false,
          'Observation contains boilerplate dummy text'
        );
      }
    }

    // Verify generateStorylineInsight extracts from description
    const insight = generateStorylineInsight({
      title: 'Grand Prix Showjumping Championship Round',
      channelName: 'Apex Vault',
      world: 'Compete',
      videoDescription: 'International riders compete over challenging 1.60m courses in an electric night arena.'
    });
    assert.ok(insight.score >= 5 && insight.score <= 10);
    assert.ok(insight.observation.length > 15);
    assert.ok(!insight.observation.toLowerCase().includes('boilerplate'));
  });

  await t.test('Task 3: Multi-Format Blog and Script Generation with Real Descriptions', async () => {
    const overarching = await generateOverarchingRefreshBlog('2026-W45', { useGemini: false });
    assert.ok(overarching.markdown.includes('# StreamHorse Weekly Top Picks: 10 Must-Watch Equestrian Videos'));
    assert.ok(overarching.markdown.includes('https://www.youtube.com/watch?v='));

    const worldBlog = await generateWorldSpecificBlog('Compete', '2026-W45', { useGemini: false });
    assert.ok(worldBlog.markdown.includes('Compete Channel:'));

    const script = await generateAICountdownShowScript('2026-W45', { useGemini: false });
    assert.ok(script.markdown.includes('SHOW OPEN: ENTERING STREAMHORSE WORLD'));
    assert.ok(script.markdown.includes('SHOW OUTRO: RETURNING FROM STREAMHORSE WORLD'));
  });

  await t.test('Task 4: Creator Scoring allows Racing & Betting Content without penalty', () => {
    assert.strictEqual(typeof MIN_HORSE_CREATOR_SCORE, 'number');
    assert.strictEqual(MIN_HORSE_CREATOR_SCORE, 40);

    const racingCandidate = calculateHorseCreatorScore({
      followers: 15000,
      posts: 80,
      bio: 'Professional Thoroughbred horse racing analyst, racehorse pedigrees and betting tips.',
      handle: 'equine_racing_edge',
      recentCaptions: [
        'Kentucky Derby contender breeze analysis and odds for thoroughbred runners',
        'Breeding evaluation of yearling thoroughbreds at the farm',
        'Race day handicapper notes and track condition updates for horse racing',
        'Morning gallops of champion racehorses at Belmont Park',
        'Paddock inspection of turf sprint racehorse runners'
      ],
      videoCount: 5
    });

    assert.strictEqual(racingCandidate.passed, true, `Racing candidate failed: ${racingCandidate.reason}`);
    assert.ok(racingCandidate.score >= MIN_HORSE_CREATOR_SCORE);
    assert.ok(racingCandidate.bioScore > 0);
  });
});
