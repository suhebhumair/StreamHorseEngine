const USER_AGENTS = [
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
];

function decodeEntities(str) {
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

function cleanTwitterHandle(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let clean = raw.trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    try {
      const url = new URL(clean);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length > 0) {
        clean = parts[0];
      }
    } catch {}
  }
  clean = clean.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim();
  return clean.length > 0 ? clean : null;
}

function parseTwitterFollowers(text) {
  if (!text || typeof text !== 'string') return null;
  const decoded = decodeEntities(text);

  // Match patterns like "18.2K Followers", "2,394 followers", "1.5M Followers"
  const match = decoded.match(/([\d][\d.,]*)\s*([kmb])?\s*(?:followers|follower|seguidores)\b/i);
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

async function scrapeTwitterAccount(handleOrUrl) {
  const clean = cleanTwitterHandle(handleOrUrl);
  if (!clean) return null;

  const targetUrl = `https://x.com/${encodeURIComponent(clean)}`;
  let lastError = null;

  for (const userAgent of USER_AGENTS) {
    try {
      const headers = {
        'User-Agent': userAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      };

      const response = await fetch(targetUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(12000),
      });

      if (response.status === 404) {
        const err = new Error('Twitter/X account not found (404)');
        err.status = 404;
        throw err;
      }

      if (response.status === 403 || response.status === 429 || response.status === 999) {
        const err = new Error(`Twitter/X bot wall/rate limited (${response.status})`);
        err.status = response.status;
        throw err;
      }

      if (!response.ok) continue;

      const html = await response.text();

      // 1. Check meta tags for follower count
      const metaRegex = /<meta\s+(?:name|property)=["']([^"']+)["']\s+content=["']([^"']*)["']/gi;
      let metaMatch;
      while ((metaMatch = metaRegex.exec(html))) {
        const prop = metaMatch[1].toLowerCase();
        const content = metaMatch[2];
        if (prop.includes('description') || prop.includes('data')) {
          const count = parseTwitterFollowers(content);
          if (count) return count;
        }
      }

      // 2. Check title tag: e.g. "Name (@handle) on X"
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      const titleText = (titleMatch ? titleMatch[1] : '').trim();
      if (
        titleText &&
        !/^(?:x|twitter|notice)$/i.test(titleText) &&
        !/not found|error|page doesn’t exist|javascript is not available/i.test(titleText)
      ) {
        // Confirmed active profile
        return { verifiedActive: true, handle: clean };
      }
    } catch (err) {
      lastError = err;
      if (err.status === 404 || err.status === 403 || err.status === 429 || err.status === 999) throw err;
    }
  }

  if (lastError && [404, 403, 429, 999].includes(lastError.status)) throw lastError;
  return null;
}

module.exports = {
  scrapeTwitterAccount,
  parseTwitterFollowers,
  cleanTwitterHandle
};
