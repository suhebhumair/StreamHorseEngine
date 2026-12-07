const { DESKTOP_USER_AGENTS } = require('../backend/src/scrapers/constants');

async function checkScripts() {
  const url = 'https://linktr.ee/streamhorsetv';
  const res = await fetch(url, { headers: { 'User-Agent': DESKTOP_USER_AGENTS[0] } });
  const html = await res.text();
  const scriptRegex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  let count = 0;
  while ((match = scriptRegex.exec(html)) !== null) {
    count++;
    const content = match[1];
    if (content.includes('instagram.com') || content.includes('youtube.com') || content.includes('tiktok.com') || content.includes('facebook.com')) {
      console.log(`Script ${count} matches social! Length: ${content.length}`);
      console.log(content.slice(0, 300));
    }
  }
  // Also check if any URLs in raw html
  const urlRegex = /https?:\/\/(?:www\.)?(?:instagram\.com|youtube\.com|tiktok\.com|facebook\.com|twitter\.com|x\.com)\/[a-zA-Z0-9_.@/-]+/gi;
  const rawUrls = html.match(urlRegex) || [];
  console.log('Raw social URLs in html:', [...new Set(rawUrls)]);
}

checkScripts();
