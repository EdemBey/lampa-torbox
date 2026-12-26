// online_mod.js: Aksor's placing on TMDB's seasons (the LampaX plugin's AksorTest), its voices and files, and the watch rule that takes the place.
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';
import { makeWatch } from './_watch.mjs';

const src = read('online_mod.js');
const { watch } = makeWatch(slice(src, 'watch'));
const a = new Function('watch', slice(src, 'aksor') + '\nreturn { aksorOwn, aksorBefore, aksorNumber, aksorPlace, aksorVoice, aksorFiles };')(watch);

const entry = (mal, media, season, imdb = 'tt1') => ({ myanimelist: mal, media, imdb, 'themoviedb-season': season });
const mals = (l, film) => a.aksorOwn(l, film, 'tt1').map((e) => e.mal).join();
assert.strictEqual(mals([entry(3, 'TV', 2), entry(1, 'TV', 1), entry(2, 'OVA', 1), entry(4, 'MOVIE', 0), entry(5, 'SPECIAL', 0), entry(null, 'TV', 1)], false), '1,3');
assert.strictEqual(mals([entry(1, 'MOVIE', null)], true), '1');
assert.strictEqual(mals([entry(1, 'MOVIE', 0), entry(2, 'TV', 1)], true), ''); // a series with the film's number, and its film
assert.strictEqual(mals([entry(1, 'MOVIE', null, 'tt2')], true), '');
assert.strictEqual(mals({ message: 'no' }, false), '');

const before = (list) => list.map((_, i) => a.aksorBefore(list.map(([season, count]) => ({ season, count })), i));
assert.deepStrictEqual(before([[1, 11], [1, 12], [2, 24]]), [0, 11, 0]); // Mushoku Tensei
assert.deepStrictEqual(before([[1, 24], [2, 23], [1, 12]]), [0, 0, null]); // Jujutsu Kaisen: arm contradicts itself
assert.deepStrictEqual(before([[1, 0], [1, 12]]), [0, null]); // a part of unknown length before it
assert.deepStrictEqual(before([[0, 148]]), [0]); // the whole show
assert.deepStrictEqual(before([[0, 10], [1, 12]]), [null, 0]);

assert.strictEqual(a.aksorNumber(2, 11, 1), 2);
assert.strictEqual(a.aksorNumber(13, 11, 12), 2); // numbered on from the part before
assert.strictEqual(a.aksorNumber(13, 0, 12), 13);

assert.deepStrictEqual(a.aksorPlace({ season: 1, before: 11, count: 12 }, 1, { 1: 23 }), { season: 1, episode: 12 });
const hxh = { season: 0, before: 0, count: 148 };
assert.deepStrictEqual(a.aksorPlace(hxh, 70, { 1: 58, 2: 78, 3: 12 }), { season: 2, episode: 12 }); // TMDB counts the same
assert.strictEqual(a.aksorPlace(hxh, 70, { 1: 58, 2: 78 }), null); // it doesn't: past the first season nothing is sure
assert.deepStrictEqual(a.aksorPlace(hxh, 5, { 1: 58, 2: 78 }), { season: 1, episode: 5 });
assert.strictEqual(a.aksorPlace(hxh, 5, {}), null);

assert.strictEqual(a.aksorVoice({ studio_name: 'subtitles', is_subtitle: true }), 'Субтитры');
assert.strictEqual(a.aksorVoice({ studio_name: 'JAM', is_subtitle: false }), 'JAM');
assert.deepStrictEqual(a.aksorFiles({ qualities: { q720: 'https://x/a b/720.mpd', q1080: 'https://x/1080.mpd', q360: null } }),
  [{ label: '1080p', file: 'https://x/1080.mpd' }, { label: '720p', file: 'https://x/a%20b/720.mpd' }]);
assert.deepStrictEqual(a.aksorFiles(null), []);

// a season past the first of an anime is not guessed from its number; the place the source gives settles it
const card = { id: 5, source: 'tmdb', original_title: 'X', original_name: 'X', anime: true, number_of_seasons: 2, seasons: [{ season_number: 1, episode_count: 11 }, { season_number: 2, episode_count: 24 }] };
const row = (place) => ({ season: 2, episode: 14, watch_info: { place: () => place } });
const placed = row({ season: 2, episode: 14 });
assert(watch.hashOf(card, 'aksor', placed, [placed], 2));
assert.deepStrictEqual(placed.watch_place, { season: 2, episode: 14 });
const unsure = row(null);
assert.strictEqual(watch.hashOf(card, 'aksor', unsure, [unsure], 2), '');
assert.strictEqual(unsure.watch_place, null);
// the user's own match comes before the source's place
{
  const own = makeWatch(slice(src, 'watch'), { online_mod_watch_map: { tmdb_5: { 'aksor:7': [14, 1, 3] } } }).watch;
  const el = { season: 2, episode: 14, watch_info: { src: 'aksor:7', place: () => ({ season: 2, episode: 14 }) } };
  own.hashOf(card, 'aksor', el, [el], 2);
  assert.deepStrictEqual(el.watch_place, { season: 1, episode: 3 });
}

// the source itself over a small Lampa: answers by address, null: no answer
const code = slice(src, 'aksor') + src.slice(src.indexOf('function aksor(component'), src.indexOf('var disable_dbg = !Utils.isDebug();'));
async function open(answers, probe) {
  const out = { asked: {} };
  const text = (u) => u.replace(/^.*(arm\.haglund|aksor\.tv\/api\/|tut-video\.net\/)/, '$1');
  function Reguest() {
    const go = (url, ok, no) => { const k = text(url); out.asked[k] = (out.asked[k] || 0) + 1; setTimeout(() => { const v = answers[k]; v === undefined ? no({ status: 404 }) : v === null ? no({ status: 502 }) : ok(v); }, 0); };
    this.timeout = this.clear = () => {}; this.silent = this['native'] = go; this.errorDecode = () => 'down';
  }
  const Lampa = { Reguest, Platform: { is: () => true }, Lang: { translate: () => 'Сезон' }, Storage: { cache: () => [] }, Arrays: { extend: () => {} }, Utils: { shortText: (t) => t, hash: String },
    Timeline: { render: () => '' }, Template: { get: () => ({ append() {}, on() {}, find: () => ({ append() {} }) }) } };
  const el = [];
  await new Promise((done) => {
    const c = { proxy: () => '', proxyLink: (u) => u, reset: () => { el.length = 0; }, loading: () => {}, contextmenu: () => {}, saveChoice: () => {}, append: () => {}, watch_probe: probe,
      formatEpisodeTitle: (s, e) => s + 'x' + e, watchView: (e) => { el.push(e); return {}; }, filter: (f) => { out.filter = f; },
      empty: (m) => { out.error = m; done(); }, emptyForQuery: () => { out.none = true; done(); }, start: () => done(), source: () => out.source };
    const skip = { get: (q, ok, no) => { const r = answers[q.replace(/.*&/, '')]; r ? ok([r]) : no(); } };
    const Aksor = new Function('Lampa', 'watch', 'animeSkip', 'kpTmdb', 'kpByTable', 'skipOf', code + '\nreturn aksor;')(Lampa, watch, skip, (m) => m.id, (m, f) => f(0), () => null);
    out.source = new Aksor(c, {}, {});
    out.source.reset(); // Filter → Reset before anything is found
    out.source.search({ movie: { id: 5, name: 'X', original_name: 'X', original_title: 'X', seasons: card.seasons } });
  });
  out.rows = el.map((e) => e.season + 'x' + e.episode + ' ' + e.quality);
  return out;
}
const up = (id, episode, studio_name = 'A') => ({ id, episode: String(episode), studio_name });
const files = (n) => ({ qualities: { q1080: 'https://old.tut-video.net/' + n + '-1080', q720: 'https://old.tut-video.net/' + n + '-720' } });
const good = {
  'arm.haglund.dev/api/v2/themoviedb?id=5': [entry(1, 'TV', 1), entry(2, 'TV', 1), entry(3, 'TV', 2)],
  'mal_ids=1': { anime_id: 10, episodes: { count: 2 } }, 'mal_ids=2': { anime_id: 20, episodes: { count: 2 } }, 'mal_ids=3': { anime_id: 30, episodes: { count: 2 } },
  'aksor.tv/api/anime/10': { items: [up('a', 1), up('a2', 2), up('dead', 1, 'B')] }, 'aksor.tv/api/anime/20': { items: [up('b', 1)] }, 'aksor.tv/api/anime/30': { items: [up('c', 1)] },
  'aksor.tv/api/video/a': files('a'), 'aksor.tv/api/video/b': files('b'), 'aksor.tv/api/video/c': files('c'), 'aksor.tv/api/video/dead': files('dead'),
  'tut-video.net/a-1080': 'mpd', 'tut-video.net/b-720': 'mpd', 'tut-video.net/c-1080': 'mpd',
};
let o = await open(good);
assert.deepStrictEqual(o.rows, ['1x1 1080p', '1x2 1080p', '1x3 720p']); // the second part follows the first; its 1080p is deleted
assert.deepStrictEqual(o.filter.voice, ['A']); // B's files are deleted
assert.deepStrictEqual(o.filter.season, ['Сезон 1', 'Сезон 2']);
o = await open({ ...good, 'aksor.tv/api/anime/30': null });
assert.strictEqual(o.asked['aksor.tv/api/anime/30'], 2); // asked once more
assert.deepStrictEqual(o.filter.season, ['Сезон 1']); // the screen shows what there is
assert.strictEqual((await open({ ...good, 'aksor.tv/api/anime/30': null }, true)).error, 'down'); // «Где смотреть» does not keep a part of it
const silent = Object.fromEntries(Object.keys(good).map((k) => [k, /^tut/.test(k) ? null : good[k]]));
assert.strictEqual((await open({ ...silent, 'tut-video.net/dead-1080': null })).error, 'down'); // no answer is not «not found»
assert.strictEqual((await open({ 'arm.haglund.dev/api/v2/themoviedb?id=5': [] })).none, true);
console.log('aksor OK');
