const JUNK_WORDS = new Set([
  'yes', 'no', 'true', 'false', 'n/a', 'na', 'none', 'nil', 'unkn', 'unknown',
  'username', 'user', 'around', 'days', 'day', 'recommend', 'recommended',
  'times', 'retreats', 'retreat', 'permonth', 'personal', 'personally',
  'many', 'some', 'account', 'accounts', 'only', 'just', 'more', 'less',
  'stats', 'above', 'below', 'page', 'pages', 'channel', 'channels',
  'profile', 'profiles', 'link', 'links', 'handle', 'handles', 'instagram',
  'tiktok', 'facebook', 'youtube', 'twitter', 'threads', 'http', 'https',
  'followers', 'follower', 'views', 'impressions', 'monthly', 'average',
  'am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
  'do', 'does', 'did', 'the', 'a', 'an', 'and', 'or', 'but', 'if', 'because',
  'as', 'until', 'while', 'of', 'at', 'by', 'for', 'with', 'about', 'against',
  'between', 'into', 'through', 'during', 'before', 'after', 'above', 'below',
  'to', 'from', 'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again',
  'further', 'then', 'once', 'here', 'there', 'when', 'where', 'why', 'how',
  'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such',
  'nor', 'not', 'own', 'same', 'so', 'than', 'too', 'very', 'can',
  'will', 'don', 'should', 'now', 'getting', 'back', 'started', 'starting',
  'position', 'manager', 'horses', 'horse', 'posting', 'portfolio', 'clients',
  'reach', 'total', 'including', 'email', 'marketing', 'starr',
  'equinium', 'spots', 'market', 'sure', 'together', 'new', 'old', 'check',
  'our', 'my', 'their', 'your', 'his', 'her', 'its', 'us', 'me', 'them',
  'swing', 'things', 'work', 'working', 'need', 'stat', 'views/mo',
  'gmail', 'hotmail', 'yahoo', 'outlook', 'icloud', 'aol'
]);

function isInvalidHandle(handle) {
  if (!handle || typeof handle !== 'string') return true;
  const clean = handle.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim().toLowerCase();
  if (clean.length < 2 || clean.length > 30) return true;
  if (JUNK_WORDS.has(clean)) return true;
  if (/^(yes|no|na|nil|none)\b/i.test(clean)) return true;
  if (/^\d+(?:[.,]\d+)?\s*(?:k|m|b|mi|mil|milhões|millones)?$/i.test(clean)) return true;
  if (!/^[a-zA-Z0-9._]+$/.test(clean)) return true;
  return false;
}

function extractCleanHandle(text, platform) {
  if (!text || typeof text !== 'string') return null;
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  if (['n/a', 'na', 'none', 'no', '-', 'nil', 'not really', 'not active', 'not currently', 'private', 'personal', 'unknown', '0', '/'].includes(lower)) {
    return null;
  }
  if (/^(yes|no|na|nil|none|true|false)\.?$/i.test(trimmed)) {
    return null;
  }

  // 1. Explicit patterns like "Lanybiird is the username" or "user jshorsemanship_"
  const userIsMatch = trimmed.match(/([a-zA-Z0-9._]{2,30})\s+is\s+(?:the\s+)?(?:username|handle|account|page)\b/i);
  if (userIsMatch && !isInvalidHandle(userIsMatch[1])) {
    return userIsMatch[1].replace(/^[@#]+/, '');
  }

  const isUserMatch = trimmed.match(/(?:username|user|handle)\s+(?:is\s+)?[:=-]?\s*@?([a-zA-Z0-9._]{2,30})\b/i);
  if (isUserMatch && !isInvalidHandle(isUserMatch[1])) {
    return isUserMatch[1].replace(/^[@#]+/, '');
  }

  // 2. Explicit @handle anywhere in the string
  const explicitAt = trimmed.match(/@([a-zA-Z0-9._]{2,30})\b/);
  if (explicitAt && !isInvalidHandle(explicitAt[1])) {
    return explicitAt[1];
  }

  // 3. Normalize and check for URLs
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
          if (!isInvalidHandle(segments[1])) return segments[1];
        }
        // TikTok special path: /discover/username
        if (segLower === 'discover' && segments.length > 1) {
          if (!isInvalidHandle(segments[1])) return segments[1];
        }

        const skipSegments = ['p', 'reel', 'reels', 'tv', 'stories', 'watch', 'share', 'profile.php', 'discover', 'explore'];
        if (!skipSegments.includes(segLower)) {
          if (host.includes('youtube.com') && (segLower === 'channel' || segLower === 'c' || segLower === 'user')) {
            return rawUrl;
          }
          if (!isInvalidHandle(seg)) {
            return seg;
          }
        }
      }
    } catch {}
  }

  // 4. Domains like life_equestrian.net
  const domainMatch = trimmed.match(/([a-zA-Z0-9._]{2,30})\.(?:net|org|com|co|de|io|tv|se)\b/i);
  if (domainMatch && !isInvalidHandle(domainMatch[1])) {
    return domainMatch[1];
  }

  // 5. Explicit handle followed by follower count: e.g. "cathywoodsyoga around 1500"
  const handleFollowersMatch = trimmed.match(/^([a-zA-Z0-9._]{3,30})\s+(?:around|about|has|with|at)?\s*\d+/i);
  if (handleFollowersMatch && !isInvalidHandle(handleFollowersMatch[1])) {
    return handleFollowersMatch[1];
  }

  // 6. Tokenize words for short strings (under 4 tokens), filtering out conversational noise
  const tokens = trimmed.split(/[\s,;:()/-]+/).filter(Boolean);
  if (tokens.length <= 3) {
    for (let i = tokens.length - 1; i >= 0; i--) {
      const token = tokens[i];
      const cleanToken = token.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '');
      if (/^\d+(\.\d+)?[kKmMbB]?\+?$/.test(cleanToken)) continue;
      if (isInvalidHandle(cleanToken)) continue;
      if (cleanToken.startsWith('http') || cleanToken.startsWith('www')) continue;
      if (cleanToken.includes('.com') || cleanToken.includes('.org') || cleanToken.includes('.net') || cleanToken.includes('.de')) continue;

      if (/^[a-zA-Z0-9._]{3,30}$/.test(cleanToken)) {
        return cleanToken;
      }
    }
  }

  return null;
}

function formatProfileUrl(cleanHandle, platform) {
  if (!cleanHandle || typeof cleanHandle !== 'string') return null;
  const trimmed = cleanHandle.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;

  const clean = trimmed.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim();
  if (isInvalidHandle(clean)) return null;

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

  const toNum = (numStr, mult) => {
    let val = parseFloat(numStr.replace(/,/g, ''));
    if (isNaN(val)) return 0;
    const m = (mult || '').toUpperCase();
    if (m === 'K') val *= 1_000;
    if (m === 'M') val *= 1_000_000;
    if (m === 'B') val *= 1_000_000_000;
    return Math.round(val);
  };

  // 1. Explicit number before followers: e.g. "290,000 followers", "149k followers"
  const numFirstMatch = clean.match(/([\d,]+(?:\.\d+)?)\s*([kKmMbB])?\s*(?:\+|plus)?\s*(?:followers|subs|subscribers|members|fans)\b/i);
  if (numFirstMatch) {
    return toNum(numFirstMatch[1], numFirstMatch[2]);
  }

  // 2. Explicit word before number: e.g. "Followers 4,441", "Followers: 32.2k"
  const wordFirstMatch = clean.match(/(?:followers|subs|subscribers|members|fans)\s*[:=-]?\s*([\d,]+(?:\.\d+)?)\s*([kKmMbB])?\b/i);
  if (wordFirstMatch) {
    return toNum(wordFirstMatch[1], wordFirstMatch[2]);
  }

  // 3. Remove impression clauses carefully without consuming preceding numbers
  // E.g. "15,000, average is in the million mark" -> removes ", average is in the million mark"
  let noImpressions = clean;
  noImpressions = noImpressions.replace(/\b\d+(?:,\d{3})*(?:\.\d+)?\s*[kKmMbB]?\s+(?:on average|average)\b/gi, ' ');
  noImpressions = noImpressions.replace(/(?:,\s*)?(?:average|on average)\s+(?:is\s+)?(?:in the\s+)?(?:between\s+)?[\d.]*\s*(?:million|millions|thousand|thousands|[kKmMbB])?\s*(?:mark)?\b[^\n.,]*/gi, ' ');
  noImpressions = noImpressions.replace(/(?:impressions?|views?|reached|accounts reached|reach|vues?|views\s*\/mo|likes?|ratings?|de vues(?:\s*par\s*mois)?|engagements?|interactions?|people viewing|viewing)\s*[:=-]?\s*[\d,]+(?:\.\d+)?\s*[kKmMbB]?(?:\s*-\s*[\d,]+(?:\.\d+)?\s*[kKmMbB]?)?/gi, ' ');
  noImpressions = noImpressions.replace(/[\d,]+(?:\.\d+)?\s*[kKmMbB]?\s*(?:monthly\s*)?(?:impressions?|views?|reached|accounts reached|reach|vues?|likes?|ratings?|de vues(?:\s*par\s*mois)?|engagements?|interactions?|people viewing|viewing)\b/gi, ' ');
  noImpressions = noImpressions.replace(/(?:between|fluctuates between)\s*[\d,]+(?:\.\d+)?\s*[kKmMbB]?(?:\s*-\s*[\d,]+(?:\.\d+)?\s*[kKmMbB]?)?/gi, ' ');
  noImpressions = noImpressions.replace(/[\d,]+(?:\.\d+)?\s*[kKmMbB]?\s*(?:people viewing|viewing)\b[^\n.,]*/gi, ' ');

  // Now safely remove commas
  noImpressions = noImpressions.replace(/,/g, '').trim();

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

function cleanCategory(rawCategory, rawDisciplines, name) {
  const text = `${rawDisciplines || ''} ${name || ''}`.toLowerCase();
  const rawCat = (rawCategory || '').trim();

  // 1. Equine Health & Wellness
  if (/(massage|chiropractic|yoga|physical therapy|\bwellness\b|bodywork|acupressure|veterinary|\bfitness\b|\brehab\b)/.test(text) && !/(rescue|sanctuary|nonprofit|non-profit|foundation)/.test(text)) {
    return { category: 'Equine Health & Wellness', source: 'auto_corrected' };
  }

  // 2. Tourism & Retreats
  if (/(tourism|trekking|holiday|vacation|retreat|horseback tourism|tour guide|guest ranch|dude ranch)/.test(text)) {
    return { category: 'Tourism & Retreats', source: 'auto_corrected' };
  }

  // 3. Charity, Rescue & Therapy
  if (/(rescue|sanctuary|hippotherapy|\btherapy\b|adaptive|nonprofit|non-profit|foundation|at risk|humane|shelter)/.test(text)) {
    return { category: 'Charity, Rescue & Therapy', source: 'auto_corrected' };
  }

  // 4. Equine Business & Products
  if (/(auction|real estate|treats|pet treats|apparel|products?|\bsales\b|\bmodel\b|\bmodelling\b|\bbreed\b|\bbreeding\b|\btack\b)/.test(text) && !/(photography|media|magazine)/.test((name || '').toLowerCase())) {
    return { category: 'Equine Business & Products', source: 'auto_corrected' };
  }

  // 5. Rodeo & Western Performance
  if (/(rodeo|barrel|reining|roping|shooting|trick riding|western performance|gymkhana|cow work|mounted shooting|bull riding|prca|relay races|chuckwagons)/.test(text)) {
    return { category: 'Rodeo & Western Performance', source: 'auto_corrected' };
  }

  // 6. Ranching & Working Equines
  if (/(logging|\bdraft\b|draft horses?|working horses?|cattle|farrier|agriculture|mules|drafts|farming|farriery|\branch\b|\branching\b)/.test(text)) {
    return { category: 'Ranching & Working Equines', source: 'auto_corrected' };
  }

  // 7. Media, Photography & Publishing
  if (/(photography|videography|magazine|podcast|author|\bwriter\b|\bfilm\w*|stunt|journalist|videographer|photographer|\bvideo\w*|media)/.test(text)) {
    return { category: 'Media, Photography & Publishing', source: 'auto_corrected' };
  }

  // 8. Sporting & Competition
  if (/(eventing|hunter|jumper|dressage|showjumping|\bpolo\b|racing|horseball|skijoring|endurance|vaulting|flat racing|standardbred|thoroughbred|steeplechase)/.test(text)) {
    return { category: 'Sporting & Competition', source: 'auto_corrected' };
  }

  // 9. Training & Horsemanship
  if (/(training|\bcolt\b|liberty|horsemanship|groundwork|clinics|clicker|behaviorist|instructor|trainer)/.test(text)) {
    return { category: 'Training & Horsemanship', source: 'auto_corrected' };
  }

  // Fallback: If rawCategory was already one of the valid 9 categories, preserve it
  const VALID_CATEGORIES = new Set([
    'Equine Health & Wellness',
    'Tourism & Retreats',
    'Charity, Rescue & Therapy',
    'Media, Photography & Publishing',
    'Ranching & Working Equines',
    'Rodeo & Western Performance',
    'Sporting & Competition',
    'Equine Business & Products',
    'Training & Horsemanship'
  ]);

  if (VALID_CATEGORIES.has(rawCat)) {
    return { category: rawCat, source: 'sheet' };
  }

  return { category: 'Creator / Influencer', source: 'auto_corrected' };
}

function deriveCategory(disciplines, name) {
  return cleanCategory(null, disciplines, name).category;
}

function extractPlatformAccounts(rawVal, platform) {
  if (!rawVal || typeof rawVal !== 'string') return [];
  const trimmed = rawVal.trim();
  if (!trimmed) return [];

  // 1. Check for multiple @handles (e.g. "@outsidetheturn ... @thesdcowgirl ...")
  const atMatches = [...trimmed.matchAll(/@([a-zA-Z0-9._]{2,30})\b/g)];
  if (atMatches.length > 1) {
    const accounts = [];
    for (let i = 0; i < atMatches.length; i++) {
      const match = atMatches[i];
      const handle = match[1];
      if (isInvalidHandle(handle)) continue;

      const startIdx = match.index;
      const nextMatch = atMatches[i + 1];
      const endIdx = nextMatch ? nextMatch.index : trimmed.length;
      const snippet = trimmed.slice(startIdx, endIdx);

      // Look for follower numbers specifically after the handle name in the snippet
      let followers = 0;
      const afterHandle = snippet.slice(snippet.indexOf(handle) + handle.length);

      // Look for follower numbers in afterHandle (e.g. "3900+ followers", " 53k+", "(10.1k)")
      const explicitF = afterHandle.match(/([\d,]+(?:\.\d+)?)\s*([kKmMbB])?\s*(?:\+|plus)?\s*(?:followers|subs|subscribers)\b/i);
      if (explicitF) {
        followers = parseFollowerNumber(explicitF[0], false);
      } else {
        const cleanAfter = afterHandle.replace(/(?:impressions?|views?|reached|accounts reached)\s*[:=-]?\s*[\d,]+(?:\.\d+)?[kKmMbB]?/gi, '');
        const shortMatch = cleanAfter.match(/[(:=]?\s*([\d,]+(?:\.\d+)?)\s*([kKmMbB])?\+?\s*[)]?/);
        if (shortMatch) {
          const parsed = parseFollowerNumber(shortMatch[0], false);
          if (parsed >= 10 && parsed <= 50_000_000) followers = parsed;
        }
      }

      const url = formatProfileUrl(handle, platform);
      accounts.push({
        platform,
        handle,
        profile_url: url,
        followers
      });
    }
    if (accounts.length > 0) return accounts;
  }

  // 2. Single account extraction
  const cleanHandle = extractCleanHandle(rawVal, platform);
  const followers = parseFollowerNumber(rawVal, true);
  const url = cleanHandle ? formatProfileUrl(cleanHandle, platform) : null;

  if (cleanHandle || followers > 0) {
    return [{
      platform,
      handle: cleanHandle || null,
      profile_url: url,
      followers
    }];
  }

  return [];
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
    const accounts = extractPlatformAccounts(rawVal, p.platform);
    accounts.forEach(acc => socialAccounts.push(acc));
  }

  // Platform breakdown in totalFollowersCol (e.g. "12k Facebook, 4k Instagram")
  if (totalFollowersCol) {
    const col8Breakdowns = [
      ...totalFollowersCol.matchAll(/(?:(\d+(?:\.\d+)?\s*[kKmMbB]?)\s*(?:on\s+)?(facebook|fb|instagram|ig|tiktok|tt|youtube|yt|twitter)\b)|(?:(facebook|fb|instagram|ig|tiktok|tt|youtube|yt|twitter)\b[:=-]?\s*(\d+(?:\.\d+)?\s*[kKmMbB]?))/gi)
    ];
    for (const b of col8Breakdowns) {
      const numStr = b[1] || b[4];
      const platStr = (b[2] || b[3] || '').toLowerCase();
      let targetPlat = null;
      if (platStr === 'instagram' || platStr === 'ig') targetPlat = 'instagram';
      else if (platStr === 'facebook' || platStr === 'fb') targetPlat = 'facebook';
      else if (platStr === 'tiktok' || platStr === 'tt') targetPlat = 'tiktok';
      else if (platStr === 'youtube' || platStr === 'yt') targetPlat = 'youtube';
      else if (platStr === 'twitter') targetPlat = 'twitter';

      if (targetPlat && numStr) {
        const val = parseFollowerNumber(numStr, false);
        const matchAcc = socialAccounts.find(s => s.platform === targetPlat);
        if (matchAcc && matchAcc.followers === 0 && val > 0) {
          matchAcc.followers = val;
        }
      }
    }
  }

  const calculatedSum = socialAccounts.reduce((acc, s) => acc + s.followers, 0);
  const generalSum = parseFollowerNumber(totalFollowersCol, false);

  // If individual accounts didn't provide followers or had residual followers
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
  } else if (generalSum > calculatedSum && socialAccounts.some(s => s.followers === 0)) {
    // Distribute residual followers to platform account with 0 followers
    const zeroAcc = socialAccounts.find(s => s.platform === 'instagram' && s.followers === 0)
      || socialAccounts.find(s => s.followers === 0);
    if (zeroAcc) {
      zeroAcc.followers = generalSum - calculatedSum;
    }
  } else if (generalSum >= 1000 && calculatedSum > generalSum * 3) {
    // Sanity check: platform sum is > 3x the creator's explicit Col 8 total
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
      category_tag: cleanCategory(null, disciplinesRaw, name).category,
      category_source: cleanCategory(null, disciplinesRaw, name).source,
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
  cleanCategory,
  deriveCategory,
  extractCleanHandle,
  formatProfileUrl,
  extractPlatformAccounts,
  isInvalidHandle
};

