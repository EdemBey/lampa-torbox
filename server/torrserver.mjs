// /ts/* → TorrServer (TORRSERVER, e.g. http://torrserver:8090 in docker-compose): torrents played with no TorBox key.
// On the helper's own address, so Lampa reaches it from the LAN and through the tunnel alike; video is streamed, not buffered.
import http from 'node:http';
import { readBody } from './body.mjs';

// Only what Lampa's TorrServer client and the player use; no shutdown, uploads or settings changes from the public address.
const PATHS = /^\/(echo|torrents|stream|play|viewed|cache|ffp|settings)(\/|$)/;

// The upstream URL for a request path, or null when the path is not ours (or not allowed).
export function torrserverTarget(base, pathname, search = '') {
  if (!base || !(pathname === '/ts' || pathname.startsWith('/ts/'))) return null;
  const rest = pathname.slice(3) || '/';
  if (!PATHS.test(rest)) return null;
  return base.replace(/\/+$/, '') + rest + search;
}

// The TorrServer settings Lampa may change (Settings → TorrServer), each with its bounds; the rest stays as the owner set it.
// TorrServer takes the whole set on «set», so the wanted values go into the current one (mergeSets).
export const TS_KEYS = {
  CacheSize: [32 * 2 ** 20, 2048 * 2 ** 20], // bytes (2048 << 20 overflows 32 bits)
  PreloadCache: [0, 100], // % of the cache read before playing
  ReaderReadAHead: [5, 100], // % of the cache ahead of the reader
  ConnectionsLimit: [10, 500],
};
// The current settings with only the allowed wanted values put in; null when nothing valid is asked
export function mergeSets(current, wanted) {
  if (!current || typeof current !== 'object' || !wanted || typeof wanted !== 'object') return null;
  const out = { ...current };
  let n = 0;
  for (const [k, [lo, hi]] of Object.entries(TS_KEYS)) {
    const v = wanted[k];
    if (Number.isInteger(v) && v >= lo && v <= hi) { out[k] = v; n++; }
  }
  return n ? out : null;
}
// Better than TorrServer's own first-start values for streaming (64 MB, 25 connections): applied once, while the settings are
// still those, so a value the owner chose later stays
// The peers' port is fixed (6881, published in docker-compose.yml) while it is TorrServer's random one (0): peers can then
// connect to it too, not only it to them
export const TS_DEFAULTS = { CacheSize: 256 * 2 ** 20, ConnectionsLimit: 100 };
export const TS_PEERS_PORT = 6881;
export function defaultsFor(cur) {
  if (!cur) return null;
  const out = {};
  if (cur.CacheSize === 64 * 2 ** 20 && cur.ConnectionsLimit === 25) Object.assign(out, TS_DEFAULTS);
  if (!cur.PeersListenPort) out.PeersListenPort = TS_PEERS_PORT;
  return Object.keys(out).length ? { ...cur, ...out } : null;
}

// A link TorrServer may fetch: a magnet or a 40-hex hash, never an http(s)/file URL (anything on the LAN, through the public tunnel).
export function linkAllowed(v) {
  return /^magnet:\?/i.test(String(v || '')) || /^[0-9a-f]{40}$/i.test(String(v || ''));
}

// A POST body TorrServer may act on: settings read, or set through mergeSets; a torrent added only from a magnet or a hash.
export function bodyAllowed(rest, body) {
  let j;
  try { j = JSON.parse(String(body || '')); } catch { return false; }
  if (!j || typeof j !== 'object') return false;
  if (rest.startsWith('/settings')) return j.action === 'get' || (j.action === 'set' && !!j.sets && typeof j.sets === 'object');
  if (rest.startsWith('/torrents') && j.action === 'add') return linkAllowed(j.link);
  return true;
}

// TorrServer's current settings
export async function tsSettings(base) {
  const r = await fetch(base.replace(/\/+$/, '') + '/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"action":"get"}', signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('settings ' + r.status);
  return r.json();
}

// At the helper's start: TS_DEFAULTS on a TorrServer still at its first-start values; TorrServer may still be starting
export async function tsDefaults(base = process.env.TORRSERVER, tries = 12) {
  if (!base) return;
  for (let i = 0; i < tries; i++) {
    try {
      const sets = defaultsFor(await tsSettings(base));
      if (!sets) return;
      const r = await fetch(base.replace(/\/+$/, '') + '/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'set', sets }), signal: AbortSignal.timeout(5000) });
      console.log('torrserver: defaults set', r.status, 'cache', sets.CacheSize >> 20, 'MB, connections', sets.ConnectionsLimit, ', peers port', sets.PeersListenPort);
      return;
    } catch (e) { await new Promise((ok) => setTimeout(ok, 5000)); }
  }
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
  if (req.method !== 'POST') {
    if (url.searchParams.getAll('link').some((v) => !linkAllowed(v))) { deny(403, 'not allowed'); return true; }
    forward();
    return true;
  }
  readBody(req).then(async (body) => {
    if (!body) return deny(413, 'too large');
    if (!bodyAllowed(rest, body)) return deny(403, 'not allowed');
    if (rest.startsWith('/settings') && JSON.parse(String(body)).action === 'set') {
      // only TS_KEYS change: the rest of the set is TorrServer's current one
      const merged = mergeSets(await tsSettings(base).catch(() => null), JSON.parse(String(body)).sets);
      if (!merged) return deny(400, 'nothing to set');
      headers['content-type'] = 'application/json';
      return forward(Buffer.from(JSON.stringify({ action: 'set', sets: merged })));
    }
    forward(body);
  }, () => res.destroy());
  return true;
}
