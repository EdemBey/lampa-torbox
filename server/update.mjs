// A newer version of the server: nothing here updates by itself, so its owner is told. /update answers {version, latest, url, failed},
// latest '' when there is nothing newer (?now=1 asks GitHub at once: the menu's «Проверить обновления»); the Windows and Mac programs show it in their menu, Lampa opened from the server says
// it once (lampa-modification.js), which is all a Docker server has.
import { viaTunnel } from './static.mjs';

// Changed with every version; release.yml refuses a tag that names another.
export const VERSION = '1.6.0';
const REPO = 'https://github.com/EdemBey/lampa-torbox';
const EVERY = 60 * 60 * 1000;

// Where releases/latest leads: .../releases/tag/v1.3.0. The «windows» release and the like are no versions.
export function versionOf(location) {
  return (String(location || '').match(/\/releases\/tag\/v(\d+\.\d+\.\d+)$/) || [])[1] || '';
}
export function newer(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  const i = x.findIndex((n, j) => n !== y[j]);
  return i >= 0 && x[i] > y[i];
}

let asked = 0, latest = '', failed = false, running = null;
// The page, not GitHub's API: that one answers 60 times an hour per address, shared by everyone behind a provider's.
function look(get, now) {
  if (!now && Date.now() - asked < EVERY) return running;
  asked = Date.now();
  running = get(REPO + '/releases/latest', { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(10000) })
    .then((r) => {
      if (r.status < 300 || r.status > 399) throw new Error('HTTP ' + r.status);
      const v = versionOf(r.headers.get('location'));
      if (v && newer(v, VERSION) && v !== latest) console.log(`update: version ${v} is out, this is ${VERSION}: ${REPO}/releases/latest`);
      latest = v;
      failed = false;
    }).catch((e) => { failed = true; console.log('update: not checked, ' + e.message); });
  return running;
}

export async function handleUpdate(req, res, url, get = fetch) {
  if (url.pathname !== '/update') return false;
  const guest = viaTunnel(req); // has nothing to update here
  await look(get, url.searchParams.has('now') && !guest);
  const out = latest && newer(latest, VERSION) && !guest ? latest : '';
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify({ version: VERSION, latest: out, url: REPO + '/releases/latest', failed }));
  return true;
}
