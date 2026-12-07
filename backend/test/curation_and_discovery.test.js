const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'streamhorse-curation-test-'));
const tempDbPath = path.join(tempRoot, 'network.db');
const sourceDbPath = path.resolve(__dirname, '../data/network.db');
if (fs.existsSync(sourceDbPath)) {
  fs.copyFileSync(sourceDbPath, tempDbPath);
}
process.env.STREAMHORSE_DB_PATH = tempDbPath;

const db = require('../src/db');

after(() => {
  try { db.close(); } catch (_) {}
  fs.rmSync(tempRoot, { recursive: true, force: true });
});
const { calculateHorseCreatorScore, computeHorseCreatorScore, deriveWorldTags, deriveNicheTags, passesEquineGate, STRICT_EQUINE_TERMS } = require('../src/parser');
const {
  WORLDS,
  get10WorldsDisplay,
  starVideoForWeek,
  swapSingleCard,
  refreshWorldBatch,
  seedCurationQueue,
  isChannelBlocked
} = require('../src/scrapers/youtube_worlds');
const {
  generateOverarchingRefreshBlog,
  generateWorldSpecificBlog,
  generateAICountdownShowScript
} = require('../src/blog_generator');

describe('Phase 3: 100-Point Tourist Filter & Boundary', () => {
  it('Rejects candidate below minimum floor (< 500 followers or < 5 posts)', () => {
    const res = calculateHorseCreatorScore({
      followers: 350,
      posts: 20,
      bio: 'Equestrian lover 🐴'
    });
    assert.strictEqual(res.passed, false);
    assert.strictEqual(res.score, 0);
  });

  it('Hard rejects candidate with disqualified keywords (hobbyhorse, starstable)', () => {
    const res = calculateHorseCreatorScore({
      followers: 12000,
      posts: 50,
      bio: 'Hobbyhorsing champion & starstable edits!'
    });
    assert.strictEqual(res.passed, false);
    assert.strictEqual(res.score, 0);
    assert.ok(res.reason.toLowerCase().includes('disqualified'));
  });

  it('Hard rejects tourist with <= 2 horse posts in last 12', () => {
    const res = calculateHorseCreatorScore({
      followers: 8500,
      posts: 30,
      bio: 'Lifestyle & travel influencer',
      handle: 'travel_lover',
      recentCaptions: ['Beach sunset', 'Cocktails in Cabo', 'Horse riding on the beach', 'Airport fit', 'Hotel tour']
    });
    assert.strictEqual(res.passed, false);
    assert.strictEqual(res.score, 0);
  });

  it('Awards full points to legitimate equestrian video creator', () => {
    const res = calculateHorseCreatorScore({
      followers: 9500,
      posts: 45,
      bio: 'FEI Dressage Rider & Trainer | Warmbloods | Clinics 🐴',
      handle: 'dressage_pro_equine',
      recentCaptions: [
        'Canter half pass practice', 'Piaffe clinic notes', 'Stallion prep',
        'Morning barn chores', 'Competition warmup routine', 'Trail recovery ride',
        'Working on straightness', 'Grand Prix highlights', 'Equine bodywork day',
        'Showjumping schooling round', 'Equestrian horsemanship clinic'
      ],
      videoCount: 6
    });
    assert.strictEqual(res.passed, true);
    assert.strictEqual(res.score, 100);
    assert.strictEqual(res.bioScore, 40);
    assert.strictEqual(res.postScore, 50);
    assert.strictEqual(res.videoScore, 10);
  });
});

describe('Phase 4: 10 Worlds YouTube Curation Engine', () => {
  before(() => {
    // Ensure clean known state for test run
    seedCurationQueue('2026-W45');
  });

  it('Verifies all videos in youtube_buckets are real 11-character IDs without mock strings', () => {
    const allVideos = db.prepare('SELECT video_id, video_title, channel_name FROM youtube_buckets').all();
    assert.ok(allVideos.length >= 150, `Expected at least 150 videos, got ${allVideos.length}`);
    for (const v of allVideos) {
      assert.strictEqual(v.video_id.length, 11, `Expected 11-char video_id, got "${v.video_id}"`);
      assert.ok(/^[A-Za-z0-9_-]{11}$/.test(v.video_id), `Invalid YouTube video ID format: "${v.video_id}"`);
      assert.strictEqual(/^(Compete|Fun|Train|Work|Life|Breed|Adventure|Purpose|Heal|Art)_/i.test(v.video_id), false, `Video ID contains mock prefix: "${v.video_id}"`);
      assert.strictEqual(v.video_id.toLowerCase().includes('fresh'), false, `Video ID contains mock prefix: "${v.video_id}"`);
      // Strict equine gate check
      const equineOk = passesEquineGate(v.video_title) || passesEquineGate(v.channel_name);
      assert.ok(equineOk, `Video "${v.video_title}" by "${v.channel_name}" failed strict equine gate`);
    }
  });

  it('Maintains the 10 Worlds and verifies 60/40 Split structure', () => {
    assert.strictEqual(WORLDS.length, 10);
    const display = get10WorldsDisplay('2026-W45');
    assert.ok(display.worlds);
    assert.ok(display.worlds.Compete);
    assert.strictEqual(display.worlds.Compete.displayed.length, 5);
    assert.strictEqual(display.worlds.Compete.trustedCount, 3);
    assert.strictEqual(display.worlds.Compete.discoveryCount, 2);
  });

  it('Enforces blocklist exclusion (HORSEGLOBAL TV & Horse + Humane Society)', () => {
    assert.strictEqual(isChannelBlocked('HORSEGLOBAL TV'), true);
    assert.strictEqual(isChannelBlocked('Horse + Humane Society'), true);
    assert.strictEqual(isChannelBlocked('feichannel'), false);
  });

  it('Stars and unstars video cleanly', () => {
    const sample = db.prepare("SELECT video_id FROM youtube_buckets WHERE world_name = 'Compete' LIMIT 1").get();
    assert.ok(sample && sample.video_id);
    const starRes = starVideoForWeek(sample.video_id);
    assert.strictEqual(starRes.success, true);
    assert.strictEqual(starRes.isStarred, true);
    // Unstar to restore clean state
    const unstarRes = starVideoForWeek(sample.video_id);
    assert.strictEqual(unstarRes.success, true);
    assert.strictEqual(unstarRes.isStarred, false);
  });

  it('Verifies backup queue depth is at least 10 reserve videos per world', () => {
    for (const world of WORLDS) {
      const queuedCount = db.prepare(`
        SELECT COUNT(*) as count FROM youtube_buckets
        WHERE world_name = ? AND week_batch = '2026-W45' AND status = 'queued'
      `).get(world).count;
      assert.ok(queuedCount >= 10, `Expected at least 10 queued videos for ${world}, got ${queuedCount}`);
    }
  });

  it('Performs single-card swap seamlessly with real 11-char replacement', () => {
    const sample = db.prepare("SELECT video_id FROM youtube_buckets WHERE world_name = 'Compete' AND status = 'displayed' LIMIT 1").get();
    assert.ok(sample && sample.video_id);
    const swapRes = swapSingleCard(sample.video_id);
    assert.strictEqual(swapRes.success, true);
    const replacement = swapRes.new_video || swapRes.newVideo;
    assert.ok(replacement);
    assert.strictEqual(replacement.video_id.length, 11);
    assert.ok(/^[A-Za-z0-9_-]{11}$/.test(replacement.video_id));
    assert.strictEqual(replacement.video_id.includes('fresh'), false);
    // Restore swapped cards back so subsequent test runs are idempotent
    db.prepare("UPDATE youtube_buckets SET status = 'displayed' WHERE video_id = ?").run(sample.video_id);
    db.prepare("UPDATE youtube_buckets SET status = 'queued' WHERE video_id = ?").run(replacement.video_id);
  });

  it('Circular fallback prevents shuffle dead-end when queue is exhausted', () => {
    // Repeatedly shuffle a bucket to test circular recycling
    const shuffle1 = refreshWorldBatch('Fun', '2026-W45');
    assert.strictEqual(shuffle1.success, true);
    assert.strictEqual(shuffle1.display.displayed.length, 5);

    const shuffle2 = refreshWorldBatch('Fun', '2026-W45');
    assert.strictEqual(shuffle2.success, true);
    assert.strictEqual(shuffle2.display.displayed.length, 5);

    const shuffle3 = refreshWorldBatch('Fun', '2026-W45');
    assert.strictEqual(shuffle3.success, true);
    assert.strictEqual(shuffle3.display.displayed.length, 5);
  });
});

describe('Phase 5: Push-Button 11-Blog & AI Script Generator', () => {
  it('Generates Overarching Top Picks Refresh Blog with Trending Stories retention footer and direct watch links', async () => {
    const blog = await generateOverarchingRefreshBlog('2026-W45', { useGemini: false });
    assert.ok(blog.title);
    assert.ok(blog.html.includes('Trending Stories Across StreamHorse World'));
    assert.ok(blog.markdown.includes('Trending Stories Across StreamHorse World'));
    assert.ok(blog.html.includes('https://www.youtube.com/watch?v='));
  });

  it('Generates World-Specific SEO Blog with embedded video player sections and dynamic cross-world footer', async () => {
    const blog = await generateWorldSpecificBlog('Compete', '2026-W45', { useGemini: false });
    assert.ok(blog.title.includes('Compete'));
    assert.ok(blog.html.includes('Trending Stories Across StreamHorse World'));
    // Dynamic footer cross-world check: should not recommend Compete inside the Compete blog
    const footerMd = blog.markdown.slice(blog.markdown.indexOf('## Trending Stories Across StreamHorse World'));
    assert.strictEqual(footerMd.includes('[Compete Channel]'), false);
    assert.ok(footerMd.includes('Explore more free across [StreamHorse World]'));
  });

  it('Generates 5-Minute AI Countdown Show Script with 5 cues and StreamHorse World template', async () => {
    const script = await generateAICountdownShowScript('2026-W45', { useGemini: false });
    assert.ok(script.title.includes('Countdown Show Script'));
    assert.ok(script.html.includes('SHOW OPEN: ENTERING STREAMHORSE WORLD'));
    assert.ok(script.html.includes('StreamHorse World'));
    assert.ok(script.html.includes('#10: '));
    assert.ok(script.html.includes('#1: '));

    // Check all 5 structured cues
    assert.ok(script.markdown.includes('[CHANNEL REVEAL & AI VISUAL PROMPT] (3–5s):'));
    assert.ok(script.markdown.includes('[SHOW & CREATOR INTRO] (8–10s):'));
    assert.ok(script.markdown.includes('[CLIP MARKER & MANDATORY CREDIT] (8–10s):'));
    assert.ok(script.markdown.includes('[THE STREAMHORSE OBSERVATION] (5–8s):'));
    assert.ok(script.markdown.includes('[CALL TO ACTION] (2s):'));
    assert.ok(script.markdown.includes('Watch the full episode on YouTube—link in description below.'));

    // Verify professional copy (no informal slang or team names)
    assert.strictEqual(script.html.includes('Lewis'), false);
    assert.strictEqual(script.markdown.includes('Lewis'), false);
    assert.ok(script.html.includes('AI Review Reminder:'));
    assert.ok(script.markdown.includes('AI Review Reminder:'));

    // Check exact region-specific AI prompts
    assert.ok(script.markdown.includes('Grand championship stadium at golden hour with national flags flying'));
    assert.ok(script.markdown.includes('Misty round pen at dawn'));
    assert.ok(script.markdown.includes('Cinematic equestrian studio where galloping horses and classical dressage movements blend into living art'));
  });
});
