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

function formatProfileUrl(arg1, arg2) {
  if (!arg1 || typeof arg1 !== 'string') return null;
  if (!arg2 || typeof arg2 !== 'string') return null;

  const KNOWN_PLATFORMS = new Set(['instagram', 'tiktok', 'youtube', 'facebook', 'twitter', 'x']);
  let cleanHandle, platform;

  if (KNOWN_PLATFORMS.has(arg1.toLowerCase().trim())) {
    platform = arg1.toLowerCase().trim();
    cleanHandle = arg2;
  } else if (KNOWN_PLATFORMS.has(arg2.toLowerCase().trim())) {
    platform = arg2.toLowerCase().trim();
    cleanHandle = arg1;
  } else {
    return null;
  }
  if (platform === 'x') platform = 'twitter';

  const trimmed = cleanHandle.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;

  const clean = trimmed.replace(/^[@#]+/, '').replace(/[.,:;!?)"']+$/, '').trim();
  if (isInvalidHandle(clean)) return null;

  switch (platform) {
    case 'instagram': return 'https://www.instagram.com/' + clean + '/';
    case 'tiktok': return 'https://www.tiktok.com/@' + clean;
    case 'youtube': return clean.startsWith('UC') && clean.length === 24
      ? 'https://www.youtube.com/channel/' + clean
      : 'https://www.youtube.com/@' + clean;
    case 'facebook': return clean.startsWith('profile.php')
      ? 'https://www.facebook.com/' + clean
      : 'https://www.facebook.com/' + clean;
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

const CANONICAL_DISCIPLINE_RULES = [
  { pattern: /\b(show\s*jumping|cso)\b/i, label: 'Show Jumping' },
  { pattern: /\b(hunter\s*[/]?\s*jumper|jumpers?|hunt\s*seat)\b/i, label: 'Hunter / Jumper' },
  { pattern: /\b(dressage)\b/i, label: 'Dressage' },
  { pattern: /\b(eventing|cross\s*country)\b/i, label: 'Eventing' },
  { pattern: /\b(barrel\s*racing?|barrel\s*horses?|barrels?)\b/i, label: 'Barrel Racing' },
  { pattern: /\b(reining|reiners?)\b/i, label: 'Reining' },
  { pattern: /\b(cutting|sorting)\b/i, label: 'Cutting & Sorting' },
  { pattern: /\b(roping|team\s*roping)\b/i, label: 'Team Roping' },
  { pattern: /\b(rodeo|bull\s*riding|bronc|prca)\b/i, label: 'Rodeo' },
  { pattern: /\b(gymkhana|speed\s*events?)\b/i, label: 'Gymkhana' },
  { pattern: /\b(polo)\b/i, label: 'Polo' },
  { pattern: /\b(horseball)\b/i, label: 'Horseball' },
  { pattern: /\b(mounted\s*archery)\b/i, label: 'Mounted Archery' },
  { pattern: /\b(trick\s*riding?|tricks?)\b/i, label: 'Trick Riding' },
  { pattern: /\b(stunts?|stunt\s*riding?)\b/i, label: 'Stunt Riding' },
  { pattern: /\b(liberty|groundwork|free\s*riding)\b/i, label: 'Liberty' },
  { pattern: /\b(natural\s*horsemanship|horsemanship)\b/i, label: 'Horsemanship' },
  { pattern: /\b(colt\s*starting?|start\s*colts?)\b/i, label: 'Colt Starting' },
  { pattern: /\b(clinician|clinics?)\b/i, label: 'Clinics & Demonstrations' },
  { pattern: /\b(training|trainer|train\b)/i, label: 'Horse Training' },
  { pattern: /\b(instructor|coaching|lessons?|riding\s*lessons?)\b/i, label: 'Instruction & Coaching' },
  { pattern: /\b(ranching?|ranch\s*work|cow\s*calf|cattle|chases?\s*cows|dairy\s*farm|working\s*horses?|draft\s*horses?)\b/i, label: 'Ranching & Cattle Work' },
  { pattern: /\b(trail\s*riding?|trail\s*ride|trail|backcountry)\b/i, label: 'Trail Riding' },
  { pattern: /\b(tourism|turism|trekking|travel|retreats?|guest\s*ranch|dude\s*ranch|holidays?)\b/i, label: 'Tourism & Retreats' },
  { pattern: /\b(therapy|hippotherapy|adaptive|mental\s*health|socio-emotional|therapeutic)\b/i, label: 'Equine Therapy' },
  { pattern: /\b(rescue|sanctuary|adoption|rehabilitation|rehab|aftercare|wild\s*horses?)\b/i, label: 'Rescue & Rehabilitation' },
  { pattern: /\b(wellness|bodywork|massage|chiropractic|acupressure|fitness|yoga)\b/i, label: 'Equine Health & Wellness' },
  { pattern: /\b(veterinary|vet|farrier|farriery)\b/i, label: 'Veterinary & Farriery' },
  { pattern: /\b(breeding|breed|allevamento)\b/i, label: 'Breeding' },
  { pattern: /\b(sales|auction|tack|apparel|marketing)\b/i, label: 'Equine Business & Sales' },
  { pattern: /\b(photography|photographer)\b/i, label: 'Photography' },
  { pattern: /\b(videography|videographer|filming|film|video\s*production)\b/i, label: 'Videography' },
  { pattern: /\b(podcast|podcasting|broadcasting)\b/i, label: 'Podcasting & Media' },
  { pattern: /\b(writing|author|writer|book|magazine|poetry|journalism)\b/i, label: 'Publishing & Writing' },
  { pattern: /\b(content\s*creat\w*|social\s*media|digital\s*content)\b/i, label: 'Content Creation' },
  { pattern: /\b(falconry)\b/i, label: 'Falconry' },
  { pattern: /\b(endurance|endurance\s*riding)\b/i, label: 'Endurance Riding' },
  { pattern: /\b(flat\s*racing|racing|thoroughbred|ottb|standardbred)\b/i, label: 'Racing' },
  { pattern: /\b(equitation|hunt\s*seat|stock\s*seat|showing|halter)\b/i, label: 'Equitation & Showing' },
  { pattern: /\b(western\s*style|western\s*riding|\bwestern\b)/i, label: 'Western Riding' },
  { pattern: /\b(english\s*riding|\benglish\b)/i, label: 'English Riding' },
  { pattern: /\b(miniature\s*horses?|minis?|ponies|pony)\b/i, label: 'Miniature Horses & Ponies' },
  { pattern: /\b(drill\s*team|mounted\s*drill)\b/i, label: 'Drill Team' }
];

function decipherDisciplines(rawDisciplines) {
  if (!rawDisciplines || typeof rawDisciplines !== 'string') return [];
  const text = rawDisciplines.trim();
  if (!text) return [];

  const matches = [];
  const seen = new Set();

  for (const rule of CANONICAL_DISCIPLINE_RULES) {
    if (rule.pattern.test(text)) {
      if (!seen.has(rule.label)) {
        seen.add(rule.label);
        matches.push(rule.label);
      }
    }
  }

  if (matches.length === 0) {
    const parts = text.split(/[,;\n]+/).map(p => p.trim()).filter(p => p.length > 0 && !/^(\.|-|\/|0)$/.test(p));
    return parts;
  }

  return matches;
}

function parseDateApplied(ts) {
  if (!ts || typeof ts !== 'string') return null;
  const clean = ts.trim();
  if (!clean) return null;
  const m1 = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m1) {
    const month = m1[1].padStart(2, '0');
    const day = m1[2].padStart(2, '0');
    const year = m1[3];
    return `${year}-${month}-${day}`;
  }
  const m2 = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m2) {
    const year = m2[1];
    const month = m2[2].padStart(2, '0');
    const day = m2[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return clean.split(' ')[0] || null;
}

function computeFunnelStage({
  color = 'NONE',
  sentTerms = false,
  agreedTerms = false,
  hadSecondCall = false,
  sentRequirements = false,
  confirmedRequirements = false,
  signedExclusive = false
}) {
  const normColor = (color || 'NONE').toUpperCase();

  // 0. PURPLE: Regular content collaborator - Reach out to send application (10%)
  if (normColor === 'PURPLE') {
    return {
      funnel_color: 'PURPLE',
      funnel_status_text: 'Regular collaborator - reach out to fill out application',
      funnel_stage: 'reach_out_application',
      funnel_stage_label: 'Reach Out - Send Application',
      funnel_progress: 10,
      had_first_call: 0
    };
  }

  // 1. RED: Explicitly Not Interested - do not contact, archived on file (0%)
  if (normColor === 'RED') {
    return {
      funnel_color: 'RED',
      funnel_status_text: 'Not interested - do not contact',
      funnel_stage: 'not_interested',
      funnel_stage_label: 'Not Interested (Archived)',
      funnel_progress: 0,
      had_first_call: 1
    };
  }

  // 2. GREEN: Scheduling calendar link sent, awaiting 1st call (35%)
  if (normColor === 'GREEN') {
    return {
      funnel_color: 'GREEN',
      funnel_status_text: 'No 1st call yet - need to schedule one',
      funnel_stage: 'contacted_needs_call',
      funnel_stage_label: 'Contacted - Need 1st Call',
      funnel_progress: 35,
      had_first_call: 0
    };
  }

  // 3. ORANGE: Missed 1st call, need to reschedule (35%)
  if (normColor === 'ORANGE') {
    return {
      funnel_color: 'ORANGE',
      funnel_status_text: 'Missed 1st call - need to schedule one',
      funnel_stage: 'missed_call',
      funnel_stage_label: 'Missed 1st Call (Reschedule)',
      funnel_progress: 35,
      had_first_call: 0
    };
  }

  // 4. Fully Completed (100%): Triggered immediately upon Terms Agreed (or confirmed requirements / signed exclusive / sent requirements)
  if (agreedTerms || confirmedRequirements || signedExclusive || sentRequirements) {
    return {
      funnel_color: 'BLUE',
      funnel_status_text: 'Wants to join and/or already fully accepted',
      funnel_stage: 'fully_completed',
      funnel_stage_label: 'Fully Completed',
      funnel_progress: 100,
      had_first_call: 1
    };
  }

  // 5. Terms Sent (80%)
  if (sentTerms) {
    return {
      funnel_color: 'BLUE',
      funnel_status_text: 'Wants to join and/or already fully accepted',
      funnel_stage: 'terms_sent',
      funnel_stage_label: 'Terms & Conditions Sent',
      funnel_progress: 80,
      had_first_call: 1
    };
  }

  // 6. BLUE: 1st Call Done - Interested (60%)
  if (normColor === 'BLUE') {
    return {
      funnel_color: 'BLUE',
      funnel_status_text: 'Wants to join and/or already fully accepted',
      funnel_stage: 'call_completed_interested',
      funnel_stage_label: '1st Call Done - Interested',
      funnel_progress: 60,
      had_first_call: 1
    };
  }

  // 7. Default / New: Just Applied (10%)
  return {
    funnel_color: 'NONE',
    funnel_status_text: 'Just applied',
    funnel_stage: 'just_applied',
    funnel_stage_label: 'Just Applied',
    funnel_progress: 10,
    had_first_call: 0
  };
}

function cleanCategory(rawCategory, rawDisciplines, name) {
  const text = `${rawDisciplines || ''} ${name || ''}`.toLowerCase();
  const rawCat = (rawCategory || '').trim();

  // 1. Equine Health & Wellness
  if (/\b(massage|chiropractic|yoga|physical therapy|\bwellness\b|bodywork|acupressure|veterinary|\bfitness\b|\brehab\b|veterinarian)\b/i.test(text) &&
      !/\b(rescue|sanctuary|nonprofit|non-profit|foundation)\b/i.test(text)) {
    return { category: 'Equine Health & Wellness', source: 'auto_corrected' };
  }

  // 2. Charity, Rescue & Therapy
  if (/\b(rescue|sanctuary|hippotherapy|\btherapy\b|adaptive|nonprofit|non-profit|foundation|at risk|humane|shelter|socio-emotional|wild horses?|aftercare)\b/i.test(text)) {
    return { category: 'Charity, Rescue & Therapy', source: 'auto_corrected' };
  }

  // 3. Equine Business & Products (Precedes Media if products/auction/treats mentioned)
  if (/\b(auctions?|real estate|treats|pet treats|apparel|products?|\bsales\b|\bmodel\b|\bmodelling\b|\bbreed\b|\bbreeding\b|\ballevamento\b|\btack\b|marketing)\b/i.test(text) &&
      !/\b(photography|videography)\b/i.test((name || '').toLowerCase())) {
    return { category: 'Equine Business & Products', source: 'auto_corrected' };
  }

  // 4. Media, Photography & Publishing
  if (/\b(photography|videography|magazine|podcast|author|\bwriter\b|\bwriting\b|\bfilm\w*|stunt|journalist|videographer|photographer|\bvideo\w*|media|poetry)\b/i.test(text) &&
      !/\b(content\s*creator|vlogger|social\s*content)\b/i.test(text)) {
    return { category: 'Media, Photography & Publishing', source: 'auto_corrected' };
  }

  // 5. Tourism & Retreats
  if (/\b(tourism|turism|trekking|holiday|vacation|retreat|retreats|horseback tourism|tour guide|guest ranch|dude ranch|trail riding|trail ride|horse travel|horse trekking)\b/i.test(text)) {
    return { category: 'Tourism & Retreats', source: 'auto_corrected' };
  }

  // 6. Rodeo & Western Performance
  if (/\b(rodeo|barrel|reining|roping|shooting|trick riding|western performance|western style|\bwestern\b|gymkhana|cow work|mounted shooting|bull riding|prca|relay races|chuckwagons|drill team|team pining|sorting|cutting)\b/i.test(text)) {
    return { category: 'Rodeo & Western Performance', source: 'auto_corrected' };
  }

  // 7. Ranching & Working Equines
  if (/\b(logging|\bdraft\b|draft horses?|working horses?|cattle|farrier|agriculture|mules|drafts|farming|farriery|\branch\b|\branching\b|cow calf|dairy farm|llanero)\b/i.test(text)) {
    return { category: 'Ranching & Working Equines', source: 'auto_corrected' };
  }

  // 8. Sporting & Competition
  if (/\b(eventing|hunter|jumper|jumping|show\s*jumping|showjumping|dressage|\bpolo\b|racing|horseball|skijoring|endurance|vaulting|flat racing|standardbred|thoroughbred|steeplechase|cso|cap|equitation|hunt seat|stock seat|speed events|competit\w*|festival and competitions|falconry|\benglish\b|english riding|\bshowing\b|all round events)\b/i.test(text)) {
    return { category: 'Sporting & Competition', source: 'auto_corrected' };
  }

  // 9. Training & Horsemanship
  if (/\b(training|\bcolt\b|liberty|horsemanship|groundwork|clinics?|clinician|clicker|behaviorist|instructor|trainer|lessons?|riding lessons?|natural horsemanship|problem horses|positive reinforcement)\b/i.test(text)) {
    return { category: 'Training & Horsemanship', source: 'auto_corrected' };
  }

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

  // 2. Check for multiple accounts split by newline, comma, semicolon, or "and" / "&"
  if (trimmed.includes('\n') || trimmed.includes(',') || trimmed.includes(';') || /\s+(?:and|&)\s+/i.test(trimmed)) {
    const segments = trimmed
      .split(/(?:\r?\n)+|[;,]|\s+(?:and|&)\s+/i)
      .map(s => s.trim())
      .filter(Boolean);

    if (segments.length > 1) {
      const candidates = [];
      const seenHandles = new Set();
      for (const seg of segments) {
        const handle = extractCleanHandle(seg, platform);
        if (handle && !seenHandles.has(handle.toLowerCase())) {
          seenHandles.add(handle.toLowerCase());
          const followers = parseFollowerNumber(seg, false);
          candidates.push({
            platform,
            handle,
            profile_url: formatProfileUrl(handle, platform),
            followers
          });
        }
      }

      if (candidates.length > 1) {
        return candidates;
      }
    }
  }

  // 3. Single account extraction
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
    const zeroAcc = socialAccounts.find(s => s.platform === 'instagram' && s.followers === 0)
      || socialAccounts.find(s => s.followers === 0);
    if (zeroAcc) {
      zeroAcc.followers = generalSum - calculatedSum;
    }
  } else if (generalSum >= 1000 && calculatedSum > generalSum * 3) {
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
  const decipheredList = decipherDisciplines(disciplinesRaw);
  const cleanCategoryResult = cleanCategory(null, disciplinesRaw, name);
  const dateApplied = parseDateApplied(getCol('timestamp'));

  const sentTC = getCol('sent_terms').toLowerCase() === 'yes';
  const agreedTCRaw = getCol('agreed_terms');
  const agreedTC = agreedTCRaw.toLowerCase() === 'yes';
  const call2 = getCol('call2').toLowerCase() === 'yes';
  const sentReq = getCol('sent_requirements').toLowerCase() === 'yes';
  const confReq = getCol('confirmed_requirements').toLowerCase() === 'yes';
  const signedExcl = ['yes', 'true', '1'].includes(getCol('signed_exclusive').toLowerCase());
  const rowColor = row._color || 'NONE';

  // 12-Question Brand Survey Parsing
  const surveyPlatforms = getCol('survey_platforms');
  const surveyPrimaryChannel = getCol('survey_primary_channel');
  const surveyPostFrequency = getCol('survey_post_frequency');
  const surveyChannelFollowers = getCol('survey_channel_followers');
  const surveyGenderBreakdown = getCol('survey_gender_breakdown');
  const surveyAvgViews10 = getCol('survey_avg_views_10');
  const surveyScreenshots = getCol('survey_screenshots');
  const surveyOpportunities = getCol('survey_opportunities');
  const surveyReadCopy = getCol('survey_read_copy');
  const surveyTurnaround = getCol('survey_turnaround');
  const surveyPriorDeals = getCol('survey_prior_deals');
  const surveyKeep180 = getCol('survey_keep_180_days');
  const surveyAnalytics48h = getCol('survey_analytics_48h');
  const surveyDisallowedBrands = getCol('survey_disallowed_brands');
  const surveyRate = getCol('survey_rate');
  const surveyConfidentiality = getCol('survey_confidentiality');
  const surveyExclusiveAgent = getCol('survey_exclusive_agent');

  const hasSurveyData = Boolean(
    surveyPlatforms || surveyPrimaryChannel || surveyOpportunities || surveyRate ||
    surveyTurnaround || surveyReadCopy || surveyScreenshots || surveyExclusiveAgent
  );

  const brandSurveyObj = hasSurveyData ? {
    platforms_agreed: surveyPlatforms,
    primary_channel: surveyPrimaryChannel,
    post_frequency: surveyPostFrequency,
    channel_followers: surveyChannelFollowers,
    gender_breakdown: surveyGenderBreakdown,
    avg_views_last_10: surveyAvgViews10,
    agree_screenshots: surveyScreenshots,
    partnership_opportunities: surveyOpportunities,
    willing_read_copy: surveyReadCopy,
    turnaround_timeframe: surveyTurnaround,
    prior_deals_links: surveyPriorDeals,
    keep_assets_180_days: surveyKeep180,
    send_analytics_48h: surveyAnalytics48h,
    disallowed_brands: surveyDisallowedBrands,
    minimum_rate: surveyRate,
    confidentiality_agreed: surveyConfidentiality,
    exclusive_agent_interest: surveyExclusiveAgent
  } : null;

  // Secondary Milestones
  let exclusivityStatus = signedExcl ? 'signed_exclusive' : 'none';
  if (exclusivityStatus !== 'signed_exclusive' && surveyExclusiveAgent && surveyExclusiveAgent.toLowerCase().includes('yes')) {
    exclusivityStatus = 'interested';
  }

  const postDeliverablesSubmitted = confReq ? 1 : 0;
  const postProfileVerified = (socialAccounts.length > 0 && !socialAccounts.some(s => s.is_unreachable)) ? 1 : 0;

  const funnel = computeFunnelStage({
    color: rowColor,
    sentTerms: sentTC,
    agreedTerms: agreedTC,
    hadSecondCall: call2,
    sentRequirements: sentReq,
    confirmedRequirements: confReq,
    signedExclusive: signedExcl
  });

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
      disciplines: decipheredList.length > 0 ? decipheredList.join(', ') : disciplinesRaw,
      sheet_disciplines: disciplinesRaw,
      disciplines_source: decipheredList.length > 0 ? 'deciphered' : 'sheet',
      category_tag: cleanCategoryResult.category,
      category_source: cleanCategoryResult.source,
      content_mediums: contentMediums || null,
      total_followers: totalFollowers,
      monthly_impressions: parseImpressions(impressionsCol),
      date_applied: dateApplied,
      funnel_color: funnel.funnel_color,
      funnel_status_text: funnel.funnel_status_text,
      had_first_call: funnel.had_first_call,
      sent_terms: sentTC ? 1 : 0,
      agreed_terms: agreedTC ? 1 : 0,
      agreed_terms_raw: agreedTCRaw || null,
      had_second_call: call2 ? 1 : 0,
      sent_requirements: sentReq ? 1 : 0,
      confirmed_requirements: confReq ? 1 : 0,
      signed_exclusive: signedExcl ? 1 : 0,
      funnel_stage: funnel.funnel_stage,
      funnel_stage_label: funnel.funnel_stage_label,
      funnel_progress: funnel.funnel_progress,
      post_profile_verified: postProfileVerified,
      post_deliverables_submitted: postDeliverablesSubmitted,
      exclusivity_status: exclusivityStatus,
      brand_survey: brandSurveyObj ? JSON.stringify(brandSurveyObj) : null,
      brand_survey_completed: hasSurveyData ? 1 : 0
    },
    socialAccounts
  };
}

// ==========================================
// Phase 3 & 4: 10 Worlds & Tourist Filter Engine
// ==========================================

const MIN_HORSE_CREATOR_SCORE = Number(process.env.MIN_HORSE_CREATOR_SCORE || 40);

const DISQUALIFIER_KEYWORDS = new Set([
  'hobbyhorse', 'hobbyhorsing', 'starstable', 'ssoedit', 'breyer', 'schleich',
  'motorcycle', 'automotive', 'crypto', 'dm for credit', 'dm for removal'
]);

const EQUESTRIAN_MARKERS = [
  'horse', 'horses', 'equestrian', 'equine', '_eq', 'dressage', 'showjumping',
  'eventing', 'ranch', 'cowgirl', 'cowboy', 'rodeo', 'aqha', 'ottb', 'mustang',
  'horsemanship', 'pferd', 'reiten', 'cheval', 'caballo', 'cavallo', '🐴', '🐎', '🏇',
  'jumper', 'hunter', 'barrel', 'polo', 'farrier', 'cross country', 'vaulting', 'jousting', 'liberty',
  'riding', 'rider', 'stallion', 'mare', 'gelding', 'warmblood', 'foal', 'barn', 'stable',
  'canter', 'trot', 'piaffe', 'saddle', 'bridle', 'clinic', 'half pass', 'grand prix',
  'thoroughbred', 'racehorse', 'gallop', 'derby', 'paddock', 'jockey'
];

const TEN_WORLDS_RULES = [
  { world: 'Compete', pattern: /\b(compete|competition|jumping|show\s*jumping|dressage|eventing|polo|racing|rodeo|barrel\s*racing|cso|prca)\b/i },
  { world: 'Fun', pattern: /\b(fun|comedy|bloopers?|funny|tricks?|trick\s*riding|minis?|miniature\s*horse|ponies|pony|challenge|humor)\b/i },
  { world: 'Train', pattern: /\b(train|training|horsemanship|colt\s*start\w*|clinician|groundwork|clinics?|lessons?|reining|natural\s*horsemanship)\b/i },
  { world: 'Work', pattern: /\b(ranch|ranching|cattle|cowgirl|cowboy|farrier|farriery|draft\s*horse|logging|working\s*horse|cow\s*calf|dairy\s*farm)\b/i },
  { world: 'Life', pattern: /\b(lifestyle|vlog|day\s*in\s*the\s*life|barn\s*life|routine|grooming|equestrian\s*life|barn\s*vlog|my\s*horses?)\b/i },
  { world: 'Breed', pattern: /\b(breed|breeding|stallion|foal|mare|stud|stud\s*farm|conformation|allevamento|registry|friesian|warmblood|thoroughbred)\b/i },
  { world: 'Adventure', pattern: /\b(adventure|trail|trekking|desert|beach\s*riding|expedition|wild\s*mustang|safari|backcountry|travel|tourism)\b/i },
  { world: 'Purpose', pattern: /\b(purpose|rescue|sanctuary|therapy|hippotherapy|mustang\s*gentl\w*|rehabilitation|non-?profit|youth|foundation)\b/i },
  { world: 'Heal', pattern: /\b(heal|veterinary|vet\b|wellness|massage|chiropractic|rehab|bodywork|acupressure|hoof|dentist|nutrition|fitness)\b/i },
  { world: 'Art', pattern: /\b(art\b|classical|haute\s*[eé]cole|photography|photographer|cinematic|filming|film|vaulting|archery|theater|equestrian\s*art)\b/i }
];

const NICHE_RULES = [
  { niche: 'cowgirl', pattern: /\bcowgirl\b/i },
  { niche: 'cowboy', pattern: /\bcowboy\b/i },
  { niche: 'mustang', pattern: /\bmustang|wild\s*horse\b/i },
  { niche: 'polo', pattern: /\bpolo\b/i },
  { niche: 'jousting', pattern: /\bjousting|joust\b/i },
  { niche: 'vaulting', pattern: /\bvaulting\b/i },
  { niche: 'working_equitation', pattern: /\bworking\s*equitation\b/i },
  { niche: 'barrel_racing', pattern: /\bbarrel\s*racing|barrels\b/i },
  { niche: 'dressage', pattern: /\bdressage\b/i },
  { niche: 'show_jumping', pattern: /\bshow\s*jumping|jumpers?\b/i },
  { niche: 'miniature_horse', pattern: /\bminiature\s*horse|mini\s*horse|minis\b/i },
  { niche: 'draft_horse', pattern: /\bdraft\s*horse|drafts\b/i },
  { niche: 'endurance', pattern: /\bendurance\b/i },
  { niche: 'falconry', pattern: /\bfalconry\b/i },
  { niche: 'liberty', pattern: /\bliberty\b/i },
  { niche: 'horseball', pattern: /\bhorseball\b/i },
  { niche: 'farriery', pattern: /\bfarrier|farriery\b/i },
  { niche: 'equine_therapy', pattern: /\btherapy|hippotherapy\b/i },
  { niche: 'rescue', pattern: /\brescue|sanctuary\b/i },
  { niche: 'trail_riding', pattern: /\btrail\s*riding|trekking\b/i },
  { niche: 'reining', pattern: /\breining\b/i }
];

function deriveWorldTags(text) {
  if (!text || typeof text !== 'string') return '';
  const matched = [];
  for (const { world, pattern } of TEN_WORLDS_RULES) {
    if (pattern.test(text)) {
      matched.push(world);
    }
  }
  return matched.length > 0 ? matched.join(', ') : 'Life';
}

function deriveNicheTags(text) {
  if (!text || typeof text !== 'string') return '';
  const matched = [];
  for (const { niche, pattern } of NICHE_RULES) {
    if (pattern.test(text)) {
      matched.push(niche);
    }
  }
  return matched.join(', ');
}

function computeHorseCreatorScore(entityOrProfile = {}) {
  const handle = entityOrProfile.handle || entityOrProfile.handles || '';
  const name = entityOrProfile.name || entityOrProfile.entity_name || '';
  const bio = entityOrProfile.bio || entityOrProfile.notes || '';
  const categoryTag = entityOrProfile.category_tag || entityOrProfile.category || '';
  const disciplines = entityOrProfile.disciplines || entityOrProfile.sheet_disciplines || '';
  const worldTags = entityOrProfile.world_tags || '';
  const nicheTags = entityOrProfile.niche_tags || '';
  const source = entityOrProfile.source || entityOrProfile.category_source || entityOrProfile.disciplines_source || '';
  const isTrusted = entityOrProfile.is_trusted_source === 1 || entityOrProfile.is_trusted_source === true;

  const followers = entityOrProfile.followers || entityOrProfile.total_followers || entityOrProfile.currentFollowers || 0;
  const posts = entityOrProfile.posts || entityOrProfile.totalPosts || 0;
  const last12Posts = entityOrProfile.last12Posts || [];
  const recentCaptions = entityOrProfile.recentCaptions || [];
  const videoCount = entityOrProfile.videoCount || 0;

  const allText = `${handle} ${name} ${bio} ${categoryTag} ${disciplines} ${worldTags} ${nicheTags}`.toLowerCase();

  // 1. Hard Negative Disqualifiers Check
  for (const bad of DISQUALIFIER_KEYWORDS) {
    if (allText.includes(bad)) {
      return {
        score: 0,
        passed: false,
        reason: `Contains hard disqualified keyword: "${bad}"`
      };
    }
  }

  // 2. Minimum Floor & Grid Check (for candidate profiles and live scraped posts)
  const gridPosts = (last12Posts && last12Posts.length > 0) ? last12Posts : (recentCaptions || []);

  if (posts > 0 || gridPosts.length > 0) {
    if ((followers < 500 || (posts > 0 && posts < 5)) && (followers > 0 || posts > 0)) {
      return {
        score: 0,
        passed: false,
        reason: 'Below minimum floor (requires >= 500 followers or >= 5 posts)'
      };
    }
  }

  if (gridPosts.length > 0) {
    for (const post of gridPosts) {
      const pText = (typeof post === 'string' ? post : (post.caption || '')).toLowerCase();
      for (const bad of DISQUALIFIER_KEYWORDS) {
        if (pText.includes(bad)) {
          return {
            score: 0,
            passed: false,
            reason: `Post caption contains hard disqualified keyword: "${bad}"`
          };
        }
      }
    }

    let horsePostCount = 0;
    let videoPostCount = videoCount || 0;
    const postSample = gridPosts.slice(0, 12);
    for (const post of postSample) {
      const pText = (typeof post === 'string' ? post : `${post.caption || ''} ${post.hashtags || ''}`).toLowerCase();
      const isVideo = typeof post === 'object' && (post.isVideo || post.type === 'video' || post.type === 'reel' || post.type === 'short');
      if (isVideo) videoPostCount++;

      const isHorse = EQUESTRIAN_MARKERS.some(m => pText.includes(m));
      if (isHorse) horsePostCount++;
    }

    if (postSample.length >= 4 && horsePostCount <= 2) {
      return {
        score: 0,
        passed: false,
        reason: 'Tourist filter hard reject: <= 2 horse posts in last 12 grid posts'
      };
    }

    let markerCount = 0;
    for (const marker of EQUESTRIAN_MARKERS) {
      if (allText.includes(marker)) markerCount++;
    }
    let bioScore = markerCount >= 2 ? 40 : (markerCount === 1 ? 25 : 5);
    let postScore = horsePostCount >= 8 ? 50 : (horsePostCount >= 5 ? 30 : 15);
    let vScore = videoPostCount >= 3 ? 10 : (videoPostCount >= 1 ? 5 : 0);
    const totalScore = bioScore + postScore + vScore;
    return {
      score: totalScore,
      passed: totalScore >= MIN_HORSE_CREATOR_SCORE,
      bioScore,
      postScore,
      videoScore: vScore,
      markerCount,
      horsePostCount,
      reason: totalScore >= MIN_HORSE_CREATOR_SCORE ? 'Passed 100-Point Tourist Filter' : `Score below ${MIN_HORSE_CREATOR_SCORE} point threshold`
    };
  }

  // 3. Deterministic Baseline Score for Imported Database Records
  let markerCount = 0;
  for (const marker of EQUESTRIAN_MARKERS) {
    if (allText.includes(marker)) markerCount++;
  }

  // Bio / Name / Text relevance (Max 40 pts)
  let bioScore = 20;
  if (markerCount >= 3) bioScore = 40;
  else if (markerCount >= 2) bioScore = 35;
  else if (markerCount === 1) bioScore = 25;

  // Category & Disciplines domain validation (Max 40 pts)
  let domainScore = 20;
  const canonicalCategories = [
    'Sporting & Competition', 'Rodeo & Western Performance', 'Training & Horsemanship',
    'Equine Health & Wellness', 'Ranching & Working Equines', 'Charity, Rescue & Therapy',
    'Tourism & Retreats', 'Media, Photography & Publishing', 'Equine Business & Products'
  ];
  const hasEquineCat = canonicalCategories.some(c => categoryTag.toLowerCase().includes(c.toLowerCase()));
  if (hasEquineCat && disciplines) {
    domainScore = 40;
  } else if (hasEquineCat || disciplines) {
    domainScore = 30;
  }

  // Creator Network Provenance (Max 20 pts)
  let sourceScore = 15;
  if (isTrusted) {
    sourceScore = 20;
  } else if (source === 'NEWDATA' || worldTags || nicheTags) {
    sourceScore = 15;
  } else {
    sourceScore = 10;
  }

  const rawTotal = bioScore + domainScore + sourceScore;
  const finalScore = Math.max(0, Math.min(100, Math.round(rawTotal)));

  return {
    score: finalScore,
    passed: finalScore >= MIN_HORSE_CREATOR_SCORE,
    bioScore,
    postScore: domainScore,
    videoScore: sourceScore,
    markerCount,
    reason: 'Deterministic baseline calculated from profile, category, disciplines, and network provenance'
  };
}

const calculateHorseCreatorScore = computeHorseCreatorScore;

const STRICT_EQUINE_TERMS = [
  'horse', 'horses', 'equine', 'equestrian', 'pony', 'ponies', 'mare', 'stallion',
  'gelding', 'foal', 'filly', 'colt', 'mustang', 'thoroughbred', 'ottb', 'aqha',
  'quarter horse', 'arabian horse', 'warmblood', 'draft horse', 'clydesdale', 'friesian',
  'dressage', 'show jumping', 'showjumping', 'eventing', 'hunter jumper', 'horsemanship',
  'barrel racing', 'reining', 'roping', 'rodeo', 'cowgirl', 'vaquero', 'polo',
  'farrier', 'hoof', 'hooves', 'saddle', 'bridle', 'halter', 'lunge', 'trot', 'canter', 'gallop',
  'trail ride', 'horseback', 'hippotherapy', 'equitation', 'pferd', 'reiten', 'cheval', 'caballo',
  'bronc', 'cutting', 'reins', 'equus', 'horsey', 'rider', 'riding', 'fei',
  'racehorse', 'racehorses', 'jockey', 'derby'
];

function passesEquineGate(text) {
  if (!text || typeof text !== 'string') return false;
  const lower = text.toLowerCase();
  return STRICT_EQUINE_TERMS.some(term => {
    if (term.includes(' ')) return lower.includes(term);
    const regex = new RegExp('\\b' + term + '\\b', 'i');
    return regex.test(lower);
  });
}

function classifyBusinessOrCreator({ name = '', bio = '', website = '', email = '' }) {
  const combined = `${name} ${bio} ${website} ${email}`.toLowerCase();

  const businessPatterns = [
    /\b(llc|inc\b|ltd|corp\b|gmbh|co\b|company|enterprises?)\b/i,
    /\b(shop|store|boutique|products?|equipment|apparel|saddlery|tack\s*shop)\b/i,
    /\b(association|federation|club|registry|society|foundation|museum|council)\b/i,
    /\b(stables?|equestrian\s*center|riding\s*school|stud\s*farm|allevamento|equine\s*center)\b/i,
    /\b(hospital|veterinary\s*clinic|services?|transport|fencing|nutrition|insurance|law|attorney)\b/i,
    /\b(book\s*a\s*ride|tours?|vacation|resort|dude\s*ranch|guest\s*ranch)\b/i
  ];

  let matches = 0;
  for (const bp of businessPatterns) {
    if (bp.test(combined)) matches++;
  }

  if (matches >= 1 || (website && !website.includes('instagram.com') && !website.includes('tiktok.com') && !website.includes('youtube.com'))) {
    // Check if definitely creator despite having a website (e.g. "Equestrian Content Creator" / "Vlogger")
    if (/\b(content\s*creator|influencer|vlogger|equestrian\s*vlogs|rider\s*&\s*creator)\b/i.test(combined) && !/\b(llc|inc|store|shop)\b/i.test(combined)) {
      return 'creator';
    }
    return 'partner';
  }

  return 'creator';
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
  isInvalidHandle,
  decipherDisciplines,
  parseDateApplied,
  computeFunnelStage,
  deriveWorldTags,
  deriveNicheTags,
  computeHorseCreatorScore,
  calculateHorseCreatorScore,
  STRICT_EQUINE_TERMS,
  passesEquineGate,
  classifyBusinessOrCreator,
  TEN_WORLDS_RULES,
  NICHE_RULES,
  MIN_HORSE_CREATOR_SCORE
};

