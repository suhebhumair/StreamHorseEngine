const USER_AGENTS = [
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
];

function parseTikTokCount(str) {
  if (!str) return null;
  if (typeof str === 'number') return str > 0 ? Math.round(str) : null;
  if (typeof str !== 'string') return null;

  const match = str.match(/([\d][\d.,]*)\s*([kmb])?\s*(?:followers|follower)?\b/i);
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

function cleanTikTokHandle(raw) {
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

async function scrapeTikTokFollowers(handleOrUrl) {
  const clean = cleanTikTokHandle(handleOrUrl);
  if (!clean) return null;

  const targetUrl = `https://www.tiktok.com/@${encodeURIComponent(clean)}`;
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

      if (response.status === 404) return null;
      if (response.status === 429) {
        const err = new Error('TikTok rate limited (429)');
        err.status = 429;
        throw err;
      }

      const finalUrl = response.url || '';
      if (finalUrl.includes('/login') || finalUrl.includes('/verify/')) {
        const err = new Error('TikTok captcha/login wall redirect');
        err.status = 302;
        throw err;
      }

      if (!response.ok) continue;

      const html = await response.text();

      // 1. Check for followerCount in __UNIVERSAL_DATA_FOR_REHYDRATION__ script or JSON
      const universalMatch = html.match(/<script\s+id=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i);
      if (universalMatch) {
        try {
          const parsed = JSON.parse(universalMatch[1]);
          const stats = parsed?.['__DEFAULT_SCOPE__']?.['webapp.user-detail']?.userInfo?.stats;
          if (stats && Number.isFinite(stats.followerCount)) {
            return stats.followerCount;
          }
        } catch {}
      }

      // 2. Direct regex match on followerCount in JSON
      const jsonCountMatch = html.match(/"followerCount"\s*:\s*(\d+)/i);
      if (jsonCountMatch) {
        const count = parseInt(jsonCountMatch[1], 10);
        if (Number.isFinite(count) && count >= 0) return count;
      }

      // 3. SIGI_STATE or alternative script JSON
      const sigiMatch = html.match(/<script\s+id=["']SIGI_STATE__["'][^>]*>([\s\S]*?)<\/script>/i);
      if (sigiMatch) {
        try {
          const parsed = JSON.parse(sigiMatch[1]);
          const userModule = parsed?.UserModule?.stats;
          if (userModule) {
            const firstKey = Object.keys(userModule)[0];
            if (firstKey && userModule[firstKey]?.followerCount !== undefined) {
              return parseInt(userModule[firstKey].followerCount, 10);
            }
          }
        } catch {}
      }

      // 4. Meta description fallback
      const metaMatch = html.match(/<meta\s+(?:name|property)=["'](?:og:)?description["']\s+content=["']([^"']+)["']/i);
      if (metaMatch) {
        const count = parseTikTokCount(metaMatch[1]);
        if (count) return count;
      }
    } catch (err) {
      lastError = err;
      if (err.status === 429 || err.status === 302) throw err;
    }
  }

  if (lastError && (lastError.status === 429 || lastError.status === 302)) throw lastError;
  return null;
}

module.exports = {
  scrapeTikTokFollowers,
  parseTikTokCount,
  cleanTikTokHandle
};
