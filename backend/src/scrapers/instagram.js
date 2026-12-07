const { BOT_PREVIEW_USER_AGENTS: USER_AGENTS } = require('./constants');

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

function cleanInstagramHandle(raw) {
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
  const headers = {
    'User-Agent': userAgent,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  const sessionId = process.env.INSTAGRAM_SESSION_ID;
  if (sessionId) {
    headers['Cookie'] = `sessionid=${sessionId};`;
  }

  const response = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
    headers,
    signal: AbortSignal.timeout(15000),
  });

  if (response.status === 404) {
    const err = new Error('Instagram account not found (404)');
    err.status = 404;
    throw err;
  }

  // Check 302 Found redirect to login wall
  if (response.url && response.url.includes('/accounts/login')) {
    const err = new Error('Instagram login wall redirect (302)');
    err.status = 302;
    throw err;
  }

  if (response.status === 403 || response.status === 429 || response.status === 999) {
    const err = new Error(`Instagram bot wall/rate limited (${response.status})`);
    err.status = response.status;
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
  const clean = cleanInstagramHandle(handle);
  if (!clean || !isLikelyHandle(clean)) return null;

  const sessionId = process.env.INSTAGRAM_SESSION_ID;

  // 1. If session cookie is provided, attempt the direct Web Profile Info API
  if (sessionId) {
    try {
      const apiUrl = 'https://www.instagram.com/api/v1/users/web_profile_info/?username=' + encodeURIComponent(clean);
      const apiRes = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          'X-IG-App-ID': '936619743392459',
          'Accept': 'application/json',
          'Cookie': `sessionid=${sessionId};`
        },
        signal: AbortSignal.timeout(10000)
      });

      if (apiRes.status === 404) {
        const err = new Error('Instagram account not found (404)');
        err.status = 404;
        throw err;
      }

      if (apiRes.ok) {
        const json = await apiRes.json();
        const count = json?.data?.user?.edge_followed_by?.count;
        if (typeof count === 'number' && count >= 0) {
          return count;
        }
      }
    } catch (err) {
      if (err.status === 404) throw err;
      // Fall through to public HTML parsing if API fails
    }
  }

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
      if (err.status === 403 || err.status === 429 || err.status === 999 || err.status === 302) throw err;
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
  cleanInstagramHandle
};
