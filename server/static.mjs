// Serves the web Lampa that the image downloads at build time (LAMPA_DIR), so one local address
// gives Lampa, the plugins and this helper together. Without LAMPA_DIR nothing is served here.
import fs from 'node:fs';
import path from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

// True when the request was answered with a file; false lets the helper's own routes run.
export function serveStatic(req, res, pathname, dir = process.env.LAMPA_DIR) {
  if (!dir || (req.method !== 'GET' && req.method !== 'HEAD')) return false;
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return false; }
  if (rel.endsWith('/')) rel += 'index.html';
  const root = path.resolve(dir);
  const file = path.resolve(root, '.' + rel);
  // path.resolve folds ../, so anything outside the folder is refused here.
  if (!file.startsWith(root + path.sep)) return false;
  let stat;
  try { stat = fs.statSync(file); } catch { return false; }
  if (!stat.isFile()) return false;
  // MSX (Smart TVs of any make) starts Lampa from msx/start.json, which Lampa ships with {domain} to fill in by hand: the
  // address the TV asked by goes in. Host comes from the client: only a host[:port] is taken
  if (rel === '/msx/start.json') {
    const host = String(req.headers && req.headers.host || '');
    if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return false;
    const body = fs.readFileSync(file, 'utf8').split('{domain}').join(host);
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': stat.size,
    // Lampa asks for its files with ?v=…, plugins without: a reload after an update gets the new ones.
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  return true;
}
