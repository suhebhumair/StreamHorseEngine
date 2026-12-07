const fs = require('fs');
const path = require('path');
const db = require('../backend/src/db');

function formatNumber(num) {
  if (num === null || num === undefined) return '0';
  return Number(num).toLocaleString('en-US');
}

function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function run() {
  const getSocialsStmt = db.prepare(`
    SELECT platform, handle, current_followers, follower_source, is_unreachable, unreachable_reason
    FROM social_accounts
    WHERE entity_id = ?
    ORDER BY
      CASE platform
        WHEN 'instagram' THEN 1
        WHEN 'tiktok' THEN 2
        WHEN 'youtube' THEN 3
        WHEN 'facebook' THEN 4
        WHEN 'twitter' THEN 5
        ELSE 6
      END,
      id ASC
  `);

  const creators = db.prepare("SELECT * FROM entities WHERE entity_type = 'creator' ORDER BY id ASC").all();
  const partners = db.prepare("SELECT * FROM entities WHERE entity_type = 'partner' ORDER BY id ASC").all();

  const lines = [
    '# STREAMHORSE NETWORK — COHORT DIRECTORY',
    '# Format: <Name> | <Platform>: <handle> - <followers> (verified) | ...',
    '',
    `# --- CREATORS COHORT (${creators.length}) ---`
  ];

  for (const c of creators) {
    const socials = getSocialsStmt.all(c.id);
    const socialParts = socials.map(s => {
      let part = `${capitalize(s.platform)}: ${s.handle} - ${formatNumber(s.current_followers)}`;
      if (s.is_unreachable === 1) {
        part += ` 🔴 (unreachable: ${s.unreachable_reason || 'Not Found'})`;
      } else if (s.follower_source === 'scraped') {
        part += ` (verified)`;
      }
      return part;
    });

    if (socialParts.length > 0) {
      lines.push(`${c.name} | ${socialParts.join(' | ')}`);
    } else {
      lines.push(`${c.name}`);
    }
  }

  lines.push('');
  lines.push(`# --- LEGACY PARTNERS (${partners.length}) ---`);

  for (const p of partners) {
    const socials = getSocialsStmt.all(p.id);
    const socialParts = socials.map(s => {
      let part = `${capitalize(s.platform)}: ${s.handle} - ${formatNumber(s.current_followers)}`;
      if (s.is_unreachable === 1) {
        part += ` 🔴 (unreachable: ${s.unreachable_reason || 'Not Found'})`;
      } else if (s.follower_source === 'scraped') {
        part += ` (verified)`;
      }
      return part;
    });

    if (socialParts.length > 0) {
      lines.push(`${p.name} | ${socialParts.join(' | ')}`);
    } else {
      lines.push(`${p.name}`);
    }
  }

  const outPath = path.resolve(__dirname, '../record.txt');
  fs.writeFileSync(outPath, lines.join('\n') + '\n', 'utf8');
  console.log(`Updated record.txt with ${creators.length} creators and ${partners.length} partners!`);
}

run();
