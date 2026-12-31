// /ultra.js is the site's newest plugins, as LampaX Mobile loads them, so a plugin's fix needs no new version of the server (the
// owner's call, 2026-12-31). The site silent, blocked or answering something else: the last ones it gave, else the server's own
// copy (static.mjs). LAMPA_PLUGINS=own: always the own copy (CI tests the plugins it was built with).
const SITE = 'https://edembey.github.io/lampa-torbox/ultra.js';
const EVERY = 10 * 60 * 1000; // the site's own cache time
const WAIT = 3000; // a page is not kept longer; an answer that comes later is for the next one
const END = 'window.lx_ultra_done = true;\n}\n'; // the bundle's last lines (tools/build-ultra.mjs): it came whole

let asked = 0, body = null, etag = '', running = null;
function look(get) {
  if (running || Date.now() - asked < EVERY) return running;
  asked = Date.now();
  running = get(SITE, { headers: etag ? { 'If-None-Match': etag } : {}, signal: AbortSignal.timeout(60000) }).then(async (r) => {
    if (r.status === 304) return;
    if (r.status !== 200) throw new Error('HTTP ' + r.status);
    const text = await r.text();
    if (!text.endsWith(END)) throw new Error('not the whole file');
    body = Buffer.from(text);
    etag = r.headers.get('etag') || '';
    console.log('plugins: the newest from the site');
  }).catch((e) => console.log('plugins: not from the site, ' + e.message)).finally(() => { running = null; });
  return running;
}

// False: the own copy is to be served
export async function handlePlugins(req, res, url, get = fetch, wait = WAIT) {
  if (url.pathname !== '/ultra.js' || !process.env.LAMPA_DIR || process.env.LAMPA_PLUGINS === 'own') return false;
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  let timer;
  await Promise.race([look(get), new Promise((ok) => { timer = setTimeout(ok, wait); })]);
  clearTimeout(timer);
  if (!body) return false;
  res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-cache' });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
