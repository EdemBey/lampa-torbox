import { once } from 'node:events';
import https from 'node:https';
import { pipeline } from 'node:stream/promises';
import { readBody } from './body.mjs';
// HDrezka proxy for online_mod. Rezka sends no CORS headers and its Anubis bot check
// passes only app user agents (okhttp/4.12.0 gets the real page), so a browser cannot
// reach it directly: the helper relays with that UA, mirroring the CORS-proxy URL protocol
// the plugin already speaks, so plugin changes stay tiny.
const TIMEOUT = 20000;
const VIDEO_HOST = 'old.tut-video.net'; // Aksor's files

export function isRezkaPath(pathname) {
  return pathname.startsWith('/enc2/') || pathname.startsWith('/enc/') || pathname.startsWith('/param/') ||
    pathname.startsWith('/cookie_plus/') || pathname.startsWith('/http:') ||
    pathname.startsWith('/https:');
}

export function parseProxyPath(raw) {
  let rest = String(raw || '');
  if (rest.startsWith('/')) rest = rest.slice(1);

  // enc2 wraps the whole spec in one base64 segment; everything after it is a file name.
  if (rest.startsWith('enc2/')) {
    const after = rest.slice(5);
    const slash = after.indexOf('/');
    const seg = slash === -1 ? after : after.slice(0, slash);
    let decoded;
    try {
      decoded = decodeURIComponent(seg);
    } catch {
      return null;
    }
    let buf;
    try {
      buf = Buffer.from(decoded, 'base64');
    } catch {
      return null;
    }
    rest = buf.toString('latin1');
  }
  // enc (online_mod's default proxyLink): base64 of the spec up to the host, then the rest of the URL as it is
  else if (rest.startsWith('enc/')) {
    const after = rest.slice(4);
    const slash = after.indexOf('/');
    if (slash === -1) return null;
    let head;
    try {
      head = Buffer.from(decodeURIComponent(after.slice(0, slash)), 'base64').toString('latin1');
    } catch {
      return null;
    }
    rest = head + after.slice(slash + 1);
  }

  const headers = {};
  let cookiePlus = false;
  // Prefixes are consumed in order; the first thing that is not a prefix is the target URL.
  while (true) {
    if (rest.startsWith('param/')) {
      const after = rest.slice(6);
      const slash = after.indexOf('/');
      const seg = slash === -1 ? after : after.slice(0, slash);
      const remainder = slash === -1 ? '' : after.slice(slash + 1);
      const eq = seg.indexOf('=');
      const name = eq === -1 ? seg : seg.slice(0, eq);
      const value = eq === -1 ? '' : seg.slice(eq + 1);
      let decodedValue;
      try {
        decodedValue = decodeURIComponent(value);
      } catch {
        return null;
      }
      headers[name] = decodedValue;
      rest = remainder;
    } else if (rest.startsWith('cookie_plus/')) {
      cookiePlus = true;
      rest = rest.slice('cookie_plus/'.length);
    } else {
      break;
    }
  }

  let u;
  try {
    u = new URL(rest);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.port || !/(^|\.)(hd)?rezka\.ag$|^malsed\.site$|^(kodikplayer\.com|kodik\.info|aniqit\.com|kodik\.cc)$|^player\.aksor\.tv$|^old\.tut-video\.net$/i.test(u.hostname)) return null;
  // Only rezka.ag / hdrezka.ag, FanSerials' player page malsed.site and Kodik's player hosts (its page and the POST
  // that gives the links send no CORS headers), Aksor's API and its files (they want Aksor's Referer) over https: the helper is public and must not reach other hosts or the LAN.
  return { url: rest, headers, cookiePlus };
}

export async function handleRezka(req, res) {
  if (!isRezkaPath(req.url)) return false;
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Private-Network': 'true' };
  let targetHost = '';
  let targetPath = '';
  try {
    const parsed = parseProxyPath(req.url);
    if (!parsed) {
      res.writeHead(400, { ...cors, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('bad url');
      return true;
    }
    const { url, headers, cookiePlus } = parsed;
    try {
      const tu = new URL(url);
      targetHost = tu.hostname;
      targetPath = tu.pathname;
    } catch {}

    // Build upstream headers from the parsed ones.
    const upHeaders = { ...headers };
    // Drop an empty Cookie.
    for (const k of Object.keys(upHeaders)) {
      if (k.toLowerCase() === 'cookie' && upHeaders[k] === '') delete upHeaders[k];
    }
    const hasUA = Object.keys(upHeaders).some((k) => k.toLowerCase() === 'user-agent');
    if (!hasUA) upHeaders['User-Agent'] = 'okhttp/4.12.0';

    const method = req.method === 'POST' ? 'POST' : 'GET';
    let body;
    if (method === 'POST') {
      body = await readBody(req);
      if (!body) {
        res.writeHead(413, { ...cors, 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('too large');
        return true;
      }
      upHeaders['Content-Type'] = req.headers['content-type'] || 'application/x-www-form-urlencoded';
      upHeaders['X-Requested-With'] = 'XMLHttpRequest';
    }

    // Aksor's video is passed on as it comes, not held in memory. A connection of its own for each piece: the file server is
    // several times slower on one used before (2026-12-26: median 3 s against 0.5 s), and the player drops a piece after 20 s.
    // The limit is for the answer to begin (a slow viewer may take longer over a piece); a viewer who leaves stops it
    if (targetHost === VIDEO_HOST) {
      const ask = https.request(url, { method: req.method === 'HEAD' ? 'HEAD' : 'GET', headers: upHeaders, agent: false }).end();
      res.on('close', () => ask.destroy());
      const timer = setTimeout(() => ask.destroy(new Error('no answer in time')), TIMEOUT);
      const [video] = await once(ask, 'response').finally(() => clearTimeout(timer));
      ask.on('error', () => {}); // a cut in the body reaches pipeline too
      res.writeHead(video.statusCode, { ...cors, 'Content-Type': video.headers['content-type'] || 'application/octet-stream' });
      await pipeline(video, res);
      return true;
    }

    const up = await fetch(url, {
      method,
      headers: upHeaders,
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT),
    });

    const setCookies = up.headers.getSetCookie ? up.headers.getSetCookie() : [];
    const text = await up.text();

    if (cookiePlus) {
      const hObj = Object.fromEntries(up.headers);
      res.writeHead(200, { ...cors, 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        currentUrl: up.url,
        status: up.status,
        cookie: setCookies,
        headers: { ...hObj, 'set-cookie': setCookies },
        body: text,
      }));
    } else {
      const ct = up.headers.get('content-type') || 'text/plain; charset=utf-8';
      res.writeHead(up.status, { ...cors, 'Content-Type': ct });
      res.end(text);
    }
    return true;
  } catch (e) {
    console.error('rezka', targetHost + targetPath, e.message);
    if (!res.headersSent) {
      res.writeHead(502, { ...cors, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('bad gateway');
    } else {
      res.end();
    }
    return true;
  }
}
