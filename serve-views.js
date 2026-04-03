const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || '3456', 10);
const ROOT = path.resolve(__dirname);

const INDEX_PATH = path.join(ROOT, 'items.json');
const INGEST_PATH = path.join(ROOT, 'log.csv');
const ARCHIVES_DIR = path.join(ROOT, 'archives');
const VIEWS_DIR = path.join(ROOT, 'views');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function serveFile(res, req, filePath, baseDir) {
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(baseDir)) return sendJSON(res, 403, { error: 'Forbidden' });

  let stat;
  try { stat = fs.statSync(resolved); } catch { return sendJSON(res, 404, { error: 'Not found' }); }
  if (stat.isDirectory()) {
    const indexFile = path.join(resolved, 'index.html');
    try { stat = fs.statSync(indexFile); } catch { return sendJSON(res, 404, { error: 'Not found' }); }
    return serveFile(res, req, indexFile, baseDir);
  }

  const ext = path.extname(resolved).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';

  // Range request support for video
  const range = req.headers.range;
  if (range && ext === '.mp4') {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    if (start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      return res.end();
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': mime,
    });
    fs.createReadStream(resolved, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, { 'Content-Type': mime, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' });
  fs.createReadStream(resolved).pipe(res);
}

// --- API: GET /api/items ---
function handleGetItems(req, res) {
  try {
    const raw = fs.readFileSync(INDEX_PATH, 'utf8');
    const data = JSON.parse(raw);
    sendJSON(res, 200, data.items);
  } catch (e) {
    sendJSON(res, 500, { error: 'Failed to read index: ' + e.message });
  }
}

// --- API: GET /api/items/:id/files ---
function handleListFiles(req, res, id) {
  if (!/^[0-9]{8}-[0-9]{6}-[a-z0-9]{4}$/.test(id)) {
    return sendJSON(res, 400, { error: 'Invalid item ID format' });
  }
  const archDir = path.join(ARCHIVES_DIR, id);
  if (!archDir.startsWith(ARCHIVES_DIR) || !fs.existsSync(archDir)) {
    return sendJSON(res, 200, { files: [] });
  }
  try {
    const files = [];
    const walk = (dir, prefix) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const rel = prefix ? prefix + '/' + entry.name : entry.name;
        if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
        else files.push(rel);
      }
    };
    walk(archDir, '');
    sendJSON(res, 200, { files });
  } catch (e) {
    sendJSON(res, 500, { error: 'Failed to list files: ' + e.message });
  }
}

// --- API: DELETE /api/items/:id ---
function handleDeleteItem(req, res, id) {
  if (!/^[0-9]{8}-[0-9]{6}-[a-z0-9]{4}$/.test(id)) {
    return sendJSON(res, 400, { error: 'Invalid item ID format' });
  }

  try {
    // 1. Read index, find item
    const raw = fs.readFileSync(INDEX_PATH, 'utf8');
    const index = JSON.parse(raw);
    const itemIdx = index.items.findIndex(i => i.id === id);
    if (itemIdx === -1) return sendJSON(res, 404, { error: 'Item not found' });
    const item = index.items[itemIdx];

    // 2. Delete archive directory
    if (item.archivePath) {
      const archDir = path.resolve(ROOT, item.archivePath);
      if (archDir.startsWith(ARCHIVES_DIR) && fs.existsSync(archDir)) {
        fs.rmSync(archDir, { recursive: true, force: true });
      }
    }

    // 3. Remove from items.json (atomic write)
    index.items.splice(itemIdx, 1);
    const tmpIndex = INDEX_PATH + '.tmp';
    fs.writeFileSync(tmpIndex, JSON.stringify(index, null, 2) + '\n');
    fs.renameSync(tmpIndex, INDEX_PATH);

    // 4. Mark deleted in log.csv
    try {
      const csv = fs.readFileSync(INGEST_PATH, 'utf8').trimEnd();
      const lines = csv.split('\n');
      const header = lines[0].split(',');
      let delCol = header.indexOf('deleted_at');
      if (delCol === -1) {
        header.push('deleted_at');
        delCol = header.length - 1;
        lines[0] = header.join(',');
        for (let i = 1; i < lines.length; i++) {
          if (lines[i].trim()) lines[i] += ',';
        }
      }
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',');
        if (cols[0] === id) {
          while (cols.length <= delCol) cols.push('');
          cols[delCol] = new Date().toISOString();
          lines[i] = cols.join(',');
          break;
        }
      }
      const tmpCsv = INGEST_PATH + '.tmp';
      fs.writeFileSync(tmpCsv, lines.join('\n') + '\n');
      fs.renameSync(tmpCsv, INGEST_PATH);
    } catch (csvErr) {
      console.error('Warning: failed to update log.csv:', csvErr.message);
    }

    sendJSON(res, 200, { deleted: true, id });
  } catch (e) {
    sendJSON(res, 500, { error: 'Delete failed: ' + e.message });
  }
}

// --- API: PATCH /api/items/:id ---
function handleUpdateItem(req, res, id) {
  if (!/^[0-9]{8}-[0-9]{6}-[a-z0-9]{4}$/.test(id)) {
    return sendJSON(res, 400, { error: 'Invalid item ID format' });
  }

  let body = '';
  req.on('data', chunk => { body += chunk; if (body.length > 1e6) req.destroy(); });
  req.on('end', () => {
    try {
      const updates = JSON.parse(body);
      const raw = fs.readFileSync(INDEX_PATH, 'utf8');
      const index = JSON.parse(raw);
      const item = index.items.find(i => i.id === id);
      if (!item) return sendJSON(res, 404, { error: 'Item not found' });

      if (typeof updates.compartment === 'string') item.compartment = updates.compartment.trim();
      if (Array.isArray(updates.tags)) item.tags = updates.tags.map(t => String(t).toLowerCase().trim()).filter(Boolean);

      const tmpIndex = INDEX_PATH + '.tmp';
      fs.writeFileSync(tmpIndex, JSON.stringify(index, null, 2) + '\n');
      fs.renameSync(tmpIndex, INDEX_PATH);

      sendJSON(res, 200, { updated: true, item });
    } catch (e) {
      sendJSON(res, 500, { error: 'Update failed: ' + e.message });
    }
  });
}

// --- Request handler ---
function handler(req, res) {
  const parsed = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = decodeURIComponent(parsed.pathname);

  // CORS headers for local dev
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, DELETE, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

  // API routes
  if (pathname === '/api/items' && req.method === 'GET') {
    return handleGetItems(req, res);
  }

  const itemMatch = pathname.match(/^\/api\/items\/([^/]+)$/);
  if (itemMatch && req.method === 'DELETE') {
    return handleDeleteItem(req, res, itemMatch[1]);
  }
  if (itemMatch && req.method === 'PATCH') {
    return handleUpdateItem(req, res, itemMatch[1]);
  }

  const filesMatch = pathname.match(/^\/api\/items\/([^/]+)\/files$/);
  if (filesMatch && req.method === 'GET') {
    return handleListFiles(req, res, filesMatch[1]);
  }

  // Only GET for static files from here on
  if (req.method !== 'GET') {
    return sendJSON(res, 405, { error: 'Method not allowed' });
  }

  // Archive files
  if (pathname.startsWith('/archives/')) {
    const filePath = path.join(ARCHIVES_DIR, pathname.replace('/archives/', ''));
    return serveFile(res, req, filePath, ARCHIVES_DIR);
  }

  // Static files from views/
  const viewPath = pathname === '/' ? path.join(VIEWS_DIR, 'index.html') : path.join(VIEWS_DIR, pathname);
  serveFile(res, req, viewPath, VIEWS_DIR);
}

http.createServer(handler).listen(PORT, () => {
  console.log(`Knowledge Base Visualizer running at http://localhost:${PORT}`);
});
