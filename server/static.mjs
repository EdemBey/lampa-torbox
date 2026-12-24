// Serves the web Lampa that the image downloads at build time (LAMPA_DIR), so one local address
// gives Lampa, the plugins and this helper together. Without LAMPA_DIR nothing is served here.
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

// Cloudflare puts cf-connecting-ip on every request (http too); a client faking either header only loses the owner's keys
export function viaTunnel(req) {
  const h = req.headers || {};
  return !!h['cf-connecting-ip'] || /^https$/i.test(h['x-forwarded-proto'] || '');
}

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
  // MSX (Smart TVs of any make): Settings → Start Parameter → Setup with this server's address loads msx/start.json. Lampa's own
  // file runs on an «action» MSX's setup drops and points its parameter back at itself, which MSX cannot show; this one is
  // the start object and the page in one, as lampac's msx.json: a «LampaX» tile, and Lampa opened at once (the page's
  // action); ?msx=1 tells lampa-defaults.js that Back comes as history. Host comes from the client: only a host[:port] is taken
  if (rel === '/msx/start.json') {
    const host = String(req.headers && req.headers.host || '');
    if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return false;
    const lampa = 'http://' + host + '/';
    const body = JSON.stringify({
      name: 'LampaX', version: '1.0.0', type: 'list', headline: 'LampaX',
      parameter: 'content:' + lampa + 'msx/start.json',
      action: '[settings:validate_links:0|link:' + lampa + '?msx=1]',
      template: { type: 'separate', layout: '0,0,2,3', color: 'msx-glass' },
      items: [{ title: 'LampaX', image: lampa + 'msx-logo.png', action: 'link:' + lampa + '?msx=1' }],
    });
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  }
  // The owner's TorBox key (TORBOX_KEY: server/.env, or settings.txt on Windows) goes ahead of the first-start defaults, so
  // every device on the home network gets it without typing. Not through the tunnel, whose address is public.
  // Only a key of letters, digits and dashes: anything else (a stray paste) would make the page's btoa throw.
  const key = String(process.env.TORBOX_KEY || '').trim();
  if (rel === '/defaults.js' && !viaTunnel(req) && /^[A-Za-z0-9-]+$/.test(key)) {
    const body = 'window.LX_TORBOX_KEY = ' + JSON.stringify(key) + ';\n' + fs.readFileSync(file, 'utf8');
    res.writeHead(200, { 'Content-Type': TYPES['.js'], 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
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
  else pipeline(fs.createReadStream(file), res, () => {}); // closes the file when the client leaves, destroys res on a read error
  return true;
}
