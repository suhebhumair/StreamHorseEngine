function extractCleanHandle(text, platform) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  
  if (['n/a', 'na', 'none', 'no', '-', 'nil', 'not really', 'not active', 'not currently', 'private', 'personal'].includes(lower)) {
    return null;
  }

  // 1. If applicant pasted an actual URL, extract the path segment
  const urlMatch = trimmed.match(/https?:\/\/[^\s,]+/i);
  if (urlMatch) {
    const rawUrl = urlMatch[0].replace(/[.,;:)]+$/, '');
    try {
      const parsedUrl = new URL(rawUrl);
      const segments = parsedUrl.pathname.split('/').filter(Boolean);
      if (segments.length > 0) {
        const seg = segments[0].replace(/^@/, '');
        if (!['p', 'reel', 'tv', 'stories', 'channel', 'watch', 'share', 'profile.php'].includes(seg.toLowerCase())) {
          return seg;
        }
      }
      return rawUrl;
    } catch {
      const segments = rawUrl.split('/').filter(Boolean);
      const lastSeg = segments[segments.length - 1];
      if (lastSeg && !lastSeg.includes('?')) return lastSeg.replace(/^@/, '');
    }
  }

  // 2. Look for an explicit @handle anywhere in the string (e.g., "Yes, 149k @hanginghorses")
  const explicitAt = trimmed.match(/@([a-zA-Z0-9._]{2,30})/);
  if (explicitAt) {
    return explicitAt[1];
  }

  // 3. Tokenize words, filtering out metric numbers, units, and conversational noise
  const skipWords = new Set([
    'yes', 'no', 'have', 'followers', 'follower', 'subs', 'subscribers', 'views', 
    'impressions', 'monthly', 'average', 'approximately', 'approx', 'about', 
    'page', 'account', 'handle', 'and', 'on', 'per', 'month', 'k', 'm', 'plus'
  ]);

  const tokens = trimmed.split(/[\s,;:()/-]+/).filter(Boolean);
  for (const token of tokens) {
    const cleanToken = token.replace(/^@/, '');
    const tokLower = cleanToken.toLowerCase();

    // Skip pure numbers or metric shorthands like "149k", "2m", "500k", "5025k"
    if (/^\d+(\.\d+)?[kKmMbB]?\+?$/.test(cleanToken)) continue;
    if (skipWords.has(tokLower)) continue;

    // A valid handle is 2-30 characters of alphanumeric, dots, underscores
    if (/^[a-zA-Z0-9._]{2,30}$/.test(cleanToken)) {
      if (!['many', 'lots', 'inactive', 'none', 'active', 'varies', 'fluctuates'].includes(tokLower)) {
        return cleanToken;
      }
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

function parseFollowerNumber(text) {
  if (!text || typeof text !== 'string') return 0;

  let clean = text.replace(/https?:\/\/[^\s]+/gi, ' ');
  clean = clean.replace(/www\.[^\s]+/gi, ' ');
  clean = clean.replace(/profile\.php\?[^\s]+/gi, ' ');
  clean = clean.replace(/id[=:]\s*\d+/gi, ' ');
  clean = clean.replace(/\b1000\d{6,}\b/g, ' ');
  clean = clean.replace(/\b\d{10,}\b/g, ' ');
  clean = clean.replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, ' ');
  clean = clean.replace(/\b202[0-9]\b/g, ' ');
  clean = clean.replace(/(\d+)\.(\d{3})\b/g, '$1$2');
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

  const followerMatch = clean.match(/(\d+(?:\.\d+)?)\s*([kKmMbB])?\s*(?:\+|plus)?\s*(?:followers|subs|subscribers|members|fans)\b/i);
  if (followerMatch) return toNum(followerMatch[1], followerMatch[2]);

  const allMatches = [...clean.matchAll(/(\d+(?:\.\d+)?)\s*([kKmMbB])\s*(?:followers|subs)/gi)];
  if (allMatches.length > 1) {
    return allMatches.reduce((sum, m) => sum + toNum(m[1], m[2]), 0);
  }

  const noImpressions = clean.replace(/(\d+(?:\.\d+)?)\s*([kKmMbB])?\s*(?:monthly\s*)?(?:impressions|views|reached|accounts reached|reach)\b/gi, ' ');
  const shorthandMatch = noImpressions.match(/(?:^|[^\d.])(\d+(?:\.\d+)?)\s*([kKmMbB])\b/);
  if (shorthandMatch) {
    const val = toNum(shorthandMatch[1], shorthandMatch[2]);
    if (val < 50_000_000) return val;
  }

  const plainMatches = noImpressions.match(/\b\d+\b/g);
  if (plainMatches) {
    for (const num of plainMatches) {
      const parsed = parseInt(num, 10);
      if (parsed >= 50 && parsed <= 20_000_000) return parsed;
    }
  }

  return 0;
}

function parseImpressions(text) {
  if (!text || typeof text !== 'string') return 10000;
  let clean = text.replace(/,/g, '').trim();

  const shorthandMatch = clean.match(/(\d+(?:\.\d+)?)\s*([kKmMbB])\b/);
  if (shorthandMatch) {
    let val = parseFloat(shorthandMatch[1]);
    const m = shorthandMatch[2].toUpperCase();
    if (m === 'K') val *= 1_000;
    if (m === 'M') val *= 1_000_000;
    if (m === 'B') val *= 1_000_000_000;
    return Math.round(val);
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
    const followers = parseFollowerNumber(rawVal);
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
  const generalSum = parseFollowerNumber(totalFollowersCol);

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
      total_followers: calculatedSum > 0 ? calculatedSum : generalSum,
      monthly_impressions: parseImpressions(impressionsCol)
    },
    socialAccounts
  };
}

module.exports = { parseRowWithHeaders, parseFollowerNumber, parseImpressions, deriveCategory, extractCleanHandle, formatProfileUrl };
