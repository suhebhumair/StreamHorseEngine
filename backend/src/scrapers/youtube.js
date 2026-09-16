const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
];

function parseSubscriberString(str) {
  if (!str || typeof str !== 'string') return null;

  // Match: "174K subscribers", "1.2M subscribers", "500 inscritos", "12,500 subscribers"
  const match = str.match(/([\d][\d.,]*)\s*([kmb])?\s*(?:subscribers|subscriber|inscritos|abonn[eé]s|abonnenten)?\b/i);
  if (!match) return null;

  const raw = match[1];
  const suffix = (match[2] || '').toUpperCase();
  let value;

  if (suffix) {
    const normalized = raw.includes(',') && !raw.includes('.')
      ? raw.replace(',', '.')
      : raw.replace(/,/g, '');
    value = parseFloat(normalized);
  } else {
    const stripped = raw.replace(/[^\d]/g, '');
    value = parseInt(stripped, 10);
  }

  if (!Number.isFinite(value) || value < 0) return null;

  if (suffix === 'K') value *= 1_000;
  if (suffix === 'M') value *= 1_000_000;
  if (suffix === 'B') value *= 1_000_000_000;

  const rounded = Math.round(value);
  return rounded > 0 ? rounded : null;
}

function cleanYouTubeHandle(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let clean = raw.trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    try {
      const url = new URL(clean);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length > 0) {
        clean = parts[parts.length - 1];
      }
    } catch {}
  }
  clean = clean.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim();
  return clean.length > 0 ? clean : null;
}

async function scrapeYouTubeFollowers(handleOrUrl) {
  const clean = cleanYouTubeHandle(handleOrUrl);
  if (!clean) return null;

  const targetUrl = clean.startsWith('UC') && clean.length === 24
    ? `https://www.youtube.com/channel/${encodeURIComponent(clean)}`
    : `https://www.youtube.com/@${encodeURIComponent(clean)}`;

  let lastError = null;

  for (const userAgent of USER_AGENTS) {
    try {
      const response = await fetch(targetUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': userAgent,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Sec-Fetch-Dest': 'document',
          'Sec-Fetch-Mode': 'navigate',
        },
        signal: AbortSignal.timeout(15000),
      });

      if (response.status === 404) {
        return null;
      }
      if (response.status === 429) {
        const err = new Error('YouTube rate limited (429)');
        err.status = 429;
        throw err;
      }
      if (!response.ok) {
        continue;
      }

      const html = await response.text();

      // 1. Accessibility label in ytInitialData
      const accessMatch = html.match(/"subscriberCountText"\s*:\s*\{"accessibility"\s*:\s*\{"accessibilityData"\s*:\s*\{"label"\s*:\s*"([^"]+)"\}\}/i);
      if (accessMatch) {
        const count = parseSubscriberString(accessMatch[1]);
        if (count) return count;
      }

      // 2. Simple text in ytInitialData
      const simpleMatch = html.match(/"subscriberCountText"\s*:\s*\{"simpleText"\s*:\s*"([^"]+)"\}/i);
      if (simpleMatch) {
        const count = parseSubscriberString(simpleMatch[1]);
        if (count) return count;
      }

      // 3. General regex pattern for subscribers in body/JSON
      const regexMatch = html.match(/([\d.,]+[kmb]?)\s*(?:subscribers|inscritos|abonnés|abonnenten)/i);
      if (regexMatch) {
        const count = parseSubscriberString(regexMatch[0]);
        if (count) return count;
      }

      // 4. Meta description tags
      const metaMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i) ||
                        html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i);
      if (metaMatch) {
        const count = parseSubscriberString(metaMatch[1]);
        if (count) return count;
      }
    } catch (err) {
      lastError = err;
      if (err.status === 429) throw err;
    }
  }

  if (lastError && lastError.status === 429) throw lastError;
  return null;
}

module.exports = {
  scrapeYouTubeFollowers,
  parseSubscriberString,
  cleanYouTubeHandle
};
