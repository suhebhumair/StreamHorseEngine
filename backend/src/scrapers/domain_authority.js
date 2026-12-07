const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const db = require('../db');

/**
 * Normalizes any URL, email, or domain string to its root registrable domain.
 * e.g. "https://www.chronofhorse.com/articles?id=1" -> "chronofhorse.com"
 * e.g. "elena@instrideproductions.com" -> "instrideproductions.com"
 */
function normalizeDomain(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let clean = rawUrl.trim().toLowerCase();

  // Strip mailto:
  if (clean.startsWith('mailto:')) clean = clean.slice(7);

  // If email address, extract domain
  if (clean.includes('@')) {
    const parts = clean.split('@');
    clean = parts[parts.length - 1];
  }

  // Strip protocol
  clean = clean.replace(/^https?:\/\//i, '');

  // Strip www. and subdomains like m. or blog.
  clean = clean.replace(/^www\./i, '');

  // Strip path & query
  clean = clean.split('/')[0].split('?')[0].split('#')[0].split(':')[0].trim();

  // Reject generic consumer email domains
  const GENERIC_PROVIDERS = new Set([
    'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'aol.com',
    'mail.com', 'zoho.com', 'protonmail.com', 'me.com', 'msn.com', 'live.com',
    'comcast.net', 'sbcglobal.net', 'att.net', 'verizon.net', 'bellsouth.net',
    'charter.net', 'cox.net', 'earthlink.net', 'mac.com', 'googlemail.com', 'ymail.com'
  ]);
  if (GENERIC_PROVIDERS.has(clean)) return null;

  // Basic domain format validation
  if (!clean || clean.length < 4 || !clean.includes('.')) return null;
  if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]\.[a-z]{2,}$/i.test(clean) && !clean.includes('.co.')) {
    // Basic fallback check
    if (!/^[a-z0-9_.-]+\.[a-z]{2,}$/i.test(clean)) return null;
  }

  return clean;
}

// Tier 1 Authority Benchmarks for major equestrian media & global bodies
const BENCHMARK_AUTHORITY = {
  'aspca.org': { da: 85, pv: 2800000 },
  'fei.org': { da: 82, pv: 1900000 },
  'usef.org': { da: 78, pv: 1200000 },
  'chronofhorse.com': { da: 74, pv: 850000 },
  'aqha.com': { da: 72, pv: 650000 },
  'paulickreport.com': { da: 71, pv: 460000 },
  'churchilldowns.com': { da: 68, pv: 410000 },
  'breederscup.com': { da: 68, pv: 380000 },
  'theplaidhorse.com': { da: 62, pv: 120000 },
  'horseillustrated.com': { da: 54, pv: 105000 },
  'myequestrianstyle.com': { da: 51, pv: 25000 },
  'equineinfoexchange.com': { da: 34, pv: 30000 },
  'decidedlyequestrian.com': { da: 31, pv: 15000 },
  'inthemoneypodcast.com': { da: 29, pv: 40000 },
  'adamsonequestrian.com': { da: 18, pv: 4000 },
  'liveridelearn.com': { da: 16, pv: 3000 }
};

/**
 * Tier 2: Queries OpenPageRank API if key available, or Wayback Machine CDX API for index density & maturity
 */
async function queryDomainAuthoritySignals(domain) {
  // If OpenPageRank API key configured
  const oprKey = process.env.OPENPAGERANK_API_KEY;
  if (oprKey) {
    try {
      const oprRes = await new Promise((resolve) => {
        const req = https.get(`https://openpagerank.com/api/v1.0/getPageRank?domains%5B0%5D=${encodeURIComponent(domain)}`, {
          headers: { 'API-OPR': oprKey, 'User-Agent': 'StreamHorse-DA/2.0' },
          timeout: 4000
        }, (res) => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => {
            try {
              const parsed = JSON.parse(data);
              if (parsed && parsed.response && parsed.response[0]) {
                const dec = parsed.response[0].page_rank_decimal || 0;
                resolve({ openPageRank: dec, rank: parsed.response[0].rank });
              } else resolve(null);
            } catch { resolve(null); }
          });
        });
        req.on('error', () => resolve(null));
        req.on('timeout', () => { req.destroy(); resolve(null); });
      });
      if (oprRes && oprRes.openPageRank > 0) {
        return { opr: oprRes.openPageRank, source: 'openpagerank' };
      }
    } catch {}
  }

  // Wayback CDX Historical Snapshot Depth
  return new Promise((resolve) => {
    const url = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain)}&output=json&fl=timestamp&collapse=timestamp:6`;
    const req = https.get(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) StreamHorse/2.0' },
      timeout: 4000
    }, (res) => {
      let data = '';
      res.on('data', chunk => {
        if (data.length < 50000) data += chunk;
      });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (Array.isArray(json) && json.length > 1) {
            const count = json.length - 1;
            const first = json[1][0];
            const firstYear = parseInt(first.slice(0, 4), 10);
            const currentYear = new Date().getFullYear();
            const ageYears = Math.max(1, currentYear - firstYear);
            resolve({ count, firstYear, ageYears, source: 'wayback' });
          } else {
            resolve({ count: 0, firstYear: null, ageYears: 0, source: 'wayback_empty' });
          }
        } catch {
          resolve({ count: 0, firstYear: null, ageYears: 0, source: 'wayback_error' });
        }
      });
    });
    req.on('error', () => resolve({ count: 0, firstYear: null, ageYears: 0, source: 'network_err' }));
    req.on('timeout', () => { req.destroy(); resolve({ count: 0, firstYear: null, ageYears: 0, source: 'timeout' }); });
  });
}

/**
 * Tier 3: Live Website Technical & Authority Signal Scraper
 * Inspects HTTP status, SSL, headers, organization schema, meta tags, and social handles.
 */
async function scrapeTechnicalSignals(domain) {
  return new Promise((resolve) => {
    const url = `https://${domain}`;
    const req = https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      timeout: 5000
    }, (res) => {
      let body = '';
      res.on('data', chunk => {
        if (body.length < 150000) body += chunk;
      });
      res.on('end', () => {
        const statusCode = res.statusCode || 200;
        const headers = res.headers || {};
        const server = (headers['server'] || '').toLowerCase();
        const hasCdn = Boolean(headers['cf-ray'] || server.includes('cloudflare') || server.includes('cloudfront') || server.includes('fastly') || server.includes('akamai'));
        const hasOrgSchema = body.includes('application/ld+json') && (body.includes('Organization') || body.includes('Corporation') || body.includes('LocalBusiness'));
        const hasMetaDesc = body.includes('name="description"') || body.includes('property="og:description"');
        const hasSocialLinks = /href="https?:\/\/(www\.)?(instagram|facebook|tiktok|youtube|twitter|x)\.com/i.test(body);

        // Social links discovery
        const discoveredSocials = {};
        const igMatch = body.match(/href="(https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9_.-]+)\/?)"/i);
        if (igMatch && !['p', 'explore', 'reels', 'stories'].includes(igMatch[2].toLowerCase())) {
          discoveredSocials.instagram = { url: igMatch[1].replace(/\?.*$/, ''), handle: igMatch[2] };
        }

        const ytMatch = body.match(/href="(https?:\/\/(?:www\.)?youtube\.com\/(@[A-Za-z0-9_.-]+|channel\/[A-Za-z0-9_.-]+|c\/[A-Za-z0-9_.-]+)\/?)"/i);
        if (ytMatch) {
          discoveredSocials.youtube = { url: ytMatch[1].replace(/\?.*$/, ''), handle: ytMatch[2].replace(/^@/, '') };
        }

        const ttMatch = body.match(/href="(https?:\/\/(?:www\.)?tiktok\.com\/(@[A-Za-z0-9_.-]+)\/?)"/i);
        if (ttMatch) {
          discoveredSocials.tiktok = { url: ttMatch[1].replace(/\?.*$/, ''), handle: ttMatch[2].replace(/^@/, '') };
        }

        const fbMatch = body.match(/href="(https?:\/\/(?:www\.)?facebook\.com\/([A-Za-z0-9_.-]+)\/?)"/i);
        if (fbMatch && !['sharer', 'share', 'dialog', 'tr'].includes(fbMatch[2].toLowerCase())) {
          discoveredSocials.facebook = { url: fbMatch[1].replace(/\?.*$/, ''), handle: fbMatch[2] };
        }

        const xMatch = body.match(/href="(https?:\/\/(?:www\.)?(?:twitter|x)\.com\/([A-Za-z0-9_.-]+)\/?)"/i);
        if (xMatch && !['intent', 'share'].includes(xMatch[2].toLowerCase())) {
          discoveredSocials.twitter = { url: xMatch[1].replace(/\?.*$/, ''), handle: xMatch[2] };
        }

        // Contact email / phone discovery
        const emailMatch = body.match(/(?:mailto:)?([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
        let contactEmail = null;
        if (emailMatch) {
          const em = emailMatch[1].toLowerCase();
          if (!em.endsWith('.png') && !em.endsWith('.jpg') && !em.endsWith('.js') && !em.includes('sentry')) {
            contactEmail = em;
          }
        }

        const phoneMatch = body.match(/(?:tel:|\(?\b[0-9]{3}\)?[-. ]?[0-9]{3}[-. ]?[0-9]{4}\b)/i);

        resolve({
          reachable: statusCode >= 200 && statusCode < 400,
          statusCode,
          hasSsl: true,
          hasCdn,
          hasOrgSchema,
          hasMetaDesc,
          hasSocialLinks,
          discoveredSocials,
          contactEmail,
          contactPhone: phoneMatch ? phoneMatch[0].replace(/^tel:/i, '').trim() : null
        });
      });
    });
    req.on('error', () => resolve({ reachable: false, hasSsl: false, discoveredSocials: {} }));
    req.on('timeout', () => { req.destroy(); resolve({ reachable: false, hasSsl: false, discoveredSocials: {} }); });
  });
}

/**
 * Calibrates the multi-tier signals into a deterministic 1–100 DA and estimated pageviews.
 */
function computeCalibratedDA(domain, authoritySignals, techSignals, followers = 0) {
  // 1. Check known benchmarks
  if (BENCHMARK_AUTHORITY[domain]) {
    return BENCHMARK_AUTHORITY[domain];
  }

  // 2. Base score for any registered web domain
  let da = 12;

  // 3. OpenPageRank direct calibration if available
  if (authoritySignals && authoritySignals.opr) {
    da = Math.round(authoritySignals.opr * 10);
  } else if (authoritySignals && authoritySignals.count > 0) {
    // Wayback snapshot & age calibration
    const agePts = Math.min(26, authoritySignals.ageYears * 2);
    let volPts = 0;
    if (authoritySignals.count >= 200) volPts = 19;
    else if (authoritySignals.count >= 100) volPts = 15;
    else if (authoritySignals.count >= 50) volPts = 11;
    else if (authoritySignals.count >= 20) volPts = 8;
    else if (authoritySignals.count >= 5) volPts = 5;
    else volPts = 2;

    da += (agePts + volPts);
  }

  // 4. Technical signals (+3 to +20)
  if (techSignals) {
    if (techSignals.reachable) da += 5;
    if (techSignals.hasSsl) da += 3;
    if (techSignals.hasCdn) da += 4;
    if (techSignals.hasOrgSchema) da += 5;
    if (techSignals.hasMetaDesc) da += 2;
    if (techSignals.hasSocialLinks) da += 3;
  }

  // 5. Corroborating brand audience footprint (+3 to +15)
  if (followers > 500000) da += 15;
  else if (followers > 100000) da += 10;
  else if (followers > 20000) da += 6;
  else if (followers > 5000) da += 3;

  // Clamp 1..100
  da = Math.max(1, Math.min(99, Math.round(da)));

  // Estimate monthly pageviews from calibrated DA tier
  let pv = 2500;
  if (da >= 75) pv = Math.round(500000 + (da - 75) * 60000);
  else if (da >= 55) pv = Math.round(100000 + (da - 55) * 20000);
  else if (da >= 40) pv = Math.round(35000 + (da - 40) * 4300);
  else if (da >= 25) pv = Math.round(12000 + (da - 25) * 1500);
  else if (da >= 15) pv = Math.round(4000 + (da - 15) * 800);
  else pv = Math.round(800 + da * 200);

  return { da, pv };
}

/**
 * Resolves Domain Authority & traffic metrics for a single domain.
 */
async function resolveDomainAuthority(rawUrl, followers = 0) {
  const domain = normalizeDomain(rawUrl);
  if (!domain) return null;

  // Check known benchmark table first
  if (BENCHMARK_AUTHORITY[domain]) {
    return {
      domain,
      domain_authority: BENCHMARK_AUTHORITY[domain].da,
      monthly_pageviews: BENCHMARK_AUTHORITY[domain].pv,
      source: 'benchmark'
    };
  }

  const [authSignals, techSignals] = await Promise.all([
    queryDomainAuthoritySignals(domain),
    scrapeTechnicalSignals(domain)
  ]);

  const calibrated = computeCalibratedDA(domain, authSignals, techSignals, followers);

  return {
    domain,
    domain_authority: calibrated.da,
    monthly_pageviews: calibrated.pv,
    technical: techSignals,
    source: authSignals?.source || 'technical_calibration'
  };
}

/**
 * Enriches all entities with valid website_url in network.db that are missing DA / pageviews.
 */
async function enrichEntitiesWithDomainAuthority(options = {}) {
  const { limit = 500, overwrite = false } = options;

  const whereClause = overwrite
    ? "WHERE website_url IS NOT NULL AND TRIM(website_url) != ''"
    : "WHERE website_url IS NOT NULL AND TRIM(website_url) != '' AND (domain_authority IS NULL OR domain_authority = 0 OR monthly_pageviews IS NULL OR monthly_pageviews = 0)";

  const targets = db.prepare(`
    SELECT id, name, website_url, total_followers, domain_authority, monthly_pageviews
    FROM entities
    ${whereClause}
    ORDER BY id ASC
    LIMIT ?
  `).all(limit);

  console.log(`[domain_authority] Resolving Domain Authority for ${targets.length} entities...`);

  const updateStmt = db.prepare(`
    UPDATE entities
    SET domain_authority = ?, monthly_pageviews = COALESCE(?, monthly_pageviews), updated_at = datetime('now')
    WHERE id = ?
  `);

  let resolvedCount = 0;
  for (const entity of targets) {
    try {
      const res = await resolveDomainAuthority(entity.website_url, entity.total_followers || 0);
      if (res && res.domain_authority) {
        updateStmt.run(res.domain_authority, res.monthly_pageviews, entity.id);
        resolvedCount++;
      }
    } catch (err) {
      console.warn(`[domain_authority] Error resolving DA for ${entity.name}:`, err.message);
    }
  }

  console.log(`[domain_authority] Successfully resolved DA for ${resolvedCount}/${targets.length} entities.`);
  return { targetsCount: targets.length, resolvedCount };
}

module.exports = {
  normalizeDomain,
  resolveDomainAuthority,
  scrapeTechnicalSignals,
  computeCalibratedDA,
  enrichEntitiesWithDomainAuthority,
  BENCHMARK_AUTHORITY
};
