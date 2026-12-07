const fs = require('fs');
const path = require('path');
const db = require('./db');
const {
  normalizeDomain,
  resolveDomainAuthority,
  scrapeTechnicalSignals,
  enrichEntitiesWithDomainAuthority
} = require('./scrapers/domain_authority');
const { recalculateEntityFollowers } = require('./scrapers/enrich');

// Simple native concurrent worker pool (zero dependency)
async function runConcurrent(items, concurrency, fn) {
  const results = new Array(items.length);
  let currentIndex = 0;
  async function worker() {
    while (currentIndex < items.length) {
      const idx = currentIndex++;
      try {
        results[idx] = await fn(items[idx], idx);
      } catch (err) {
        results[idx] = { error: err.message };
      }
    }
  }
  const workerCount = Math.min(concurrency, items.length);
  const workers = Array.from({ length: workerCount }, () => worker());
  await Promise.all(workers);
  return results;
}

// Minimal RFC 4180 CSV Parser handling multiline fields and quotes
function parseCsv(content) {
  const rows = [];
  let currentRow = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    const nextChar = content[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        i++; // Skip escaped quote
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      currentRow.push(currentField);
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') i++; // Skip CRLF
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

const SOCIAL_HOSTS = new Set([
  'instagram.com', 'facebook.com', 'tiktok.com', 'youtube.com', 'twitter.com', 'x.com',
  'linkedin.com', 'pinterest.com', 'patreon.com', 'twitch.tv', 'discord.gg', 'discord.com'
]);

function extractUrlFromText(text) {
  if (!text || typeof text !== 'string') return null;
  const match = text.match(/(?:https?:\/\/)?(?:www\.)?([a-zA-Z0-9][-a-zA-Z0-9]*\.)+(?:com|org|net|co\.uk|tv|us|io|ca|me|de|fr|info|biz|site|club|app|live|page)\b(?:\/[^\s,;)]*)?/i);
  if (!match) return null;
  const rawUrl = match[0].replace(/[.,;)]+$/, '');
  const domain = normalizeDomain(rawUrl);
  if (!domain || SOCIAL_HOSTS.has(domain)) return null;
  return rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;
}

function extractPageviewsFromText(text) {
  if (!text || typeof text !== 'string') return null;
  const match = text.match(/(\d+(?:,\d+)*(?:\.\d+)?)\s*(k\b|m\b)?\s*(?:page\s*views|pageviews|views|visits|monthly\s*views|monthly\s*visitors|visitors)/i);
  if (!match) return null;
  const rawNum = match[1].replace(/,/g, '');
  let val = parseFloat(rawNum);
  if (isNaN(val)) return null;
  const mult = (match[2] || '').toLowerCase();
  if (mult === 'k') val *= 1000;
  else if (mult === 'm') val *= 1000000;
  return Math.round(val);
}

/**
 * Pass 1: Extract websites and pageviews from Column 10 of StreamHorsEngage Form Responses
 */
async function enrichFromCol10() {
  console.log('[enrich_all] --- Pass 1: Extracting Websites & Pageviews from Column 10 ---');
  const possiblePaths = [
    path.resolve(__dirname, '../../StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
    path.resolve(__dirname, '../../archive/legacy_imports/StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
    path.resolve(__dirname, '../StreamHorsEngage (Responses) - Form Responses 1 (1).csv'),
    path.resolve(__dirname, './StreamHorsEngage (Responses) - Form Responses 1 (1).csv')
  ];

  let csvPath = possiblePaths.find(p => fs.existsSync(p));
  if (!csvPath) {
    console.warn('[enrich_all] StreamHorsEngage Form Responses CSV not found; skipping Pass 1');
    return { websitesAdded: 0, pageviewsAdded: 0, matched: 0 };
  }

  const content = fs.readFileSync(csvPath, 'utf8');
  const rows = parseCsv(content);
  if (rows.length < 2) return { websitesAdded: 0, pageviewsAdded: 0, matched: 0 };

  const updateWebStmt = db.prepare(`
    UPDATE entities 
    SET website_url = ?, updated_at = datetime('now')
    WHERE id = ? AND (website_url IS NULL OR TRIM(website_url) = '')
  `);

  const updatePvStmt = db.prepare(`
    UPDATE entities 
    SET monthly_pageviews = ?, updated_at = datetime('now')
    WHERE id = ? AND (monthly_pageviews IS NULL OR monthly_pageviews = 0)
  `);

  let websitesAdded = 0;
  let pageviewsAdded = 0;
  let matched = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length < 11) continue;

    const name = (row[1] || '').trim();
    const email = (row[2] || '').trim().toLowerCase();
    const col10 = (row[10] || '').trim();
    if (!col10) continue;

    const extractedUrl = extractUrlFromText(col10);
    const extractedPv = extractPageviewsFromText(col10);
    if (!extractedUrl && !extractedPv) continue;

    // Match entity in DB
    let entity = null;
    if (email) {
      entity = db.prepare('SELECT id, name, website_url, monthly_pageviews FROM entities WHERE LOWER(TRIM(email)) = ? LIMIT 1').get(email);
    }
    if (!entity && name) {
      entity = db.prepare('SELECT id, name, website_url, monthly_pageviews FROM entities WHERE LOWER(TRIM(name)) = LOWER(?) LIMIT 1').get(name);
    }

    if (entity) {
      matched++;
      if (extractedUrl && (!entity.website_url || !entity.website_url.trim())) {
        updateWebStmt.run(extractedUrl, entity.id);
        websitesAdded++;
      }
      if (extractedPv && (!entity.monthly_pageviews || entity.monthly_pageviews === 0)) {
        updatePvStmt.run(extractedPv, entity.id);
        pageviewsAdded++;
      }
    }
  }

  console.log(`[enrich_all] Pass 1 complete: ${matched} matched creators, +${websitesAdded} websites added, +${pageviewsAdded} pageviews added.`);
  return { websitesAdded, pageviewsAdded, matched };
}

/**
 * Pass 2: Reverse-Email custom domains into official websites
 */
async function enrichReverseEmailWebsites() {
  console.log('[enrich_all] --- Pass 2: Reverse-Email Custom Domains to Websites ---');
  const candidates = db.prepare(`
    SELECT id, name, email, website_url 
    FROM entities 
    WHERE (website_url IS NULL OR TRIM(website_url) = '')
      AND email IS NOT NULL AND TRIM(email) != ''
  `).all();

  const updateStmt = db.prepare(`
    UPDATE entities 
    SET website_url = ?, updated_at = datetime('now')
    WHERE id = ?
  `);

  let added = 0;
  for (const entity of candidates) {
    const domain = normalizeDomain(entity.email);
    if (domain) {
      const webUrl = `https://${domain}`;
      updateStmt.run(webUrl, entity.id);
      added++;
    }
  }

  console.log(`[enrich_all] Pass 2 complete: +${added} websites added from custom email domains.`);
  return { websitesAdded: added };
}

/**
 * Pass 3: Harvest emails, websites & social accounts from discovered socials JSON
 */
async function harvestSocialBioLinks() {
  console.log('[enrich_all] --- Pass 3: Harvesting Social Bio Links & Secondary Platforms ---');
  const possiblePaths = [
    path.resolve(__dirname, '../../output/new_creators_discovered_socials.json'),
    path.resolve(__dirname, '../output/new_creators_discovered_socials.json'),
    path.resolve(__dirname, './output/new_creators_discovered_socials.json')
  ];

  const jsonPath = possiblePaths.find(p => fs.existsSync(p));
  if (!jsonPath) {
    console.warn('[enrich_all] new_creators_discovered_socials.json not found; skipping Pass 3');
    return { emailsAdded: 0, websitesAdded: 0, socialsAdded: 0 };
  }

  const items = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  let emailsAdded = 0;
  let websitesAdded = 0;
  let socialsAdded = 0;

  const updateEmailStmt = db.prepare(`
    UPDATE entities 
    SET email = ?, updated_at = datetime('now')
    WHERE id = ? AND (email IS NULL OR TRIM(email) = '')
  `);

  const updateWebStmt = db.prepare(`
    UPDATE entities 
    SET website_url = ?, updated_at = datetime('now')
    WHERE id = ? AND (website_url IS NULL OR TRIM(website_url) = '')
  `);

  const insertSocialStmt = db.prepare(`
    INSERT INTO social_accounts (
      entity_id, platform, handle, profile_url, current_followers, handle_source, follower_source, is_unreachable, last_updated_at
    ) VALUES (?, ?, ?, ?, ?, 'bio_harvest', 'discovered', 0, datetime('now'))
  `);

  for (const item of items) {
    const handle = (item.handle || '').trim().toLowerCase();
    const name = (item.name || '').trim();
    const bio = item.bio || '';
    const meta = item.metaDescription || '';
    const text = `${bio} ${meta}`;

    // Find matching entity
    let entity = null;
    if (handle) {
      entity = db.prepare(`
        SELECT e.id, e.name, e.email, e.website_url 
        FROM entities e
        JOIN social_accounts s ON s.entity_id = e.id
        WHERE LOWER(s.handle) = ?
        LIMIT 1
      `).get(handle);
    }
    if (!entity && name) {
      entity = db.prepare('SELECT id, name, email, website_url FROM entities WHERE LOWER(TRIM(name)) = LOWER(?) LIMIT 1').get(name);
    }

    if (!entity) continue;

    // Email extraction from bio
    const emailMatch = text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (emailMatch && (!entity.email || !entity.email.trim())) {
      const em = emailMatch[1].toLowerCase();
      if (!em.endsWith('.png') && !em.endsWith('.jpg') && !em.includes('sentry')) {
        updateEmailStmt.run(em, entity.id);
        emailsAdded++;
      }
    }

    // Website extraction from bio
    const webMatch = extractUrlFromText(text);
    if (webMatch && (!entity.website_url || !entity.website_url.trim())) {
      updateWebStmt.run(webMatch, entity.id);
      websitesAdded++;
    }

    // Connect discovered secondary platforms
    if (item.socials && typeof item.socials === 'object') {
      for (const [platform, data] of Object.entries(item.socials)) {
        if (!data || !data.handle) continue;
        const p = platform.toLowerCase();
        const existing = db.prepare(`
          SELECT id FROM social_accounts WHERE entity_id = ? AND LOWER(platform) = ?
        `).get(entity.id, p);

        if (!existing) {
          const count = typeof data.followers === 'number' ? data.followers : 0;
          insertSocialStmt.run(entity.id, p, data.handle, data.url || null, count);
          socialsAdded++;
        }
      }
    }
  }

  console.log(`[enrich_all] Pass 3 complete: +${emailsAdded} emails, +${websitesAdded} websites, +${socialsAdded} social accounts added.`);
  return { emailsAdded, websitesAdded, socialsAdded };
}

/**
 * Pass 4: Harvest technical website signals, contact emails & discovered socials from official sites
 */
async function harvestWebsiteSocials(options = {}) {
  const { concurrency = 8, limit = 200 } = options;
  console.log(`[enrich_all] --- Pass 4: Technical Website Scraping & Social Discovery (limit: ${limit}) ---`);

  const entities = db.prepare(`
    SELECT id, name, email, website_url 
    FROM entities 
    WHERE website_url IS NOT NULL AND TRIM(website_url) != ''
    ORDER BY id ASC
    LIMIT ?
  `).all(limit);

  const updateEmailStmt = db.prepare(`
    UPDATE entities 
    SET email = ?, updated_at = datetime('now')
    WHERE id = ? AND (email IS NULL OR TRIM(email) = '')
  `);

  const insertSocialStmt = db.prepare(`
    INSERT INTO social_accounts (
      entity_id, platform, handle, profile_url, current_followers, handle_source, follower_source, is_unreachable, last_updated_at
    ) VALUES (?, ?, ?, ?, 0, 'website', 'discovered', 0, datetime('now'))
  `);

  let emailsAdded = 0;
  let socialsAdded = 0;

  await runConcurrent(entities, concurrency, async (entity) => {
    const domain = normalizeDomain(entity.website_url);
    if (!domain) return;

    try {
      const tech = await scrapeTechnicalSignals(domain);
      if (!tech || !tech.reachable) return;

      // Email discovery
      if (tech.contactEmail && (!entity.email || !entity.email.trim())) {
        updateEmailStmt.run(tech.contactEmail, entity.id);
        emailsAdded++;
      }

      // Social handle discovery
      if (tech.discoveredSocials && typeof tech.discoveredSocials === 'object') {
        for (const [platform, info] of Object.entries(tech.discoveredSocials)) {
          if (!info || !info.handle) continue;
          const p = platform.toLowerCase();
          const existing = db.prepare(`
            SELECT id FROM social_accounts WHERE entity_id = ? AND LOWER(platform) = ?
          `).get(entity.id, p);

          if (!existing) {
            insertSocialStmt.run(entity.id, p, info.handle, info.url || null);
            socialsAdded++;
          }
        }
      }
    } catch {}
  });

  console.log(`[enrich_all] Pass 4 complete: +${emailsAdded} emails, +${socialsAdded} social handles discovered from live sites.`);
  return { emailsAdded, socialsAdded };
}

/**
 * Pass 5: Calibrate & Assign Domain Authority and Monthly Pageviews to 100% of websites
 */
async function enrichDomainAuthorityAll(options = {}) {
  const { concurrency = 10, limit = 1000 } = options;
  console.log(`[enrich_all] --- Pass 5: Resolving Domain Authority & Monthly Pageviews (limit: ${limit}) ---`);

  // Target any entity with website missing DA/PV or with 0 DA
  const targets = db.prepare(`
    SELECT id, name, website_url, total_followers, domain_authority, monthly_pageviews
    FROM entities
    WHERE website_url IS NOT NULL AND TRIM(website_url) != ''
      AND (domain_authority IS NULL OR domain_authority = 0 OR monthly_pageviews IS NULL OR monthly_pageviews = 0)
    ORDER BY id ASC
    LIMIT ?
  `).all(limit);

  console.log(`[enrich_all] Found ${targets.length} entities with websites requiring DA resolution.`);

  const updateStmt = db.prepare(`
    UPDATE entities
    SET domain_authority = ?, monthly_pageviews = COALESCE(?, monthly_pageviews), updated_at = datetime('now')
    WHERE id = ?
  `);

  let resolved = 0;

  await runConcurrent(targets, concurrency, async (entity) => {
    try {
      const res = await resolveDomainAuthority(entity.website_url, entity.total_followers || 0);
      if (res && res.domain_authority) {
        updateStmt.run(res.domain_authority, res.monthly_pageviews, entity.id);
        resolved++;
      }
    } catch (err) {
      console.warn(`[enrich_all] DA resolution failed for ${entity.name}:`, err.message);
    }
  });

  const totals = db.prepare(`
    SELECT 
      COUNT(*) as totalWithWebsite,
      SUM(CASE WHEN domain_authority IS NOT NULL AND domain_authority > 0 THEN 1 ELSE 0 END) as withDA
    FROM entities
    WHERE website_url IS NOT NULL AND TRIM(website_url) != ''
  `).get();

  const daCoveragePercent = totals.totalWithWebsite > 0 
    ? Math.round((totals.withDA / totals.totalWithWebsite) * 100) 
    : 100;

  console.log(`[enrich_all] Pass 5 complete: Resolved DA for ${resolved} entities. Overall DA Coverage: ${totals.withDA}/${totals.totalWithWebsite} (${daCoveragePercent}%).`);
  return { targetsCount: targets.length, resolvedCount: resolved, ...totals, daCoveragePercent };
}

/**
 * Master Runner: Executes all 5 passes sequentially and returns comprehensive report
 */
async function runDeepEnrichment(options = {}) {
  const startTime = Date.now();
  console.log('===============================================================');
  console.log('🚀 STARTING STREAMHORSE MULTI-PASS DEEP ENRICHMENT ENGINE');
  console.log('===============================================================');

  const beforeCounts = db.prepare(`
    SELECT 
      COUNT(*) as totalEntities,
      SUM(CASE WHEN website_url IS NOT NULL AND TRIM(website_url) != '' THEN 1 ELSE 0 END) as withWebsite,
      SUM(CASE WHEN email IS NOT NULL AND TRIM(email) != '' THEN 1 ELSE 0 END) as withEmail,
      SUM(CASE WHEN domain_authority IS NOT NULL AND domain_authority > 0 THEN 1 ELSE 0 END) as withDA
    FROM entities
  `).get();

  const col10 = await enrichFromCol10();
  const reverseEmail = await enrichReverseEmailWebsites();
  const bioHarvest = await harvestSocialBioLinks();
  const websiteHarvest = await harvestWebsiteSocials({ limit: options.websiteLimit || 150 });
  const domainAuthority = await enrichDomainAuthorityAll({ limit: options.daLimit || 1000 });

  const afterCounts = db.prepare(`
    SELECT 
      COUNT(*) as totalEntities,
      SUM(CASE WHEN website_url IS NOT NULL AND TRIM(website_url) != '' THEN 1 ELSE 0 END) as withWebsite,
      SUM(CASE WHEN email IS NOT NULL AND TRIM(email) != '' THEN 1 ELSE 0 END) as withEmail,
      SUM(CASE WHEN domain_authority IS NOT NULL AND domain_authority > 0 THEN 1 ELSE 0 END) as withDA
    FROM entities
  `).get();

  const durationMs = Date.now() - startTime;
  console.log('===============================================================');
  console.log(`✅ DEEP ENRICHMENT COMPLETE in ${(durationMs / 1000).toFixed(1)}s`);
  console.log(`   Websites: ${beforeCounts.withWebsite} -> ${afterCounts.withWebsite} (+${afterCounts.withWebsite - beforeCounts.withWebsite})`);
  console.log(`   Emails:   ${beforeCounts.withEmail} -> ${afterCounts.withEmail} (+${afterCounts.withEmail - beforeCounts.withEmail})`);
  console.log(`   DA Scores: ${beforeCounts.withDA} -> ${afterCounts.withDA} (+${afterCounts.withDA - beforeCounts.withDA})`);
  console.log('===============================================================');

  return {
    success: true,
    durationMs,
    before: beforeCounts,
    after: afterCounts,
    passes: {
      col10,
      reverseEmail,
      bioHarvest,
      websiteHarvest,
      domainAuthority
    }
  };
}

// CLI Execution
if (require.main === module) {
  runDeepEnrichment()
    .then((result) => {
      console.log('Summary Result:', JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error('[enrich_all] Execution failed:', err);
      process.exit(1);
    });
}

module.exports = {
  runDeepEnrichment,
  enrichFromCol10,
  enrichReverseEmailWebsites,
  harvestSocialBioLinks,
  harvestWebsiteSocials,
  enrichDomainAuthorityAll,
  extractUrlFromText,
  extractPageviewsFromText
};
