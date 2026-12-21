import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const src = read('online_mod.js');
const code = slice(src, 'watch');

const store = {};
let updateCalls = 0;
const viewed = {};
const listeners = [];
let apiData = null;

const Lampa = {
  Utils: {
    hash: (s) => 'h:' + s,
    countSeasons: (c) => {
      const n = (c.seasons || []).filter((s) => s.episode_count > 0).length;
      return c.number_of_seasons ? Math.min(n, c.number_of_seasons) : n;
    },
    splitEpisodesIntoSeasons: (eps) => {
      const parts = {};
      let cur = 1;
      let bucket = [];
      eps.forEach((e) => {
        if (e && e.cut) { if (bucket.length) { parts[cur++] = bucket; bucket = []; } }
        bucket.push(e);
      });
      if (bucket.length) parts[cur] = bucket;
      return parts;
    }
  },
  Storage: {
    get: (k, d) => (k === 'fv' ? viewed : (store[k] !== undefined ? store[k] : (d === '{}' ? {} : d))),
    set: (k, v) => { store[k] = v; },
    cache: (k, ttl, def) => (k === 'fv' ? viewed : (store[k] !== undefined ? store[k] : (def || {})))
  },
  Api: { seasons: (card, list, cb) => cb(apiData) },
  Timeline: {
    filename: () => 'fv',
    listener: { follow: (name, fn) => { listeners.push(fn); } },
    link: (card, s, e) => ({ card: 'tv_' + card.id, season: s, episode: e }),
    view: (hash, meta) => {
      const v = viewed[hash] || { percent: 0, time: 0, duration: 0 };
      const out = { hash: hash, percent: v.percent, time: v.time, duration: v.duration, updated: v.updated };
      if (meta) { out.card = meta.card; out.season = meta.season; out.episode = meta.episode; }
      return out;
    },
    update: (p) => {
      updateCalls++;
      const prev = viewed[p.hash] || {};
      viewed[p.hash] = {
        percent: p.percent,
        time: p.time,
        duration: p.duration,
        card: p.card !== undefined ? p.card : prev.card,
        season: p.card ? p.season : prev.season,
        episode: p.card ? p.episode : prev.episode,
        updated: p.updated !== undefined ? p.updated : prev.updated,
        profile: p.profile !== undefined ? p.profile : prev.profile
      };
      listeners.forEach((fn) => fn({ data: { hash: p.hash, road: viewed[p.hash] } }));
    }
  },
  Listener: { follow: () => {} },
  // the network never answers (arm's lookups)
  Reguest: function () { this.timeout = () => {}; this.silent = () => {}; }
};

const animeSkip = { isAnime: (card) => !!card.anime, get: () => {} };
const skipOf = () => null;

const watch = new Function('Lampa', 'animeSkip', 'skipOf', 'window', code + '\nreturn watch;')(Lampa, animeSkip, skipOf, {});
const { qualityBadge, similarTitles, urlParam, seasonChoices, legacySeason } = new Function('Lampa', 'watch', slice(src, 'watch-misc') + '\nreturn { qualityBadge, similarTitles, urlParam, seasonChoices, legacySeason };')(Lampa, watch);

// canon
{
  assert.deepStrictEqual(watch.canon([1, 1, 1], 13, { 1: 12, 2: 12 }), { season: 2, episode: 1 });
  assert.deepStrictEqual(watch.canon([1, 1, 1], 25, { 1: 12, 2: 12 }), { season: 2, episode: 13 });
  assert.strictEqual(watch.canon([5, 1, 1], 3, { 1: 12 }), null);
}

// place helpers
function q(extra) { return Object.assign({ src: '', balancer: 'rezka2' }, extra); }

// non-anime fits
{
  const m = {};
  const counts = { 1: 10, 2: 10 };
  assert.deepStrictEqual(watch.place(m, counts, false, q({ season: 2, episode: 3, min: 1, max: 10 })), { season: 2, episode: 3 });
}
// season 1 of 22 eps
{
  const m = {};
  const counts = { 1: 10, 2: 12 };
  assert.deepStrictEqual(watch.place(m, counts, false, q({ season: 1, episode: 11, min: 1, max: 22 })), { season: 2, episode: 1 });
}
// season 1 of 13 eps
{
  const m = {};
  const counts = { 1: 12, 2: 12 };
  assert.deepStrictEqual(watch.place(m, counts, false, q({ season: 1, episode: 13, min: 1, max: 13 })), null);
}
// anime season 2 without std / with std
{
  const counts = { 1: 12, 2: 12 };
  assert.strictEqual(watch.place({}, counts, true, q({ season: 2, episode: 3, min: 1, max: 12 })), null);
  assert.deepStrictEqual(watch.place({ std: 1 }, counts, true, q({ season: 2, episode: 3, min: 1, max: 12 })), { season: 2, episode: 3 });
}
// season 2 listing 13..25
{
  const counts = { 1: 12, 2: 13 };
  assert.deepStrictEqual(watch.place({}, counts, false, q({ season: 2, episode: 13, min: 13, max: 25 })), { season: 2, episode: 1 });
  // 1..25 in the last season: a series keeps its numbers (TMDB lags behind a running season), anime asks
  assert.deepStrictEqual(watch.place({}, counts, false, q({ season: 2, episode: 13, min: 1, max: 25 })), { season: 2, episode: 13 });
  assert.strictEqual(watch.place({}, counts, true, q({ season: 2, episode: 13, min: 1, max: 25 })), null);
}
// shiki src without saved map -> null
{
  assert.strictEqual(watch.place({}, { 1: 12, 2: 12 }, true, { src: 'shiki:1', balancer: 'kodik', season: 1, episode: 3, min: 1, max: 12 }), null);
}
// map saved
{
  assert.strictEqual(watch.place({ 'rezka2:2': 0 }, { 1: 12, 2: 12 }, false, q({ season: 2, episode: 1, min: 1, max: 12 })), false);
  const m = { 'rezka2:2': [1, 2, 5], 'std:2': [1, 2, 1] };
  assert.deepStrictEqual(watch.place(m, { 1: 12, 2: 12 }, false, q({ season: 2, episode: 1, min: 1, max: 12 })), { season: 2, episode: 5 });
}
// no TMDB list
{
  assert.deepStrictEqual(watch.place({}, {}, false, q({ season: 2, episode: 3, min: 1, max: 3 })), { season: 2, episode: 3 });
}

// resumeTarget
{
  const counts = { 1: 12, 2: 12, 3: 10 };
  const rec = (s, e, idx) => ({ p: { season: s, episode: e }, s: idx });
  assert.deepStrictEqual(watch.resumeTarget(rec(2, 11, 1), counts, 40), { pin: { season: 2, episode: 11 }, s: 1 });
  assert.deepStrictEqual(watch.resumeTarget(rec(2, 11, 1), counts, 90), { pin: { season: 2, episode: 12 }, s: 1 });
  assert.deepStrictEqual(watch.resumeTarget(rec(2, 12, 1), counts, 95), { pin: { season: 3, episode: 1 }, s: 2 });
  assert.deepStrictEqual(watch.resumeTarget(rec(3, 10, 2), counts, 100), { pin: { season: 3, episode: 10 }, s: 2 });
}

// lastSeen: Lampa's timeline by card link and by title key; the newest wins, a tie goes to the later episode
{
  for (const k in viewed) delete viewed[k];
  const card = { id: 7, original_name: 'X', seasons: [{ season_number: 1, episode_count: 5 }, { season_number: 2, episode_count: 5 }] };
  assert.strictEqual(watch.lastSeen(card), null);
  viewed.a = { percent: 40, card: 'tv_7', season: 1, episode: 5, updated: 100 };
  viewed['h:23X'] = { percent: 26, updated: 200 };
  assert.deepStrictEqual(watch.lastSeen(card), { season: 2, episode: 3, percent: 26, updated: 200 });
  viewed.a.updated = 0;
  viewed['h:23X'].updated = 0;
  viewed['h:14X'] = { percent: 10 };
  assert.deepStrictEqual(watch.lastSeen(card), { season: 2, episode: 3, percent: 26, updated: 0 });
  viewed.b = { percent: 50, card: 'tv_8', season: 2, episode: 5, updated: 999 };
  assert.deepStrictEqual(watch.lastSeen(card), { season: 2, episode: 3, percent: 26, updated: 0 });
  for (const k in viewed) delete viewed[k];
}

// remember
{
  store.online_mod_resume = undefined;
  const el = { season: 1, watch_place: { season: 1, episode: 4 } };
  const card = (id) => ({ id: id, original_title: 't' + id });
  watch.remember(card(1), 'kodik', 'Voice', 2, { season: 1 });
  // no proven place: the source and voice are still kept, without p
  assert.deepStrictEqual(Object.keys(store.online_mod_resume), ['tmdb_1']);
  assert.strictEqual(store.online_mod_resume.tmdb_1.b, 'kodik');
  assert.strictEqual(store.online_mod_resume.tmdb_1.v, 'Voice');
  assert.strictEqual(store.online_mod_resume.tmdb_1.p, undefined);
  watch.remember(card(1), 'kodik', 'Voice', 2, el);
  assert.deepStrictEqual(Object.keys(store.online_mod_resume), ['tmdb_1']);
  assert.deepStrictEqual(store.online_mod_resume.tmdb_1.p, { season: 1, episode: 4 });
  assert.strictEqual(store.online_mod_resume.tmdb_1.s, 2);
  watch.remember(card(2), 'kodik', '', 0, el);
  watch.remember(card(1), 'alloha', 'V2', 0, el);
  assert.deepStrictEqual(Object.keys(store.online_mod_resume), ['tmdb_2', 'tmdb_1']);
  assert.strictEqual(store.online_mod_resume.tmdb_1.b, 'alloha');
  // unproven place, same source: the old place stays, the voice moves; another source: the old place goes
  const t0 = store.online_mod_resume.tmdb_1.t;
  watch.remember(card(1), 'alloha', 'V3', 0, { season: 1 });
  assert.strictEqual(store.online_mod_resume.tmdb_1.t, t0);
  assert.deepStrictEqual(store.online_mod_resume.tmdb_1.p, { season: 1, episode: 4 });
  assert.strictEqual(store.online_mod_resume.tmdb_1.v, 'V3');
  watch.remember(card(1), 'turbo', 'V4', 1, { season: 1 });
  assert.strictEqual(store.online_mod_resume.tmdb_1.b, 'turbo');
  assert.strictEqual(store.online_mod_resume.tmdb_1.p, undefined);
  watch.remember(card(1), 'alloha', 'V2', 0, el);
  for (let i = 3; i <= 101; i++) watch.remember(card(i), 'kodik', '', 0, el);
  const keys = Object.keys(store.online_mod_resume);
  assert.strictEqual(keys.length, 100);
  assert.strictEqual(keys.indexOf('tmdb_2'), -1);
  assert.strictEqual(keys[0], 'tmdb_1');
  assert.strictEqual(keys[99], 'tmdb_101');
}

// startSeason: the season the episodes screen opens on
{
  for (const k in viewed) delete viewed[k];
  const card = { id: 9, original_title: 'Z', seasons: [{ season_number: 0, episode_count: 3 }, { season_number: 1, episode_count: 10 }, { season_number: 2, episode_count: 8 }] };
  const rec = (s, e, t) => { store.online_mod_resume = { tmdb_9: { b: 'turbo', v: '', s: 0, p: { season: s, episode: e }, t: t } }; };
  store.online_mod_resume = undefined;
  assert.strictEqual(watch.startSeason(card), 1);
  rec(2, 3, 500);
  assert.strictEqual(watch.startSeason(card), 2);
  rec(1, 10, 500);
  viewed['h:110Z'] = { percent: 95 };
  assert.strictEqual(watch.startSeason(card), 2);
  rec(1, 4, 500);
  delete viewed['h:110Z'];
  viewed.a = { percent: 30, card: 'tv_9', season: 2, episode: 2, updated: 900 };
  assert.strictEqual(watch.startSeason(card), 2);
  viewed.a.updated = 100;
  assert.strictEqual(watch.startSeason(card), 1);
  store.online_mod_resume = undefined;
  assert.strictEqual(watch.startSeason(card), 2);
  rec(5, 1, 500);
  delete viewed.a;
  assert.strictEqual(watch.startSeason(card), 1);
  for (const k in viewed) delete viewed[k];
  store.online_mod_resume = undefined;
}

// stacked
{
  const part = { index: 1, bounds: [0, 12, 25], first: 1 };
  assert.deepStrictEqual(watch.stacked(part, 1, { 1: 25 }), { season: 1, episode: 13 });
  const part2 = { index: 1, bounds: [0, 12, 24], first: 1 };
  assert.strictEqual(watch.stacked(part2, 1, { 1: 26 }), null);
  const part3 = { index: 0, bounds: [0, 13], first: 1 };
  assert.strictEqual(watch.stacked(part3, 13, { 1: 12, 2: 12 }), null);
  const part4 = { index: -1, bounds: [0, 12, 25], first: 1 };
  assert.strictEqual(watch.stacked(part4, 1, { 1: 25 }), false);
  const part5 = { index: 1, bounds: [0, 12, 25], first: 13 };
  assert.deepStrictEqual(watch.stacked(part5, 13, { 1: 25 }), { season: 1, episode: 13 });
}
// kodikPart: Kodik's specials ("season 0") of a TV part never count as a TV season
{
  const seasons = [{ id: 1, title: 'TV-1' }, { id: 2, title: 'mini', single: true }, { id: 3, title: 'Kegon / 0', kodik_key: '0' }, { id: 4, title: 'Kegon / 2', kodik_key: '2' }];
  const eps = (n) => { const o = {}; for (let i = 1; i <= n; i++) o[i] = 'x'; return o; };
  const items = [
    { shikimori_id: 58811, seasons: { 1: { episodes: eps(24) } } },
    { shikimori_id: 99999, seasons: { 2: { episodes: { 1: 'x' } } } },
    { shikimori_id: 63181, seasons: { 3: { episodes: eps(2) }, 4: { episodes: eps(8) } } }
  ];
  const tv = ['58811', '63181'];
  const real = watch.kodikPart(seasons, items, tv, 4);
  assert.deepStrictEqual({ index: real.index, bounds: real.bounds, first: real.first }, { index: 1, bounds: [0, 24, 32], first: 1 });
  assert.deepStrictEqual(real.all, [{ shiki: '58811', n: 24, first: 1 }, { shiki: '63181', n: 8, first: 1 }]);
  assert.strictEqual(watch.kodikPart(seasons, items, tv, 3).index, -1);
  assert.strictEqual(watch.kodikPart(seasons, items, tv, 1).index, 0);
  assert.strictEqual(watch.kodikPart(seasons, items, 0, 4).index, -2);
  assert.deepStrictEqual(watch.stacked(real, 2, { 1: 24, 2: 24 }), { season: 2, episode: 2 });
  // a part whose only Kodik key was "0" has no kodik_key and still counts
  const lone = watch.kodikPart([{ id: 1, title: 'Lone' }], [{ shikimori_id: 7, seasons: { 1: { episodes: eps(12) } } }], ['7'], 1);
  assert(lone.index >= 0);
}
// episode 0 -> false
{
  const part = { index: 1, bounds: [0, 12, 25], first: 1 };
  assert.strictEqual(watch.stacked(part, 0, { 1: 25 }), false);
}

// Kodik parts YummyAnime does not list: arm.haglund.dev gives their TMDB season (JoJo, TMDB 45790)
{
  const eps = (n) => { const o = {}; for (let i = 1; i <= n; i++) o[i] = 'x'; return o; };
  const counts = { 1: 26, 2: 48, 3: 39, 4: 39, 5: 38, 6: 12 };
  // viewing order: [shikimori id, episodes, arm TMDB season]
  const list = [[14719, 26, 1], [20899, 24, 2], [26055, 24, 2], [31933, 39, 3], [37991, 39, 4], [665, 7, 0], [48661, 12, 5], [51367, 12, 5], [53273, 14, 5], [61469, 10, 6]];
  const seasons = list.map((p, i) => ({ id: i + 1, title: String(p[0]) }));
  const items = list.map((p, i) => ({ shikimori_id: p[0], seasons: { [i + 1]: { episodes: eps(p[1]) } } }));
  const idOf = (shiki) => seasons[list.findIndex((p) => p[0] === shiki)].id;
  const ys = ['14719', '20899', '26055', '31933', '37991'];
  const fill = (tmdb, over) => {
    watch.arms = null;
    store.online_mod_watch_arm = {};
    list.forEach((p) => { store.online_mod_watch_arm['m' + p[0]] = Object.assign({ t: Date.now(), d: tmdb, s: p[2] }, over && over[p[0]]); });
  };
  const at = (shiki, episode, o) => {
    const part = watch.kodikPart(seasons, items, o && o.ys !== undefined ? o.ys : ys, idOf(shiki));
    const mal = { src: 'shiki:' + shiki, part, balancer: 'kodik', season: idOf(shiki), episode, min: 1, max: 14, seasons: seasons.length, tmdb: 45790 };
    return watch.place({}, o && o.counts || counts, true, Object.assign(mal, o && o.q), { y: [26, 24, 24, 39, 39], ys });
  };
  fill(45790);
  assert.deepStrictEqual(at(48661, 1), { season: 5, episode: 1 });
  assert.deepStrictEqual(at(51367, 1), { season: 5, episode: 13 });
  assert.deepStrictEqual(at(53273, 1), { season: 5, episode: 25 });
  assert.deepStrictEqual(at(53273, 14), { season: 5, episode: 38 });
  assert.deepStrictEqual(at(61469, 2), { season: 6, episode: 2 });
  // an episode past the part's own list
  assert.strictEqual(at(61469, 11), false);
  // parts alt lists keep the existing rule: YummyAnime's place wins, arm is not asked
  assert.deepStrictEqual(at(20899, 1), { season: 2, episode: 1 });
  assert.deepStrictEqual(at(26055, 1), { season: 2, episode: 25 });
  // an OVA arm puts in the show's season 0
  assert.strictEqual(at(665, 1), false);
  // arm's show is another one
  fill(99);
  assert.strictEqual(at(48661, 1), false);
  // the parts of the season outrun it
  fill(45790);
  assert.strictEqual(at(48661, 1, { counts: { 1: 26, 2: 48, 3: 39, 4: 39, 5: 37, 6: 12 } }), false);
  // a season the parts do not fill is not the last one
  assert.strictEqual(at(48661, 1, { counts: { 1: 26, 2: 48, 3: 39, 4: 39, 5: 40, 6: 12 } }), false);
  // the running last season may be shorter than TMDB's plan
  assert.deepStrictEqual(at(61469, 10, { counts: { 1: 26, 2: 48, 3: 39, 4: 39, 5: 38, 6: 24 } }), { season: 6, episode: 10 });
  // Lampa's split of a season, and a saved answer
  assert.strictEqual(at(48661, 1, { q: { split: true } }), false);
  assert.strictEqual(watch.place({ 'shiki:48661:7': 0 }, counts, true, { src: 'shiki:48661', part: watch.kodikPart(seasons, items, ys, idOf(48661)), season: idOf(48661), episode: 1, min: 1, max: 12, tmdb: 45790 }), false);
  // not answered yet: pending (null), and a failed lookup is not retried at once
  watch.arms = null;
  store.online_mod_watch_arm = { m48661: { t: Date.now(), d: 45790, s: 5 } };
  assert.strictEqual(at(48661, 1), null);
  // an earlier part of the season not answered yet: pending; arm failed for it: not placed; a later one failed: the earlier stand
  fill(45790, { 48661: { t: 0 } });
  assert.strictEqual(at(51367, 1), null);
  fill(45790, { 48661: { e: 1, d: 0, s: 0 } });
  assert.strictEqual(at(51367, 1), false);
  assert.strictEqual(at(48661, 1), false);
  fill(45790, { 51367: { e: 1, d: 0, s: 0 } });
  assert.strictEqual(watch.armOf(51367).e, 1);
  assert.strictEqual(at(48661, 1), false);
  assert.strictEqual(at(53273, 1), false);
  // an earlier part arm has no mapping for (u) is skipped, a failed one still blocks
  const short = { counts: { 1: 26, 2: 48, 3: 39, 4: 39, 5: 26 } };
  fill(45790, { 48661: { e: 1, u: 1, d: 0, s: 0 } });
  assert.deepStrictEqual(at(51367, 1, short), { season: 5, episode: 1 });
  fill(45790, { 48661: { e: 1, d: 0, s: 0 } });
  assert.strictEqual(at(51367, 1, short), false);
  // a season short of TMDB's count (running, last) is only known from its first part
  fill(45790);
  assert.strictEqual(at(51367, 1, { counts: { 1: 26, 2: 48, 3: 39, 4: 39, 5: 40 } }), false);
  assert.deepStrictEqual(at(48661, 1, { counts: { 1: 26, 2: 48, 3: 39, 4: 39, 5: 40 } }), { season: 5, episode: 1 });
  // alt not loaded yet (-2): never armed, stays pending; no TMDB card: not armed
  assert.strictEqual(at(48661, 1, { ys: 0 }), null);
  assert.strictEqual(at(48661, 1, { q: { tmdb: 0 } }), false);
  // answers expire: 7 days, a failure after 10 min
  store.online_mod_watch_arm.m48661.t = Date.now() - 7 * 864e5 - 1;
  assert.strictEqual(watch.armOf(48661), null);
  store.online_mod_watch_arm.m51367 = { t: Date.now() - 601000, e: 1, d: 0, s: 0 };
  assert.strictEqual(watch.armOf(51367), null);
  // no part list (an older cached row): the old answer
  assert.strictEqual(watch.place({}, counts, true, { src: 'shiki:48661', part: { index: -1, bounds: [0], first: 0 }, season: 7, episode: 1, min: 1, max: 12 }), false);
}

// Naruto Based: one MAL entry numbered from 1 (JoJo Steel Ball Run, MAL 61469 = TMDB 45790 S6), shaped as in narutobased filtred()
{
  const counts = { 1: 26, 2: 48, 3: 39, 4: 39, 5: 38, 6: 12 };
  const eps = (mal, from, to) => { const o = []; for (let i = from; i <= to; i++) o.push({ malId: mal, episodeNumber: i }); return o; };
  const nb = (episode, mal) => ({
    src: mal ? 'shiki:' + mal : 'naruto-based:slug',
    part: mal ? watch.nbParts(eps(mal, 1, 10))[mal] : undefined,
    balancer: 'narutobased', season: 1, episode, min: 1, max: 10, seasons: 1, tmdb: 45790
  });
  const arm = (d, s) => { watch.arms = null; store.online_mod_watch_arm = { m61469: { t: Date.now(), d, s } }; };
  arm(45790, 6);
  assert.deepStrictEqual(watch.place({}, counts, true, nb(2, 61469), null), { season: 6, episode: 2 });
  // arm not answered yet: pending
  watch.arms = null;
  store.online_mod_watch_arm = {};
  assert.strictEqual(watch.place({}, counts, true, nb(2, 61469), null), null);
  // no MAL id: never linked, not guessed as season 1 (null: asked for no dialog, see ask())
  assert.notDeepStrictEqual(watch.place({}, counts, true, nb(2, ''), null), { season: 1, episode: 2 });
  assert.strictEqual(watch.place({}, counts, true, nb(2, ''), null), null);
  // arm says another show
  arm(99, 6);
  assert.strictEqual(watch.place({}, counts, true, nb(2, 61469), null), false);

  // one shared list across the series: two MAL entries in TMDB's last season lie end to end
  const two = watch.nbParts(eps(1, 1, 10).concat(eps(2, 1, 2)));
  assert.strictEqual(two[1].all, two[2].all);
  assert.deepStrictEqual([two[1].at, two[2].at, two[2].index, two[2].first, two[2].bounds], [0, 1, -1, 1, [0]]);
  watch.arms = null;
  store.online_mod_watch_arm = { m1: { t: Date.now(), d: 45790, s: 6 }, m2: { t: Date.now(), d: 45790, s: 6 } };
  const row = (mal, episode) => Object.assign(nb(episode, mal), { part: two[mal] });
  assert.deepStrictEqual(watch.place({}, counts, true, row(1, 1), null), { season: 6, episode: 1 });
  assert.deepStrictEqual(watch.place({}, counts, true, row(2, 1), null), { season: 6, episode: 11 });
  // n is the highest number (a gap), a fractional number counts for nothing
  const gap = watch.nbParts([{ malId: 7, episodeNumber: 1 }, { malId: 7, episodeNumber: 3 }, { malId: 7, episodeNumber: '5.5' }, { malId: 7, episodeNumber: 'x' }, { episodeNumber: 9 }]);
  assert.deepStrictEqual([gap[7].all.length, gap[7].all[0].n, gap[7].first], [1, 3, 1]);
  // ask(): a part waiting for arm's answer opens no dialog (the Controller is not even touched)
  watch.arms = null;
  store.online_mod_watch_arm = { m1: { t: Date.now(), d: 45790, s: 6 } };
  const view = {};
  let skipped = 0;
  watch.asks = [{ view, element: { watch_pending: true, watch_q: { src: 'shiki:2', part: two[2] } } }];
  watch.ask({ timeline: view }, [], () => skipped++);
  assert.strictEqual(skipped, 1);
}

// arm(): one request per id, cached, a failure never throws, the card's rows are forgotten once
{
  const urls = [];
  let forgot = [];
  const own = Lampa.Reguest;
  watch.onPlaces = (id) => forgot.push(id);
  Lampa.Reguest = function () {
    this.timeout = () => {};
    this.silent = (url, ok, err) => {
      urls.push(url);
      if (/id=2$/.test(url)) return err();
      // a 200 without a TMDB mapping
      if (/id=4$/.test(url)) return ok({ themoviedb: null, 'themoviedb-season': null });
      ok({ themoviedb: 45790, 'themoviedb-season': 5 });
    };
  };
  watch.arms = null;
  store.online_mod_watch_arm = {};
  const card = { id: 45790 };
  watch.arm(card, [{ shiki: '1', n: 1 }, { shiki: '2', n: 1 }, { shiki: '1', n: 1 }]);
  assert.deepStrictEqual(urls.sort(), ['https://arm.haglund.dev/api/v2/ids?source=myanimelist&id=1', 'https://arm.haglund.dev/api/v2/ids?source=myanimelist&id=2']);
  assert.deepStrictEqual(forgot, ['tmdb_45790']);
  assert.deepStrictEqual([watch.armOf(1).s, watch.armOf(1).d, watch.armOf(2).e], [5, 45790, 1]);
  assert.strictEqual(store.online_mod_watch_arm.m1.s, 5);
  watch.arm(card, [{ shiki: '1', n: 1 }, { shiki: '2', n: 1 }]);
  assert.strictEqual(urls.length, 2);
  // not a TMDB card
  watch.arm({ id: 5, source: 'kp' }, [{ shiki: '3', n: 1 }]);
  assert.strictEqual(urls.length, 2);
  // nothing placed (a failure, an unmapped id): the rows are not forgotten; the unmapped one counts as failed
  forgot = [];
  watch.arm(card, [{ shiki: '4', n: 1 }]);
  assert.strictEqual(urls.length, 3);
  assert.deepStrictEqual([watch.armOf(4).e, watch.armOf(4).u, watch.armOf(4).d, watch.armOf(4).s], [1, 1, 0, 0]);
  assert.strictEqual(watch.armOf(2).u, undefined);
  assert.deepStrictEqual(forgot, []);
  // the oldest answers go first
  for (let i = 0; i < 510; i++) store.online_mod_watch_arm['m' + (1000 + i)] = { t: Date.now(), d: 1, s: 1 };
  watch.arm(card, [{ shiki: '6', n: 1 }]);
  assert.strictEqual(Object.keys(store.online_mod_watch_arm).length, 500);
  assert.strictEqual(watch.armOf(6).s, 5);
  assert.strictEqual(watch.armOf(1000), null);
  Lampa.Reguest = own;
  watch.onPlaces = null;
  watch.arms = null;
}

// view + link + migration
{
  // reset
  for (const k in viewed) delete viewed[k];
  updateCalls = 0;
  listeners.length = 0;
  watch.installed = false;
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  store['online_mod_watch_split'] = { 'tmdb_5': { '1': 10 } };
  watch.splits = null;
  watch.cached = undefined; watch.cachedCard = undefined; watch.cachedSeason = undefined; watch.cachedLength = undefined; watch.cachedSplit = undefined; watch.cachedSeasons = undefined;
 
  const card = { id: 5, original_title: 'X', seasons: [{ season_number: 1, episode_count: 10 }], source: 'tmdb' };
  const element = { season: '1', episode: '3' };
  const legacy = 'legacy';
  viewed['legacy'] = { percent: 40, time: 100, duration: 250 };

  const v = watch.view(card, 'kodik', element, legacy, [element]);
  assert.strictEqual(v.percent, 40);
  assert.ok(viewed['h:13X']);
  assert.strictEqual(viewed['h:13X'].card, 'tv_5');
}

// relink
{
  // links should be registered
  assert.ok(watch.links['h:13X']);
  delete viewed['h:13X'];
  const beforeCalls = updateCalls;
  Lampa.Timeline.update({ hash: 'h:13X', percent: 90, time: 200, duration: 250 });
  assert.strictEqual(viewed['h:13X'].card, 'tv_5');
  assert.strictEqual(updateCalls, beforeCalls + 2);
}

// relink: record already has card -> cardless update does not trigger second update
{
  for (const k in viewed) delete viewed[k];
  updateCalls = 0;
  watch.installed = false;
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  const card = { id: 5, original_title: 'X', seasons: [{ season_number: 1, episode_count: 10 }], source: 'tmdb' };
  const element = { season: '1', episode: '3' };
  const legacy = 'legacy';
  viewed['h:13X'] = { percent: 40, time: 100, duration: 250, card: 'tv_5', season: 1, episode: 3 };
  const v = watch.view(card, 'kodik', element, legacy, [element]);
  const beforeCalls = updateCalls;
  Lampa.Timeline.update({ hash: 'h:13X', percent: 90, time: 200, duration: 250 });
  assert.strictEqual(updateCalls, beforeCalls + 1);
}
// unproven
{
  for (const k in viewed) delete viewed[k];
  updateCalls = 0;
  watch.installed = false;
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  const card = { id: 6, original_title: 'Y', anime: true, seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 12 }] };
  const element = { season: '2', episode: '3' };
  const legacy = 'legacy2';
  viewed['legacy2'] = { percent: 0, time: 0, duration: 0 };
  const v = watch.view(card, 'kodik', element, legacy, [element]);
  assert.strictEqual(v.hash, legacy);
  assert.strictEqual(element.watch_pending, true);
}

// migration: legacy equals standard key of raw numbers but place shifted -> no copy
{
  for (const k in viewed) delete viewed[k];
  updateCalls = 0;
  watch.installed = false;
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  const card = { id: 11, original_title: 'X', seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 13 }] };
  const element = { season: '1', episode: '25' };
  const legacy = 'h:125X';
  viewed[legacy] = { percent: 40, time: 100, duration: 250 };
  const v = watch.view(card, 'kodik', element, legacy, [element]);
  assert.strictEqual(v.percent, 0);
}
// TorBox-like hashOf (no items list)
{
  const card = { id: 7, original_title: 'X', seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 10 }] };
  assert.strictEqual(watch.hashOf(card, 'torbox', { season: '2', episode: '13' }, null), '');
  const card2 = { id: 8, original_title: 'X', seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 13 }] };
  assert.strictEqual(watch.hashOf(card2, 'torbox', { season: '1', episode: '25' }, null), '');
  const card3 = { id: 9, original_title: 'X', seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 10 }] };
  assert.strictEqual(watch.hashOf(card3, 'torbox', { season: '2', episode: '3' }, null), 'h:23X');
}
// card without original_title
{
  const card = { id: 10, seasons: [{ season_number: 1, episode_count: 12 }] };
  assert.strictEqual(watch.hashOf(card, 'torbox', { season: '1', episode: '2' }, null), '');
}
// cross-card cache: counts must not leak between cards
{
  const cardA = { id: 1, original_title: 'X', seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 10 }] };
  const cardB = { id: 2, original_title: 'X', seasons: [{ season_number: 1, episode_count: 20 }, { season_number: 2, episode_count: 20 }] };
  assert.strictEqual(watch.hashOf(cardA, 'torbox', { season: '2', episode: '15' }, null), '');
  assert.strictEqual(watch.hashOf(cardB, 'torbox', { season: '2', episode: '15' }, null), 'h:215X');
  // reverse order on a fresh pair
  watch.cached = undefined; watch.cachedCard = undefined; watch.cachedSeason = undefined; watch.cachedLength = undefined;
  assert.strictEqual(watch.hashOf(cardB, 'torbox', { season: '2', episode: '15' }, null), 'h:215X');
  assert.strictEqual(watch.hashOf(cardA, 'torbox', { season: '2', episode: '15' }, null), '');
}
// same regex as plugin/torbox-lampa-plugin.js (_getPlayerConfig)
{
  const strict = (name) => {
    const m = name.match(/(?:^|[^a-z0-9])s(\d{1,2})[ ._-]?e(\d{1,4})(?!\d)/i);
    return m ? [Number(m[1]), Number(m[2])] : null;
  };
  assert.deepStrictEqual(strict('Show.S02E05.1080p.mkv'), [2, 5]);
  assert.deepStrictEqual(strict('Show - s1e12 [x].mkv'), [1, 12]);
  assert.strictEqual(strict('Movie.DTS5.1.mkv'), null);
  assert.strictEqual(strict('Se7en.1995.mkv'), null);
  assert.strictEqual(strict('Show.S02.Pack'), null);
}
// every TMDB-like balancer and Kodik go through the shared key; the six with their own keys do not yet
{
  // redheadsound (movies) keeps its own key; Naruto Based is placed by its MAL id (watch_info.part)
  assert.strictEqual(src.split('component.watchView(element, hash, items)').length - 1, 22);
  assert.strictEqual(src.split('var view = Lampa.Timeline.view(hash);').length - 1, 1);
  // release-numbered balancers are never placed by the TMDB rules: their own release key
  ['anilibria:', 'anilibria2:', 'animelib:'].forEach((s) => assert.ok(src.indexOf("watch_info: { src: '" + s + "'") > 0, s));
  // every item menu gets its element: "Match episodes…" and the redraw after an answer look it up
  const menus = src.split('component.contextmenu({').slice(1);
  assert.ok(menus.length >= 21);
  menus.forEach((rest, i) => assert.ok(rest.slice(0, rest.indexOf('});')).indexOf('element: element') >= 0, 'contextmenu #' + (i + 1) + ' without element'));
}
// place: split
{
  const counts = { 1: 24, 2: 13, 3: 13, 4: 13 };
  const m = {};
  assert.deepStrictEqual(watch.place(m, counts, true, { src: '', balancer: 'alloha', season: 2, episode: 9, min: 1, max: 13, split: true, seasons: 4 }), { season: 2, episode: 9 });
  assert.strictEqual(watch.place(m, counts, true, { src: '', balancer: 'alloha', season: 2, episode: 9, min: 1, max: 12, split: true, seasons: 4 }), null);
  assert.strictEqual(watch.place(m, counts, true, { src: '', balancer: 'alloha', season: 2, episode: 9, min: 1, max: 13, split: true, seasons: 5 }), null);
  assert.strictEqual(watch.place(m, counts, true, { src: '', balancer: 'alloha', season: 2, episode: 9, min: 1, max: 13, split: false, seasons: 4 }), null);
}

// prefetch
{
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  store['online_mod_watch_split'] = {};
  watch.splits = null;
  watch.cached = undefined; watch.cachedCard = undefined; watch.cachedSeason = undefined; watch.cachedLength = undefined; watch.cachedSplit = undefined;
  const eps = [];
  for (let i = 0; i < 63; i++) eps.push({ n: i + 1 });
  eps[24].cut = true; eps[37].cut = true; eps[50].cut = true;
  apiData = { 1: { episodes_original: eps } };
  const card = { id: 105009, original_name: 'X', original_title: 'X', anime: true, number_of_seasons: 1, seasons: [{ season_number: 0, episode_count: 44 }, { season_number: 1, episode_count: 63 }] };
  // split unknown -> hashOf keeps source's own key
  const unknownCard = { id: 999, original_name: 'Z', original_title: 'Z', number_of_seasons: 1, seasons: [{ season_number: 1, episode_count: 5 }] };
  assert.strictEqual(watch.hashOf(unknownCard, 'alloha', { season: '1', episode: '2' }, null), '');
  watch.prefetch(card);
  assert.deepStrictEqual(watch.splitOf(card), { 1: 24, 2: 13, 3: 13, 4: 13 });
  assert.deepStrictEqual(watch.counts(card), { 1: 24, 2: 13, 3: 13, 4: 13 });
  // cached split -> no fetch; force -> fetch
  let calls = 0;
  const orig = Lampa.Api.seasons;
  Lampa.Api.seasons = (c, l, cb) => { calls++; cb(apiData); };
  watch.prefetch(card);
  assert.strictEqual(calls, 0);
  watch.prefetch(card, true);
  assert.strictEqual(calls, 1);
  Lampa.Api.seasons = orig;
  // two real seasons -> no fetch
  let calls2 = 0;
  const orig2 = Lampa.Api.seasons;
  Lampa.Api.seasons = (c, l, cb) => { calls2++; cb(apiData); };
  const card2 = { id: 2, original_name: 'Y', original_title: 'Y', seasons: [{ season_number: 1, episode_count: 10 }, { season_number: 2, episode_count: 10 }] };
  watch.prefetch(card2);
  assert.strictEqual(calls2, 0);
  Lampa.Api.seasons = orig2;
}

// cached split invalidated when card becomes multi-season
{
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  store['online_mod_watch_split'] = { 'tmdb_105009': { '1': 24, '2': 13, '3': 13, '4': 13 } };
  watch.splits = null;
  const card4 = { id: 105009, original_name: 'X', original_title: 'X', number_of_seasons: 4, anime: true, seasons: [{ season_number: 1, episode_count: 24 }, { season_number: 2, episode_count: 13 }, { season_number: 3, episode_count: 13 }, { season_number: 4, episode_count: 13 }] };
  assert.strictEqual(watch.splitOf(card4), null);
  assert.deepStrictEqual(watch.counts(card4), { 1: 24, 2: 13, 3: 13, 4: 13 });
}

// known-but-single split falls back to card.seasons
{
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  store['online_mod_watch_split'] = { 'tmdb_777': { '1': 63 } };
  watch.splits = null;
  const c = { id: 777, original_name: 'K', original_title: 'K', number_of_seasons: 1, seasons: [{ season_number: 1, episode_count: 10 }] };
  assert.deepStrictEqual(watch.counts(c), { 1: 10 });
  // «Начать просмотр» opens the first key: specials are skipped
  const sp = { id: 778, original_name: 'S', original_title: 'S', number_of_seasons: 1, seasons: [{ season_number: 0, episode_count: 5 }, { season_number: 3, episode_count: 8 }] };
  assert.strictEqual(Object.keys(watch.counts(sp))[0], '3');
}

// end-to-end
{
  for (const k in viewed) delete viewed[k];
  updateCalls = 0;
  watch.installed = false;
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  store['online_mod_watch_split'] = { 'tmdb_105009': { '1': 24, '2': 13, '3': 13, '4': 13 } };
  watch.splits = null;
  const card = { id: 105009, original_name: 'X', original_title: 'X', source: 'tmdb', anime: true, number_of_seasons: 1, seasons: [{ season_number: 0, episode_count: 44 }, { season_number: 1, episode_count: 63 }] };
  const items = [];
  for (let i = 1; i <= 13; i++) items.push({ season: '2', episode: String(i) });
  const element = { season: '2', episode: '9' };
  const legacy = Lampa.Utils.hash('29X');
  viewed[legacy] = { percent: 42, time: 595, duration: 1423, updated: 111 };
  const v = watch.view(card, 'alloha', element, legacy, items, 4);
  assert.strictEqual(v.hash, 'h:29X');
  assert.strictEqual(v.card, 'tv_105009');
  assert.strictEqual(viewed['h:29X'].card, 'tv_105009');
  assert.strictEqual(viewed['h:29X'].updated, 111);
}

// alt sources (2b)
{
  const alt = { y: [24, 13, 13, 13] };
  const qq = { src: '', balancer: 'alloha', season: 2, episode: 9, min: 1, max: 13, seasons: 4 };
  const w = (extra) => Object.assign({}, qq, extra);
  // a season counted from 1 inside one TMDB season: YummyAnime's watch order alone does not place it, TMDB's group confirms
  assert.strictEqual(watch.place({}, { 1: 63 }, true, qq, alt), null);
  assert.deepStrictEqual(watch.place({}, { 1: 63 }, true, qq, { y: alt.y, g: [24, 13, 13, 13] }), { season: 1, episode: 33 });
  // Lampa's split has the part's ends: YummyAnime alone is enough
  assert.deepStrictEqual(watch.place({}, { 1: 24, 2: 13, 3: 13, 4: 13 }, true, w({ seasons: 4 }), { y: [24, 13, 13, 13] }), { season: 2, episode: 9 });
  // a prequel listed first that aired last
  assert.strictEqual(watch.place({}, { 1: 24, 2: 13, 3: 12 }, true, { src: '', balancer: 'x', season: 2, episode: 5, min: 1, max: 24, seasons: 3 }, { y: [12, 24, 13] }), null);
  assert.strictEqual(watch.place({}, { 1: 63 }, true, w({ max: 12 }), alt), null);
  assert.strictEqual(watch.place({}, { 1: 63 }, true, w({ seasons: 5 }), alt), null);
  assert.strictEqual(watch.place({}, { 1: 60 }, true, qq, alt), null);
  assert.deepStrictEqual(watch.place({}, { 1: 63 }, true, w({ episode: 33, min: 25, max: 37 }), alt), { season: 1, episode: 33 });
  assert.strictEqual(watch.place({}, { 1: 63 }, true, qq, { y: [24, 13, 13, 13], g: [26, 13, 12, 12] }), null);
  assert.strictEqual(watch.place({}, { 1: 12, 2: 12, 3: 24 }, true, { src: '', balancer: 'x', season: 2, episode: 5, min: 1, max: 12, seasons: 3 }, { y: [24, 12, 12] }), null);
  assert.deepStrictEqual(watch.place({}, { 1: 12, 2: 12 }, true, { src: '', balancer: 'x', season: 2, episode: 5, min: 1, max: 12, seasons: 2 }, { g: [12, 12] }), { season: 2, episode: 5 });
  assert.strictEqual(watch.place({ 'alloha:2': 0 }, { 1: 63 }, true, qq, alt), false);
}

// alt: fetched once per card, kept 12 h, handed to place()
{
  for (const k in viewed) delete viewed[k];
  for (const k in store) delete store[k];
  store['online_mod_watch_split'] = { tmdb_60: { 1: 63 } };
  watch.splits = null; watch.alts = null; watch.cached = undefined;
  const own = [watch.yummy, watch.groups];
  let calls = 0;
  watch.yummy = (c, call) => { calls++; call([24, 13, 13, 13]); };
  watch.groups = (c, all, call) => { call([24, 13, 13, 13]); call([1]); };
  const card = { id: 60, original_name: 'T', original_title: 'T', source: 'tmdb', anime: true, number_of_seasons: 1, seasons: [{ season_number: 1, episode_count: 63 }] };
  const items = [];
  for (let i = 1; i <= 13; i++) items.push({ season: '2', episode: String(i) });
  assert.strictEqual(watch.view(card, 'alloha', items[0], 'legacy1', items, 4).hash, 'legacy1');
  assert.strictEqual(calls, 1);
  assert.deepStrictEqual(watch.altOf(card).g, [24, 13, 13, 13]);
  const v9 = watch.view(card, 'alloha', items[8], 'legacy9', items, 4);
  assert.strictEqual(v9.hash, 'h:133T');
  assert.strictEqual(v9.episode, 33);
  let done = 0;
  watch.alt(card, () => { done++; });
  assert.strictEqual(calls, 1);
  assert.strictEqual(done, 1);
  watch.yummy = (c, call) => { calls++; call(0); };
  watch.altOf(card).t -= 43200001;
  watch.alt(card);
  assert.strictEqual(calls, 2);
  assert.deepStrictEqual(watch.altOf(card).y, [24, 13, 13, 13]);
  card.kinopoisk_id = 5;
  watch.alt(card);
  watch.alt(card);
  assert.strictEqual(calls, 3);
  assert.strictEqual(watch.altOf(card).k, 5);
  watch.yummy = own[0]; watch.groups = own[1];
}

// alt: TMDB "Seasons" group -> runs of regular episodes
{
  for (const k in store) delete store[k];
  watch.alts = null;
  const run = (s, a, b) => { const o = []; for (let e = a; e <= b; e++) o.push({ season_number: s, episode_number: e }); return o; };
  let detail = { groups: [{ episodes: run(1, 1, 24) }, { episodes: run(1, 38, 50) }, { episodes: run(1, 25, 37) }, { episodes: run(0, 1, 24) }, { episodes: run(1, 51, 63) }] };
  const ownReq = Lampa.Reguest;
  Lampa.TMDB = { api: (p) => p, key: () => 'K' };
  Lampa.Reguest = function () {
    this.timeout = () => {};
    this.silent = (url, ok) => ok(url.indexOf('episode_groups') > 0 ? { results: [{ id: 'g1', type: 6 }, { id: 'g2', type: 5 }] } : detail);
  };
  const ownY = watch.yummy;
  watch.yummy = (c, call) => call(0);
  const card = { id: 105009, original_name: 'X', original_title: 'X', seasons: [{ season_number: 0, episode_count: 44 }, { season_number: 1, episode_count: 63 }] };
  watch.alt(card);
  assert.deepStrictEqual(watch.altOf(card).g, [24, 13, 13, 13]);
  detail = { groups: [{ episodes: run(1, 1, 24).concat(run(1, 30, 31)) }, { episodes: run(1, 25, 29) }] };
  watch.alts = null; delete store['online_mod_watch_alt'];
  watch.alt(card);
  assert.strictEqual(watch.altOf(card).g, 0);
  delete Lampa.TMDB; Lampa.Reguest = ownReq; watch.yummy = ownY;
}

// alt: YummyAnime TV parts by the Kinopoisk id
{
  for (const k in store) delete store[k];
  watch.alts = null;
  const ownGet = animeSkip.get, ownG = watch.groups;
  watch.groups = (c, all, call) => call(0);
  const eps = { '/anime/a1?need_videos=false': 24, '/anime/a2?need_videos=false': 13, '/anime/3?need_videos=false': 13, '/anime/a4?need_videos=false': 0 };
  animeSkip.get = (path, ok, fail) => {
    if (path === '/anime?limit=1&kp_ids=77') return ok([{ anime_id: 1, anime_url: 'a1' }]);
    if (!(path in eps)) return fail();
    ok({ episodes: { count: eps[path] || 12, aired: eps[path] }, viewing_order: [
      { anime_id: 1, anime_url: 'a1', type: { alias: 'tv' } }, { anime_id: 9, anime_url: 'm', type: { alias: 'movie' } },
      { anime_id: 2, anime_url: 'a2', type: { alias: 'tv' } }, { anime_id: 3, type: { alias: 'tv' } }, { anime_id: 4, anime_url: 'a4', type: { alias: 'tv' } }] });
  };
  const card = { id: 50, original_name: 'A', original_title: 'A', kinopoisk_id: 77, seasons: [{ season_number: 1, episode_count: 50 }] };
  watch.alt(card);
  assert.deepStrictEqual(watch.altOf(card).y, [24, 13, 13]);
  watch.alt({ id: 51, original_name: 'B', original_title: 'B' });
  assert.strictEqual(watch.altOf({ id: 51 }).y, 0);
  animeSkip.get = ownGet; watch.groups = ownG;
}

// alt: a page that is not TV itself (an ONA with its own TMDB card, Squishy! Black Clover) is its one part, not the
// franchise's TV parts (LampaX's WatchPlaceStore.yummyTv, WatchPlaceRowTest)
{
  for (const k in store) delete store[k];
  watch.alts = null;
  const ownGet = animeSkip.get, ownG = watch.groups;
  watch.groups = (c, all, call) => call(0);
  const asked = [];
  const order = [1, 2, 3, 4].map((n) => ({ anime_id: n, anime_url: 't' + n, type: { alias: 'tv' } }));
  const page = (alias) => (path, ok) => {
    asked.push(path);
    if (path.indexOf('kp_ids=') > 0) return ok([{ anime_id: 9, anime_url: 'first' }]);
    ok({ type: { alias: path.indexOf('/first?') > 0 ? alias : 'tv' }, episodes: { count: 10, aired: 10 }, viewing_order: order });
  };
  animeSkip.get = page('ona');
  watch.alt({ id: 60, original_name: 'S', original_title: 'S', kinopoisk_id: 88, seasons: [{ season_number: 1, episode_count: 10 }] });
  assert.deepStrictEqual(watch.altOf({ id: 60 }).y, [10]);
  assert.deepStrictEqual(asked.slice(1), ['/anime/first?need_videos=false', '/anime/first?need_videos=false']);
  watch.alts = null;
  animeSkip.get = page('tv');
  watch.alt({ id: 61, original_name: 'T', original_title: 'T', kinopoisk_id: 89, seasons: [{ season_number: 1, episode_count: 40 }] });
  assert.deepStrictEqual(watch.altOf({ id: 61 }).y, [10, 10, 10, 10]);
  animeSkip.get = ownGet; watch.groups = ownG;
}

// pinRow: an unproven Kodik entry is still played (LampaX's WatchPlaceRow.sourceOf guess, the owner's call 2026-12-08):
// by the parts before it in YummyAnime's order, else by its own numbers (WatchPlaceRowTest.testSourceOf)
{
  const rows = (src, n) => Array.from({ length: n }, (_, i) => ({ item: 'e' + (i + 1), element: { season: '1', episode: i + 1, watch_place: null, watch_pending: true, watch_info: { src } } }));
  const ownAlts = watch.alts;
  // an airing show: TMDB lists 12, Kodik and YummyAnime 9 aired
  const ongoing = { id: 313346, original_title: 'Tsuihou', original_name: 'Tsuihou', seasons: [{ season_number: 1, episode_count: 12 }] };
  watch.alts = { tmdb_313346: { y: [9], ys: ['63431'] }, tmdb_7: { y: [12, 10], ys: ['1', '2'] } };
  assert.strictEqual(watch.pinRow({ season: 1, episode: 1 }, rows('shiki:63431', 9), ongoing), 'e1');
  assert.strictEqual(watch.pinRow({ season: 1, episode: 9 }, rows('shiki:63431', 9), ongoing), 'e9');
  assert.strictEqual(watch.pinRow({ season: 1, episode: 10 }, rows('shiki:63431', 9), ongoing), null); // not out yet
  // its second part airing (TMDB 12 + 13, Kodik's own entry 10 so far)
  const two = { id: 7, original_title: 'Two', original_name: 'Two', seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 13 }] };
  assert.strictEqual(watch.pinRow({ season: 2, episode: 3 }, rows('shiki:2', 10), two), 'e3');
  assert.strictEqual(watch.pinRow({ season: 1, episode: 3 }, rows('shiki:2', 10), two), null); // part 1 is another entry
  // One Piece: TMDB numbers S2 62..77, the entry's own number is the absolute one (no earlier seasons added to it)
  const op = { id: 37854, original_title: 'OP', original_name: 'OP', seasons: [{ season_number: 1, episode_count: 61 }, { season_number: 2, episode_count: 16 }] };
  const keep = watch.alts;
  watch.alts = { tmdb_37854: { y: [1180], ys: ['21'], a: [[1, 1, 1, 61], [62, 2, 62, 16]] } };
  const opRows = rows('shiki:21', 70);
  assert.strictEqual(watch.pinRow({ season: 2, episode: 64 }, opRows, op), 'e64');
  watch.alts = keep;
  // a placed row still wins, and without the card nothing is guessed (as before)
  const placed = rows('shiki:2', 10);
  placed[4].element.watch_place = { season: 2, episode: 3 };
  assert.strictEqual(watch.pinRow({ season: 2, episode: 3 }, placed, two), 'e5');
  assert.strictEqual(watch.pinRow({ season: 2, episode: 3 }, rows('shiki:2', 10)), null);
  // a row kept by «Где смотреть» (variants-store: src 1, no shiki id) is pinned by its own numbers, as the live one
  assert.strictEqual(watch.pinRow({ season: 1, episode: 12 }, rows(1, 12), ongoing), 'e12');
  watch.alts = ownAlts;
}

assert.strictEqual(watch.place({}, { 1: 24, 2: 13 }, true, { src: '', balancer: 'x', season: 3, episode: 5, min: 1, max: 13, seasons: 3 }, { y: [24, 13, 13] }), null);

// alt() is not triggered for a non-anime card with an unproven season
{
  for (const k in viewed) delete viewed[k];
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = {};
  watch.splits = null; watch.alts = null; watch.cached = undefined; watch.cachedCard = undefined; watch.cachedSeason = undefined; watch.cachedLength = undefined; watch.cachedSplit = undefined; watch.cachedSeasons = undefined; watch.cachedAlt = undefined;
  watch.installed = false;
  let altCalls = 0;
  const ownY = watch.yummy; const ownG = watch.groups;
  watch.yummy = (c, call) => { altCalls++; call(0); };
  watch.groups = (c, all, call) => { altCalls++; call(0); };
  const card = { id: 77, original_name: 'N', original_title: 'N', source: 'tmdb', seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 12 }] };
  const element = { season: '1', episode: '13' };
  const items = [element];
  watch.view(card, 'kodik', element, 'legacyN', items, 2);
  assert.strictEqual(altCalls, 0);
  watch.yummy = ownY; watch.groups = ownG;
}

// rekey: an answer saved after the list was drawn moves the elements and the player items
{
  for (const k in viewed) delete viewed[k];
  for (const k in store) delete store[k];
  const ownY = watch.yummy, ownG = watch.groups;
  watch.yummy = (c, call) => call(0); watch.groups = (c, all, call) => call(0);
  watch.splits = null; watch.alts = null; watch.cached = undefined; watch.asks = [];
  const card = { id: 70, original_title: 'R', anime: true, seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 12 }] };
  const items = [{ season: '2', episode: '1' }, { season: '2', episode: '2' }];
  items.forEach((el) => { el.timeline = watch.view(card, 'alloha', el, 'legacy' + el.episode, items, 2); });
  assert.strictEqual(items[1].watch_pending, true);
  const first = { timeline: items[1].timeline };
  const cell = { timeline: items[0].timeline };
  store['online_mod_watch_map'] = { tmdb_70: { std: 1 } };
  let redrawn = 0;
  watch.refresh = () => { redrawn++; };
  watch.rekey([first, cell, first]);
  assert.strictEqual(first.timeline.hash, 'h:22R');
  assert.strictEqual(cell.timeline.hash, 'h:21R');
  assert.strictEqual(items[1].timeline, first.timeline);
  assert.strictEqual(items[1].watch_pending, false);
  assert.strictEqual(watch.asks.length, 2);
  assert.strictEqual(redrawn, 1);
  watch.refresh = null; watch.yummy = ownY; watch.groups = ownG;
}

// answers: map.parts, the std guard, the sizes an answer stands on, save
{
  for (const k in store) delete store[k];
  watch.alts = null; watch.splits = null; watch.cached = undefined;
  const P = { parts: [24, 13, 13, 13] };
  const qq = { src: '', balancer: 'alloha', season: 2, episode: 9, min: 1, max: 13, seasons: 4 };
  const w = (extra) => Object.assign({}, qq, extra);
  assert.deepStrictEqual(watch.place(P, { 1: 63 }, true, w({ min: 3, max: 9 })), { season: 1, episode: 33 });
  assert.deepStrictEqual(watch.place(P, { 1: 63 }, true, w({ episode: 33, min: 25, max: 37 })), { season: 1, episode: 33 });
  assert.strictEqual(watch.place(P, { 1: 63 }, true, w({ seasons: 3 })), null);
  assert.strictEqual(watch.place(P, { 1: 63 }, true, w({ max: 14 })), null);
  // the last season is still airing: more episodes than the list had
  assert.deepStrictEqual(watch.place(P, { 1: 70 }, true, w({ season: 4, episode: 15, max: 15 })), { season: 1, episode: 65 });
  // 13..24 of a 24-episode season 2: counted from 1 or run on from 12?
  assert.strictEqual(watch.place({ parts: [12, 24, 12] }, { 1: 48 }, true, { src: '', balancer: 'x', season: 2, episode: 13, min: 13, max: 24, seasons: 3 }), null);
  // std answered for TMDB's two seasons does not apply to a balancer with three
  assert.strictEqual(watch.place({ std: 1 }, { 1: 12, 2: 12 }, true, { src: '', balancer: 'rezka2', season: 2, episode: 3, min: 1, max: 12, seasons: 3 }), null);
  assert.strictEqual(watch.stands([24, 13], { 1: 24, 2: 13, 3: 13 }), true);
  assert.strictEqual(watch.stands([24, 13], { 1: 24, 2: 15 }), true);
  assert.strictEqual(watch.stands([24, 13], { 1: 25, 2: 13 }), false);
  assert.strictEqual(watch.stands([63], { 1: 24, 2: 39 }), false);
  const card = { id: 80, original_name: 'O', original_title: 'O', anime: true, number_of_seasons: 1, seasons: [{ season_number: 1, episode_count: 63 }] };
  store['online_mod_watch_split'] = { tmdb_80: { 1: 63 } };
  watch.splits = null;
  store['online_mod_watch_map'] = { tmdb_80: { std: 1, 'alloha:2': 0, t: 1, c: [63] } };
  watch.save(card, { parts: [24, 13, 13, 13], std: null, 'alloha:2': null });
  const saved = store['online_mod_watch_map'].tmdb_80;
  assert.deepStrictEqual(saved.parts, [24, 13, 13, 13]);
  assert.deepStrictEqual(saved.c, [63]);
  assert.ok(saved.t > 1 && !('std' in saved) && !('alloha:2' in saved));
  watch.save(card, null);
  assert.deepStrictEqual(Object.keys(store['online_mod_watch_map'].tmdb_80).sort(), ['c', 't']);
  // TMDB renumbered the seasons after the answer: it is not applied
  store['online_mod_watch_map'] = { tmdb_81: { std: 1, t: 1, c: [12, 12] } };
  const card81 = { id: 81, original_title: 'N', anime: true, number_of_seasons: 2, seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 12 }] };
  const ownY = watch.yummy, ownG = watch.groups;
  watch.yummy = (c, call) => call(0); watch.groups = (c, all, call) => call(0);
  const el = { season: '2', episode: '3' };
  assert.strictEqual(watch.hashOf(card81, 'x', el, [el], 2), 'h:23N');
  card81.seasons[0].episode_count = 13;
  const el2 = { season: '2', episode: '3' };
  assert.strictEqual(watch.hashOf(card81, 'x', el2, [el2], 2), '');
  watch.yummy = ownY; watch.groups = ownG;
}

// the match menu
{
  for (const k in store) delete store[k];
  watch.alts = null; watch.splits = null; watch.cached = undefined;
  const ownLang = Lampa.Lang;
  Lampa.Lang = { translate: (k) => k };
  const card = { id: 80, original_name: 'O', original_title: 'O', anime: true, seasons: [{ season_number: 1, episode_count: 63 }] };
  store['online_mod_watch_alt'] = { tmdb_80: { t: Date.now(), k: 0, y: [24, 13, 13, 13], g: [24, 13, 13, 13] } };
  const a = { card: card, element: { watch_q: { src: '', balancer: 'alloha', season: 2, episode: 9, min: 1, max: 12, seasons: 4 } } };
  const opts = watch.options(a);
  // both sources say the same: one row; TMDB has no season 2: no "as in Lampa" row
  assert.strictEqual(opts.length, 3);
  assert.strictEqual(opts[0].title, 'online_mod_season 1, online_mod_episode 33');
  assert.strictEqual(opts[0].subtitle, 'online_mod_watch_by YummyAnime + TMDB: 24 / 13 / 13 / 13');
  assert.deepStrictEqual(opts[0].patch, { parts: [24, 13, 13, 13], std: null, 'alloha:2': null });
  assert.strictEqual(opts[1].manual, 'alloha:2');
  assert.deepStrictEqual(opts[2].patch, { 'alloha:2': 0 });
  // what the first row saves places the episode
  watch.save(card, opts[0].patch);
  assert.deepStrictEqual(watch.place(watch.map(card), watch.counts(card), true, a.element.watch_q), { season: 1, episode: 33 });
  // TMDB has the season and as many seasons as the balancer: std for the title plus this season's anchor
  const card2 = { id: 82, original_title: 'P', anime: true, seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 12 }] };
  const same = watch.options({ card: card2, element: { watch_q: { src: '', balancer: 'x', season: 2, episode: 3, min: 1, max: 12, seasons: 2 } } })[0];
  assert.deepStrictEqual(same.patch, { std: 1, parts: null, 'x:2': [1, 2, 1] });
  // Kodik: its season is its own part number, so no "as in Lampa" row; its own key for the manual pick
  const kodik = watch.options({ card: card2, element: { watch_q: { src: 'shiki:7', balancer: 'kodik', season: 2, episode: 3, min: 1, max: 12 } } });
  assert.strictEqual(kodik[0].manual, 'shiki:7');
  assert.deepStrictEqual(kodik[1].patch, { 'shiki:7': 0 });
  Lampa.Lang = ownLang;
}

// answers on the server: the newest answer of a title wins, the rest is united
{
  for (const k in store) delete store[k];
  const mine = { a: { std: 1, t: 5 }, b: { t: 9 }, d: { std: 1 } };
  const theirs = { a: { parts: [12, 12], t: 7 }, b: { std: 1, t: 3 }, c: { std: 1, t: 1 }, junk: 5 };
  assert.deepStrictEqual(watch.merge(mine, theirs), { a: theirs.a, b: mine.b, c: theirs.c, d: mine.d });
  assert.deepStrictEqual(watch.merge(mine, null), mine);
  assert.strictEqual(watch.server(), '');
  store['online_mod_lampac_server'] = ' 192.168.1.50:9118/ ';
  assert.strictEqual(watch.server(), 'http://192.168.1.50:9118');
  delete store['online_mod_lampac_server'];
  // no server: nothing is requested, the caller goes on
  let went = 0;
  watch.sync(() => { went++; });
  assert.strictEqual(went, 1);
}

// dialog: a manual pick writes an anchor for this balancer season; Back writes nothing
{
  for (const k in store) delete store[k];
  watch.alts = null; watch.splits = null; watch.cached = undefined;
  const own = { Lang: Lampa.Lang, Controller: Lampa.Controller, Select: Lampa.Select };
  Lampa.Lang = { translate: (k) => k };
  const shown = [];
  Lampa.Controller = { enabled: () => ({ name: 'content' }), toggle: () => {} };
  Lampa.Select = { show: (p) => { shown.push(p); } };
  const card = { id: 91, original_title: 'D', anime: true, seasons: [{ season_number: 1, episode_count: 24 }, { season_number: 2, episode_count: 12 }] };
  const a = { card: card, element: { watch_q: { src: '', balancer: 'alloha', season: 2, episode: 3, min: 1, max: 12, seasons: 3 } } };
  let done = 0;
  watch.dialog(a, 'content', () => { done++; });
  shown[0].onBack();
  assert.strictEqual(done, 0);
  assert.strictEqual(store['online_mod_watch_map'], undefined);
  shown[0].onSelect(shown[0].items.filter((o) => o.manual)[0]);
  shown[1].onSelect(shown[1].items[0]);
  shown[2].onSelect(shown[2].items[14]);
  assert.strictEqual(done, 1);
  assert.deepStrictEqual(store['online_mod_watch_map'].tmdb_91['alloha:2'], [3, 1, 15]);
  assert.deepStrictEqual(watch.place(watch.map(card), watch.counts(card), true, a.element.watch_q), { season: 1, episode: 15 });
  Object.assign(Lampa, own);
}

// ask before playback: asked once, the answer re-keys first and the playlist
{
  for (const k in viewed) delete viewed[k];
  for (const k in store) delete store[k];
  watch.splits = null; watch.alts = null; watch.cached = undefined; watch.asks = [];
  const own = { Lang: Lampa.Lang, Controller: Lampa.Controller, Select: Lampa.Select, Loading: Lampa.Loading };
  Lampa.Lang = { translate: (k) => k };
  let shown = null;
  Lampa.Loading = { start: () => {}, stop: () => {} };
  Lampa.Controller = { enabled: () => ({ name: 'loading' }), toggle: (n) => { assert.strictEqual(n, 'content'); } };
  Lampa.Select = { show: (p) => { shown = p; } };
  const timer = globalThis.setTimeout;
  globalThis.setTimeout = () => 0;
  const card = { id: 90, original_title: 'Q', anime: true, seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 12 }] };
  const items = [{ season: '2', episode: '1' }, { season: '2', episode: '2' }];
  items.forEach((el) => { el.timeline = watch.view(card, 'alloha', el, 'old' + el.episode, items, 2); });
  const first = { timeline: items[0].timeline };
  const playlist = [first, { timeline: items[1].timeline }];
  let played = 0;
  watch.ask(first, playlist, () => { played++; });
  assert.strictEqual(played, 0);
  shown.onSelect(shown.items.filter((o) => o.patch && o.patch.std === 1)[0]);
  assert.strictEqual(played, 1);
  assert.strictEqual(first.timeline.hash, 'h:21Q');
  assert.strictEqual(first.timeline.episode, 1);
  assert.strictEqual(playlist[1].timeline.hash, 'h:22Q');
  assert.strictEqual(store['online_mod_watch_map'].tmdb_90.std, 1);
  // answered: the next start does not ask; a movie item has no element
  shown = null;
  watch.ask({ timeline: items[1].timeline }, [], () => { played++; });
  watch.ask({}, null, () => { played++; });
  assert.strictEqual(played, 3);
  assert.strictEqual(shown, null);
  globalThis.setTimeout = timer;
  Object.assign(Lampa, own);
}

// Kodik: merged parts keep answers per part and get no "as in Lampa" row; its own seasons are not asked before playback
{
  for (const k in viewed) delete viewed[k];
  for (const k in store) delete store[k];
  watch.splits = null; watch.alts = null; watch.cached = undefined; watch.asks = [];
  const own = { Lang: Lampa.Lang, Select: Lampa.Select, Loading: Lampa.Loading, Controller: Lampa.Controller };
  Lampa.Lang = { translate: (k) => k };
  const card = { id: 95, original_title: 'K', anime: true, number_of_seasons: 1, seasons: [{ season_number: 1, episode_count: 63 }] };
  store['online_mod_watch_split'] = { tmdb_95: { 1: 63 } };
  watch.splits = null;
  const part = { index: 2, bounds: [0, 24, 37, 50], first: 1 };
  const opts = watch.options({ card: card, element: { watch_q: { src: 'shiki:7', part: part, balancer: 'kodik', season: 3, episode: 2, min: 1, max: 13 } } });
  assert.ok(opts.every((o) => !o.patch || !('std' in o.patch)));
  assert.strictEqual(opts.filter((o) => o.patch && Array.isArray(o.patch['shiki:7:3'])).length, 0);
  assert.strictEqual(opts[0].manual, 'shiki:7:3');
  assert.deepStrictEqual(watch.place({ 'shiki:7:3': [1, 1, 25] }, { 1: 63 }, true, { src: 'shiki:7', part: part, balancer: 'kodik', season: 3, episode: 2, min: 1, max: 13 }), { season: 1, episode: 26 });
  // a Kodik entry of its own (no part): pending, but not asked
  let shown = 0;
  Lampa.Select = { show: () => { shown++; } };
  Lampa.Loading = { start: () => {}, stop: () => {} };
  Lampa.Controller = { enabled: () => ({ name: 'content' }), toggle: () => {} };
  const el = { season: '1', episode: '3', watch_info: { src: 'shiki:7' } };
  el.timeline = watch.view(card, 'kodik', el, 'k3', [el], 1);
  assert.strictEqual(el.watch_pending, true);
  let played = 0;
  watch.ask({ timeline: el.timeline }, [], () => { played++; });
  assert.strictEqual(played, 1);
  assert.strictEqual(shown, 0);
  Object.assign(Lampa, own);
}

// ask: Back during the wait plays nothing; the late timer does nothing either
{
  for (const k in viewed) delete viewed[k];
  for (const k in store) delete store[k];
  watch.splits = null; watch.alts = null; watch.cached = undefined; watch.asks = [];
  const own = { Lang: Lampa.Lang, Select: Lampa.Select, Loading: Lampa.Loading, Controller: Lampa.Controller, Reguest: Lampa.Reguest };
  Lampa.Lang = { translate: (k) => k };
  let cancel = null, shown = 0, timerFn = null;
  Lampa.Loading = { start: (cb) => { cancel = cb; }, stop: () => {} };
  Lampa.Controller = { enabled: () => ({ name: 'content' }), toggle: () => {} };
  Lampa.Select = { show: () => { shown++; } };
  // the server never answers
  Lampa.Reguest = function () { this.timeout = () => {}; this.silent = () => {}; };
  store['online_mod_lampac_server'] = 'http://x';
  watch.uid = 'u';
  const timer = globalThis.setTimeout;
  globalThis.setTimeout = (fn) => { timerFn = fn; return 0; };
  const card = { id: 96, original_title: 'W', anime: true, number_of_seasons: 2, seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 12 }] };
  const items = [{ season: '2', episode: '1' }];
  items[0].timeline = watch.view(card, 'alloha', items[0], 'w1', items, 3);
  let played = 0;
  watch.ask({ timeline: items[0].timeline }, [], () => { played++; });
  cancel();
  timerFn();
  assert.strictEqual(played, 0);
  assert.strictEqual(shown, 0);
  globalThis.setTimeout = timer;
  watch.uid = '';
  Object.assign(Lampa, own);
}

// sync: the server's answers are merged in; a POST only when the server lacks something
{
  for (const k in store) delete store[k];
  const own = { Reguest: Lampa.Reguest };
  const posts = [];
  const ownDollar = globalThis.$;
  globalThis.$ = { ajax: (o) => posts.push(o) };
  let reply = { success: true, data: JSON.stringify({ tmdb_1: { std: 1, t: 5 } }) };
  Lampa.Reguest = function () { this.timeout = () => {}; this.silent = (url, ok) => ok(reply); };
  store['online_mod_lampac_server'] = 'http://x';
  watch.uid = 'u';
  let done = 0;
  watch.sync(() => { done++; });
  assert.strictEqual(done, 1);
  assert.deepStrictEqual(store['online_mod_watch_map'], { tmdb_1: { std: 1, t: 5 } });
  assert.strictEqual(posts.length, 0);
  store['online_mod_watch_map'] = { tmdb_1: { std: 1, t: 5 }, tmdb_2: { std: 1, t: 9 } };
  watch.sync();
  assert.strictEqual(posts.length, 1);
  assert.ok(posts[0].url.indexOf('/storage/set?path=onlinemod&pathfile=watchmap&uid=u') > 0);
  assert.deepStrictEqual(JSON.parse(posts[0].data), store['online_mod_watch_map']);
  // a server that hands out no identity: the TimeCode plugin's own id, and timecode.js is fetched once
  watch.uid = '';
  let fetched = 0;
  Lampa.Reguest = function () { this.timeout = () => {}; this.silent = (url, ok) => { if (/timecode\.js/.test(url)) { fetched++; ok("var server_uid = '';"); } else ok(reply); }; };
  store['lampac_unic_id'] = 'abc';
  watch.sync();
  assert.strictEqual(watch.uid, 'abc');
  delete store['lampac_unic_id'];
  watch.uid = '';
  watch.sync(); watch.sync();
  assert.strictEqual(fetched, 2);
  watch.uid = '';
  delete store['online_mod_lampac_server'];
  globalThis.$ = ownDollar;
  Object.assign(Lampa, own);
}

// Kodik entries placed by YummyAnime: the TV part with the entry's shikimori id
{
  const alt = { y: [24, 13, 13, 13], ys: ['100', '200', '300', '400'] };
  const k = (extra) => Object.assign({ src: 'shiki:200', balancer: 'kodik', season: 1, episode: 5, min: 1, max: 13, seasons: 1 }, extra);
  // Lampa's split of a single TMDB season
  assert.deepStrictEqual(watch.place({}, { 1: 24, 2: 13, 3: 13, 4: 13 }, true, k(), alt), { season: 2, episode: 5 });
  // a single TMDB season Lampa does not split: the part's place inside it needs TMDB's "Seasons" group to confirm the order
  assert.strictEqual(watch.place({}, { 1: 63 }, true, k(), alt), null);
  assert.deepStrictEqual(watch.place({}, { 1: 63 }, true, k(), { y: alt.y, ys: alt.ys, g: [24, 13, 13, 13] }), { season: 1, episode: 29 });
  // a Kodik entry with a season of its own other than 1
  assert.strictEqual(watch.place({}, { 1: 24, 2: 13, 3: 13, 4: 13 }, true, k({ season: 2 }), alt), null);
  // YummyAnime's watch order puts a prequel first that aired last: its parts do not meet TMDB's season ends
  assert.strictEqual(watch.place({}, { 1: 24, 2: 13, 3: 12 }, true, k({ src: 'shiki:2', max: 24 }), { y: [12, 24, 13], ys: ['1', '2', '3'] }), null);
  // the entry lists other episodes than its part
  assert.strictEqual(watch.place({}, { 1: 63 }, true, k({ max: 12 }), alt), null);
  // an entry YummyAnime does not list as a TV part
  assert.strictEqual(watch.place({}, { 1: 63 }, true, k({ src: 'shiki:999' }), alt), null);
  // TMDB's "Seasons" group counts other parts
  assert.strictEqual(watch.place({}, { 1: 63 }, true, k(), { y: alt.y, ys: alt.ys, g: [24, 26, 13] }), null);
  // a saved answer still wins
  assert.strictEqual(watch.place({ 'shiki:200': 0 }, { 1: 63 }, true, k(), alt), false);
  // the YummyAnime fetch keeps the parts' shikimori ids
  for (const s in store) delete store[s];
  watch.alts = null;
  const ownGet = animeSkip.get, ownG = watch.groups;
  watch.groups = (c, all, call) => call(0);
  const eps = { '/anime/p1?need_videos=false': [24, 100], '/anime/p2?need_videos=false': [13, 200] };
  animeSkip.get = (path, ok, fail) => {
    if (path === '/anime?limit=1&kp_ids=88') return ok([{ anime_id: 1, anime_url: 'p1' }]);
    if (!(path in eps)) return fail();
    ok({ episodes: { count: eps[path][0], aired: eps[path][0] }, remote_ids: { shikimori_id: eps[path][1] }, viewing_order: [
      { anime_id: 1, anime_url: 'p1', type: { alias: 'tv' } }, { anime_id: 2, anime_url: 'p2', type: { alias: 'tv' } }] });
  };
  const card = { id: 97, original_name: 'S', original_title: 'S', kinopoisk_id: 88, seasons: [{ season_number: 1, episode_count: 37 }] };
  watch.alt(card);
  assert.deepStrictEqual(watch.altOf(card).y, [24, 13]);
  assert.deepStrictEqual(watch.altOf(card).ys, ['100', '200']);
  animeSkip.get = ownGet; watch.groups = ownG;
}

// "По сериям": seasons and episodes as Lampa numbers them, each with its progress; the pinned row and season
{
  for (const k in viewed) delete viewed[k];
  for (const k in store) delete store[k];
  watch.splits = null; watch.cached = undefined;
  const ownLang = Lampa.Lang;
  Lampa.Lang = { translate: (k) => k };
  const card = { id: 105009, original_name: 'T', original_title: 'T', number_of_seasons: 1, seasons: [{ season_number: 0, episode_count: 44 }, { season_number: 1, episode_count: 63 }] };
  store['online_mod_watch_split'] = { tmdb_105009: { 1: 24, 2: 13, 3: 13, 4: 13 } };
  watch.splits = null;

  const rows = [{ item: 'a', element: { watch_place: { season: 2, episode: 8 } } }, { item: 'b', element: {} }, { item: 'c', element: { watch_place: { season: 2, episode: 9 } } }];
  assert.strictEqual(watch.pinRow({ season: 2, episode: 9 }, rows), 'c');
  assert.strictEqual(watch.pinRow({ season: 3, episode: 1 }, rows), null);
  // an episode whose place is not proven is found by its own numbers; a proven one wins
  assert.strictEqual(watch.pinRow({ season: 3, episode: 1 }, rows.concat([{ item: 'd', element: { season: '3', episode: '1' } }])), 'd');
  // a source numbering by its own releases (Kodik's parts: an OVA as season 2) is not taken by its numbers
  assert.strictEqual(watch.pinRow({ season: 3, episode: 1 }, rows.concat([{ item: 'k', element: { season: '3', episode: '1', watch_info: { src: 'shiki:5' } } }])), null);
  assert.strictEqual(watch.pinRow({ season: 2, episode: 9 }, [{ item: 'e', element: { season: '2', episode: '9' } }].concat(rows)), 'c');
  // a film has no pin: the voice's first row
  assert.strictEqual(watch.pinRow(undefined, rows), rows[0].item);
  assert.strictEqual(watch.pinRow(null, []), null);
  assert.strictEqual(watch.pinSeason({ season: 2, episode: 9 }, ['Сезон 1', 'Сезон 2']), 1);
  assert.strictEqual(watch.pinSeason({ season: 5, episode: 1 }, ['Сезон 1', 'Сезон 2']), -1);
  assert.strictEqual(watch.pinSeason({ season: 2, episode: 1 }, null), -1);
  // per voice the proven row wins; a voice without the episode gives no row
  const vrows = [
    { season: 0, voice: 'A', element: { season: '1', episode: 9 } },
    { season: 1, voice: 'A', element: { season: '2', episode: 9, watch_place: { season: 2, episode: 9 } } },
    { season: 1, voice: 'B', element: { season: '2', episode: 9 } },
    { season: 1, voice: 'C', element: { season: '2', episode: 3, watch_place: { season: 2, episode: 3 } } }
  ];
  const picked = watch.pinVariants({ season: 2, episode: 9 }, vrows);
  assert.deepStrictEqual(picked.map((r) => [r.voice, r.season]), [['A', 1], ['B', 1]]);
  assert.deepStrictEqual(watch.pinVariants({ season: 2, episode: 9 }, null), []);
  assert.strictEqual(qualityBadge(['360p ~ 1080p / WEBRip'], 0), 'FHD');
  assert.strictEqual(qualityBadge(['360p ~ 2160p', '720p'], 0), '4K');
  assert.strictEqual(qualityBadge(['WEB-DLRip 720p'], 0), 'HD');
  assert.strictEqual(qualityBadge(['480p'], 0), 'SD');
  assert.strictEqual(qualityBadge(['360p ~ 1080p'], 720), 'HD');
  assert.strictEqual(qualityBadge(['360p ~ 1080p'], 1080), 'FHD');
  assert.strictEqual(qualityBadge(['', undefined], 0), '');
  assert.strictEqual(qualityBadge(['4K'], 0), '4K');
  assert.strictEqual(qualityBadge(['1080p Ultra'], 720), 'HD');
  assert.strictEqual(qualityBadge(['1080p Ultra', '2160p'], 2160), '4K');
  assert.strictEqual(qualityBadge(['HDTVRip 720p'], 0), 'HD');
  assert.strictEqual(qualityBadge(['1080p60'], 0), 'FHD');
  // a settled similar title is kept per card and source, its key prefers the id
  similarTitles.save(card, 'rezka2', { id: 7, title: 'X', year: 2020, f: () => 1 });
  assert.deepStrictEqual(similarTitles.of(card, 'rezka2', 'find'), { id: 7, title: 'X', year: 2020 });
  assert.strictEqual(similarTitles.of(card, 'rezka2', 'src'), null);
  similarTitles.save(card, 'rezka2', { id: 8, is_similars: true });
  assert.deepStrictEqual(similarTitles.of(card, 'rezka2', 'src'), { id: 8, is_similars: true });
  // an episode card is not kept
  similarTitles.save(card, 'narutobased', { id: 9, episode: {} });
  assert.strictEqual(similarTitles.of(card, 'narutobased', 'find'), null);
  similarTitles.clear(card, 'rezka2');
  assert.strictEqual(similarTitles.of(card, 'rezka2', 'find'), null);
  assert.strictEqual(similarTitles.of(card, 'rezka2', 'src'), null);
  // Lampa's split season and episode as TMDB's single season, and back (splits 24/13/13/13)
  assert.deepStrictEqual(watch.tmdbOf(card, 2, 11), { season: 1, number: 35 });
  assert.deepStrictEqual(watch.tmdbOf(card, 1, 5), { season: 1, number: 5 });
  assert.deepStrictEqual(watch.lampaOf(card, 1, 35), { season: 2, episode: 11 });
  assert.deepStrictEqual(watch.lampaOf(card, 1, 24), { season: 1, episode: 24 });
  assert.deepStrictEqual(watch.lampaOf(card, 1, 25), { season: 2, episode: 1 });
  // a running last season keeps the overflow
  assert.deepStrictEqual(watch.lampaOf(card, 1, 64), { season: 4, episode: 14 });
  const real = { id: 7, original_name: 'R', original_title: 'R', number_of_seasons: 2, seasons: [{ season_number: 1, episode_count: 10 }, { season_number: 2, episode_count: 8 }] };
  assert.deepStrictEqual(watch.tmdbOf(real, 2, 3), { season: 2, number: 3 });
  assert.deepStrictEqual(watch.lampaOf(real, 2, 3), { season: 2, episode: 3 });
  // a source with as many seasons as YummyAnime's parts proves a part placed between Lampa's season ends
  assert.deepStrictEqual(watch.agree({ y: [24, 13, 13] }, { 1: 24, 2: 13, 3: 13 }, { season: 2, seasons: 3, min: 1, max: 13, episode: 1 }), { season: 2, episode: 1 });
  // one part more or less proves nothing
  assert.strictEqual(watch.agree({ y: [24, 13, 13] }, { 1: 24, 2: 13, 3: 13 }, { season: 2, seasons: 4, min: 1, max: 13, episode: 1 }), null);
  // a running last season legitimately differs (aired vs planned): the lists agree
  assert.deepStrictEqual(watch.agree({ y: [24, 13, 13, 8], g: [24, 13, 13, 13] }, { 1: 24, 2: 13, 3: 13, 4: 13 }, { season: 2, seasons: 4, min: 1, max: 13, episode: 1 }), { season: 2, episode: 1 });
  // a middle season differs: nothing is proven
  assert.strictEqual(watch.agree({ y: [24, 13, 13, 8], g: [24, 12, 14, 13] }, { 1: 24, 2: 13, 3: 13, 4: 13 }, { season: 2, seasons: 4, min: 1, max: 13, episode: 1 }), null);
  // Kodik's merged franchise: TV-2 after TV-1 (the ONA between them is no TV part) lands on Lampa's season 2
  assert.deepStrictEqual(watch.stacked({ index: 1, bounds: [0, 24, 37, 50], first: 1 }, 1, { 1: 24, 2: 13, 3: 13, 4: 13 }), { season: 2, episode: 1 });
  // a part that is not TV is never linked; YummyAnime's parts not known yet: pending
  assert.strictEqual(watch.stacked({ index: -1, bounds: [0], first: 0 }, 1, { 1: 24, 2: 13 }), false);
  assert.strictEqual(watch.stacked({ index: -2, bounds: [0], first: 0 }, 1, { 1: 24, 2: 13 }), null);
  assert.strictEqual(similarTitles.key({ title: 'Y', year: 2021 }), 'Y/2021');
  assert.strictEqual(similarTitles.key(null), '');
  Lampa.Lang = ownLang;
}

// a forced prefetch on a fresh start (the card page opened first): the cache is loaded before the callback writes
{
  for (const k in store) delete store[k];
  watch.splits = null;
  const ownApi = Lampa.Api, ownSplit = Lampa.Utils.splitEpisodesIntoSeasons;
  Lampa.Api = { seasons: (c, list, cb) => cb({ 1: { episodes_original: new Array(37).fill({}) } }) };
  Lampa.Utils.splitEpisodesIntoSeasons = (eps) => ({ 1: eps.slice(0, 24), 2: eps.slice(24) });
  const card = { id: 98, original_name: 'F', original_title: 'F', number_of_seasons: 1, seasons: [{ season_number: 1, episode_count: 37 }] };
  watch.prefetch(card, true);
  assert.deepStrictEqual(watch.splitOf(card), { 1: 24, 2: 13 });
  Lampa.Api = ownApi; Lampa.Utils.splitEpisodesIntoSeasons = ownSplit;
}

// a corrupted cache in localStorage is started over, not written into
{
  for (const k in store) delete store[k];
  store['online_mod_watch_split'] = 'garbage';
  store['online_mod_watch_alt'] = 'garbage';
  watch.splits = null; watch.alts = null;
  assert.strictEqual(watch.splitOf({ id: 1, original_title: 'Z', number_of_seasons: 1, seasons: [{ season_number: 1, episode_count: 5 }] }), null);
  assert.deepStrictEqual(watch.splits, {});
  assert.strictEqual(watch.altOf({ id: 1 }), null);
  assert.deepStrictEqual(watch.alts, {});
}

// TMDB's Absolute episode group places a one-season, absolutely numbered source (One Piece)
{
  const runs = [[1,1,1,4],[5,1,6,1],[6,1,5,1],[7,1,7,8],[15,1,19,1],[16,1,15,1],[17,1,17,1],[18,1,16,1],[19,1,18,1],[20,1,20,42],[62,2,62,16],[78,3,78,14],[92,4,92,39],[131,5,131,13],[144,6,144,52],[196,7,196,33],[229,8,229,35],[264,9,264,73],[337,10,337,45],[382,11,382,26],[408,12,408,14],[422,13,422,101],[523,14,523,58],[581,15,581,62],[643,16,643,50],[693,17,693,56],[749,18,749,55],[804,19,804,74],[878,20,878,14],[892,21,892,197],[1089,22,1089,43],[1132,22,1133,1],[1133,22,1132,1],[1134,22,1134,22],[1156,23,1156,25]];
  const sizes = [61, 16, 14, 39, 13, 52, 33, 35, 73, 45, 26, 14, 101, 58, 62, 50, 56, 55, 74, 14, 197, 67, 25];
  const counts = {};
  sizes.forEach((n, i) => { counts[i + 1] = n; });

  // absolute(): position -> TMDB season and episode_number
  assert.deepStrictEqual(watch.absolute(runs, 1112), { season: 22, episode: 1112 });
  assert.deepStrictEqual(watch.absolute(runs, 66), { season: 2, episode: 66 });
  assert.deepStrictEqual(watch.absolute(runs, 1180, counts), { season: 23, episode: 1180 });
  assert.deepStrictEqual(watch.absolute(runs, 1181, counts), { season: 23, episode: 1181 });
  // a group that ends before TMDB's last season is stale: beyond it is unknown
  assert.strictEqual(watch.absolute(runs.filter((r) => r[1] <= 20), 1181, counts), null);
  assert.deepStrictEqual(watch.absolute(runs.filter((r) => r[1] <= 20), 877, counts), { season: 19, episode: 877 });
  assert.deepStrictEqual(watch.absolute(runs, 5), { season: 1, episode: 6 });
  assert.strictEqual(watch.absolute(runs, 0), false);
  assert.deepStrictEqual(watch.absolute([[1, 1, 1, 26], [27, 2, 1, 24]], 30), { season: 2, episode: 4 });

  const alt = { a: runs, ys: ['21', '60108'], y: [1180, 21], g: 0 };
  const one = (extra) => Object.assign({ src: '', balancer: 'alloha', season: 1, episode: 1112, min: 1, max: 1155, seasons: 1, split: false }, extra);
  assert.deepStrictEqual(watch.place({}, counts, true, one(), alt), { season: 22, episode: 1112 });
  assert.deepStrictEqual(watch.place({}, counts, true, one({ episode: 66 }), alt), { season: 2, episode: 66 });
  // Kodik's entry of the main TV part, not another one
  assert.deepStrictEqual(watch.place({}, counts, true, one({ src: 'shiki:21', balancer: 'kodik' }), alt), { season: 22, episode: 1112 });
  assert.strictEqual(watch.place({}, counts, true, one({ src: 'shiki:60108', balancer: 'kodik' }), alt), null);
  // a saved answer still wins
  assert.strictEqual(watch.place({ 'alloha:1': 0 }, counts, true, one(), alt), false);
  // not through absolute (max 1150 is no whole run of seasons, so the old rules give null): two seasons, a franchise part,
  // a Lampa split, a short list
  assert.strictEqual(watch.place({}, counts, true, one({ seasons: 2, max: 1150 }), alt), null);
  assert.strictEqual(watch.place({}, counts, true, one({ part: { index: -2 }, max: 1150 }), alt), null);
  assert.strictEqual(watch.place({}, counts, true, one({ split: true, max: 1150 }), alt), null);
  assert.deepStrictEqual(watch.place({}, counts, true, one({ max: 40, episode: 3 }), alt), { season: 1, episode: 3 });
  // a short count that is no whole run of seasons is not taken as absolute numbering
  assert.strictEqual(watch.place({}, { 1: 12, 2: 12 }, true, one({ episode: 13, max: 14 }), { a: [[1, 1, 1, 12], [13, 2, 1, 12]] }), null);
  // without the group: the old behaviour (a count that is not a whole season run is not proven)
  // (a count that is a whole run of seasons still gets canon()'s per-season number, as before)
  assert.strictEqual(watch.place({}, counts, true, one({ max: 1150 }), { a: 0, ys: ['21'], y: [1180] }), null);
  assert.strictEqual(watch.place({}, counts, true, one({ max: 1150 })), null);
  assert.deepStrictEqual(watch.place({}, counts, true, one(), { a: 0 }), { season: 22, episode: 24 });

  // every other rule counts a season from 1: place() turns that into TMDB's number (S22 = 1089..1155)
  {
    const part = { index: 0, at: 0, first: 1, bounds: [0, 1180], all: [{ shiki: '21', n: 1180, first: 1 }] };
    const kodik = (extra) => Object.assign({ src: 'shiki:21', balancer: 'kodik', season: 3, seasons: 34, episode: 1112, min: 1, max: 1157, split: false, part }, extra);
    assert.deepStrictEqual(watch.place({}, counts, true, kodik(), alt), { season: 22, episode: 1112 });
    assert.deepStrictEqual(watch.place({}, counts, true, kodik({ episode: 66 }), alt), { season: 2, episode: 66 });
    assert.deepStrictEqual(watch.place({}, counts, true, kodik({ episode: 1180, max: 1180 }), alt), { season: 23, episode: 1180 });
    // without the runs the number stays relative, as before
    assert.deepStrictEqual(watch.place({}, counts, true, kodik()), { season: 22, episode: 24 });

    // Alloha voices that start late (min > 1) are placed by their absolute numbers
    assert.deepStrictEqual(watch.place({}, counts, true, one({ min: 1000, max: 1134 }), alt), { season: 22, episode: 1112 });
    assert.deepStrictEqual(watch.place({}, counts, true, one({ min: 151, max: 1162, episode: 1162 }), alt), { season: 23, episode: 1162 });
    // ... but a short late list is not taken as absolute numbering
    assert.deepStrictEqual(watch.place({}, counts, true, one({ min: 5, max: 12, episode: 6 }), alt), { season: 1, episode: 6 });

    // Filmix lists the series as season -1
    assert.deepStrictEqual(watch.place({}, counts, true, one({ balancer: 'filmix', season: -1, episode: 66, max: 1051 }), alt), { season: 2, episode: 66 });
    assert.strictEqual(watch.place({}, counts, true, one({ balancer: 'filmix', season: -1, episode: 3, max: 40 }), alt), null);
    assert.strictEqual(watch.place({}, counts, true, one({ balancer: 'filmix', season: -1, seasons: 2, max: 1051 }), alt), null);

    // Turbo's own 25 seasons are chunks of the absolute count
    const bounds = [1, 62, 77, 92, 130, 143, 195, 227, 263, 336, 381, 407, 421, 458, 516, 578, 628, 746, 782, 890, 915, 956, 1085, 1118, 1155, 1180];
    const span = [];
    for (let i = 1; i <= 25; i++) span.push([i === 1 ? 1 : bounds[i - 1] + 1 + (i === 8 ? 1 : 0), bounds[i]]);
    const turbo = (extra) => Object.assign({ src: '', balancer: 'turbo', season: 23, seasons: 25, episode: 1112, min: 1086, max: 1118, split: false, span }, extra);
    assert.strictEqual(span[22][0], 1086);
    assert.deepStrictEqual(watch.place({}, counts, true, turbo(), alt), { season: 22, episode: 1112 });
    assert.deepStrictEqual(watch.place({}, counts, true, turbo({ season: 2, episode: 66, min: 63, max: 77 }), alt), { season: 2, episode: 66 });
    assert.strictEqual(watch.chain(span, 25), true);
    // broken, incomplete or foreign chains are not guessed
    const cut = (f) => { const c = span.map((r) => (r ? r.slice() : r)); f(c); return c; };
    assert.strictEqual(watch.place({}, counts, true, turbo({ span: cut((c) => { c[10][0] = 500; }) }), alt), null);
    assert.strictEqual(watch.place({}, counts, true, turbo({ span: cut((c) => { c[3] = null; }) }), alt), null);
    assert.strictEqual(watch.place({}, counts, true, turbo({ span: cut((c) => { c.pop(); }) }), alt), null);
    assert.strictEqual(watch.place({}, counts, true, turbo({ span: cut((c) => { c[0][0] = 2; }) }), alt), null);
    assert.strictEqual(watch.place({}, counts, true, turbo({ span: undefined }), alt), null);
    assert.strictEqual(watch.place({}, counts, true, turbo(), { ys: [], a: 0 }), null);
    // restarting seasons (each from 1) are no chain
    assert.strictEqual(watch.chain([[1, 12], [1, 12]], 2), false);
    assert.strictEqual(watch.chain([[1, 12], [13, 24]], 2), true);

    // answers are stored per season from 1 (canon): they stay valid and are turned into TMDB's number on the way out
    assert.deepStrictEqual(watch.place({ 'alloha:1': [1, 1, 1] }, counts, true, one({ max: 1155 }), alt), { season: 22, episode: 1112 });
    assert.deepStrictEqual(watch.place({ 'alloha:1': [1, 22, 1] }, counts, true, one({ episode: 5 }), alt), { season: 22, episode: 1093 });
    assert.deepStrictEqual(watch.place({ 'std:1': [1, 22, 1] }, counts, true, one({ episode: 5, balancer: 'x' }), alt), { season: 22, episode: 1093 });
    assert.deepStrictEqual(watch.place({ 'alloha:1': [1, 22, 1] }, counts, true, one({ episode: 5 }), { ys: [] }), { season: 22, episode: 5 });
    // a per-season show is unchanged
    const per = { a: [[1, 1, 1, 12], [13, 2, 1, 12]] };
    assert.deepStrictEqual(watch.place({ std: 1 }, { 1: 12, 2: 12 }, true, { src: '', balancer: 'x', season: 2, seasons: 2, episode: 3, min: 1, max: 12 }, per), { season: 2, episode: 3 });
    assert.deepStrictEqual(watch.place({ 'x:1': [1, 1, 1] }, { 1: 12, 2: 12 }, false, { src: '', balancer: 'x', season: 1, seasons: 1, episode: 14, min: 1, max: 24 }, per), { season: 2, episode: 2 });
    // a number that is already TMDB's is left alone (the absolute and the same-season results)
    assert.deepStrictEqual(watch.tmdb(alt, { season: 22, episode: 1112 }, counts), { season: 22, episode: 1112 });
    assert.deepStrictEqual(watch.tmdb(alt, { season: 22, episode: 24 }, counts), { season: 22, episode: 1112 });
    assert.strictEqual(watch.tmdb(alt, false, counts), false);
    assert.strictEqual(watch.tmdb(alt, null, counts), null);
    // past the end of a season that is not the last one nothing says where the number belongs; the last season runs on
    assert.deepStrictEqual(watch.tmdb(alt, { season: 22, episode: 100 }, counts), { season: 22, episode: 100 });
    assert.deepStrictEqual(watch.tmdb(alt, { season: 23, episode: 30 }, counts), { season: 23, episode: 1185 });
    // a season counts as run-on only when its first number is above its own count: a per-season show whose season
    // lacks its first episode (runs [2..12]) keeps S2E1
    const lacking = { a: [[1, 1, 1, 12], [13, 2, 2, 11]] };
    assert.deepStrictEqual(watch.place({ 'x:2': [1, 2, 1] }, { 1: 12, 2: 12 }, true, { src: '', balancer: 'x', season: 2, seasons: 2, episode: 1, min: 1, max: 12 }, lacking), { season: 2, episode: 1 });
    assert.deepStrictEqual(watch.place({ 'x:2': [1, 2, 1] }, counts, true, { src: '', balancer: 'x', season: 2, seasons: 2, episode: 1, min: 1, max: 12 }, { a: runs }), { season: 2, episode: 62 });
    assert.strictEqual(watch.chain([[1, 1], [1, 12]], 2), false);

    // HDrezka: its own 22 seasons are chunks of the absolute count; the span is the union of the voices' lists
    {
      const R = [[1, 61], [62, 77], [78, 91], [92, 130], [131, 144], [145, 195], [196, 228], [229, 263], [264, 336], [337, 381], [382, 407], [408, 421], [422, 456], [457, 516], [517, 578], [579, 628], [629, 746], [747, 782], [783, 889], [890, 1088], [1089, 1155], [1156, 1180]];
      const eps = (from, to, sid) => { const l = []; for (let n = from; n <= to; n++) l.push({ season_id: String(sid), episode_id: String(n) }); return l; };
      // voice A has everything but starts S20 at 892, B starts it at 890, C is a short dub of S21 only
      const full = [];
      R.forEach((r, i) => full.push(...eps(i === 19 ? 892 : r[0], r[1], i + 1)));
      const ids = R.map((r, i) => String(i + 1));
      const lists = [full, eps(890, 1088, 20), eps(1089, 1101, 21), undefined, 'x'];
      const span = watch.spanOf(ids, lists);
      assert.deepStrictEqual(span, R);
      assert.strictEqual(watch.chain(span, 22), true);
      // the numbers are read as numbers, season ids as keys
      assert.deepStrictEqual(watch.spanOf([2], [[{ season_id: 2, episode_id: '9' }, { season_id: '2', episode_id: 10 }, { season_id: '2', episode_id: 'x' }]]), [[9, 10]]);
      assert.deepStrictEqual(watch.spanOf(['1', '2'], [eps(1, 3, 1)]), [[1, 3], null]);
      assert.deepStrictEqual(watch.spanOf(null, null), []);

      const rz = (extra) => Object.assign({ src: '', balancer: 'rezka2', season: 21, seasons: 22, episode: 1112, min: 1089, max: 1155, split: false, span }, extra);
      assert.deepStrictEqual(watch.place({}, counts, true, rz(), alt), { season: 22, episode: 1112 });
      assert.deepStrictEqual(watch.place({}, counts, true, rz({ min: 1089, max: 1140 }), alt), { season: 22, episode: 1112 });
      assert.deepStrictEqual(watch.place({}, counts, true, rz({ season: 2, episode: 66, min: 62, max: 77 }), alt), { season: 2, episode: 66 });
      assert.deepStrictEqual(watch.place({}, counts, true, rz({ season: 5, episode: 144, min: 131, max: 144 }), alt), { season: 6, episode: 144 });
      // a season nobody lists, or a gap: nothing is guessed
      const hole = watch.spanOf(ids, [full.filter((e) => e.season_id !== '14')]);
      assert.strictEqual(hole[13], null);
      assert.strictEqual(watch.place({}, counts, true, rz({ span: hole }), alt), null);
      const gap = watch.spanOf(ids, [full.filter((e) => e.season_id !== '14' || +e.episode_id >= 500)]);
      assert.deepStrictEqual(gap[13], [500, 516]);
      assert.strictEqual(watch.place({}, counts, true, rz({ span: gap }), alt), null);
      // seasons that restart from 1 are no chain
      const restart = watch.spanOf(ids, [R.flatMap((r, i) => eps(1, r[1] - r[0] + 1, i + 1))]);
      assert.strictEqual(watch.chain(restart, 22), false);
      assert.strictEqual(watch.place({}, counts, true, rz({ span: restart, min: 1, max: 67, season: 21, episode: 12 }), alt), null);
      // without the group, or with another count of seasons, the old rules stand
      assert.strictEqual(watch.place({}, counts, true, rz({ seasons: 23 }), alt), null);
      assert.strictEqual(watch.place({}, counts, true, rz(), { a: 0, ys: [] }), null);
    }

    // HDrezka's run-on row (S21 E1112 = TMDB S22E1112): its own key is no other episode's, the legacy mark moves once
    {
      for (const k in viewed) delete viewed[k];
      const R2 = [[1, 61], [62, 77], [78, 91], [92, 130], [131, 144], [145, 195], [196, 228], [229, 263], [264, 336], [337, 381], [382, 407], [408, 421], [422, 456], [457, 516], [517, 578], [579, 628], [629, 746], [747, 782], [783, 889], [890, 1088], [1089, 1155], [1156, 1180]];
      const cardV = { id: 37854, original_title: 'OP', original_name: 'OP', anime: true, number_of_seasons: 23, seasons: sizes.map((n, i) => ({ season_number: i + 1, episode_count: n })) };
      const keepV = [watch.alts, watch.cached];
      watch.alts = { tmdb_37854: { t: 1, a: runs, ys: ['21'] } };
      const rowOf = (withSpan) => ({ season: '21', episode: '1112', watch_info: withSpan ? { span: () => R2 } : null });
      const legacy21 = Lampa.Utils.hash('21:1112OP');
      viewed[legacy21] = { percent: 42, time: 595, duration: 1423, updated: 111 };
      updateCalls = 0;
      const first = rowOf(true);
      const v1 = watch.view(cardV, 'rezka2', first, legacy21, [first], 22);
      assert.deepStrictEqual(first.watch_place, { season: 22, episode: 1112 });
      assert.strictEqual(v1.percent, 42);
      assert.strictEqual(viewed['h:22:1112OP'].percent, 42);
      const copies = updateCalls;
      const again = rowOf(true);
      watch.view(cardV, 'rezka2', again, legacy21, [again], 22);
      assert.strictEqual(updateCalls, copies);
      // without the span the row is not placed at all: nothing moves
      delete viewed['h:22:1112OP'];
      const calls = updateCalls;
      const plain = rowOf(false);
      watch.view(cardV, 'rezka2', plain, legacy21, [plain], 22);
      assert.strictEqual(plain.watch_place, null);
      assert.strictEqual(viewed['h:22:1112OP'], undefined);
      assert.strictEqual(updateCalls, calls);
      for (const k in viewed) delete viewed[k];
      watch.alts = keepV[0];
      watch.cached = null;
    }

    // a chain whose own numbers can be a real episode (a per-season show's S2 E15 placed at S2 E3) keeps the guard
    {
      for (const k in viewed) delete viewed[k];
      const cardP = { id: 9001, original_title: 'PS', original_name: 'PS', anime: true, number_of_seasons: 2, seasons: [{ season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 24 }] };
      const keepP = [watch.alts, watch.cached];
      watch.alts = { tmdb_9001: { t: 1, a: [[1, 1, 1, 12], [13, 2, 1, 24]], ys: [] } };
      const row = { season: '2', episode: '15', watch_info: { span: () => [[1, 12], [13, 36]] } };
      const legacyP = Lampa.Utils.hash('215PS');
      viewed[legacyP] = { percent: 40, time: 300, duration: 1400, updated: 9 };
      watch.view(cardP, 'rezka2', row, legacyP, [row], 2);
      assert.deepStrictEqual(row.watch_place, { season: 2, episode: 3 });
      assert.strictEqual(viewed['h:23PS'], undefined);
      assert.strictEqual(viewed[legacyP].percent, 40);
      for (const k in viewed) delete viewed[k];
      watch.alts = keepP[0];
      watch.cached = null;
    }

    // an old «Продолжить» record (counted from 1) is read as TMDB's number
    {
      const cardR = { id: 37854, original_title: 'OP', anime: true, seasons: sizes.map((n, i) => ({ season_number: i + 1, episode_count: n })) };
      const keep = watch.alts;
      watch.alts = { tmdb_37854: { t: 1, a: runs, ys: ['21'] } };
      const old = { b: 'kodik', v: '', s: 21, t: 500, p: { season: 22, episode: 24 } };
      const fresh = watch.recOf(cardR, old);
      assert.deepStrictEqual(fresh.p, { season: 22, episode: 1112 });
      assert.deepStrictEqual(old.p, { season: 22, episode: 24 });
      assert.strictEqual(fresh.b, 'kodik');
      assert.deepStrictEqual(watch.resumeTarget(fresh, counts, 95, runs), { pin: { season: 22, episode: 1113 }, s: 21 });
      assert.deepStrictEqual(watch.resumeTarget(fresh, counts, 40, runs), { pin: { season: 22, episode: 1112 }, s: 21 });
      assert.deepStrictEqual(watch.recOf(cardR, { p: { season: 22, episode: 1112 } }).p, { season: 22, episode: 1112 });
      store.online_mod_resume = { tmdb_37854: old };
      for (const k in viewed) delete viewed[k];
      viewed['h:22:1112OP'] = { percent: 95 };
      assert.strictEqual(watch.startSeason(cardR), 22);
      viewed['h:22:1112OP'] = { percent: 0 };
      store.online_mod_resume = { tmdb_37854: Object.assign({}, old, { p: { season: 22, episode: 67 } }) };
      assert.strictEqual(watch.startSeason(cardR), 22);
      store.online_mod_resume = undefined;
      for (const k in viewed) delete viewed[k];
      watch.alts = keep;
    }

    // hashOf takes the source's season spans from watch_info and keys the episode by TMDB's number
    for (const k in viewed) delete viewed[k];
    const card = { id: 37854, original_title: 'OP', original_name: 'OP', anime: true, number_of_seasons: 23, seasons: sizes.map((n, i) => ({ season_number: i + 1, episode_count: n })) };
    const saved = [watch.alts, watch.cached];
    watch.alts = { tmdb_37854: { t: 1, a: runs, ys: ['21'] } };
    const element = { season: '23', episode: '1112', watch_info: { span: () => span } };
    assert.strictEqual(watch.hashOf(card, 'turbo', element, [element], 25), 'h:22:1112OP');
    assert.deepStrictEqual(element.watch_place, { season: 22, episode: 1112 });
    // lastSeen finds a position Lampa keeps by the title key only, under TMDB's number
    viewed['h:22:1112OP'] = { percent: 50, updated: 7 };
    store.online_mod_resume = undefined;
    const seen = watch.lastSeen(card);
    assert.strictEqual(seen.season + ':' + seen.episode, '22:1112');
    for (const k in viewed) delete viewed[k];
    watch.alts = saved[0];
    watch.cached = null;
  }

  // «Продолжить» on absolutely numbered seasons (S22 = 1089..1155): the next number, not S23E1
  {
    const rec = (s, e) => ({ p: { season: s, episode: e }, s: s - 1 });
    assert.deepStrictEqual(watch.resumeTarget(rec(22, 1112), counts, 95, runs), { pin: { season: 22, episode: 1113 }, s: 21 });
    assert.deepStrictEqual(watch.resumeTarget(rec(1, 61), counts, 95, runs), { pin: { season: 2, episode: 62 }, s: 0 });
    assert.deepStrictEqual(watch.resumeTarget(rec(22, 1155), counts, 95, runs), { pin: { season: 23, episode: 1156 }, s: 21 });
    assert.deepStrictEqual(watch.resumeTarget(rec(22, 1112), counts, 40, runs), { pin: { season: 22, episode: 1112 }, s: 21 });
    assert.deepStrictEqual(watch.resumeTarget(rec(22, 1112), counts, 95), { pin: { season: 22, episode: 1113 }, s: 21 });
    // the last season runs on past what TMDB knows
    assert.deepStrictEqual(watch.resumeTarget(rec(23, 1180), counts, 95, runs), { pin: { season: 23, episode: 1181 }, s: 22 });
    // a per-season show is unchanged, with or without runs
    assert.deepStrictEqual(watch.resumeTarget(rec(2, 12, 1), { 1: 12, 2: 12, 3: 10 }, 95, [[1, 1, 1, 12], [13, 2, 1, 12], [25, 3, 1, 10]]), { pin: { season: 3, episode: 1 }, s: 2 });

    // startSeason opens on the same season for a finished S22E1112 and on the next for a finished S22E1155
    for (const k in viewed) delete viewed[k];
    const card = { id: 37854, original_title: 'OP', seasons: sizes.map((n, i) => ({ season_number: i + 1, episode_count: n })) };
    const saved = watch.alts;
    watch.alts = { tmdb_37854: { t: 1, a: runs } };
    store.online_mod_resume = { tmdb_37854: { b: 'kodik', v: '', s: 0, p: { season: 22, episode: 1112 }, t: 500 } };
    viewed['h:22:1112OP'] = { percent: 95 };
    assert.strictEqual(watch.startSeason(card), 22);
    store.online_mod_resume = { tmdb_37854: { b: 'kodik', v: '', s: 0, p: { season: 22, episode: 1155 }, t: 500 } };
    viewed['h:22:1155OP'] = { percent: 95 };
    assert.strictEqual(watch.startSeason(card), 23);
    watch.alts = { tmdb_37854: { t: 1, a: 0 } };
    assert.strictEqual(watch.startSeason(card), 22);
    watch.alts = saved;
    for (const k in viewed) delete viewed[k];
    store.online_mod_resume = undefined;
  }

  // runs(): the smallest type 2 group, season 0 left out, positions not raw orders (a repeated order keeps TMDB's sequence)
  const net = {
    'tv/7/episode_groups': { results: [{ id: 'x6', type: 6 }, { id: 'big', type: 2, episode_count: 9 }, { id: 'abs', type: 2, episode_count: 5 }] },
    'tv/episode_group/abs': { groups: [
      { episodes: [{ order: 0, season_number: 0, episode_number: 1 }] },
      { episodes: [
        { order: 2, season_number: 2, episode_number: 1 },
        { order: 0, season_number: 1, episode_number: 1 },
        { order: 1, season_number: 1, episode_number: 2 },
        { order: 1, season_number: 1, episode_number: 3 },
        { order: 5, season_number: 2, episode_number: 2 }
      ] }
    ] }
  };
  const asked = [];
  Lampa.TMDB = { api: (p) => p, key: () => 'k' };
  Lampa.Reguest = function () {
    this.timeout = () => {};
    this.silent = (url, ok, fail) => { const k = url.replace(/\?api_key=k$/, ''); asked.push(k); if (net[k]) ok(net[k]); else fail(); };
  };
  const two = [{ season_number: 1, episode_count: 3 }, { season_number: 2, episode_count: 2 }];
  const card7 = { id: 7, source: 'tmdb', seasons: two, original_name: 'X', original_title: 'X' };
  let got;
  const list = net['tv/7/episode_groups'].results;
  watch.runs(card7, list, (r) => { got = r; });
  assert.deepStrictEqual(got, [[1, 1, 1, 3], [4, 2, 1, 2]]);
  // one TMDB season, no type 2 group, a failed request: 0
  watch.runs({ id: 7, source: 'tmdb', seasons: [two[0]] }, list, (r) => { got = r; });
  assert.strictEqual(got, 0);
  watch.runs(card7, [{ id: 'x6', type: 6 }], (r) => { got = r; });
  assert.strictEqual(got, 0);
  watch.runs(card7, [{ id: 'gone', type: 2, episode_count: 1 }], (r) => { got = r; });
  assert.strictEqual(got, 0);

  // alt() asks the group list once for the Seasons group and the Absolute runs
  watch.alts = {};
  asked.length = 0;
  watch.alt(card7);
  assert.strictEqual(asked.filter((k) => k === 'tv/7/episode_groups').length, 1);
  assert.deepStrictEqual(watch.altOf(card7).a, [[1, 1, 1, 3], [4, 2, 1, 2]]);
  assert.strictEqual(watch.altOf(card7).g, 0);
  watch.alts = null;
}

// plugin URL parameters (ultra?lampac=…&alloha=…), also when Lampa appends its own query after them
{
  const src = 'https://edembey.github.io/lampa-torbox/ultra?lampac=192.168.1.50:9118&alloha=x.trycloudflare.com?email=a&logged=true';
  assert.strictEqual(urlParam(src, 'lampac'), '192.168.1.50:9118');
  assert.strictEqual(urlParam(src, 'alloha'), 'x.trycloudflare.com');
  assert.strictEqual(urlParam('https://h/ultra?email=a&lampac=http%3A%2F%2F10.0.0.2%3A9118', 'lampac'), 'http://10.0.0.2:9118');
  assert.strictEqual(urlParam('https://h/ultra?email=a', 'lampac'), '');
  assert.strictEqual(urlParam('', 'lampac'), '');
}

// the menu offers the reset only for a title that has answers
{
  for (const k in store) delete store[k];
  store['online_mod_watch_map'] = { tmdb_92: { t: 1, c: [12] }, tmdb_93: { std: 1, t: 1 } };
  assert.strictEqual(watch.answered({ id: 92 }), false);
  assert.strictEqual(watch.answered({ id: 93 }), true);
  assert.strictEqual(watch.answered({ id: 94 }), false);
}

console.log('watch-map OK');
// the «Season» select: seasons from the first, then «OVA» (LampaX Episodes.seasonsSheet)
{
  const ownLang = Lampa.Lang;
  Lampa.Lang = { translate: (k) => k };
  const show = { seasons: [{ season_number: 0, episode_count: 3 }, { season_number: 1, episode_count: 12 }, { season_number: 2, episode_count: 12 }], yani_ovas: [{ url: 'a', title: 'A' }, { url: 'b', title: 'B' }] };
  const all = seasonChoices(show, 2, 2);
  assert.deepStrictEqual(all.map((c) => c.title + (c.subtitle ? '/' + c.subtitle : '')), ['torrent_serial_season 1', 'torrent_serial_season 2', 'online_mod_ova/2']);
  assert.deepStrictEqual(all.map((c) => !!c.selected), [false, true, false]);
  // no OVA: seasons only
  assert.deepStrictEqual(seasonChoices({ seasons: [{ season_number: 1, episode_count: 5 }] }, 1, 1).map((c) => c.season), [1]);
  Lampa.Lang = ownLang;
}

// a Kodik season saved as an index (season 0 first then) keeps its season now that season 0 is last
{
  const now = [{ id: '1' }, { id: '0' }]; // One Piece: the show, then the specials
  assert.strictEqual(legacySeason(now, 1), '1'); // saved "Season 1" was index 1
  assert.strictEqual(legacySeason(now, 0), '0');
  assert.strictEqual(legacySeason(now, 5), undefined);
  assert.strictEqual(legacySeason([{ id: '1' }, { id: '2' }, { id: '0' }], 2), '2');
}
