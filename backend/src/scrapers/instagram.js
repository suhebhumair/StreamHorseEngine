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

function extractJsonLdFollowerCount(html) {
  if (!html || typeof html !== 'string') return null;
  const scriptRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = scriptRegex.exec(html))) {
    try {
      const data = JSON.parse(match[1]);
      const checkObj = (obj) => {
        if (!obj || typeof obj !== 'object') return null;
        if (obj.interactionStatistic) {
          const stats = Array.isArray(obj.interactionStatistic) ? obj.interactionStatistic : [obj.interactionStatistic];
          for (const s of stats) {
            if (s && s.interactionType && String(s.interactionType).includes('FollowAction') && s.userInteractionCount) {
              const count = parseInt(s.userInteractionCount, 10);
              if (Number.isFinite(count) && count > 0) return count;
            }
          }
        }
        if (obj.mainEntity) return checkObj(obj.mainEntity);
        return null;
      };
      const res = checkObj(data);
      if (res) return res;
    } catch {}
  }
  return null;
}

const RESERVED_HANDLES = new Set([
  'instagram', 'facebook', 'tiktok', 'youtube', 'twitter', 'threads',
  'www.instagram.com', 'instagram.com', 'http', 'https', 'null', 'undefined',
  'yes', 'no', 'true', 'false', 'is', 'can', 'with', 'also', 'user', 'profile',
  'username', 'around', 'days', 'recommend', 'times', 'retreats', 'permonth',
  'personal', 'personally', 'many', 'some', 'accounts', 'account', 'page'
]);

function isLikelyHandle(handle) {
  if (!handle || typeof handle !== 'string') return false;
  const clean = handle.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim().toLowerCase();
  if (clean.length < 2 || clean.length > 30) return false;
  if (clean.startsWith('http') || clean.includes('.com') || clean.includes('/')) return false;
  if (RESERVED_HANDLES.has(clean)) return false;
  if (/^(yes|no|na|nil|none)\b/i.test(clean)) return false;
  return /^[a-zA-Z0-9._]+$/.test(clean);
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

  // Check 302 Found redirect to login wall
  if (response.url && response.url.includes('/accounts/login')) {
    const err = new Error('Instagram login wall redirect (302)');
    err.status = 302;
    throw err;
  }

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

      // Check for login wall in content
      if (html.includes('accounts/login') && html.length < 5000) {
        lastError = new Error('Instagram login wall page');
        continue;
      }

      // 1. Try OpenGraph meta tags
      const descriptions = extractMetaDescriptions(html);
      for (const description of descriptions) {
        const count = parseOgFollowerCount(description);
        if (count) return count;
      }

      // 2. Try JSON-LD structured data fallback
      const jsonLdCount = extractJsonLdFollowerCount(html);
      if (jsonLdCount) return jsonLdCount;

      lastError = new Error('No follower count in OpenGraph tags or JSON-LD');
    } catch (err) {
      lastError = err;
      if (err.status === 429 || err.status === 302) throw err;
    }
  }

  if (lastError) throw lastError;
  return null;
}

module.exports = {
  scrapeInstagramFollowers,
  parseOgFollowerCount,
  extractMetaDescriptions,
  extractJsonLdFollowerCount,
  isLikelyHandle,
};
