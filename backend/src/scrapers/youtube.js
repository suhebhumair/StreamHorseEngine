const { DESKTOP_USER_AGENTS: USER_AGENTS } = require('./constants');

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
        const subpages = new Set(['videos', 'shorts', 'streams', 'playlists', 'community', 'channels', 'about', 'featured']);
        if (parts[0] === 'channel' && parts[1]) {
          clean = parts[1];
        } else if ((parts[0] === 'c' || parts[0] === 'user') && parts[1]) {
          clean = parts[1];
        } else if (parts[0].startsWith('@')) {
          clean = parts[0];
        } else if (subpages.has(parts[parts.length - 1].toLowerCase()) && parts.length > 1) {
          clean = parts[parts.length - 2];
        } else {
          clean = parts[parts.length - 1];
        }
      }
    } catch {}
  }
  clean = clean.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim();
  return clean.length > 0 ? clean : null;
}

async function scrapeYouTubeFollowers(handleOrUrl) {
  const clean = cleanYouTubeHandle(handleOrUrl);
  if (!clean) return null;

  const isUcId = clean.startsWith('UC') && clean.length === 24;
  const candidateUrls = isUcId
    ? [`https://www.youtube.com/channel/${encodeURIComponent(clean)}`]
    : [
        `https://www.youtube.com/@${encodeURIComponent(clean)}`,
        `https://www.youtube.com/c/${encodeURIComponent(clean)}`,
        `https://www.youtube.com/user/${encodeURIComponent(clean)}`
      ];

  let lastError = null;
  let allReturned404 = true;

  for (const targetUrl of candidateUrls) {
    for (const userAgent of USER_AGENTS) {
      try {
        const response = await fetch(targetUrl, {
          method: 'GET',
          redirect: 'follow',
          headers: {
            'User-Agent': userAgent,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Cookie': 'CONSENT=YES+cb.20210328-17-p0.en+FX+417',
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
          },
          signal: AbortSignal.timeout(10000),
        });

        if (response.status === 404) {
          continue;
        }
        allReturned404 = false;

        if (response.status === 403 || response.status === 429 || response.status === 999) {
          const err = new Error(`YouTube protected/rate-limited (${response.status})`);
          err.status = response.status;
          throw err;
        }
        if (!response.ok) {
          continue;
        }

        const html = await response.text();

        // 1. Modern YouTube Channel Header (pageHeaderViewModel - 2024-2026)
        const metaPartsMatch = html.match(/"metadataParts"\s*:\s*\[\s*\{\s*"text"\s*:\s*\{\s*"content"\s*:\s*"([^"]+subscribers?)"\s*\}\s*,\s*"accessibilityLabel"\s*:\s*"([^"]+)"/i) ||
                               html.match(/"metadataParts"\s*:\s*\[\s*\{\s*"text"\s*:\s*\{\s*"content"\s*:\s*"([^"]+subscribers?)"\s*\}/i);
        if (metaPartsMatch) {
          const count = parseSubscriberString(metaPartsMatch[1]) || (metaPartsMatch[2] ? parseSubscriberString(metaPartsMatch[2]) : null);
          if (count) return count;
        }

        // 2. Channel header subtitle matching this specific handle (e.g. "@aspca • 48.2K subscribers")
        if (clean) {
          const subtitleRegex = new RegExp(`@${clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^"]*•[^"]*([\\d.,]+[kmb]?\\s*subscribers?)`, 'i');
          const subMatch = html.match(subtitleRegex);
          if (subMatch) {
            const count = parseSubscriberString(subMatch[1]);
            if (count) return count;
          }
        }

        // 3. Accessibility label in ytInitialData (c4TabbedHeaderRenderer)
        const accessMatch = html.match(/"subscriberCountText"\s*:\s*\{"accessibility"\s*:\s*\{"accessibilityData"\s*:\s*\{"label"\s*:\s*"([^"]+)"\}\}/i);
        if (accessMatch) {
          const count = parseSubscriberString(accessMatch[1]);
          if (count) return count;
        }

        // 4. Simple text in ytInitialData
        const simpleMatch = html.match(/"subscriberCountText"\s*:\s*\{"simpleText"\s*:\s*"([^"]+)"\}/i);
        if (simpleMatch) {
          const count = parseSubscriberString(simpleMatch[1]);
          if (count) return count;
        }

        // 5. Header-scoped subscriberCount
        const headerSnippet = html.match(/"header"\s*:\s*\{[\s\S]{1,2000}?"content"\s*:\s*"([^"]+subscribers?)"/i);
        if (headerSnippet) {
          const count = parseSubscriberString(headerSnippet[1]);
          if (count) return count;
        }

        // 6. Meta description tags (fallback)
        const metaMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i) ||
                          html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i);
        if (metaMatch) {
          const count = parseSubscriberString(metaMatch[1]);
          if (count) return count;
        }

        // 7. Confirm canonical channel presence even if subscriber count is hidden
        const canonicalMatch = html.match(/<link\s+rel=["']canonical["']\s+href=["'](https:\/\/www\.youtube\.com\/[^"']+)["']/i);
        const channelIdMatch = html.match(/"channelId"\s*:\s*"(UC[a-zA-Z0-9_-]{22})"/);
        if ((canonicalMatch && /\/channel\/UC|\/@/.test(canonicalMatch[1])) || channelIdMatch) {
          return {
            verifiedActive: true,
            canonicalUrl: canonicalMatch ? canonicalMatch[1] : response.url,
            channelId: channelIdMatch ? channelIdMatch[1] : null
          };
        }
      } catch (err) {
        lastError = err;
        if (err.status === 429 || err.status === 403 || err.status === 999) throw err;
      }
    }
  }

  if (allReturned404) {
    const err = new Error('YouTube channel not found (404)');
    err.status = 404;
    throw err;
  }

  if (lastError && (lastError.status === 429 || lastError.status === 403 || lastError.status === 999)) throw lastError;
  return null;
}

module.exports = {
  scrapeYouTubeFollowers,
  parseSubscriberString,
  cleanYouTubeHandle
};
