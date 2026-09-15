const USER_AGENTS = [
  'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  'WhatsApp/2.23.8.76',
  'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'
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

function extractMetaDescriptions(html) {
  const values = [];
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
    if (name === 'og:description' || name === 'description' || name === 'twitter:description') {
      values.push(decodeEntities(contentMatch[1]));
    }
  }
  return values;
}

function parseOgFollowerCount(description) {
  if (!description || typeof description !== 'string') return null;

  const match = description.match(
    /([\d][\d.,]*)\s*([kmb])?\s*(?:\+|plus)?\s*followers\b/i
  );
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
  if (rounded <= 0) return null;
  return rounded;
}

const RESERVED_HANDLES = new Set([
  'instagram', 'facebook', 'tiktok', 'youtube', 'twitter', 'threads',
  'www.instagram.com', 'instagram.com', 'http', 'https', 'null', 'undefined',
  'yes', 'no', 'is', 'can', 'with', 'also', 'user', 'profile'
]);

function isLikelyHandle(handle) {
  if (!handle || typeof handle !== 'string') return false;
  const clean = handle.replace(/^[@#]+/, '').trim().toLowerCase();
  if (clean.startsWith('http') || clean.includes('.com') || clean.includes('/')) return false;
  if (RESERVED_HANDLES.has(clean)) return false;
  return /^[a-zA-Z0-9._]{2,30}$/.test(clean);
}

async function fetchProfileHtml(url, userAgent) {
  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent': userAgent,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(15000),
  });

  if (response.status === 429) {
    const err = new Error('Instagram rate limited (429)');
    err.status = 429;
    throw err;
  }

  if (!response.ok) {
    const err = new Error('Instagram HTTP ' + response.status);
    err.status = response.status;
    throw err;
  }

  return response.text();
}

async function scrapeInstagramFollowers(handle) {
  if (!isLikelyHandle(handle)) return null;
  const clean = handle.replace(/^@/, '').trim();
  const url = 'https://www.instagram.com/' + encodeURIComponent(clean) + '/';

  let lastError = null;
  for (const userAgent of USER_AGENTS) {
    try {
      const html = await fetchProfileHtml(url, userAgent);
      const descriptions = extractMetaDescriptions(html);
      for (const description of descriptions) {
        const count = parseOgFollowerCount(description);
        if (count) return count;
      }
      lastError = new Error('No follower count in OpenGraph tags');
    } catch (err) {
      lastError = err;
      if (err.status === 429) throw err;
    }
  }

  if (lastError) throw lastError;
  return null;
}

module.exports = {
  scrapeInstagramFollowers,
  parseOgFollowerCount,
  extractMetaDescriptions,
  isLikelyHandle,
};
