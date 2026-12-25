// The Kinopoisk id of a title from Alloha's API, and the server's memory of what it found. The plugin asks it for what the
// static table (github.com/EdemBey/kp-mirror) lacks: new titles, before Kinopoisk's unofficial API.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const DAY = 24 * 3600 * 1000;

// The cards Alloha's API has under a name (list=1), in the shape online_mod's title search reads.
export function nameCards(body) {
  let j;
  try { j = JSON.parse(body); } catch { return []; }
  return (Array.isArray(j?.data) ? j.data : []).filter((c) => c && +c.id_kp > 0)
    .map((c) => ({ kp_id: +c.id_kp, imdb_id: c.id_imdb || '', title: c.name || '', orig_title: c.original_name || '', year: String(c.year || ''),
      serial: /сериал|шоу/i.test(c.category || '') }));
}

// The id in Alloha's answer to one IMDb or TMDB id. TMDB numbers films and series apart: a film for a series is another title,
// and so is a card with another IMDb id.
export function idCard(body, { serial, imdb }) {
  let d;
  try { d = JSON.parse(body)?.data; } catch { return 0; }
  return d && !Array.isArray(d) && +d.id_kp > 0 && !!d.seasons === serial && !(imdb && d.id_imdb && d.id_imdb !== imdb) ? +d.id_kp : 0;
}

const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Sure only: the one card of that kind named exactly so, its year within one, with no other IMDb id; the very year when the
// title has an IMDb id and the card does not say its own.
export function sureCard(cards, q) {
  const hits = cards.filter((c) => c.serial === q.serial && [c.title, c.orig_title].some((t) => t && norm(t) === norm(q.name))
    && q.year && Math.abs(+c.year - q.year) <= (q.imdb && !c.imdb_id ? 0 : 1) && !(c.imdb_id && q.imdb && c.imdb_id !== q.imdb));
  return new Set(hits.map((c) => c.kp_id)).size === 1 ? hits[0].kp_id : 0;
}

// Alloha's own «found», «not movie» (by an id) or «not movies» (by a name). A refused token, a limit or a block page says nothing about the title: not to be remembered.
export function answered(body) {
  let j;
  try { j = JSON.parse(body); } catch { /* not its JSON */ }
  if (j?.status !== 'success' && !/^not movies?$/.test(j?.error_info)) throw new Error('alloha api: no answer');
  return body;
}

// What the plugin sent, checked; null when there is nothing to ask by.
export function kpQuery(p) {
  const imdb = /^tt\d{1,10}$/.test(p.get('imdb') || '') ? p.get('imdb') : '';
  const tmdb = /^\d{1,10}$/.test(p.get('tmdb') || '') ? p.get('tmdb') : '';
  const name = (p.get('name') || '').trim().slice(0, 200);
  return imdb || tmdb || name ? { serial: p.get('type') === 'tv', imdb, tmdb, name, year: +(p.get('year') || 0) || 0 } : null;
}

// file: where the memory lives ('' for none). ask(query): Alloha's answer body.
export function kpFinder(file, now = Date.now) {
  let known = new Map(); // question → [id, when, by its own id?]
  try { known = new Map(JSON.parse(readFileSync(file, 'utf8'))); } catch { /* none yet */ }
  const none = new Map(); // question → when; in memory only
  const pending = new Map();
  let timer = null;
  const save = () => {
    timer = null;
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file + '.tmp', JSON.stringify([...known]));
      renameSync(file + '.tmp', file);
    } catch (e) { console.warn('kp: not kept (' + (e.code || 'error') + ')'); }
  };
  const put = (map, key, value, max) => {
    map.delete(key);
    map.set(key, value);
    if (map.size > max) map.delete(map.keys().next().value);
  };
  const search = async (q, ask) => {
    let kp = q.imdb ? idCard(answered(await ask('imdb=' + q.imdb)), q) : 0;
    if (!kp && q.tmdb) kp = idCard(answered(await ask('tmdb=' + q.tmdb)), q);
    if (kp) return [kp, true];
    return [q.name ? sureCard(nameCards(answered(await ask('list=1&name=' + encodeURIComponent(q.name)))), q) : 0, false];
  };
  return (q, ask) => {
    // the whole question is the key: a made-up name beside a real id is remembered for that question alone
    const key = JSON.stringify([q.serial, q.imdb, q.tmdb, norm(q.name), q.year]);
    const had = known.get(key);
    // found by the title's own id: for good. By its name: asked again after a day, as Alloha may have the id by then; «none» too
    if (had && (had[2] || now() - had[1] < DAY)) return Promise.resolve(had[0]);
    if (now() - none.get(key) < DAY) return Promise.resolve(0);
    if (!pending.has(key)) {
      if (pending.size >= 50) return Promise.reject(new Error('kp: busy'));
      pending.set(key, search(q, ask).then(([kp, byId]) => {
        if (kp) {
          put(known, key, [kp, now(), byId], 20000);
          if (file && !timer) timer = setTimeout(save, 3000); // several titles, one write
        } else put(none, key, now(), 2000);
        return kp;
      }).catch((e) => {
        if (had) return had[0]; // Alloha is down: yesterday's answer
        throw e;
      }).finally(() => pending.delete(key)));
    }
    return pending.get(key);
  };
}
