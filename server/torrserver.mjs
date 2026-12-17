// /ts/* → TorrServer (TORRSERVER, e.g. http://torrserver:8090 in docker-compose): torrents played with no TorBox key.
// On the helper's own address, so Lampa reaches it from the LAN and through the tunnel alike; video is streamed, not buffered.
import http from 'node:http';
import { readBody } from './body.mjs';

// Only what Lampa's TorrServer client and the player use; no shutdown, uploads or settings changes from the public address.
const PATHS = /^\/(echo|torrents|stream|play|viewed|cache|gst|ffp|settings)(\/|$)/;

// The upstream URL for a request path, or null when the path is not ours (or not allowed).
export function torrserverTarget(base, pathname, search = '') {
  if (!base || !(pathname === '/ts' || pathname.startsWith('/ts/'))) return null;
  const rest = pathname.slice(3) || '/';
  if (!PATHS.test(rest)) return null;
  return base.replace(/\/+$/, '') + rest + search;
}

// A POST body TorrServer may act on: settings read only; a torrent added only from a magnet or a hash, never an http(s)
// URL, which TorrServer would fetch itself (anything on the LAN, through the public tunnel).
export function bodyAllowed(rest, body) {
  let j;
  try { j = JSON.parse(String(body || '')); } catch { return false; }
  if (!j || typeof j !== 'object') return false;
  if (rest.startsWith('/settings')) return j.action === 'get';
  if (rest.startsWith('/torrents') && j.action === 'add') return /^magnet:\?/i.test(String(j.link || '')) || /^[0-9a-f]{40}$/i.test(String(j.link || ''));
  return true;
}

export function handleTorrserver(req, res, url, base = process.env.TORRSERVER) {
  if (url.pathname !== '/ts' && !url.pathname.startsWith('/ts/')) return false;
  const deny = (code, msg) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(msg); };
  const target = torrserverTarget(base, url.pathname, url.search);
  if (!target) { deny(base ? 403 : 404, 'not allowed'); return true; }
  const rest = url.pathname.slice(3);
  const headers = {};
  for (const h of ['range', 'content-type', 'accept', 'authorization']) if (req.headers[h]) headers[h] = req.headers[h];
  const forward = (body) => {
    if (body) headers['content-length'] = String(body.length);
    const up = http.request(target, { method: req.method, headers }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    up.on('error', (e) => {
      console.error('torrserver', url.pathname, e.message);
      if (!res.headersSent) deny(502, 'torrserver unreachable'); else res.destroy();
    });
    // the player closing a stream must stop the upstream read too
    res.on('close', () => up.destroy());
    up.end(body);
  };
  if (req.method !== 'POST') { forward(); return true; }
  readBody(req).then((body) => {
    if (!body) return deny(413, 'too large');
    if (!bodyAllowed(rest, body)) return deny(403, 'not allowed');
    forward(body);
  }, () => res.destroy());
  return true;
}
