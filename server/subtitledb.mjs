// Keyless SubtitleDB provider for LampaX.
// Lookup uses the TMDB/IMDb ids already present in Lampa cards; no user API key is needed.
import { toWebVtt } from './opensubtitles.mjs';
import { readCapped } from './yani.mjs';

export const SUBTITLEDB_API = 'https://api.thesubtitledb.org';
const CLIENT = 'lampax/0.3';
// title search for a source with neither id; keyless, knows names in several languages
const CINEMETA_API = 'https://v3-cinemeta.strem.io/catalog';
const CACHE_TTL = 5 * 60 * 1000;
const cache = new Map();
const languageCodes = { zh: 'zh-cn', zt: 'zh-tw', pb: 'pt-br', pt: 'pt-pt' };

function languageCode(value) {
  const code = String(value || '').toLowerCase();
  return Object.hasOwn(languageCodes, code) ? languageCodes[code] : code;
}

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

function lang(value) {
  return String(value || '').toLowerCase().split(',').map((x) => x.trim()).filter((x) => /^[a-z]{2,3}(?:-[a-z]{2,4})?$/.test(x));
}

export function subtitleDbTarget(params = {}) {
  const imdb = String(params.imdb_id || '').replace(/^tt/i, '');
  const tmdb = String(params.tmdb_id || '');
  const type = params.type === 'tv' || params.season_number || params.episode_number ? 'tv' : 'movie';
  let path = '';
  if (/^\d{6,9}$/.test(imdb) && type !== 'tv') path = '/v1/by-imdb/' + encodeURIComponent(imdb);
  else if (/^\d+$/.test(tmdb)) {
    path = '/v1/by-tmdb/' + type + '/' + encodeURIComponent(tmdb);
    if (type === 'tv' && /^\d+$/.test(String(params.season_number || '')) && /^\d+$/.test(String(params.episode_number || '')))
      path += '/season/' + encodeURIComponent(params.season_number) + '/episode/' + encodeURIComponent(params.episode_number);
  } else if (/^\d{6,9}$/.test(imdb) && !params.episode_number && !params.season_number) path = '/v1/by-imdb/' + imdb;
  else return null;
  const u = new URL(SUBTITLEDB_API + path);
  const languages = lang(params.languages || params.lang);
  if (languages.length) u.searchParams.set('lang', languages.join(','));
  if (params.limit && /^\d+$/.test(String(params.limit))) u.searchParams.set('limit', String(Math.min(100, Math.max(1, Number(params.limit)))));
  u.searchParams.set('client', CLIENT);
  return u;
}

export function normalizeSubtitleDb(bundle) {
  const rows = bundle && bundle.subtitles && Array.isArray(bundle.subtitles.items) ? bundle.subtitles.items : [];
  return rows.map((row) => {
    const id = Number(row && row.id);
    if (!Number.isInteger(id) || id <= 0) return null;
    // toWebVtt reads these only: the frame-based .sub would come out empty
    if (row.format && !/^(srt|vtt|ass|ssa)$/i.test(row.format)) return null;
    const language = languageCode(row.language);
    const release = String(row.release_name || row.release || row.format || '').trim();
    return {
      fileId: id,
      provider: 'subtitledb',
      via: 'subtitledb',
      language,
      release,
      label: release || language || 'SubtitleDB',
      format: String(row.format || '').toLowerCase(),
      forced: !!row.forced,
      hearingImpaired: !!row.hearing_impaired,
      cues: Number(row.cues) || 0,
      duration: Number(row.duration_s) || 0,
      downloadUrl: String(row.download_url || ''),
    };
  }).filter(Boolean);
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  const body = await r.text();
  if (!r.ok) throw Object.assign(new Error(`SubtitleDB ${r.status}: ${body.slice(0, 300)}`), { status: r.status });
  try { return JSON.parse(body); } catch { throw new Error('SubtitleDB returned invalid JSON'); }
}

export function subtitleDbResult(bundle, params) {
  const items = normalizeSubtitleDb(bundle);
  const languages = {};
  if (!params.season_number && !params.episode_number) {
    for (const [code, count] of Object.entries(bundle?.title?.subtitle_languages || {})) {
      const language = languageCode(code);
      if (lang(language).length === 1 && Number(count) > 0) languages[language] = (languages[language] || 0) + Number(count);
    }
  }
  return { items, total: Number(bundle?.subtitles?.total) || items.length, languages, provider: 'subtitledb' };
}

const bare = (value) => String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// A wrong film is worse than none: the year has to agree, and with no year the name does.
export function pickTitle(metas, title, year, typed) {
  const rows = (Array.isArray(metas) ? metas : []).filter((m) => /^tt\d+$/.test(String(m?.imdb_id || '')));
  const sameYear = (m) => !!year && String(m.releaseInfo || '').startsWith(String(year));
  const sameName = (m) => bare(m.name) === bare(title);
  // the list is fuzzy: without the name only its first row is trusted («Волк» 2021 would find Volkonogov further down)
  return rows.find((m) => sameName(m) && (!year || sameYear(m))) || (rows[0] && (sameYear(rows[0]) || typed && !year) ? rows[0] : null);
}

export async function byTitle(params) {
  const type = params.type === 'tv' || params.season_number || params.episode_number ? 'series' : 'movie';
  const url = `${CINEMETA_API}/${type}/top/search=${encodeURIComponent(params.query)}.json`;
  const key = url + '|' + (params.year || '') + '|' + (params.typed || '');
  const old = cache.get(key); // one request a language: the title is looked up once
  if (old && old.until > Date.now()) return old.result;
  // the promise is kept: the languages are asked all at once
  const result = fetchJson(url).then((body) => pickTitle(body?.metas, params.query, params.year, params.typed));
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(key, { until: Date.now() + CACHE_TTL, result });
  result.catch(() => cache.delete(key));
  return result;
}

async function search(params) {
  let matched;
  if (!params.imdb_id && !params.tmdb_id && params.query) {
    const found = await byTitle(params);
    if (!found) return subtitleDbResult(null, params);
    params.imdb_id = found.imdb_id;
    matched = found.name + (found.releaseInfo ? ` (${String(found.releaseInfo).slice(0, 4)})` : '');
  }
  const result = await searchById(params).catch((error) => {
    if (matched && error.status === 404) return subtitleDbResult(null, params);
    throw error;
  });
  return matched ? { ...result, matched } : result;
}

async function searchById(params) {
  if (params.episode_number && !params.tmdb_id && params.imdb_id) {
    const lookup = subtitleDbTarget({ imdb_id: params.imdb_id, limit: 1 });
    if (lookup) params.tmdb_id = (await fetchJson(lookup))?.title?.tmdb_id;
  }
  const target = subtitleDbTarget(params);
  if (!target) return subtitleDbResult(null, params);
  const key = target.toString();
  const old = cache.get(key);
  if (old && old.until > Date.now()) return old.result;
  const result = subtitleDbResult(await fetchJson(target), params);
  if (cache.size >= 500) cache.delete(cache.keys().next().value);
  cache.set(key, { until: Date.now() + CACHE_TTL, result });
  return result;
}

async function download(id) {
  if (!/^\d+$/.test(String(id || ''))) throw new Error('bad SubtitleDB id');
  const url = SUBTITLEDB_API + '/get/' + encodeURIComponent(id) + '?client=' + encodeURIComponent(CLIENT);
  const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`SubtitleDB download ${r.status}`);
  const body = await readCapped(r.body, 5e6);
  if (!body) throw new Error('SubtitleDB file is too large');
  return toWebVtt(body.toString('utf8'));
}

export async function handleSubtitleDb(req, res, url) {
  if (!url.pathname.startsWith('/subtitles/')) return false;
  if (req.method !== 'GET') { send(res, 405, 'method not allowed'); return true; }
  try {
    if (url.pathname === '/subtitles/status') { json(res, 200, { enabled: true, provider: 'subtitledb' }); return true; }
    if (url.pathname === '/subtitles/search') {
      const result = await search({
        imdb_id: url.searchParams.get('imdb_id') || url.searchParams.get('parent_imdb_id'), tmdb_id: url.searchParams.get('tmdb_id'),
        type: url.searchParams.get('type'), season_number: url.searchParams.get('season_number'),
        episode_number: url.searchParams.get('episode_number'), languages: url.searchParams.get('languages'),
        limit: url.searchParams.get('limit'),
        query: url.searchParams.get('query'), year: url.searchParams.get('year'), typed: url.searchParams.get('typed'),
      });
      json(res, 200, result);
      return true;
    }
    if (url.pathname === '/subtitles/download.vtt') {
      const body = await download(url.searchParams.get('id'));
      send(res, 200, body, 'text/vtt; charset=utf-8', { 'Cache-Control': 'private, max-age=3600' });
      return true;
    }
    send(res, 404, 'not found');
  } catch (error) {
    console.error('subtitledb', error.message);
    if (!res.headersSent) send(res, 502, error.message); else res.end();
  }
  return true;
}
