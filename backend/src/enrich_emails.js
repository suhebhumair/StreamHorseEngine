const fs = require('fs');
const path = require('path');
const db = require('./db');
const { extractCleanHandle, isInvalidHandle, deriveCategory } = require('./parser');
const { normalizeDomainKey, normalizeEmailKey, normalizeNameKey } = require('./deduplicate');

const GENERIC_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'rocketmail.com',
  'outlook.com', 'hotmail.com', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'mac.com',
  'aol.com', 'aim.com',
  'protonmail.com', 'proton.me', 'pm.me',
  'zoho.com', 'mail.com', 'gmx.com', 'gmx.net', 'yandex.com',
  'comcast.net', 'sbcglobal.net', 'verizon.net', 'att.net', 'bellsouth.net',
  'charter.net', 'cox.net', 'earthlink.net', 'btinternet.com', 'virginmedia.com', 'sky.com'
]);

const EXPLICIT_DEFUNCT_PATTERNS = [
  /\bpermanently\s+closed\b/i,
  /\bout\s+of\s+business\b/i,
  /\bclosed\s+our\s+doors\s+permanently\b/i,
  /\bno\s+longer\s+in\s+operation\b/i,
  /\bhas\s+permanently\s+ceased\s+operations\b/i,
  /\bthis\s+business\s+has\s+closed\b/i,
  /\bwe\s+are\s+no\s+longer\s+accepting\s+clients\s+and\s+have\s+closed\b/i
];

/**
 * Parses email address into localpart and domain components.
 */
function parseDomainFromEmail(email) {
  if (!email || typeof email !== 'string') return null;
  const clean = email.trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx === -1) return null;
  const localPart = clean.slice(0, atIdx).trim();
  const domain = clean.slice(atIdx + 1).trim().replace(/^www\./, '');
  if (!domain || !domain.includes('.')) return null;

  const isGeneric = GENERIC_EMAIL_DOMAINS.has(domain);
  return { localPart, domain, isGeneric };
}

/**
 * Infers a clean, human-readable company name from a custom business domain.
 * e.g., 'blueridgeequinedentistry.com' -> 'Blue Ridge Equine Dentistry'
 */
function inferBusinessNameFromDomain(domain) {
  if (!domain || typeof domain !== 'string') return 'Equine Specialist';

  // Strip TLD (.com, .co.uk, .org, .net, etc.) and common prefixes
  let base = domain.toLowerCase().replace(/^(www\.|info\.|mail\.)/, '');
  base = base.replace(/\.(co\.[a-z]{2}|[a-z]{2,8})$/i, '');

  const dictionary = [
    'equine', 'dental', 'dentistry', 'dentist', 'farrier', 'farriery',
    'veterinary', 'vet', 'clinic', 'hospital', 'services', 'service',
    'chiro', 'chiropractic', 'therapy', 'rehab', 'massage', 'physio',
    'stables', 'stable', 'farm', 'farms', 'ranch', 'ranches',
    'horsemanship', 'horse', 'horses', 'performance', 'care', 'health',
    'wellness', 'associates', 'group', 'specialists', 'specialist',
    'center', 'centre', 'blue', 'ridge', 'mountain', 'valley', 'creek',
    'green', 'silver', 'golden', 'oak', 'pine', 'country', 'north', 'south',
    'east', 'west', 'coastal', 'central', 'american', 'national', 'elite'
  ];

  let words = base.split(/[-._]/).filter(Boolean);

  if (words.length === 1) {
    let str = words[0];
    let matchedWords = [];
    while (str.length > 0) {
      let match = null;
      for (const dictWord of dictionary) {
        if (str.startsWith(dictWord)) {
          if (!match || dictWord.length > match.length) {
            match = dictWord;
          }
        }
      }
      if (match) {
        matchedWords.push(match);
        str = str.slice(match.length);
      } else {
        let nextWordIdx = -1;
        for (let i = 1; i < str.length; i++) {
          for (const dw of dictionary) {
            if (str.slice(i).startsWith(dw)) {
              nextWordIdx = i;
              break;
            }
          }
          if (nextWordIdx !== -1) break;
        }
        if (nextWordIdx !== -1) {
          matchedWords.push(str.slice(0, nextWordIdx));
          str = str.slice(nextWordIdx);
        } else {
          matchedWords.push(str);
          str = '';
        }
      }
    }
    words = matchedWords;
  }

  const name = words
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');

  return name || 'Equine Specialist';
}

/**
 * Infers industry sector tag based on email, domain, or raw text.
 */
function inferIndustrySector(text) {
  if (!text) return 'Equine Specialist';
  const t = String(text).toLowerCase();

  if (/(dentist|dental|dentistry|teeth|odontology|float)/i.test(t)) return 'Equine Dentistry';
  if (/(farrier|farriery|blacksmith|horseshoe|hoofcare|\bhoof\b|shoeing)/i.test(t)) return 'Farriery';
  if (/(veterinary|veterinarian|\bclinic\b|\bhospital\b|equinevet|\bsurgery\b|\bvet\b)/i.test(t)) return 'Veterinary';
  if (/(chiro|chiropractic|physio|physiotherapy|massage|bodywork|therapy|rehab|acupunct)/i.test(t)) return 'Equine Therapy & Rehabilitation';
  if (/(saddle|saddlery|\bfitter\b|\btack\b|\bleather\b)/i.test(t)) return 'Saddlery & Tack';
  if (/(nutrition|\bfeed\b|\bforage\b|supplement)/i.test(t)) return 'Equine Nutrition';
  if (/(horsemanship|instructor|\btrainer\b|\btraining\b)/i.test(t)) return 'Training & Horsemanship';
  return 'Equine Specialist';
}

/**
 * Ultra-conservative defunct checker:
 * ONLY flags defunct if unambiguous, explicit permanent closure text is found on page.
 */
function checkDefunctEvidence(htmlText) {
  if (!htmlText || typeof htmlText !== 'string') {
    return { isDefunct: false, reason: null };
  }

  // Strip scripts and styles to avoid false positives in comments/code
  const cleanBody = htmlText
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ');

  for (const pattern of EXPLICIT_DEFUNCT_PATTERNS) {
    const match = cleanBody.match(pattern);
    if (match) {
      return {
        isDefunct: true,
        reason: `Explicit permanent closure text: "${match[0]}"`
      };
    }
  }

  return { isDefunct: false, reason: null };
}

/**
 * Stage A: Builds an offline index from historical scrape files in the repository.
 */
function buildHistoricalScrapeIndex() {
  const index = {
    byEmail: new Map(),
    byDomain: new Map(),
    byName: new Map()
  };

  const projectRoot = path.resolve(__dirname, '../..');
  const candidateFiles = [
    path.join(projectRoot, 'output/new_creators_discovered_socials.json'),
    path.join(projectRoot, 'output/unverified_partners_easy_list.csv'),
    path.join(projectRoot, 'output/unverified_creators_easy_list.csv'),
    path.join(projectRoot, 'output/unverified_creators_easy_list.json'),
    path.join(projectRoot, 'NEWDATA_BUSINESSCREATORSANDALLOWED.txt'),
    path.join(projectRoot, 'archive/legacy_imports/NEWDATA_BUSINESSCREATORSANDALLOWED.txt'),
    path.join(projectRoot, 'VERIFY DB WITH THIS/NEWDATA_BUSINESSCREATORSANDALLOWED.txt')
  ];

  for (const filePath of candidateFiles) {
    if (!fs.existsSync(filePath)) continue;

    try {
      if (filePath.endsWith('.json')) {
        const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const items = Array.isArray(raw) ? raw : Object.values(raw);
        for (const item of items) {
          if (!item) continue;
          const socials = {};
          if (item.socials) {
            for (const [p, s] of Object.entries(item.socials)) {
              if (s && s.handle) socials[p.toLowerCase()] = s.handle;
            }
          }
          if (item.handle) socials.instagram = item.handle;

          const record = {
            name: item.name || (item.handle ? item.handle : null),
            socials,
            followers: item.followers || null
          };

          if (item.name) index.byName.set(item.name.toLowerCase().trim(), record);
          if (item.handle) index.byName.set(item.handle.toLowerCase().trim(), record);
        }
      } else if (filePath.endsWith('.csv')) {
        const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
        if (lines.length > 1) {
          const header = lines[0].split(',').map(h => h.trim().toLowerCase());
          const nameCol = header.findIndex(h => h.includes('name'));
          const emailCol = header.findIndex(h => h.includes('email'));
          const handleCol = header.findIndex(h => h.includes('handle'));
          const platformCol = header.findIndex(h => h.includes('platform'));

          for (let i = 1; i < lines.length; i++) {
            const row = lines[i].split(',');
            if (row.length < 2) continue;
            const name = nameCol >= 0 ? row[nameCol]?.trim() : null;
            const email = emailCol >= 0 ? row[emailCol]?.trim() : null;
            const handle = handleCol >= 0 ? row[handleCol]?.trim().replace(/^@/, '') : null;
            const platform = platformCol >= 0 ? row[platformCol]?.trim().toLowerCase() : null;

            if (email && email.includes('@') && email !== 'nan') {
              let rec = index.byEmail.get(email.toLowerCase());
              if (!rec) {
                rec = { name, socials: {} };
                index.byEmail.set(email.toLowerCase(), rec);
              }
              if (platform && handle) rec.socials[platform] = handle;
            }

            if (name) {
              let rec = index.byName.get(name.toLowerCase());
              if (!rec) {
                rec = { name, socials: {} };
                index.byName.set(name.toLowerCase(), rec);
              }
              if (platform && handle) rec.socials[platform] = handle;
            }
          }
        }
      }
    } catch (readErr) {
      // Ignore individual file parse errors
    }
  }

  return index;
}

/**
 * Stage C: Live Website Crawl for Social Handles & Metadata with 5-Second Timeout.
 * Ultra-conservative: If request times out or returns 404/403, business_status remains 'active'.
 */
async function crawlWebsiteForSocials(url, options = {}) {
  if (!url || typeof url !== 'string') {
    return { success: false, businessStatus: 'active', error: 'Missing URL' };
  }

  let cleanUrl = url.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) cleanUrl = 'https://' + cleanUrl;

  const timeoutMs = options.timeoutMs || 5000;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(cleanUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });
    clearTimeout(timeoutId);

    const html = await res.text();

    // Check for explicit permanent closure text
    const defunctCheck = checkDefunctEvidence(html);

    // Extract page title or site name
    let siteName = null;
    const ogSiteMatch = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i);
    if (ogSiteMatch && ogSiteMatch[1]) {
      siteName = ogSiteMatch[1].trim();
    } else {
      const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleMatch && titleMatch[1]) {
        siteName = titleMatch[1]
          .split(/[|\-–—]/)[0]
          .replace(/^(home|welcome\s+to|official\s+site)\s*/i, '')
          .trim();
      }
    }

    // Extract official social links from <a href="...">
    const socials = {};
    const linkMatches = html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi);

    for (const match of linkMatches) {
      const link = match[1];
      if (/instagram\.com\/([a-zA-Z0-9._]+)/i.test(link) && !socials.instagram) {
        const m = link.match(/instagram\.com\/([a-zA-Z0-9._]+)/i);
        const h = extractCleanHandle(m[1], 'instagram');
        if (h && !isInvalidHandle(h)) socials.instagram = h;
      } else if (/(?:facebook\.com|fb\.com)\/([a-zA-Z0-9._-]+)/i.test(link) && !socials.facebook) {
        const m = link.match(/(?:facebook\.com|fb\.com)\/([a-zA-Z0-9._-]+)/i);
        const h = extractCleanHandle(m[1], 'facebook');
        if (h && !isInvalidHandle(h)) socials.facebook = h;
      } else if (/youtube\.com\/(?:@|c\/|channel\/)?([a-zA-Z0-9._-]+)/i.test(link) && !socials.youtube) {
        const m = link.match(/youtube\.com\/(?:@|c\/|channel\/)?([a-zA-Z0-9._-]+)/i);
        const h = extractCleanHandle(m[1], 'youtube');
        if (h && !isInvalidHandle(h)) socials.youtube = h;
      } else if (/tiktok\.com\/@([a-zA-Z0-9._]+)/i.test(link) && !socials.tiktok) {
        const m = link.match(/tiktok\.com\/@([a-zA-Z0-9._]+)/i);
        const h = extractCleanHandle(m[1], 'tiktok');
        if (h && !isInvalidHandle(h)) socials.tiktok = h;
      } else if (/(?:twitter\.com|x\.com)\/([a-zA-Z0-9_]+)/i.test(link) && !socials.twitter) {
        const m = link.match(/(?:twitter\.com|x\.com)\/([a-zA-Z0-9_]+)/i);
        const h = extractCleanHandle(m[1], 'twitter');
        if (h && !isInvalidHandle(h)) socials.twitter = h;
      }
    }

    return {
      success: true,
      siteName,
      socials,
      businessStatus: defunctCheck.isDefunct ? 'defunct' : 'active',
      defunctReason: defunctCheck.reason
    };
  } catch (err) {
    clearTimeout(timeoutId);
    // Strict conservative rule: Never mark defunct on network errors, timeouts, or 404s!
    return {
      success: false,
      businessStatus: 'active',
      error: err.message
    };
  }
}

/**
 * Enriches a single specialist record using Stage A, Stage B, and Stage C.
 */
async function enrichSpecialistRecord(inputRecord, options = {}) {
  const email = inputRecord.email ? inputRecord.email.trim() : null;
  const rawName = inputRecord.name ? inputRecord.name.trim() : null;
  const historyIndex = options.historyIndex || buildHistoricalScrapeIndex();

  let websiteUrl = inputRecord.website_url ? inputRecord.website_url.trim() : null;
  let resolvedName = rawName;
  let industrySector = inputRecord.industry_sector || null;
  let businessStatus = 'active';
  let defunctReason = null;
  const socials = { ...(inputRecord.socials || {}) };

  // Stage A: Historical Scrape Cross-Match
  if (email && historyIndex.byEmail.has(email.toLowerCase())) {
    const historical = historyIndex.byEmail.get(email.toLowerCase());
    if (!resolvedName && historical.name) resolvedName = historical.name;
    if (historical.socials) {
      Object.assign(socials, historical.socials);
    }
  }
  if (resolvedName && historyIndex.byName.has(resolvedName.toLowerCase())) {
    const historical = historyIndex.byName.get(resolvedName.toLowerCase());
    if (historical.socials) {
      Object.assign(socials, historical.socials);
    }
  }

  // Stage B: Reverse Email-to-Domain & Name Extraction
  if (email) {
    const parsed = parseDomainFromEmail(email);
    if (parsed) {
      if (parsed.isGeneric) {
        // Generic email provider (gmail, yahoo, etc.) - DO NOT set website_url!
        websiteUrl = websiteUrl || null;
        if (!resolvedName) {
          // Infer clean contact name from localpart (e.g. 'dr.sarah.jenkins' -> 'Dr Sarah Jenkins')
          resolvedName = parsed.localPart
            .replace(/[._-]+/g, ' ')
            .trim()
            .split(' ')
            .map(w => w.charAt(0).toUpperCase() + w.slice(1))
            .join(' ');
        }
      } else {
        // Custom business domain (e.g. info@blueridgeequinedentistry.com)
        if (!websiteUrl) {
          websiteUrl = `https://${parsed.domain}`;
        }
        if (!resolvedName || resolvedName === 'Equestrian Business' || resolvedName === 'Equine Specialist') {
          resolvedName = inferBusinessNameFromDomain(parsed.domain);
        }
      }

      if (!industrySector) {
        industrySector = inferIndustrySector(`${parsed.domain} ${parsed.localPart} ${resolvedName || ''}`);
      }
    }
  }

  if (!industrySector && resolvedName) {
    industrySector = inferIndustrySector(resolvedName);
  }

  // Stage C: Live Website Crawl for Social Handles & Title (if website exists and crawl enabled)
  if (websiteUrl && options.crawl !== false) {
    try {
      const crawlRes = await crawlWebsiteForSocials(websiteUrl, { timeoutMs: options.timeoutMs || 5000 });
      if (crawlRes.success) {
        if (!resolvedName && crawlRes.siteName) {
          resolvedName = crawlRes.siteName;
        }
        if (crawlRes.socials) {
          Object.assign(socials, crawlRes.socials);
        }
        if (crawlRes.businessStatus === 'defunct') {
          businessStatus = 'defunct';
          defunctReason = crawlRes.defunctReason;
        }
      }
    } catch {}
  }

  return {
    email,
    name: resolvedName || 'Equine Specialist',
    website_url: websiteUrl,
    industry_sector: industrySector || 'Equine Specialist',
    business_status: businessStatus,
    defunct_reason: defunctReason,
    socials
  };
}

/**
 * Ingests a specialist list (array of records or file path) and merges/inserts into network.db.
 */
async function ingestSpecialistList(source, options = {}) {
  let records = [];

  if (typeof source === 'string') {
    if (fs.existsSync(source)) {
      const content = fs.readFileSync(source, 'utf8');
      const lines = content.split(/\r?\n/).filter(l => l.trim().length > 0);
      for (const line of lines) {
        if (line.includes(',')) {
          const parts = line.split(',');
          records.push({ email: parts[0]?.trim(), name: parts[1]?.trim() });
        } else if (line.includes('@')) {
          records.push({ email: line.trim() });
        }
      }
    }
  } else if (Array.isArray(source)) {
    records = source;
  }

  console.log(`[enrich_emails] Processing ${records.length} specialist records...`);
  const historyIndex = buildHistoricalScrapeIndex();

  const stats = {
    total: records.length,
    updated: 0,
    created: 0,
    defunctFlagged: 0
  };

  const findEntityByEmail = db.prepare('SELECT id, name, website_url, industry_sector, business_status FROM entities WHERE LOWER(TRIM(email)) = LOWER(TRIM(?))');
  const findEntityByDomain = db.prepare('SELECT id, name, website_url, industry_sector, business_status FROM entities WHERE website_url IS NOT NULL AND LOWER(website_url) LIKE ?');
  const findEntityByName = db.prepare('SELECT id, name, website_url, industry_sector, business_status FROM entities WHERE LOWER(TRIM(name)) = LOWER(TRIM(?))');

  const insertEntity = db.prepare(`
    INSERT INTO entities (
      name, entity_type, email, website_url, industry_sector, category_tag,
      category_source, business_status, defunct_reason, funnel_stage, funnel_stage_label,
      funnel_color, funnel_progress, updated_at, first_synced_at, last_synced_at
    ) VALUES (
      ?, 'partner', ?, ?, ?, 'Equine Health & Wellness',
      'specialist_enrichment', ?, ?, 'legacy_partner', 'Legacy Partner',
      'NONE', NULL, datetime('now'), datetime('now'), datetime('now')
    )
  `);

  const updateEntity = db.prepare(`
    UPDATE entities SET
      name = CASE WHEN name = 'Equine Specialist' OR name = 'Equestrian Business' THEN ? ELSE name END,
      email = COALESCE(email, ?),
      website_url = COALESCE(website_url, ?),
      industry_sector = COALESCE(industry_sector, ?),
      business_status = CASE WHEN ? = 'defunct' THEN 'defunct' ELSE business_status END,
      defunct_reason = COALESCE(?, defunct_reason),
      updated_at = datetime('now')
    WHERE id = ?
  `);

  const insertSocial = db.prepare(`
    INSERT OR IGNORE INTO social_accounts (
      entity_id, platform, handle, sheet_handle, profile_url, current_followers,
      follower_source, handle_source, last_updated_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 0, 'scraped', 'specialist_enrichment', datetime('now'), datetime('now'))
  `);

  for (const rec of records) {
    const enriched = await enrichSpecialistRecord(rec, { historyIndex, crawl: options.crawl });

    let existing = null;
    if (enriched.email) existing = findEntityByEmail.get(enriched.email);
    if (!existing && enriched.website_url) {
      const d = normalizeDomainKey(enriched.website_url);
      if (d) existing = findEntityByDomain.get(`%${d}%`);
    }
    if (!existing && enriched.name) {
      existing = findEntityByName.get(enriched.name);
    }

    let entityId = null;
    if (existing) {
      entityId = existing.id;
      updateEntity.run(
        enriched.name,
        enriched.email,
        enriched.website_url,
        enriched.industry_sector,
        enriched.business_status,
        enriched.defunct_reason,
        entityId
      );
      stats.updated++;
    } else {
      const res = insertEntity.run(
        enriched.name,
        enriched.email,
        enriched.website_url,
        enriched.industry_sector,
        enriched.business_status,
        enriched.defunct_reason
      );
      entityId = res.lastInsertRowid;
      stats.created++;
    }

    if (enriched.business_status === 'defunct') stats.defunctFlagged++;

    // Insert discovered social links
    for (const [platform, handle] of Object.entries(enriched.socials)) {
      if (handle && entityId) {
        let profileUrl = null;
        if (platform === 'instagram') profileUrl = `https://www.instagram.com/${handle}/`;
        else if (platform === 'facebook') profileUrl = `https://www.facebook.com/${handle}`;
        else if (platform === 'youtube') profileUrl = `https://www.youtube.com/@${handle}`;
        else if (platform === 'tiktok') profileUrl = `https://www.tiktok.com/@${handle}`;
        else if (platform === 'twitter' || platform === 'x') profileUrl = `https://www.x.com/${handle}`;

        insertSocial.run(entityId, platform, handle, handle, profileUrl);
      }
    }
  }

  console.log('[enrich_emails] Specialist enrichment finished:', stats);
  return { success: true, stats };
}

if (require.main === module) {
  const sampleArg = process.argv[2];
  if (sampleArg) {
    ingestSpecialistList(sampleArg, { crawl: false })
      .then(res => {
        console.log('[enrich_emails] Run finished:', res);
        process.exit(0);
      })
      .catch(err => {
        console.error('[enrich_emails] Error:', err);
        process.exit(1);
      });
  } else {
    console.log('[enrich_emails] CLI ready. Usage: node backend/src/enrich_emails.js <file_path>');
  }
}

module.exports = {
  enrichSpecialistRecord,
  ingestSpecialistList,
  parseDomainFromEmail,
  inferBusinessNameFromDomain,
  inferIndustrySector,
  checkDefunctEvidence,
  crawlWebsiteForSocials,
  buildHistoricalScrapeIndex,
  GENERIC_EMAIL_DOMAINS
};
