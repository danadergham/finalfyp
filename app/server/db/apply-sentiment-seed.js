// Applies sentiment_seed.sql (demo feedback + Claude sentiment_results) to the
// local SQLite DB. The live *.sqlite file is gitignored, so this is how the
// sentiment demo data travels through git. Safe to re-run: feedback rows use
// INSERT OR IGNORE and sentiment_results use INSERT OR REPLACE.
//
//   npm run db:sentiment      (run after `npm run db:reset` / a seeded DB)
import { readFileSync } from 'node:fs';
import { db } from './database.js';

const sql = readFileSync(new URL('./sentiment_seed.sql', import.meta.url), 'utf8');
db.exec(sql);
const results = db.prepare('SELECT COUNT(*) AS n FROM sentiment_results').get().n;
const feedback = db.prepare('SELECT COUNT(*) AS n FROM feedback').get().n;
console.log(`Sentiment seed applied — ${feedback} feedback rows, ${results} sentiment_results rows.`);
