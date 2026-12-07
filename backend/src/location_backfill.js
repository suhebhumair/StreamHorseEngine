const db = require('./db');

const US_STATES = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California',
  CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa',
  KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri',
  MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio',
  OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont',
  VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
  DC: 'District of Columbia'
};

const STATE_NAMES_TO_ABBR = Object.entries(US_STATES).reduce((acc, [abbr, name]) => {
  acc[name.toLowerCase()] = abbr;
  return acc;
}, {});

function cleanCity(city) {
  if (!city) return null;
  const cleaned = city
    .replace(/^(?:road|rd|st|street|ave|avenue|blvd|lane|way|dr|drive|trail|pkwy|parkway)\s+/i, '')
    .replace(/\b(?:apt|suite|unit|ste|box|po box)\s+[A-Za-z0-9-]+/gi, '')
    .replace(/^\d+\s+/, '')
    .trim();
  return cleaned.length >= 2 ? cleaned : null;
}

function parseLocationString(raw) {
  if (!raw || typeof raw !== 'string') return { city: null, state_region: null };
  const str = raw.trim();
  if (!str) return { city: null, state_region: null };

  // 1. High-priority equestrian hubs
  if (/long\s+island/i.test(str)) return { city: 'Long Island', state_region: 'NY' };
  if (/wellington/i.test(str)) return { city: 'Wellington', state_region: 'FL' };
  if (/ocala/i.test(str)) return { city: 'Ocala', state_region: 'FL' };
  if (/lexington/i.test(str)) return { city: 'Lexington', state_region: 'KY' };
  if (/london/i.test(str)) return { city: 'London', state_region: 'Greater London' };

  // 2. City, State Zip pattern, e.g. "Louisville, KY 40220", "Reston, VA 20191", "Lone Tree, CO 80107"
  const cityStateZip = str.match(/(?:^|.*?[,\s]+)([A-Za-z\s.'-]+?)[,\s]+([A-Z]{2})\s+(?:\d{5}(?:-\d{4})?)/);
  if (cityStateZip) {
    const rawCity = cityStateZip[1].replace(/^(?:PO\s+BOX\s+\d+|apt\s+[A-Za-z0-9]+|\d+\s+[A-Za-z0-9\s]+)\s*/i, '').trim();
    const stateAbbr = cityStateZip[2].toUpperCase();
    if (US_STATES[stateAbbr]) {
      return { city: cleanCity(rawCity), state_region: stateAbbr };
    }
  }

  // 3. City, State pattern (e.g. "Long Island, NY", "Santa Barbara, CA", "Miami, FL")
  const cityState = str.match(/([A-Za-z\s.'-]+?)[,\s]+([A-Z]{2})(?:$|[,\s])/);
  if (cityState) {
    const stateAbbr = cityState[2].toUpperCase();
    if (US_STATES[stateAbbr]) {
      const rawCity = cityState[1].split(',').pop().trim();
      return { city: cleanCity(rawCity), state_region: stateAbbr };
    }
  }

  // 4. Form responses like "Street, City, Zip Code, Country, State"
  const commaParts = str.split(',').map(s => s.trim()).filter(Boolean);
  if (commaParts.length >= 3) {
    for (let i = commaParts.length - 1; i >= 1; i--) {
      const part = commaParts[i];
      const stateAbbr = STATE_NAMES_TO_ABBR[part.toLowerCase()] || (US_STATES[part.toUpperCase()] ? part.toUpperCase() : null);
      if (stateAbbr) {
        const potentialCity = commaParts[1].replace(/\d+/g, '').trim();
        return { city: cleanCity(potentialCity), state_region: stateAbbr };
      }
    }
  }

  return { city: null, state_region: null };
}

function runLocationBackfill() {
  console.log('[location] Starting safe location backfill (respecting manual_lock = 1)...');
  
  // Ensure columns exist
  try {
    const cols = db.prepare("PRAGMA table_info(entities)").all().map(c => c.name);
    if (!cols.includes('city')) db.exec("ALTER TABLE entities ADD COLUMN city TEXT DEFAULT NULL;");
    if (!cols.includes('state_region')) db.exec("ALTER TABLE entities ADD COLUMN state_region TEXT DEFAULT NULL;");
  } catch (err) {
    console.warn('[location] Column ensure notice:', err.message);
  }

  const rows = db.prepare(`
    SELECT id, address_raw, city, state, state_region, country, manual_lock
    FROM entities
    WHERE (city IS NULL OR city = '' OR state_region IS NULL OR state_region = '')
      AND (manual_lock = 0 OR manual_lock IS NULL)
  `).all();

  console.log(`[location] Analyzing ${rows.length} unlocked candidates for location backfill...`);
  const updateStmt = db.prepare(`
    UPDATE entities
    SET city = COALESCE(?, city),
        state_region = COALESCE(?, state_region)
    WHERE id = ? AND (manual_lock = 0 OR manual_lock IS NULL)
  `);

  let updatedCount = 0;
  for (const r of rows) {
    const parsed = parseLocationString(r.address_raw);
    let newCity = r.city || parsed.city;
    let newState = r.state_region || r.state || parsed.state_region;

    // Clean up zip codes accidentally in city
    if (newCity && /\b\d{5}\b/.test(newCity)) {
      newCity = parsed.city || null;
    }

    if ((newCity && newCity !== r.city) || (newState && newState !== r.state_region)) {
      updateStmt.run(newCity, newState, r.id);
      updatedCount++;
    }
  }

  console.log(`[location] Safely backfilled location on ${updatedCount} entities.`);
  return updatedCount;
}

module.exports = {
  parseLocationString,
  runLocationBackfill
};

if (require.main === module) {
  runLocationBackfill();
}
