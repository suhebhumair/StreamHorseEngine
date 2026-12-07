const { DESKTOP_USER_AGENTS } = require('../backend/src/scrapers/constants');

async function testFetchRedirect() {
  const url = 'https://patricktheminiaturehorse.com';
  const res = await fetch(url, {
    redirect: 'follow',
    headers: { 'User-Agent': DESKTOP_USER_AGENTS[0] }
  });
  console.log('Final URL:', res.url, 'Status:', res.status);
  const html = await res.text();
  console.log('HTML Length:', html.length);
  const matches = html.match(/https?:\/\/(?:www\.)?(?:instagram\.com|youtube\.com|tiktok\.com|facebook\.com|twitter\.com|x\.com)\/[a-zA-Z0-9_.@/-]+/gi) || [];
  console.log('Socials:', [...new Set(matches)]);
}

testFetchRedirect();
