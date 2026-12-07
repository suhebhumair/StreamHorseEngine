const { BOT_PREVIEW_USER_AGENTS, DESKTOP_USER_AGENTS } = require('./constants');
const USER_AGENTS = [BOT_PREVIEW_USER_AGENTS[0], DESKTOP_USER_AGENTS[0]];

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

function cleanFacebookHandle(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let clean = raw.trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    try {
      const url = new URL(clean);
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length > 0) {
        // If it's something like /profile.php?id=123
        if (parts[0] === 'profile.php' && url.searchParams.get('id')) {
          clean = `profile.php?id=${url.searchParams.get('id')}`;
        } else if (parts[0] === 'people' || parts[0] === 'pages') {
          clean = parts[1] || parts[0];
        } else {
          clean = parts[0];
        }
      }
    } catch {}
  }
  clean = clean.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim();
  return clean.length > 0 ? clean : null;
}

function parseFacebookFollowers(text) {
  if (!text || typeof text !== 'string') return null;
  const decoded = decodeEntities(text);

  // Matches: "11,931 followers", "11.5K followers", "24,673 followers", "5,459 likes", "1.2M followers"
  const match = decoded.match(/([\d][\d.,]*)\s*([kmb])?\s*(?:followers|follower|likes|like|seguidores)\b/i);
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

async function scrapeFacebookFollowers(handleOrUrl) {
  const clean = cleanFacebookHandle(handleOrUrl);
  if (!clean) return null;

  const targetUrl = clean.startsWith('profile.php')
    ? `https://www.facebook.com/${clean}`
    : `https://www.facebook.com/${encodeURIComponent(clean)}`;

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
        },
        signal: AbortSignal.timeout(12000),
      });

      if (response.status === 404) {
        const err = new Error('Facebook profile not found (404)');
        err.status = 404;
        throw err;
      }

      if (response.status === 403 || response.status === 429 || response.status === 999) {
        const err = new Error(`Facebook bot wall/rate limited (${response.status})`);
        err.status = response.status;
        throw err;
      }

      if (!response.ok) continue;

      const html = await response.text();

      // Check if redirected to standard login or 404
      if (response.url && (response.url.includes('/login') || response.url.includes('/help'))) {
        continue;
      }

      // 1. Check OpenGraph description meta tag
      const metaRegex = /<meta\s+(?:name|property)=["'](?:og:)?description["']\s+content=["']([^"']+)["']/gi;
      let metaMatch;
      while ((metaMatch = metaRegex.exec(html))) {
        const count = parseFacebookFollowers(metaMatch[1]);
        if (count) return count;
      }

      // 2. Check general description or body regex
      const bodyMatch = html.match(/([\d][\d.,]*\s*[kmb]?\s*(?:followers|likes)\b)/i);
      if (bodyMatch) {
        const count = parseFacebookFollowers(bodyMatch[0]);
        if (count) return count;
      }

      // Profile exists (status 200) but follower numbers are hidden
      // If title exists and is not generic "Facebook" or "Page Not Found" / "log in", return confirmation
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      const ogTitleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
      const titleText = (titleMatch ? titleMatch[1] : '').trim();
      const hasSpecificTitle = titleText && !/^(?:facebook|log in to facebook|welcome to facebook|page not found|error)$/i.test(titleText) && !/not found|log in/i.test(titleText);
      const hasOgTitle = ogTitleMatch && ogTitleMatch[1] && !/^(?:facebook|log in)$/i.test(ogTitleMatch[1].trim());

      if (hasSpecificTitle || hasOgTitle) {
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
  scrapeFacebookFollowers,
  parseFacebookFollowers,
  cleanFacebookHandle
};
