const { scrapeTikTokFollowers } = require('../backend/src/scrapers/tiktok');
const { scrapeYouTubeFollowers } = require('../backend/src/scrapers/youtube');
const { scrapeFacebookFollowers } = require('../backend/src/scrapers/facebook');

async function testDiscovery() {
  const testHandles = [
    'celinepaolini',
    'turkiyeatciftlikleri',
    'fulltiltjousting',
    'braveheartsriding',
    'dustandreinstravel'
  ];

  for (const h of testHandles) {
    console.log(`\n--- Checking ${h} ---`);
    try {
      const tt = await scrapeTikTokFollowers(h);
      console.log(`TikTok @${h}:`, tt);
    } catch(e) {
      console.log(`TikTok @${h}: not found (${e.message})`);
    }

    try {
      const yt = await scrapeYouTubeFollowers(h);
      console.log(`YouTube @${h}:`, yt);
    } catch(e) {
      console.log(`YouTube @${h}: not found (${e.message})`);
    }

    try {
      const fb = await scrapeFacebookFollowers(h);
      console.log(`Facebook ${h}:`, fb);
    } catch(e) {
      console.log(`Facebook ${h}: not found (${e.message})`);
    }
  }
}

testDiscovery();
