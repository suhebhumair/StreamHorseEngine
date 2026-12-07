const db = require('../backend/src/db');
const { resolveDomainAuthority, normalizeDomain } = require('../backend/src/scrapers/domain_authority');

const KNOWN_ORGANIZATION_DOMAINS = {
  577: 'https://www.hri.ie', // Horse Racing Ireland
  1345: 'https://www.arqana.com', // Arqana Auction
  1346: 'https://www.asianracing.org', // Asian Racing Federation
  1365: 'https://www.britishhorseracing.com', // British Horseracing Authority
  1366: 'https://www.brs.org.uk', // British Racing School
  1372: 'https://www.brownlandfarm.com', // Brownland Farm
  1375: 'https://www.caledonequestrianpark.com', // Caledon Equestrian Park
  1382: 'https://www.careersinracing.com', // Careers in Racing
  1384: 'https://www.cascadestables.net', // Cascade Stables
  1388: 'https://www.churchilldownsincorporated.com', // Churchill Downs Incorporated
  1397: 'https://www.dorchestercollection.com/ascot/coworth-park', // Coworth Park
  1398: 'https://cuixmala.com', // Cuixmala
  1405: 'https://www.emiratesequestriancentre.com', // Emirates Equestrian Centre
  1416: 'https://www.granddelmar.com', // Fairmont Grand Del Mar
  1417: 'https://www.fasigtipton.com', // Fasig-Tipton Auction
  1419: 'https://www.fegentri.com', // Fegentri
  1423: 'https://www.flhorsepark.org', // Florida Horse Park
  1425: 'https://www.foxleafarm.net', // Fox Lea Farm
  1426: 'https://www.france-galop.com', // France Galop
  1441: 'https://www.hartpury.ac.uk', // Hartpury Equine
  1442: 'https://www.hermitagefarm.com', // Hermitage Farm
  1444: 'https://www.hitsshows.com', // HITS-On-The-Hudson
  1464: 'https://www.libertyhorseassociation.com', // International Liberty Horse Association
  1470: 'https://www.ihrb.ie', // Irish Horseracing Regulatory Board
  1473: 'https://www.jra.jp', // Japan Racing Association
  1480: 'https://www.kra.co.kr', // Korea Racing Authority
  1481: 'https://www.lajollaequestriancenter.com', // La Jolla Equestrian Center
  1490: 'https://www.mjc.mo', // Macau Jockey Club
  1491: 'https://www.magicmillions.com.au', // Magic Millions Auction
  1492: 'https://www.manilajockey.com', // Manila Jockey Club
  1504: 'https://www.morningsidetrainingfarm.com', // Morningside Training Farm
  1527: 'https://www.nzracing.co.nz', // New Zealand Racing Board
  1544: 'https://www.pennentertainment.com', // Penn National Gaming
  1549: 'https://www.pinelandfarms.org', // Pineland Farms
  1556: 'https://www.qrec.gov.qa', // Qatar Racing and Equestrian Club
  1557: 'https://www.roa.co.uk', // Racehorse Owners Association
  1566: 'https://www.ascot.com', // Royal Ascot
  1583: 'https://www.stableviewfarm.com', // Stable View LLC
  1589: 'https://www.tattersalls.com', // Tattersalls
  1592: 'https://gleneagles.co.uk', // The Gleneagles Hotel
  1593: 'https://thegrandoaks.com', // The Grand Oaks Resort
  1596: 'https://www.la-equestriancenter.com', // The Los Angeles Equestrian Center
  1597: 'https://www.nationalstud.co.uk', // The National Stud
  1599: 'https://www.theranchatrockcreek.com', // The Ranch at Rock Creek
  1602: 'https://tryon.com', // Tryon Resort
  1612: 'https://www.unitedtote.com', // United Tote
  1621: 'https://www.weatherbys.co.uk', // Weatherbys
  1627: 'https://www.willrogersmemorialcenter.com', // Will Rogers Memorial Center
  1629: 'https://inglis.com.au', // William Inglis and Sons Auction
  1636: 'https://www.1st.com' // Stronach Group
};

async function cleanAndResolveWebsites() {
  console.log('[clean_urls] Starting website URL cleanup & resolution...');

  const updateUrlStmt = db.prepare('UPDATE entities SET website_url = ? WHERE id = ?');
  const updateDaStmt = db.prepare('UPDATE entities SET domain_authority = ?, monthly_pageviews = ? WHERE id = ?');
  const clearInvalidStmt = db.prepare('UPDATE entities SET website_url = NULL, domain_authority = NULL, monthly_pageviews = NULL WHERE id = ?');

  // 1. Update known organizations
  let updatedKnown = 0;
  for (const [idStr, realUrl] of Object.entries(KNOWN_ORGANIZATION_DOMAINS)) {
    const id = parseInt(idStr, 10);
    updateUrlStmt.run(realUrl, id);
    updatedKnown++;

    const res = await resolveDomainAuthority(realUrl);
    if (res && res.domain_authority) {
      updateDaStmt.run(res.domain_authority, res.monthly_pageviews, id);
    }
  }
  console.log(`[clean_urls] Updated and resolved DA for ${updatedKnown} known equestrian organizations.`);

  // 2. Clear any remaining invalid URLs with spaces or missing TLDs
  const remaining = db.prepare(`
    SELECT id, name, website_url 
    FROM entities 
    WHERE website_url IS NOT NULL AND TRIM(website_url) != ''
  `).all();

  let clearedInvalid = 0;
  for (const entity of remaining) {
    const domain = normalizeDomain(entity.website_url);
    if (!domain || entity.website_url.includes(' ')) {
      clearInvalidStmt.run(entity.id);
      clearedInvalid++;
    }
  }
  console.log(`[clean_urls] Cleared ${clearedInvalid} invalid/non-domain URL entries.`);

  // 3. Check for any remaining entities with website_url but no DA
  const missingDa = db.prepare(`
    SELECT id, name, website_url, total_followers 
    FROM entities 
    WHERE website_url IS NOT NULL AND TRIM(website_url) != '' 
      AND (domain_authority IS NULL OR domain_authority = 0)
  `).all();

  console.log(`[clean_urls] Entities with valid website missing DA: ${missingDa.length}`);
  for (const entity of missingDa) {
    try {
      const res = await resolveDomainAuthority(entity.website_url, entity.total_followers || 0);
      if (res && res.domain_authority) {
        updateDaStmt.run(res.domain_authority, res.monthly_pageviews, entity.id);
      }
    } catch {}
  }

  // 4. Final verification stats
  const finalStats = db.prepare(`
    SELECT 
      COUNT(*) as totalWithWebsite,
      SUM(CASE WHEN domain_authority IS NOT NULL AND domain_authority > 0 THEN 1 ELSE 0 END) as withDA
    FROM entities
    WHERE website_url IS NOT NULL AND TRIM(website_url) != ''
  `).get();

  const coveragePct = finalStats.totalWithWebsite > 0 
    ? Math.round((finalStats.withDA / finalStats.totalWithWebsite) * 100) 
    : 100;

  console.log(`[clean_urls] Final Status: ${finalStats.withDA}/${finalStats.totalWithWebsite} websites have DA (${coveragePct}% DA coverage).`);
}

if (require.main === module) {
  cleanAndResolveWebsites().then(() => process.exit(0)).catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { cleanAndResolveWebsites };
