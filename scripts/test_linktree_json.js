const { DESKTOP_USER_AGENTS } = require('../backend/src/scrapers/constants');

async function testLinktreeJson() {
  const url = 'https://linktr.ee/streamhorsetv';
  const res = await fetch(url, { headers: { 'User-Agent': DESKTOP_USER_AGENTS[0] } });
  const html = await res.text();
  const nextDataMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (nextDataMatch) {
    const json = JSON.parse(nextDataMatch[1]);
    const links = json?.props?.pageProps?.links || [];
    console.log('Total links in __NEXT_DATA__:', links.length);
    for (const l of links) {
      console.log(`Link: title="${l.title}", url="${l.url}"`);
    }
    const socials = json?.props?.pageProps?.socialLinks || [];
    console.log('Social icons:', socials);
  } else {
    console.log('No __NEXT_DATA__ found');
  }
}

testLinktreeJson();
