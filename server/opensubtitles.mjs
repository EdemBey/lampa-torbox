// OpenSubtitles REST API proxy used by the LampaX subtitle plugin.
// The API key stays on the helper server; clients receive normalized search results
// and temporary WebVTT URLs only when a subtitle is selected.
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { viaTunnel } from './static.mjs';
import { readCapped } from './yani.mjs';
import { byTitle } from './subtitledb.mjs';

export const OPEN_SUBTITLES_API = 'https://api.opensubtitles.com/api/v1';
const DEFAULT_UA = 'LampaX OpenSubtitles/1.0';
const ALLOWED = new Set([
  'query', 'imdb_id', 'parent_imdb_id', 'tmdb_id', 'moviehash', 'filename',
  'season_number', 'episode_number', 'languages', 'type', 'page', 'limit',
  'hearing_impaired', 'foreign_parts_only', 'machine_translated',
  'order_by', 'order_direction',
]);

const send = (res, status, body, type = 'text/plain; charset=utf-8', extra = {}) => {
  const data = body == null ? Buffer.alloc(0) : Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': data.length,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Private-Network': 'true',
    ...extra,
  });
  res.end(data);
};

const json = (res, status, value) => send(res, status, JSON.stringify(value), 'application/json; charset=utf-8');
// the key typed in Lampa's settings is kept beside the helper's other state and wins over the one in .env
const keyFile = () => process.env.ALLOHA_STATE ? path.join(path.dirname(process.env.ALLOHA_STATE), 'opensubtitles_key') : '';
function savedKey() {
  try { return readFileSync(keyFile(), 'utf8').trim(); } catch { return ''; }
}
const apiKey = () => savedKey() || String(process.env.OPENSUBTITLES_API_KEY || '').trim();
const userAgent = () => String(process.env.OPENSUBTITLES_USER_AGENT || DEFAULT_UA).trim() || DEFAULT_UA;

export function subtitlesTarget(search = '') {
  const input = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || '').replace(/^\?/, ''));
  const out = new URL(OPEN_SUBTITLES_API + '/subtitles');
  let have = false;
  for (let [key, value] of input) {
    if (!ALLOWED.has(key) || value == null || String(value).trim() === '') continue;
    if (key === 'page' || key === 'limit') {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1 || n > 100) continue;
    }
    if (key === 'season_number' || key === 'episode_number' || key === 'tmdb_id') {
      if (!/^\d+$/.test(String(value))) continue;
    }
    if (key === 'imdb_id' || key === 'parent_imdb_id') {
      if (!/^\d{6,9}$/.test(String(value).replace(/^tt/i, ''))) continue;
    }
    if (key === 'moviehash' && !/^[a-f0-9]{16}$/i.test(String(value))) continue;
    if (key === 'languages') {
      const langs = String(value).toLowerCase().split(',').map((x) => x.trim())
        .filter((x) => /^[a-z]{2,3}(?:-[a-z]{2,4})?$/.test(x));
      if (!langs.length) continue;
      value = langs.join(',');
    }
    out.searchParams.append(key, key === 'imdb_id' || key === 'parent_imdb_id' ? String(value).replace(/^tt/i, '') : String(value));
    have = true;
  }
  return have ? out : null;
}

function fileOf(attrs) {
  const files = Array.isArray(attrs && attrs.files) ? attrs.files : [];
  return files.find((x) => x && /^\d+$/.test(String(x.file_id))) || null;
}

function languageOrder(languages) {
  return String(languages || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean);
}

export function normalizeSubtitleResults(jsonBody, options = {}) {
  const rows = Array.isArray(jsonBody && jsonBody.data) ? jsonBody.data : [];
  const wanted = languageOrder(options.languages);
  const limit = Math.max(1, Math.min(20, Number(options.limit) || 6));
  const groups = {};
  rows.forEach((row) => {
    const attrs = row && row.attributes || {};
    const file = fileOf(attrs);
    const lang = String(attrs.language || '').toLowerCase();
    if (!file || !lang) return;
    const release = String(attrs.release || attrs.feature_details && attrs.feature_details.title || file.file_name || '').trim();
    const item = {
      fileId: Number(file.file_id),
      language: lang,
      label: release || lang,
      release,
      fileName: String(file.file_name || ''),
      forced: !!attrs.foreign_parts_only,
      hearingImpaired: !!attrs.hearing_impaired,
      machineTranslated: !!attrs.machine_translated,
      downloadCount: Number(attrs.download_count) || 0,
    };
    (groups[lang] || (groups[lang] = [])).push(item);
  });
  Object.keys(groups).forEach((lang) => {
    groups[lang].sort((a, b) => Number(b.forced) - Number(a.forced) || Number(b.downloadCount) - Number(a.downloadCount) || a.label.localeCompare(b.label));
  });
  const order = wanted.concat(Object.keys(groups).filter((lang) => wanted.indexOf(lang) < 0));
  const out = [];
  order.forEach((lang) => {
    (groups[lang] || []).slice(0, limit).forEach((item) => out.push(item));
  });
  return out;
}

export function safeDownloadUrl(value) {
  try {
    const u = new URL(String(value || ''));
    if (u.protocol !== 'https:') return null;
    if (!(u.hostname === 'opensubtitles.com' || u.hostname.endsWith('.opensubtitles.com'))) return null;
    return u;
  } catch {
    return null;
  }
}

function time(v) {
  const m = String(v || '').trim().replace(',', '.').match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  return `${String(Number(m[1] || 0)).padStart(2, '0')}:${String(Number(m[2])).padStart(2, '0')}:${m[3]}.${String(m[4] || '000').padEnd(3, '0')}`;
}

export function toWebVtt(text) {
  const src = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (/^WEBVTT(?:\s|$)/i.test(src)) return src.replace(/(\d{2}:\d{2}:\d{2}),/g, '$1.') + '\n\n';
  if (/^Dialogue:/im.test(src)) {
    const outAss = ['WEBVTT', ''];
    src.split('\n').forEach((line) => {
      if (!/^Dialogue:/i.test(line)) return;
      const parts = line.replace(/^Dialogue:\s*/i, '').split(',');
      if (parts.length < 10) return;
      const start = time(parts[1]);
      const end = time(parts[2]);
      const body = parts.slice(9).join(',').replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ').trim();
      if (start && end && body) outAss.push(`${start} --> ${end}`, body, '');
    });
    return outAss.join('\n');
  }
  const out = ['WEBVTT', ''];
  for (const block of src.split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => /\s-->\s/.test(line));
    if (at < 0) continue;
    const match = lines[at].match(/^\s*([^ ]+)\s+-->\s+([^ ]+)(.*)$/);
    if (!match) continue;
    const start = time(match[1]);
    const end = time(match[2]);
    const body = lines.slice(at + 1).join('\n').trim();
    if (!start || !end || !body) continue;
    out.push(`${start} --> ${end}${match[3] || ''}`, body, '');
  }
  return out.join('\n');
}

async function request(url, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Api-Key', apiKey());
  headers.set('User-Agent', userAgent());
  headers.set('Accept', options.accept || 'application/json');
  return fetch(url, { ...options, headers, redirect: 'follow', signal: options.signal || AbortSignal.timeout(15000) });
}

async function searchRaw(search) {
  const target = subtitlesTarget(search);
  if (!target) throw new Error('OpenSubtitles search needs a title or id');
  const response = await request(target);
  const body = await response.text();
  if (!response.ok) throw new Error(`OpenSubtitles search ${response.status}: ${body.slice(0, 300)}`);
  try { return JSON.parse(body); } catch { throw new Error('OpenSubtitles returned invalid search JSON'); }
}

const FILLER = new Set(['the', 'and', 'part', 'season', 'episode', 'movie', 'film', 'ova', 'special']);
// accents and apostrophes are spelled both ways in release names: «Pokémon», «Ocean's»
const words = (value) => String(value || '').normalize('NFKD').replace(/[\p{M}'’]/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const telling = (value) => words(value).filter((w) => w.length > 2 && !FILLER.has(w));
const EXACT = ['imdb_id', 'parent_imdb_id', 'tmdb_id', 'moviehash', 'filename', 'season_number', 'episode_number'];

function wordsOf(row) {
  const a = row?.attributes || {};
  const f = a.feature_details || {};
  return new Set(words([a.release, a.files?.[0]?.file_name, f.title, f.movie_name, f.parent_title].join(' ')));
}

const naming = (rows, wanted) => rows.filter((row) => { const has = wordsOf(row); return wanted.every((w) => has.has(w)); });

// A title alone gets anything back from OpenSubtitles («Re:Zero» for an OVA of another show): keep only the rows that name
// what was asked for. A special is not under its own title there but inside its show: «Show - Special» looks there next
async function searchByTitle(params) {
  const title = String(params.get('query')).normalize('NFKC');
  const rows = (await searchRaw(params)).data || [];
  // the short words and numbers tell a sequel apart («Toy Story 3»), but not every release has them
  let found = naming(rows, words(title));
  if (!found.length && telling(title).length) found = naming(rows, telling(title));
  const split = !found.length && /^(.+)(?:\s[-–—]\s|:\s)(.+)$/.exec(title);
  if (split) {
    const show = await byTitle({ query: title, type: 'tv', typed: '1' }).catch(() => null);
    const own = new Set(words(`${split[1]} ${show?.name || ''}`));
    const wanted = telling(split[2]).filter((w) => !own.has(w));
    if (show && wanted.length) {
      const inside = new URLSearchParams(params);
      inside.set('parent_imdb_id', show.imdb_id);
      inside.set('query', split[2]);
      found = ((await searchRaw(inside)).data || []).filter((row) => { const has = wordsOf(row); return wanted.some((w) => has.has(w)); });
    }
  }
  return { data: found };
}

async function downloadFile(fileId) {
  const response = await request(OPEN_SUBTITLES_API + '/download', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file_id: Number(fileId), sub_format: 'vtt' }),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`OpenSubtitles download ${response.status}: ${body.slice(0, 300)}`);
  let data;
  try { data = JSON.parse(body); } catch { throw new Error('OpenSubtitles returned invalid download JSON'); }
  const url = safeDownloadUrl(data && data.link);
  if (!url) throw new Error('OpenSubtitles returned no safe subtitle link');
  return url;
}

async function fileResponse(url) {
  const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`OpenSubtitles file ${response.status}`);
  const buf = await readCapped(response.body, 5e6);
  if (!buf) throw new Error('OpenSubtitles file is too large');
  return buf;
}

const HOME = /^(::1$|(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|f[cd]|fe80:)/i;

// a name only the home network resolves: a page on a public domain re-pointed at the server's address has its own Host
const HOME_NAME = /^(localhost|[a-z0-9-]+|[a-z0-9.-]+\.(local|lan))$/i;

// From the home network only, and only from a page this server gave out: another site in a browser at home must not set it
function mayKeepKey(req) {
  const origin = req.headers?.origin;
  if (viaTunnel(req) || !keyFile() || !HOME.test(req.socket?.remoteAddress || '')) return false;
  try {
    const name = new URL('http://' + req.headers.host).hostname.replace(/^\[|\]$/g, '');
    if (!HOME.test(name) && !HOME_NAME.test(name)) return false;
    return !origin || new URL(origin).host === req.headers.host;
  } catch { return false; }
}

async function keepKey(req, res) {
  if (!mayKeepKey(req)) return send(res, 403, 'the key is set from the home network only');
  let key;
  try { key = String(JSON.parse(await readCapped(req, 1000)).key).trim(); } catch { return send(res, 400, 'bad request'); }
  // an emptied field: back to the one in .env
  if (!key) { rmSync(keyFile(), { force: true }); return json(res, 200, { enabled: !!apiKey() }); }
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(key)) return send(res, 400, 'bad key');
  // a mistyped key must not replace one that works; a random id, as a cached answer is given for any key
  const check = await fetch(OPEN_SUBTITLES_API + '/subtitles?imdb_id=' + randomInt(1e7, 1e8), {
    headers: { 'Api-Key': key, 'User-Agent': userAgent(), Accept: 'application/json' }, signal: AbortSignal.timeout(10000),
  });
  if (!check.ok) return send(res, check.status === 401 || check.status === 403 ? 400 : 502, `OpenSubtitles ${check.status}`);
  writeFileSync(keyFile() + '.tmp', key, { mode: 0o600 });
  renameSync(keyFile() + '.tmp', keyFile());
  return json(res, 200, { enabled: true });
}

export async function handleOpenSubtitles(req, res, url) {
  if (!url.pathname.startsWith('/opensubtitles/')) return false;
  if (req.method === 'POST' && url.pathname === '/opensubtitles/key') {
    await keepKey(req, res).catch((error) => { console.error('opensubtitles', error.message); send(res, 502, 'key not saved'); });
    return true;
  }
  if (req.method !== 'GET') { send(res, 405, 'method not allowed'); return true; }
  // the owner's key has a daily quota: not for whoever knows the tunnel's address
  const enabled = !!apiKey() && !viaTunnel(req);
  if (url.pathname === '/opensubtitles/status') { json(res, 200, { enabled }); return true; }
  if (!enabled) { send(res, 503, 'OPENSUBTITLES_API_KEY is not configured'); return true; }
  try {
    if (url.pathname === '/opensubtitles/search') {
      const q = url.searchParams;
      const raw = q.get('query') && !EXACT.some((k) => q.get(k)) ? await searchByTitle(q) : await searchRaw(q);
      const items = normalizeSubtitleResults(raw, { languages: url.searchParams.get('languages'), limit: url.searchParams.get('limit') });
      json(res, 200, { items, total: items.length });
      return true;
    }
    if (url.pathname === '/opensubtitles/download.vtt') {
      const fileId = url.searchParams.get('file_id');
      if (!/^\d+$/.test(String(fileId || ''))) { send(res, 400, 'bad file_id'); return true; }
      const link = await downloadFile(Number(fileId));
      const body = toWebVtt((await fileResponse(link)).toString('utf8'));
      send(res, 200, body, 'text/vtt; charset=utf-8', { 'Cache-Control': 'private, max-age=300' });
      return true;
    }
    send(res, 404, 'not found');
    return true;
  } catch (error) {
    console.error('opensubtitles', error.message);
    if (!res.headersSent) send(res, 502, error.message); else res.end();
  }
  return true;
}
