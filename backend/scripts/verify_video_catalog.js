const fs = require('fs');
const path = require('path');

const seedPath = path.join(__dirname, '../data/seed_videos.json');
const discPath = path.join(__dirname, '../data/verified_discovery_catalog.json');

const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
const disc = JSON.parse(fs.readFileSync(discPath, 'utf8'));

const allVideos = [];
const seenIds = new Set();

for (const v of seed) {
  if (!seenIds.has(v.video_id)) {
    seenIds.add(v.video_id);
    allVideos.push({ ...v, catalog: 'seed' });
  }
}

for (const [w, list] of Object.entries(disc)) {
  for (const v of list) {
    if (!seenIds.has(v.video_id)) {
      seenIds.add(v.video_id);
      allVideos.push({ ...v, world_name: w, catalog: 'discovery' });
    }
  }
}

console.log(`Checking ${allVideos.length} unique video IDs across seed and discovery catalogs...`);

async function verifyAll() {
  const failed = [];
  const verified = [];
  let index = 0;

  // Run in chunks of 10 concurrently
  const chunkSize = 10;
  for (let i = 0; i < allVideos.length; i += chunkSize) {
    const chunk = allVideos.slice(i, i + chunkSize);
    const promises = chunk.map(async (v) => {
      try {
        const url = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${v.video_id}&format=json`;
        const res = await fetch(url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
          },
          signal: AbortSignal.timeout(5000)
        });
        if (res.ok) {
          const data = await res.json();
          verified.push({
            id: v.video_id,
            title: data.title || v.video_title,
            author_name: data.author_name || v.channel_name,
            author_url: data.author_url || v.channel_url,
            world: v.world_name,
            catalog: v.catalog
          });
        } else {
          failed.push({ id: v.video_id, world: v.world_name, status: res.status });
        }
      } catch (err) {
        failed.push({ id: v.video_id, world: v.world_name, error: err.message });
      }
    });
    await Promise.all(promises);
    process.stdout.write(`Verified ${Math.min(i + chunkSize, allVideos.length)}/${allVideos.length}...\r`);
  }

  console.log(`\nVerification complete!`);
  console.log(`Total verified OK: ${verified.length}`);
  console.log(`Total failed: ${failed.length}`);
  if (failed.length > 0) {
    console.log('Failed videos:', failed);
  }
}

verifyAll();
