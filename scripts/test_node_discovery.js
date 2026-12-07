const { DESKTOP_USER_AGENTS } = require('../backend/src/scrapers/constants');

async function testLinktree() {
  const url = 'https://linktr.ee/streamhorsetv';
  console.log(`Testing Linktree extraction for ${url}...`);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': DESKTOP_USER_AGENTS[0],
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });
    console.log('Status:', res.status);
    const html = await res.text();
    const linkRegex = /href=["'](https?:\/\/[^"']+)["']/gi;
    const links = [];
    let m;
    while ((m = linkRegex.exec(html)) !== null) {
      links.push(m[1]);
    }
    const socials = links.filter(u => /instagram|youtube|tiktok|facebook|twitter|linkedin/i.test(u));
    console.log('Found social links:', [...new Set(socials)]);
  } catch (err) {
    console.error('Error:', err);
  }
}

testLinktree();
