const db = require('../backend/src/db');

const rows = db.prepare(`
  SELECT id, name, website_url, email
  FROM entities
  WHERE website_url IS NOT NULL AND TRIM(website_url) != ''
  LIMIT 5
`).all();

console.log(rows);
