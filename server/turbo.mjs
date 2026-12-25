// Turbo (obrut.show) for online_mod. The embed page carries the whole PlayerJS playlist
// (seasons → episodes → voices → quality files), but obrut serves it only after a
// "confirm you are human" checkbox, and only to a client holding the wd_approval cookie.
// A person has to tick that box once: /embed, /include and /build are reverse-proxied here,
// so the checkbox runs in the user's browser while every request — and the approval cookie —
// belongs to this server. After that the server reads playlists on its own until obrut
// asks again, and online_mod then shows the checkbox again.
import { Readable, pipeline } from 'node:stream';
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { readBody } from './body.mjs';
const TIMEOUT = 20000;
const PARENT = 'https://on.kinohub.vip/'; // the site kinobox's links are issued to
// Shown instead of obrut's player once the check passes: the phone (or the TV iframe) only had to tick the box.
const DONE_PAGE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Turbo</title><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#111;color:#fff;font:600 1.3em system-ui,sans-serif;text-align:center"><div><div style="font-size:3em;color:#4caf50">✓</div><span id="t">Готово, смотрите на телевизоре</span></div><script>var t={en:"Done, watch on the TV",uk:"Готово, дивіться на телевізорі",be:"Гатова, глядзіце на тэлевізары"},l=(navigator.language||"ru").slice(0,2);if(l!=="ru")document.getElementById("t").textContent=t[l]||t.en</script></body>';

// One user per helper: the obrut host, the approval cookies (name → value, with their expiry in ms where obrut gave one)
// and the user agent of the browser that earned them. Kept in a file (TURBO_STATE) so a restart of the helper keeps the approval.
const state = { host: '', cookies: new Map(), expires: new Map(), seen: new Set(), ua: '', approved: false };
let stateFile = '';
let lastPlaylist = null;

const warn = (what, e) => console.warn('turbo: ' + what + ' (' + (e && e.code || e && e.name || 'error') + ')'); // never a cookie value

// Cookie name → [value, expiry ms or 0] on disk; the file holds the approval, so it is written 0600, atomically.
export function saveState() {
  if (!stateFile) return;
  try {
    const cookies = {};
    for (const [k, v] of state.cookies) cookies[k] = [v, state.expires.get(k) || 0];
    mkdirSync(dirname(stateFile), { recursive: true });
    const tmp = stateFile + '.tmp';
    writeFileSync(tmp, JSON.stringify({ host: state.host, ua: state.ua, approved: state.approved, seen: [...state.seen], cookies }), { mode: 0o600 });
    renameSync(tmp, stateFile);
  } catch (e) { warn('state not saved', e); }
}

// Point the state at a file and read what it holds; a missing or broken file leaves the state as it is.
export function useStateFile(file) {
  stateFile = file || '';
  if (!stateFile) return;
  let o;
  try { o = JSON.parse(readFileSync(stateFile, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') warn('state unreadable', e); return; }
  if (!o || typeof o !== 'object' || !o.cookies || typeof o.cookies !== 'object') return;
  state.host = typeof o.host === 'string' && isTurboHost(o.host) ? o.host : '';
  state.ua = typeof o.ua === 'string' ? o.ua : '';
  state.cookies.clear();
  state.expires.clear();
  for (const [k, v] of Object.entries(o.cookies)) {
    if (Array.isArray(v) && typeof v[0] === 'string') { state.cookies.set(k, v[0]); if (v[1] > 0) state.expires.set(k, Number(v[1])); }
  }
  state.seen = new Set(Array.isArray(o.seen) ? o.seen.filter((x) => typeof x === 'string') : []);
  state.approved = o.approved === true && !expired('wd_approval');
}

// The approval cookie lives as long as obrut said (Max-Age / Expires); only then the check is asked again.
function expired(name) {
  const t = state.expires.get(name);
  return !!t && t <= Date.now();
}

const isApproved = () => state.approved && !expired('wd_approval');

const isTurboHost = (h) => /(^|\.)obrut\.show$/i.test(h || '');
export const isCdnHost = (h) => /(^|\.)superdupercdn\.com$/i.test(h || '');

// The user's own obrut link for an id query ('kp=…' or 'imdb=tt…'), as LampaX's TurboRows.ownEmbed builds it from Settings →
// Turbo domain and id (TURBO_DOMAIN, TURBO_ID); '' without both or without a usable id.
export function ownEmbed(domain, id, query) {
  let d = String(domain || '').trim().replace(/^https?:\/\//, '').replace(/\/.*/, '');
  const i = String(id || '').trim();
  if (!d || !/^[A-Za-z0-9_-]+$/.test(i)) return '';
  if (!d.includes('.')) d += '.obrut.show';
  if (!isTurboHost(d)) return '';
  const kp = /^kp=(\d{1,9})$/.exec(query || '');
  if (kp) return 'https://' + d + '/embed/' + i + '/kinopoisk/' + kp[1];
  const tt = /^imdb=(tt\d+)$/.exec(query || '');
  return tt ? 'https://' + d + '/embed/' + i + '/imdb/' + tt[1] : '';
}

export function browserCookie(setCookie, https) {
  // Always drop obrut's domain attribute so the browser treats it as this origin's cookie.
  let s = String(setCookie).replace(/;\s*domain=[^;]*/i, '');
  if (!https) return s;
  // Normalize SameSite for the cross-site iframe context.
  if (/;\s*samesite=/i.test(s)) {
    s = s.replace(/;\s*samesite=[^;]*/i, '; SameSite=None');
  } else {
    s = s + '; SameSite=None';
  }
  // Secure is required for SameSite=None; add it only if upstream did not send it.
  const hasSecure = /(?:^|;)\s*secure(?:\s*(?:;|$))/i.test(s);
  if (!hasSecure) s = s + '; Secure';
  return s;
}

// One Set-Cookie line → name, value and expiry (ms; 0 = session cookie), or gone when obrut deletes it.
export function parseSetCookie(line, now = Date.now()) {
  const parts = String(line).split(';');
  const i = parts[0].indexOf('=');
  if (i <= 0) return null;
  let exp = 0, maxAge = null;
  for (const a of parts.slice(1)) {
    const m = /^\s*(expires|max-age)\s*=\s*(.*?)\s*$/i.exec(a);
    if (!m) continue;
    if (m[1].toLowerCase() === 'max-age') { if (/^-?\d+$/.test(m[2])) maxAge = Number(m[2]); } else { const t = Date.parse(m[2]); if (!isNaN(t)) exp = t; }
  }
  if (maxAge !== null) exp = now + maxAge * 1000; // Max-Age wins over Expires
  return { name: parts[0].slice(0, i).trim(), value: parts[0].slice(i + 1).trim(), exp, gone: exp !== 0 && exp <= now };
}

function rememberCookies(headers) {
  let changed = false;
  for (const line of headers.getSetCookie ? headers.getSetCookie() : []) {
    const c = parseSetCookie(line);
    if (!c) continue;
    state.seen.add(c.name);
    if (c.gone) { state.cookies.delete(c.name); state.expires.delete(c.name); } else {
      state.cookies.set(c.name, c.value);
      if (c.exp) state.expires.set(c.name, c.exp); else state.expires.delete(c.name);
    }
    changed = true;
  }
  if (changed) saveState();
}

// The browser's cookies are shared by every port of this machine: of them only obrut's own are kept — the ones obrut set,
// wd_*, ones already held, and (as the native app keeps the whole WebView jar) any cookie the browser got during the open
// check: its challenge script may set the approval from JS under a name nobody can know in advance.
function obrutCookie(name) {
  return state.seen.has(name) || state.cookies.has(name) || /^wd_/.test(name) || (!!check.before && !check.before.has(name));
}
// The check a /turbo/verify opened (memory only): when it started, and the cookie names the browser had before it.
const check = { at: 0, before: null };
const checkOpen = () => check.at > 0 && Date.now() - check.at < 10 * 60 * 1000;
const cookieNames = (h) => new Set(String(h || '').split(';').map((p) => p.split('=')[0].trim()).filter(Boolean));

function cookieHeader(fromBrowser) {
  const jar = new Map([...state.cookies].filter(([k]) => !expired(k)));
  // The challenge script also sets cookies from JS; those reach us only through the browser.
  for (const part of String(fromBrowser || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) jar.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  return [...jar].map(([k, v]) => k + '=' + v).join('; ');
}

// PlayerJS hides the config as junk + base64(JSON) with "//" + btoa("c/c/c") markers spliced in.
export function decodePlaylist(html) {
  const at = html.indexOf('new Player("');
  if (at < 0) return null;
  let s = html.slice(at + 12);
  s = s.slice(0, s.indexOf('"'));
  let b64 = s.slice(s.indexOf('eyJ'));
  for (const c of 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
    b64 = b64.split('//' + Buffer.from(c + '/' + c + '/' + c).toString('base64')).join('');
  }
  try {
    return JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

// Only what online_mod needs: titles and quality strings, no ads or player options.
function slim(list) {
  return (list || []).map((n) => {
    const o = { title: n.title };
    if (n.t1) o.t1 = n.t1;
    if (n.file) o.file = n.file;
    if (n.folder) o.folder = slim(n.folder);
    return o;
  });
}

async function playlist(embed) {
  const up = await fetch(embed, {
    headers: { Referer: PARENT, 'User-Agent': state.ua || 'Mozilla/5.0', Cookie: cookieHeader('') },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  rememberCookies(up.headers);
  // obrut has no such title (an own link is built for any id, and an unknown one answers 404): nothing found, no check
  if (up.status === 404) { await up.body?.cancel(); return { file: [] }; }
  // obrut busy or down: not the check, so the approval stays and the caller sees an error instead of the checkbox
  if (up.status === 429 || up.status >= 500) { await up.body?.cancel(); throw new Error('obrut ' + up.status); }
  const html = await up.text();
  const cfg = up.ok ? decodePlaylist(html) : null;
  if (cfg && Array.isArray(cfg.file)) {
    if (!state.approved) { state.approved = true; saveState(); }
    return { file: slim(cfg.file) };
  }
  // obrut asks for the check: what we hold is dead
  state.cookies.delete('wd_approval');
  state.expires.delete('wd_approval');
  state.approved = false;
  saveState();
  return { verify: true, status: up.status };
}

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true' });
  res.end(JSON.stringify(body));
};

// Bandwidth and resolution from the CDN's own hls.m3u8.
const QUALITY = { 240: [406000, '426x240'], 360: [696000, '640x360'], 480: [1328000, '854x480'], 720: [2892000, '1280x720'], 1080: [5592000, '1920x1080'] };

// One master playlist: each voice is an audio rendition of the same file, each quality a video variant.
export function masterPlaylist({ base, tracks, def, qualities, audioQ }) {
  const lines = ['#EXTM3U'];
  for (const t of tracks) {
    const name = String(t.name).replace(/["\r\n,]/g, ' ').trim().slice(0, 80);
    lines.push(`#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="aud",NAME="${name}",DEFAULT=${t.n === def ? 'YES' : 'NO'},AUTOSELECT=YES,URI="${base}${audioQ}.mp4:hls:manifest-v1-a${t.n}.m3u8"`);
  }
  for (const q of [...qualities].sort((a, b) => a - b)) {
    if (!QUALITY[q]) continue;
    lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${QUALITY[q][0]},RESOLUTION=${QUALITY[q][1]},AUDIO="aud"`);
    lines.push(`${base}${q}.mp4:hls:manifest-v1.m3u8`);
  }
  return lines.join('\n') + '\n';
}

// DDD's voice menu: each link is this helper's playlist route, which serves the CDN playlist with absolute urls.
export function dddVoiceovers({ voices, u, base, tail }) {
  const out = [];
  const seen = new Map(); // two voices of one name stay two (as the plugin's shape() numbers them)
  for (const v of voices) {
    if (!v.file) continue;
    const n = (seen.get(v.title) || 0) + 1;
    seen.set(v.title, n);
    const title = n > 1 ? v.title + ' ' + n : v.title;
    const parts = v.file.split(',').map((p) => p.match(/^\s*\[([^\]]+)\]\s*(\S+)/)).filter(Boolean).map((m) => ({ label: m[1], url: m[2] }));
    const quals = parts.map((p) => ({ n: parseInt(p.label, 10), url: p.url })).filter((p) => !isNaN(p.n)).sort((a, b) => b.n - a.n);
    const auto = (parts.find((p) => /auto/i.test(p.label)) || quals[0] || {}).url;
    if (!auto) continue;
    out.push({
      id: title,
      name: title,
      selected: parts.some((p) => p.url === u),
      url: `${base}/turbo/stream.m3u8?u=${encodeURIComponent(auto)}${tail}`,
      qualities: quals.map((p) => ({ name: p.n + 'p', url: `${base}/turbo/stream.m3u8?u=${encodeURIComponent(p.url)}${tail}` })),
    });
  }
  if (out.length && !out.some((v) => v.selected)) out[0].selected = true;
  return { voiceovers: out };
}

// Turn a CDN url into a same-origin proxy url so the player never touches the CDN directly.
export function cdnProxyUrl(cdnUrl, base) {
  const u = new URL(cdnUrl);
  return `${base}/turbo/cdn/${u.hostname}${u.pathname}${u.search}`;
}

// Resolve each playlist URI against playlistUrl and wrap CDN hosts through cdnProxyUrl.
export function proxyPlaylist(text, playlistUrl, base) {
  return text.split('\n').map((line) => {
    if (line.startsWith('#')) {
      return line.replace(/URI="([^"]*)"/g, (m, x) => {
        let resolved;
        try { resolved = new URL(x, playlistUrl).href; } catch { return m; }
        try {
          const u = new URL(resolved);
          if (isCdnHost(u.hostname)) return `URI="${cdnProxyUrl(resolved, base)}"`;
        } catch {}
        return `URI="${resolved}"`;
      });
    }
    const t = line.trim();
    if (!t) return line;
    try {
      const resolved = new URL(t, playlistUrl).href;
      const u = new URL(resolved);
      if (isCdnHost(u.hostname)) return cdnProxyUrl(resolved, base);
      return resolved;
    } catch {
      return line;
    }
  }).join('\n');
}

// obrut's stream link → the CDN link. Failures come back as { status, body } instead of a reply.
async function resolveCdn(u) {
  let target;
  try { target = new URL(u || ''); } catch { return { status: 400, body: { error: 'bad stream url' } }; }
  if (target.protocol !== 'https:' || !isTurboHost(target.hostname)) return { status: 400, body: { error: 'not a turbo stream' } };
  const up = await fetch(target.href, {
    redirect: 'manual',
    headers: { Referer: 'https://' + (state.host || target.hostname.replace(/^cdn-/, '')) + '/', 'User-Agent': state.ua || 'Mozilla/5.0' },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const location = up.headers.get('location');
  await up.body?.cancel();
  if (up.status >= 300 && up.status < 400 && location) {
    const next = new URL(location, target.href);
    if (!isCdnHost(next.hostname) || next.protocol !== 'https:') return { status: 502, body: { error: 'unexpected stream host' } };
    // z.superdupercdn.com often stalls 20+ s from home networks before redirecting to its edge, and the edge
    // serves the same path, so players get the edge host directly.
    // shortcut: the edge name is hard-coded (always lucky.z so far); look it up again if the CDN renames it.
    if (next.hostname === 'z.superdupercdn.com') next.hostname = 'lucky.z.superdupercdn.com';
    return { cdn: next.href };
  }
  return { status: 502, body: { error: 'stream: ' + up.status } };
}

// Returns true when the request was a Turbo one.
export async function handleTurbo(req, res, url, base) {
  try {
    const q = url.searchParams;
    const path = url.pathname;

    if (path === '/turbo/playlist' || path === '/turbo/verify') {
      let embed;
      try { embed = new URL(q.get('url') || ''); } catch { json(res, 400, { error: 'bad url' }); return true; }
      if (embed.protocol !== 'https:' || !isTurboHost(embed.hostname)) { json(res, 400, { error: 'not a turbo url' }); return true; }
      state.host = embed.hostname;
      if (path === '/turbo/verify') {
        check.at = Date.now();
        check.before = null;
        // The approval is dropped where obrut asked for the check again (playlist()); here it stays, so a second
        // window (the phone's QR) opened after the first passed does not wipe it.
        // The checkbox page, served from this origin so its requests come back through us.
        res.writeHead(302, { Location: base + embed.pathname + embed.search });
        res.end();
        return true;
      }
      json(res, 200, await playlist(embed.href));
      return true;
    }

    // Cheap poll while the checkbox is open: set once obrut serves the player through the proxy.
    if (path === '/turbo/status') {
      json(res, 200, { approved: isApproved() });
      return true;
    }

    // Only this hop needs obrut's Referer, which a browser cannot set; the player then gets the CDN through /turbo/cdn/.
    if (path === '/turbo/stream') {
      const r = await resolveCdn(q.get('u'));
      if (!r.cdn) { json(res, r.status, r.body); return true; }
      // Lampa asks with json=1 and hands the link to its player: a redirect from here to the CDN makes the browser send Origin: null, which the CDN refuses.
      if (q.get('json')) { json(res, 200, { url: cdnProxyUrl(r.cdn, base) }); return true; }
      res.writeHead(302, { Location: cdnProxyUrl(r.cdn, base), 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true', 'Cache-Control': 'no-store' });
      res.end();
      return true;
    }

    // The CDN playlist served from this origin, so DDD takes its voice and segment links from here.
    if (path === '/turbo/stream.m3u8') {
      const r = await resolveCdn(q.get('u'));
      if (!r.cdn) { json(res, r.status, r.body); return true; }
      const up = await fetch(r.cdn, { redirect: 'follow', headers: { 'User-Agent': state.ua || 'Mozilla/5.0' }, signal: AbortSignal.timeout(TIMEOUT) });
      if (!isCdnHost(new URL(up.url).hostname)) { await up.body?.cancel(); json(res, 502, { error: 'unexpected stream host' }); return true; }
      const text = await up.text();
      if (!text.includes('#EXTM3U')) { json(res, 502, { error: 'playlist' }); return true; }
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true', 'Cache-Control': 'no-store' });
      res.end(proxyPlaylist(text, up.url, base));
      return true;
    }

    // Proxy all CDN traffic (playlists + segments) so the player (another IP) never hits the CDN directly.
    const cdnMatch = path.match(/^\/turbo\/cdn\/([^/]+)(\/.*)?$/);
    if (cdnMatch) {
      const host = cdnMatch[1];
      const rest = cdnMatch[2] || '/';
      if (!isCdnHost(host)) { json(res, 400, { error: 'bad cdn host' }); return true; }
      const isM3u8 = rest.endsWith('.m3u8');
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), TIMEOUT);
      let up;
      try { up = await fetch('https://' + host + rest + url.search, { redirect: 'follow', headers: { 'User-Agent': state.ua || 'Mozilla/5.0', ...(req.headers.range ? { Range: req.headers.range } : {}) }, signal: ac.signal }); } catch (e) { clearTimeout(timer); throw e; }
      if (!isM3u8) clearTimeout(timer);
      if (!isCdnHost(new URL(up.url).hostname)) { clearTimeout(timer); await up.body?.cancel(); json(res, 502, { error: 'unexpected cdn host' }); return true; }
      if (isM3u8) {
        let text;
        try { text = await up.text(); } finally { clearTimeout(timer); }
        if (!text.includes('#EXTM3U')) { json(res, 502, { error: 'playlist' }); return true; }
        res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true', 'Cache-Control': 'no-store' });
        res.end(proxyPlaylist(text, up.url, base));
        return true;
      }
      const out = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true' };
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        if (h === 'content-length' && up.headers.get('content-encoding')) continue;
        const v = up.headers.get(h);
        if (v) out[h] = v;
      }
      res.writeHead(up.status, out);
      if (!up.body) { res.end(); return true; }
      const body = Readable.fromWeb(up.body);
      body.on('error', () => res.destroy());
      pipeline(body, res, () => {});
      return true;
    }

    if (path === '/turbo/master.m3u8') {
      let b;
      try { b = new URL(q.get('base') || ''); } catch { b = null; }
      let proxyForm = false;
      if (b) {
        try {
          if (b.origin === new URL(base).origin && b.pathname.startsWith('/turbo/cdn/') && b.pathname.endsWith('/') && !b.search && !b.hash) {
            const seg = b.pathname.slice('/turbo/cdn/'.length).split('/')[0];
            if (isCdnHost(seg)) proxyForm = true;
          }
        } catch {}
      }
      if (!b || !proxyForm) { json(res, 400, { error: 'bad base' }); return true; }
      const tracks = q.getAll('a').map((a) => { const m = a.match(/^(\d{1,2}):([\s\S]*)$/); return m && { n: Number(m[1]), name: m[2] }; });
      if (!tracks.length || tracks.length > 32 || tracks.some((t) => !t)) { json(res, 400, { error: 'bad tracks' }); return true; }
      const def = Number(q.get('d') ?? tracks[0].n);
      const audioQ = Number(q.get('aq') ?? 240);
      const qualities = (q.get('q') !== null ? [q.get('q')] : (q.get('qs') ?? '240,360,480,720,1080').split(',')).map(Number);
      const known = [240, 360, 480, 720, 1080];
      if (!/^\d{1,2}$/.test(q.get('d') ?? '0') || !known.includes(audioQ) || !qualities.every((x) => known.includes(x))) { json(res, 400, { error: 'bad quality' }); return true; }
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true', 'Cache-Control': 'no-store' });
      res.end(masterPlaylist({ base: b.href, tracks, def, qualities, audioQ }));
      return true;
    }

    // DDD asks for one episode's voices; the item's own query (e, s, ep, u) says which episode.
    if (path === '/turbo/voiceovers') {
      let embed;
      try { embed = new URL(q.get('e') || ''); } catch { json(res, 400, { error: 'bad url' }); return true; }
      if (embed.protocol !== 'https:' || !isTurboHost(embed.hostname)) { json(res, 400, { error: 'not a turbo url' }); return true; }
      const s = q.get('s') ?? '';
      const ep = q.get('ep') ?? '';
      if (!/^\d+$/.test(s) || !/^\d+$/.test(ep)) { json(res, 400, { error: 'bad episode' }); return true; }
      state.host = embed.hostname;
      // Each DDD episode start would fetch obrut's embed page, which makes its human check fire sooner.
      let file;
      if (lastPlaylist && lastPlaylist.href === embed.href && Date.now() - lastPlaylist.time < 5 * 60 * 1000) {
        file = lastPlaylist.file;
      } else {
        const pl = await playlist(embed.href);
        if (pl.verify) { json(res, 503, { error: 'verify' }); return true; }
        file = pl.file;
        lastPlaylist = { href: embed.href, file, time: Date.now() };
      }
      const season = file[Number(s)];
      const item = season && season.folder && season.folder[Number(ep)];
      if (!item || !item.folder) { json(res, 404, { error: 'no episode' }); return true; }
      const tail = '&e=' + encodeURIComponent(embed.href) + '&s=' + s + '&ep=' + ep;
      json(res, 200, dddVoiceovers({ voices: item.folder, u: q.get('u') || '', base, tail }));
      return true;
    }

    // Reverse proxy for the checkbox page and its scripts (absolute paths on obrut's side).
    if (state.host && /^\/(embed|include|build)\//.test(path)) {
      // This request's own agent: another client's request must not rewrite the one that earned the approval.
      const ua = req.headers['user-agent'] || state.ua || 'Mozilla/5.0';
      // the browser's cookies when the checkbox page first loads: whatever appears after that came from the check
      if (checkOpen() && !check.before && path.startsWith('/embed/') && req.method === 'GET') check.before = cookieNames(req.headers.cookie);
      const target = 'https://' + state.host + path + url.search;
      const headers = {
        'User-Agent': ua,
        Accept: req.headers.accept || '*/*',
        'Accept-Language': req.headers['accept-language'] || 'ru',
        Cookie: cookieHeader(req.headers.cookie),
        Referer: path.startsWith('/embed/') ? PARENT : 'https://' + state.host + '/',
      };
      if (req.headers['content-type']) headers['Content-Type'] = req.headers['content-type'];
      if (req.method === 'POST') headers.Origin = 'https://' + state.host;
      const body = req.method === 'POST' ? await readBody(req) : undefined;
      if (body === null) { json(res, 413, { error: 'body too large' }); return true; }
      // obrut answers the checkbox POST with 404 when it comes through curl-impersonate, so the check stays on Node fetch.
      const up = await fetch(target, { method: req.method, headers, body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
      rememberCookies(up.headers);
      let buf = Buffer.from(await up.arrayBuffer());
      let done = false;
      // The player itself came back: whatever cookies made that work are the approval.
      // or a 404 to the page itself (the checkbox's POST answers it) once the check passed: obrut let us in but has no such title (an own link is built for
      // any id). The window closes and the playlist then reads "nothing found" instead of the check staying up for good
      // the 404 only while a check this server opened is on: a stray POST must not store anything
      if (path.startsWith('/embed/') && (up.ok && buf.includes('new Player("') || (up.status === 404 && req.method === 'POST' && checkOpen()))) {
        // what obrut set in this very answer is already stored with its expiry; the browser's older copy must not replace it
        const fresh = new Set((up.headers.getSetCookie ? up.headers.getSetCookie() : []).map((c) => c.split('=')[0].trim()));
        for (const part of String(req.headers.cookie || '').split(';')) {
          const i = part.indexOf('=');
          const name = part.slice(0, i).trim();
          // the browser's value replaces an old one, and with it the old expiry
          if (i > 0 && !fresh.has(name) && obrutCookie(name)) { state.cookies.set(name, part.slice(i + 1).trim()); state.expires.delete(name); }
        }
        check.at = 0;
        check.before = null;
        state.ua = ua; // obrut wants the passing browser's agent back
        state.approved = true;
        saveState();
        buf = Buffer.from(DONE_PAGE);
        done = true;
      }
      const status = done ? 200 : up.status;
      const out = { 'Content-Type': done ? 'text/html; charset=utf-8' : up.headers.get('content-type') || 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };
      const location = up.headers.get('location');
      if (location) out.Location = location.replace(/^https:\/\/[^/]*obrut\.show/i, base);
      // Same cookies for the browser (without obrut's domain), so the checkbox script sees them.
      // Inside Lampa this page is a cross-site iframe, where only SameSite=None cookies survive.
      const secure = base.startsWith('https:');
      const cookies = (up.headers.getSetCookie ? up.headers.getSetCookie() : []).map((c) => browserCookie(c, secure));
      if (cookies.length) out['Set-Cookie'] = cookies;
      res.writeHead(status, out);
      res.end(buf);
      return true;
    }

    return false;
  } catch (e) {
    if (!res.headersSent) json(res, 502, { error: e.message });
    else res.end();
    return true;
  }
}

useStateFile(process.env.TURBO_STATE);
