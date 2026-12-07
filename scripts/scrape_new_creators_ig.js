const fs = require('fs');
const path = require('path');
const { BOT_PREVIEW_USER_AGENTS } = require('../backend/src/scrapers/constants');
const { parseOgFollowerCount, cleanInstagramHandle } = require('../backend/src/scrapers/instagram');

const handles = [
  'celinepaolini',
  'turkiyeatciftlikleri',
  'keo_pferdereitenhurghada',
  'meamo_horse_stable',
  'tenutagiuliva',
  'horseriding_hurghada',
  'pferdetouren_in_agypten',
  'maneggiotankavillasimius',
  'ridetolive_egypt',
  'meurreddus_sardegna_escursioni',
  'alessia2797',
  'polinarinaldi',
  'by_polinarinaldi',
  'tequieropachamama',
  'ketti_horse',
  'john.wayne.91',
  'd_kashenko_',
  'worldride_expeditions',
  'jaincie',
  'egyiptomi_kalandok',
  '_ambrapassioni_',
  'horseridingitaly',
  'wildones.ride',
  'yalla_riding_hurghada',
  'vibes_horses',
  'lisalin_eq',
  'diana.leisering',
  'diana_horsemedia',
  '0mar__askar',
  'royal_red_sea_rides',
  'lana_boska',
  'spirit_riders_',
  'chriswaldhaus',
  'cascadetrails_jt',
  'mvr.joshua.tree',
  'arda_horses',
  'aleksandracherubini',
  'jockey_manon',
  'fulltiltjousting',
  'zeyad.elbaz.50',
  'braveheartsriding',
  'natalia_kruglenya',
  'zhanna_68_tmb',
  'equuslivesmatter',
  'q.equestrian.md',
  'justflyawayoliwia',
  'abdo_saber_reiten',
  'justine.dgnt_',
  'sand_and_saddle_horse_riding',
  'cavalcanti.d.abruzzo',
  'retrosia',
  'healthy_dori',
  'leraamour',
  'dustandreinstravel',
  'naturaepoesia',
  'sanclemhorses',
  'katya_prokatit_',
  'da_nie_la____',
  'elherbawy_',
  'ninahorsegirl',
  '_elisabethome_',
  'paolaa.ri',
  'marti.farolfi',
  'ftorkova.e',
  'duaygu_'
];

function decodeEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

async function fetchIgProfile(handle) {
  const url = `https://www.instagram.com/${handle}/`;
  for (const ua of BOT_PREVIEW_USER_AGENTS) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': ua,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9'
        },
        signal: AbortSignal.timeout(10000)
      });

      if (res.status === 404) {
        return { handle, status: 404, error: 'Not Found' };
      }

      if (!res.ok) continue;

      const html = await res.text();
      let title = '';
      let ogDescription = '';
      let metaDescription = '';

      const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
      if (titleMatch) title = decodeEntities(titleMatch[1].trim());

      const metaRegex = /<meta\b[^>]*>/gi;
      let tagMatch;
      while ((tagMatch = metaRegex.exec(html))) {
        const tag = tagMatch[0];
        const name = (
          (tag.match(/\bproperty\s*=\s*["']([^"']+)["']/i) || [])[1] ||
          (tag.match(/\bname\s*=\s*["']([^"']+)["']/i) || [])[1] ||
          ''
        ).toLowerCase();
        const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
        if (!contentMatch) continue;
        const val = decodeEntities(contentMatch[1]);
        if (name === 'og:description') ogDescription = val;
        if (name === 'description') metaDescription = val;
      }

      const followerCount = parseOgFollowerCount(ogDescription) || parseOgFollowerCount(metaDescription);

      // Extract display name from title or description
      // Title usually: "Name (@handle) • Instagram photos and videos"
      let name = handle;
      const nameMatch = title.match(/^(.+?)\s*\(@[a-zA-Z0-9._]+\)/i);
      if (nameMatch) {
        name = nameMatch[1].trim();
      }

      // Extract bio from metaDescription:
      // Typically: "866K Followers, 1,012 Following, 823 Posts - Céline Paolini (@celinepaolini) on Instagram: "pianist, composer, equestrian \n💌 contact@celinepaolini.org""
      let bio = '';
      const bioMatch = metaDescription.match(/on Instagram:\s*["']?([\s\S]*?)["']?$/i);
      if (bioMatch) {
        bio = bioMatch[1].trim();
      }

      return {
        handle,
        status: 200,
        name,
        title,
        followers: followerCount || 0,
        ogDescription,
        metaDescription,
        bio
      };
    } catch (err) {
      // try next UA
    }
  }
  return { handle, status: 500, error: 'Failed across all user agents' };
}

async function run() {
  console.log(`Starting scrape for ${handles.length} Instagram handles...`);
  const results = [];
  for (let i = 0; i < handles.length; i++) {
    const handle = handles[i];
    process.stdout.write(`[${i + 1}/${handles.length}] Scraping ${handle}... `);
    const res = await fetchIgProfile(handle);
    if (res.status === 200) {
      console.log(`OK! Name: "${res.name}", Followers: ${res.followers}`);
    } else {
      console.log(`ERR (${res.status || res.error})`);
    }
    results.push(res);
    // Be polite with rate limits
    await new Promise(r => setTimeout(r, 600));
  }

  const outDir = path.resolve(__dirname, '../output');
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'new_creators_ig_raw.json'), JSON.stringify(results, null, 2));
  console.log(`\nDone! Saved ${results.length} results to output/new_creators_ig_raw.json`);
}

run();
