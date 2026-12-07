const db = require('../backend/src/db');

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cohort_enrichment_runs (
      entity_id INTEGER PRIMARY KEY,
      status TEXT NOT NULL,
      platforms_found TEXT,
      proof_type TEXT,
      notes TEXT,
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
  console.log('cohort_enrichment_runs table ensured successfully.');
  
  // Test a quick query
  const count = db.prepare('SELECT count(*) as count FROM cohort_enrichment_runs').get().count;
  console.log('Current cohort_enrichment_runs count:', count);
} catch (err) {
  console.error('Error:', err);
}
