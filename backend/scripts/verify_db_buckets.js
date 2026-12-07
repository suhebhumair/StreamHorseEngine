const db = require('../src/db');

const rows = db.prepare('SELECT id, video_id, world_name, video_title FROM youtube_buckets').all();

async function checkAll() {
  const failed = [];
  const ok = [];
  for (let i = 0; i < rows.length; i += 20) {
    const chunk = rows.slice(i, i + 20);
    await Promise.all(chunk.map(async (r) => {
      try {
        const res = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${r.video_id}&format=json`, {
          signal: AbortSignal.timeout(5000)
        });
        if (res.ok) {
          ok.push(r.video_id);
        } else {
          failed.push({ id: r.id, video_id: r.video_id, title: r.video_title, status: res.status });
        }
      } catch (e) {
        failed.push({ id: r.id, video_id: r.video_id, title: r.video_title, error: e.message });
      }
    }));
  }
  console.log(`Checked ${rows.length} videos. OK: ${ok.length}, Failed: ${failed.length}`);
  if (failed.length > 0) {
    console.log('Failed:', failed);
  }
}
checkAll();
