const fs = require('fs');
const path = require('path');
const { scrapeTikTokFollowers } = require('../backend/src/scrapers/tiktok');
const { scrapeYouTubeFollowers } = require('../backend/src/scrapers/youtube');
const { scrapeFacebookFollowers } = require('../backend/src/scrapers/facebook');

const rawIg = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../output/new_creators_ig_raw.json'), 'utf8'));

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// Clean Facebook handle from bio or known handle
function getCandidateFbHandles(item) {
  const candidates = [item.handle];
  if (item.name && item.name.length > 2 && item.name.length < 40 && !item.name.includes('@')) {
    candidates.push(item.name.replace(/[^a-zA-Z0-9.\s]/g, '').trim().replace(/\s+/g, '.'));
  }
  const fbMatch = item.bio.match(/fb:\s*([^\s|•,]+)/i);
  if (fbMatch) candidates.unshift(fbMatch[1].trim());
  return [...new Set(candidates.filter(Boolean))];
}

async function run() {
  console.log(`Starting social discovery for ${rawIg.length} creators...`);
  const enriched = [];

  for (let i = 0; i < rawIg.length; i++) {
    const item = rawIg[i];
    console.log(`\n[${i + 1}/${rawIg.length}] Probing socials for "${item.name}" (@${item.handle})...`);

    const socials = {
      instagram: {
        handle: item.handle,
        followers: item.followers,
        url: `https://www.instagram.com/${item.handle}/`,
        source: 'verified'
      }
    };

    // 1. TikTok Check
    try {
      const ttFollowers = await scrapeTikTokFollowers(item.handle);
      if (typeof ttFollowers === 'number' && ttFollowers > 0) {
        socials.tiktok = {
          handle: item.handle,
          followers: ttFollowers,
          url: `https://www.tiktok.com/@${item.handle}`,
          source: 'verified'
        };
        console.log(`  ✓ TikTok: @${item.handle} (${ttFollowers} followers)`);
      }
    } catch (err) {
      // not found on TikTok
    }
    await sleep(200);

    // 2. YouTube Check
    try {
      const ytSubs = await scrapeYouTubeFollowers(item.handle);
      if (typeof ytSubs === 'number' && ytSubs >= 0) {
        socials.youtube = {
          handle: item.handle,
          followers: ytSubs,
          url: `https://www.youtube.com/@${item.handle}`,
          source: 'verified'
        };
        console.log(`  ✓ YouTube: @${item.handle} (${ytSubs} subs)`);
      }
    } catch (err) {
      // not found on YouTube
    }
    await sleep(200);

    // 3. Facebook Check
    const fbCandidates = getCandidateFbHandles(item);
    for (const fbHandle of fbCandidates) {
      try {
        const fbFollowers = await scrapeFacebookFollowers(fbHandle);
        if (typeof fbFollowers === 'number' && fbFollowers > 0) {
          socials.facebook = {
            handle: fbHandle,
            followers: fbFollowers,
            url: `https://www.facebook.com/${fbHandle}`,
            source: 'verified'
          };
          console.log(`  ✓ Facebook: ${fbHandle} (${fbFollowers} followers)`);
          break;
        }
      } catch (err) {
        // try next candidate
      }
    }
    await sleep(200);

    enriched.push({
      ...item,
      socials
    });
  }

  const outPath = path.resolve(__dirname, '../output/new_creators_discovered_socials.json');
  fs.writeFileSync(outPath, JSON.stringify(enriched, null, 2));
  console.log(`\nSocial discovery finished! Results saved to ${outPath}`);
}

run();
