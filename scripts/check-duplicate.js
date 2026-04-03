/**
 * Check if a URL has already been saved in knowledge-base.
 * Usage: node scripts/check-duplicate.js <url>
 * Exit code 0 = not a duplicate, exit code 1 = duplicate found
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const INDEX_PATH = path.join(ROOT, 'items.json');
const INGEST_PATH = path.join(ROOT, 'log.csv');

const rawUrl = process.argv[2];
if (!rawUrl) {
  console.error('Usage: node scripts/check-duplicate.js <url>');
  process.exit(2);
}

// Normalize URL: strip query params like ?s=46 that don't change the content
const normalizeUrl = (url) => {
  try {
    const u = new URL(url);
    u.search = ''; // strip all query params
    let normalized = u.toString().replace(/\/$/, '');
    // X/Twitter URLs: username case doesn't matter, status IDs do
    if (u.hostname === 'x.com' || u.hostname === 'twitter.com') {
      normalized = normalized.toLowerCase();
    }
    // Instagram URLs: also case-insensitive
    if (u.hostname === 'www.instagram.com' || u.hostname === 'instagram.com') {
      normalized = normalized.toLowerCase();
    }
    return normalized;
  } catch {
    return url.trim().toLowerCase();
  }
};

const needle = normalizeUrl(rawUrl);

// Check items.json
let found = null;
if (fs.existsSync(INDEX_PATH)) {
  const index = JSON.parse(fs.readFileSync(INDEX_PATH));
  const match = index.items.find(item => item.url && normalizeUrl(item.url) === needle);
  if (match) found = { id: match.id, savedAt: match.savedAt, compartment: match.compartment };
}

// Check log.csv as fallback
if (!found && fs.existsSync(INGEST_PATH)) {
  const lines = fs.readFileSync(INGEST_PATH, 'utf8').split('\n').slice(1);
  for (const line of lines) {
    const cols = line.split(',');
    if (cols[3] && normalizeUrl(cols[3]) === needle) {
      found = { id: cols[0], savedAt: cols[1] };
      break;
    }
  }
}

if (found) {
  console.log(`DUPLICATE:${JSON.stringify(found)}`);
  process.exit(1);
} else {
  console.log('NOT_DUPLICATE');
  process.exit(0);
}
