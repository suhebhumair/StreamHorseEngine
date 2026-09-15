function extractCleanHandle(text, platform) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  if (['n/a', 'na', 'none', 'no', '-', 'nil', 'not really', 'not active', 'not currently', 'private', 'personal', 'unknown', '0', '/'].includes(lower)) {
    return null;
  }

  // Common noise / non-handle words
  const skipWords = new Set([
    'yes', 'no', 'have', 'followers', 'follower', 'subs', 'subscribers', 'views', 'view',
    'impressions', 'monthly', 'average', 'approximately', 'approx', 'about',
    'page', 'account', 'handle', 'and', 'on', 'per', 'month', 'k', 'm', 'plus',
    'not', 'only', 'just', 'time', 'was', 'left', 'idea', 'people', 'personal',
    'yea', 'yeah', 'the', 'my', 'our', 'their', 'fb', 'ig', 'yt', 'tt',
    'instagram', 'tiktok', 'facebook', 'youtube', 'twitter', 'yet', 'anymore',
    'got', 'actually', 'now', 'since', 'became', 'happy', 'made', 'used', 'unused',
    'planning', 'partner', 'friends', 'dm', 'contact', 'sorry', 'want', 'speak',
    'call', 'set', 'up', 'hacked', 'access', 'currently', 'very', 'active',
    'inactive', 'sure', 'unsure', 'together', 'both', 'all', 'new', 'old', 'see', 'check',
    'out', 'link', 'links', 'url', 'site', 'channel', 'many', 'lots', 'varies', 'fluctuates',
    'so', 'to', 'in', 'is', 'it', 'at', 'as', 'be', 'by', 'do', 'if', 'me', 'of', 'or', 'us', 'we', 'an', 'am',
    'can', 'could', 'will', 'would', 'should', 'shall', 'may', 'might', 'must',
    'recently', 'somewhat', 'moment', 'you', 'your', 'yours', 'with', 'without', 'also',
    'portfolio', 'overly', 'getting', 'get', 'gotten', 'take', 'took', 'saw', 'seen', 'send', 'sent',
    'looking', 'look', 'here', 'there', 'where', 'when', 'why', 'how', 'what', 'who', 'which',
    'that', 'this', 'these', 'those', 'from', 'into', 'onto', 'upon', 'above', 'below', 'under',
    'over', 'through', 'between', 'before', 'after', 'during', 'while', 'user', 'none', 'nothing',
    'anything', 'everything', 'something', 'someone', 'anyone', 'everyone', 'nobody', 'somebody',
    'daily', 'weekly', 'annually', 'yearly', 'private', 'public', 'business', 'creator', 'influencer',
    'min', 'max', 'more', 'less', 'engagements', 'interactions', 'posts', 'following'
  ]);

  // 1. Look for explicit @handle anywhere in the string first
  const explicitAt = trimmed.match(/@([a-zA-Z0-9._]{2,30})\b/);
  if (explicitAt) {
    const candidate = explicitAt[1].toLowerCase();
    if (!skipWords.has(candidate) && !['gmail', 'hotmail', 'yahoo', 'outlook', 'icloud', 'aol'].includes(candidate)) {
      return explicitAt[1];
    }
  }

  // 2. Normalize and check for URLs
  const urlPattern = /(?:https?:\/\/|www\.|(?:instagram|tiktok|facebook|youtube|twitter|x)\.com\/)[^\s,]+/i;
  const urlMatch = trimmed.match(urlPattern);
  if (urlMatch) {
    let rawUrl = urlMatch[0].replace(/[.,;:)]+$/, '');
    if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
      rawUrl = 'https://' + rawUrl;
    }
    try {
      const parsedUrl = new URL(rawUrl);
      const host = parsedUrl.hostname.toLowerCase();
      const segments = parsedUrl.pathname.split('/').filter(Boolean);

      if (segments.length > 0) {
        let seg = segments[0].replace(/^@/, '');
        const segLower = seg.toLowerCase();

        // Facebook special path: /people/Username/12345
        if (segLower === 'people' && segments.length > 1) {
          return segments[1];
        }
        // TikTok special path: /discover/username
        if (segLower === 'discover' && segments.length > 1) {
          return segments[1];
        }

        const skipSegments = ['p', 'reel', 'reels', 'tv', 'stories', 'watch', 'share', 'profile.php', 'discover', 'explore'];
        if (!skipSegments.includes(segLower)) {
          // If it's a YouTube channel URL, return the full channel link
          if (host.includes('youtube.com') && (segLower === 'channel' || segLower === 'c' || segLower === 'user')) {
            return rawUrl;
          }
          if (/^[a-zA-Z0-9._]{2,30}$/.test(seg) && !skipWords.has(segLower)) {
            return seg;
          }
        }
      }
      return null;
    } catch {}
  }

  // 3. Tokenize words, filtering out conversational noise
  const tokens = trimmed.split(/[\s,;:()/-]+/).filter(Boolean);
  // Iterate from end to start to prefer handles written at the end of explanations (e.g. "... Leah_horseball")
  for (let i = tokens.length - 1; i >= 0; i--) {
    const token = tokens[i];
    const cleanToken = token.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '');
    const tokLower = cleanToken.toLowerCase();

    if (/^\d+(\.\d+)?[kKmMbB]?\+?$/.test(cleanToken)) continue;
    if (skipWords.has(tokLower)) continue;
    if (tokLower.startsWith('http') || tokLower.startsWith('www')) continue;
    if (tokLower.includes('.com') || tokLower.includes('.org') || tokLower.includes('.net') || tokLower.includes('.de')) continue;

    if (/^[a-zA-Z0-9._]{3,30}$/.test(cleanToken)) {
      return cleanToken;
    }
  }

  return null;
}

function formatProfileUrl(cleanHandle, platform) {
  if (!cleanHandle) return null;
  const trimmed = cleanHandle.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;

  const clean = trimmed.replace(/^@+/, '');
  switch (platform) {
    case 'instagram': return 'https://www.instagram.com/' + clean + '/';
    case 'tiktok': return 'https://www.tiktok.com/@' + clean;
    case 'youtube': return 'https://www.youtube.com/@' + clean;
    case 'facebook': return 'https://www.facebook.com/' + clean;
    case 'twitter': return 'https://www.x.com/' + clean;
    default: return null;
  }
}

function parseFollowerNumber(text, isPlatformCell = false) {
  if (!text || typeof text !== 'string') return 0;

  if (isPlatformCell && text.includes('\n')) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length >= 2) {
      // Find line that explicitly mentions followers/subs
      const explicitLine = lines.find(l => /(?:followers?|subs?|subscribers?|abonn[ée]s?)\b/i.test(l));
      if (explicitLine) {
        const num = parseFollowerNumber(explicitLine, false);
        if (num > 0) return num;
      }
      // If line 0 has url/handle, check line 1 and subsequent lines
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i];
        if (/(?:impressions?|views?|reached|vues?|engagements?|interactions?|views\s*\/mo)\b/i.test(line)) {
          continue;
        }
        const pureDigits = line.match(/^\d[\d,\s.]*$/);
        if (pureDigits) {
          const val = parseInt(line.replace(/[^\d]/g, ''), 10);
          if (val >= 10 && val <= 50_000_000) return val;
        }
        const num = parseFollowerNumber(line, false);
        if (num > 0) return num;
      }
    }
  }

  let clean = text.trim();
  const lower = clean.toLowerCase();
  if (['n/a', 'na', 'none', 'no', '-', 'nil', 'unknown', 'unkn', 'not really', '0', '/', 'not active', 'not currently'].includes(lower)) {
    return 0;
  }

  // Specific sheet typos: 4+ digit number ending in 'k' (e.g. 5025k -> 5025)
  clean = clean.replace(/\b(\d{4,})\s*[kK]\b/g, '$1');
  clean = clean.replace(/\b(\d{1,3})\.(\d{3})k\b/gi, '$1.$2k');

  // Strip impression ranges like 500k - 1m+, 50k-100k, 500-700,00
  clean = clean.replace(/\b\d+(?:\.\d+)?\s*[kKmMbB]?\s*-\s*\d+(?:\.\d+)?\s*[kKmMbB]?\+?\b/gi, ' ');
  clean = clean.replace(/\b\d+\s*-\s*\d+,\d+\b/g, ' ');

  // French translation
  clean = clean.replace(/\babonn[ée]s?\b/gi, 'followers');

  // Normalize written number words: million(s), thousand(s), billion(s)
  clean = clean.replace(/\b(\d+(?:[.,]\d+)?)\s*millions?\b/gi, '$1M');
  clean = clean.replace(/\b(\d+(?:[.,]\d+)?)\s*billions?\b/gi, '$1B');
  clean = clean.replace(/\b(\d+(?:[.,]\d+)?)\s*thousands?\b/gi, '$1K');

  // Normalize European comma decimals followed by k/m/b: e.g. 3,6k -> 3.6K, 30,6k -> 30.6K, 25,6k -> 25.6K, 19,6k -> 19.6K
  clean = clean.replace(/(\d+),(\d{1,2})\s*([kKmMbB])\b/g, '$1.$2$3');

  // Strip URLs, phone numbers, years, dates
  clean = clean.replace(/https?:\/\/[^\s]+/gi, ' ');
  clean = clean.replace(/www\.[^\s]+/gi, ' ');
  clean = clean.replace(/profile\.php\?[^\s]+/gi, ' ');
  clean = clean.replace(/id[=:]\s*\d+/gi, ' ');
  clean = clean.replace(/\b1000\d{6,}\b/g, ' ');
  clean = clean.replace(/\b\d{10,}\b/g, ' ');
  clean = clean.replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ');
  clean = clean.replace(/\b202[0-9]\b/g, ' ');

  // European thousand separator: 43.500 -> 43500, 270.000 -> 270000 (when exactly 3 digits follow dot)
  clean = clean.replace(/(\d+)\.(\d{3})\b(?!\s*[kKmMbB])/g, '$1$2');
  clean = clean.replace(/,/g, '').trim();

  const toNum = (numStr, mult) => {
    let val = parseFloat(numStr);
    if (isNaN(val)) return 0;
    const m = (mult || '').toUpperCase();
    if (m === 'K') val *= 1_000;
    if (m === 'M') val *= 1_000_000;
    if (m === 'B') val *= 1_000_000_000;
    return Math.round(val);
  };

  // 1. Explicit number before followers: e.g. "290,000 followers", "149k followers"
  const numFirstMatch = clean.match(/(\d+(?:\.\d+)?)\s*([kKmMbB])?\s*(?:\+|plus)?\s*(?:followers|subs|subscribers|members|fans)\b/i);
  if (numFirstMatch) {
    return toNum(numFirstMatch[1], numFirstMatch[2]);
  }

  // 2. Explicit word before number: e.g. "Followers 4,441", "Followers: 32.2k"
  const wordFirstMatch = clean.match(/(?:followers|subs|subscribers|members|fans)\s*[:=-]?\s*(\d+(?:\.\d+)?)\s*([kKmMbB])?\b/i);
  if (wordFirstMatch) {
    return toNum(wordFirstMatch[1], wordFirstMatch[2]);
  }

  // 3. Strip impressions / views / accounts reached / likes / engagements so only follower numbers remain
  let noImpressions = clean;
  noImpressions = noImpressions.replace(/(?:impressions?|views?|reached|accounts reached|reach|vues?|views\s*\/mo|likes?|ratings?|de vues(?:\s*par\s*mois)?|engagements?|interactions?|people viewing|viewing)\s*[:=-]?\s*(\d+(?:\.\d+)?\s*[kKmMbB]?(?:\s*-\s*\d+(?:\.\d+)?\s*[kKmMbB]?)?)/gi, ' ');
  noImpressions = noImpressions.replace(/(\d+(?:\.\d+)?\s*[kKmMbB]?(?:\s*-\s*\d+(?:\.\d+)?\s*[kKmMbB]?)?)\s*(?:monthly\s*)?(?:impressions?|views?|reached|accounts reached|reach|vues?|likes?|ratings?|de vues(?:\s*par\s*mois)?|engagements?|interactions?|people viewing|viewing|on average|average)/gi, ' ');
  noImpressions = noImpressions.replace(/(?:between|fluctuates between|average)\s*(\d+(?:\.\d+)?\s*[kKmMbB]?(?:\s*-\s*\d+(?:\.\d+)?\s*[kKmMbB]?)?)/gi, ' ');
  noImpressions = noImpressions.replace(/(\d+(?:\.\d+)?\s*[kKmMbB]?)\s*(?:people viewing|viewing)\b[^\n.,]*/gi, ' ');

  // 4. For Col 8 general sum: check for multi-platform breakdowns like "51k on tiktok, 13.4k on instagram, 8k on FB"
  if (!isPlatformCell) {
    const multiMatches = [...noImpressions.matchAll(/(\d+(?:\.\d+)?)\s*([kKmMbB])\b/gi)];
    if (multiMatches.length > 1) {
      const sum = multiMatches.reduce((acc, m) => acc + toNum(m[1], m[2]), 0);
      if (sum > 0 && sum < 100_000_000) return sum;
    }
  }

  // 5. Single shorthand match like 149K or 1.2M
  const shorthandMatch = noImpressions.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*([kKmMbB])\b/i);
  if (shorthandMatch) {
    const val = toNum(shorthandMatch[1], shorthandMatch[2]);
    if (val > 0 && val < 100_000_000) return val;
  }

  // 6. Plain numbers
  const plainMatches = noImpressions.match(/\b\d+\b/g);
  if (plainMatches) {
    for (const num of plainMatches) {
      const parsed = parseInt(num, 10);
      if (parsed >= 10 && parsed <= 50_000_000) return parsed;
    }
  }

  return 0;
}

function parseImpressions(text) {
  if (!text || typeof text !== 'string') return 10000;
  let clean = text.trim();
  const lower = clean.toLowerCase();
  if (['n/a', 'na', 'none', 'no', '-', 'nil', 'unknown', 'unkn', '0'].includes(lower)) {
    return 10000;
  }

  clean = clean.replace(/\b(\d+(?:[.,]\d+)?)\s*millions?\b/gi, '$1M');
  clean = clean.replace(/\b(\d+(?:[.,]\d+)?)\s*billions?\b/gi, '$1B');
  clean = clean.replace(/\b(\d+(?:[.,]\d+)?)\s*thousands?\b/gi, '$1K');
  clean = clean.replace(/\b(\d+(?:[.,]\d+)?)\s*mil\b/gi, '$1M');
  clean = clean.replace(/\b(\d+(?:[.,]\d+)?)\s*mi\b/gi, '$1M');
  clean = clean.replace(/(\d+),(\d{1,2})\s*([kKmMbB])\b/g, '$1.$2$3');
  clean = clean.replace(/(\d+)\.(\d{3})\b(?!\s*[kKmMbB])/g, '$1$2');
  clean = clean.replace(/,/g, '').trim();

  const toNum = (numStr, mult) => {
    let val = parseFloat(numStr);
    if (isNaN(val)) return 0;
    const m = (mult || '').toUpperCase();
    if (m === 'K') val *= 1_000;
    if (m === 'M') val *= 1_000_000;
    if (m === 'B') val *= 1_000_000_000;
    return Math.round(val);
  };

  const shorthandMatch = clean.match(/(\d+(?:\.\d+)?)\s*([kKmMbB])\b/i);
  if (shorthandMatch) {
    const val = toNum(shorthandMatch[1], shorthandMatch[2]);
    if (val > 0) return val;
  }

  const plainMatches = clean.match(/\b\d+\b/g);
  if (plainMatches) {
    for (const num of plainMatches) {
      const parsed = parseInt(num, 10);
      if (parsed >= 100 && parsed <= 50_000_000) return parsed;
    }
  }

  return 10000;
}

function deriveCategory(disciplines, name) {
  const text = `${disciplines || ''} ${name || ''}`.toLowerCase();
  if (/rescue|sanctuary|humane|therapy|shelter|non-profit|foundation/.test(text)) return 'Charity / Rescue';
  if (/magazine|film|photo|production|media|podcast|author|journalist/.test(text)) return 'Media / Magazine';
  if (/rodeo|barrel|race|relay|racing|eventing|polo|jumping|showjumping|cross country|stunt/.test(text)) return 'Sporting / Event';
  if (/trainer|training|horsemanship|liberty|dressage|reining|clinician|colt/.test(text)) return 'Training / Horsemanship';
  return 'Creator / Influencer';
}

function parseRowWithHeaders(row, headerMap, rowIndex) {
  const getCol = (key) => {
    const idx = headerMap[key];
    return (idx !== undefined && row[idx] !== undefined) ? String(row[idx]).trim() : '';
  };

  const name = getCol('name') || 'Unnamed Creator';
  const email = getCol('email') || null;
  const phone = getCol('phone') || null;
  const dob = getCol('dob') || null;
  const addressRaw = getCol('address');
  const disciplinesRaw = getCol('disciplines');
  const contentMediums = getCol('mediums');
  const totalFollowersCol = getCol('total_followers');
  const impressionsCol = getCol('impressions');

  const platforms = [
    { key: 'instagram', platform: 'instagram' },
    { key: 'tiktok', platform: 'tiktok' },
    { key: 'facebook', platform: 'facebook' },
    { key: 'youtube', platform: 'youtube' },
    { key: 'twitter', platform: 'twitter' }
  ];

  const socialAccounts = [];
  for (const p of platforms) {
    const rawVal = getCol(p.key);
    if (!rawVal) continue;
    const cleanHandle = extractCleanHandle(rawVal, p.platform);
    const followers = parseFollowerNumber(rawVal, true);
    const url = cleanHandle ? formatProfileUrl(cleanHandle, p.platform) : null;

    if (cleanHandle || followers > 0 || url) {
      socialAccounts.push({
        platform: p.platform,
        handle: cleanHandle,
        profile_url: url,
        followers
      });
    }
  }

  const calculatedSum = socialAccounts.reduce((acc, s) => acc + s.followers, 0);
  const generalSum = parseFollowerNumber(totalFollowersCol, false);

  // If individual social accounts didn't provide followers, attribute generalSum
  if (calculatedSum === 0 && generalSum > 0) {
    if (socialAccounts.length === 1) {
      socialAccounts[0].followers = generalSum;
    } else if (socialAccounts.length > 1) {
      const col8Lower = totalFollowersCol.toLowerCase();
      const matched = socialAccounts.find(s => col8Lower.includes(s.platform));
      if (matched) {
        matched.followers = generalSum;
      } else {
        const ig = socialAccounts.find(s => s.platform === 'instagram') || socialAccounts[0];
        ig.followers = generalSum;
      }
    }
  } else if (generalSum >= 1000 && calculatedSum > generalSum * 3) {
    // Sanity check: platform sum is > 3x the creator's explicit Col 8 total across all social platforms.
    // Find outlier platform account that exceeds generalSum * 2
    const outlier = socialAccounts.find(s => s.followers > generalSum * 2);
    if (outlier) {
      const otherSum = socialAccounts.filter(s => s !== outlier).reduce((acc, s) => acc + s.followers, 0);
      outlier.followers = Math.max(0, generalSum - otherSum);
    }
  }

  const finalSum = socialAccounts.reduce((acc, s) => acc + s.followers, 0);
  const totalFollowers = (generalSum >= 1000 && calculatedSum > generalSum * 3)
    ? generalSum
    : (finalSum > 0 ? Math.max(finalSum, generalSum) : generalSum);

  const addrParts = addressRaw.split(',').map(s => s.trim()).filter(Boolean);
  const disciplines = disciplinesRaw.split(/[,;\n]+/).map(d => d.trim()).filter(Boolean);

  return {
    sourceRowNumber: rowIndex,
    entity: {
      name,
      email,
      phone,
      date_of_birth_or_formation: dob,
      address_raw: addressRaw,
      city: addrParts.length >= 2 ? addrParts[1] : null,
      state: addrParts.length >= 3 ? addrParts[addrParts.length - 1] : null,
      country: addrParts.length >= 4 ? addrParts[addrParts.length - 2] : 'USA',
      disciplines: disciplines.join(', '),
      category_tag: deriveCategory(disciplinesRaw, name),
      content_mediums: contentMediums || null,
      total_followers: totalFollowers,
      monthly_impressions: parseImpressions(impressionsCol)
    },
    socialAccounts
  };
}

module.exports = {
  parseRowWithHeaders,
  parseFollowerNumber,
  parseImpressions,
  deriveCategory,
  extractCleanHandle,
  formatProfileUrl
};
