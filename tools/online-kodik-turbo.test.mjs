// online_mod.js: a first Kodik visit opens season 1 (not season 0, the specials); Turbo's own search falls through
// from kinopoisk to imdb when the helper names no player.
import assert from 'node:assert/strict';
import { read, slice } from './_slice.mjs';

const src = read('online_mod.js');

function sliceBetween(from, to) {
  const a = src.indexOf(from), b = src.indexOf(to);
  assert(a > 0 && b > a, from + ' not found');
  return src.slice(a, b);
}

// Kodik: extendChoice({}) then search of a title with seasons 0, 1, 2
{
  const code = slice(src, 'watch-misc') + '\n' + sliceBetween('    function kodik(component, _object, config) {', '\n    kodik.initSettings');
  const filters = [];
  const requests = [];
  const respond = (url) => {
    if (url.includes('with_episodes=true')) return { results: [{
      title: 'Show', imdb_id: 'tt1', translation: { id: 1, title: 'Voice' },
      seasons: { '0': { episodes: { '1': 'l0' } }, '1': { episodes: { '1': 'l1' } }, '2': { episodes: { '1': 'l2' } } }
    }] };
    if (url.includes('kinopoisk_id=42')) return { results: [{ id: 'k1', title: 'Show', year: 2020, kinopoisk_id: 42, imdb_id: 'tt1' }] };
    return { results: [] };
  };
  const Lampa = {
    Reguest: function () {
      this.clear = () => {}; this.timeout = () => {}; this.errorDecode = () => 'err';
      this.native = (url, ok) => { requests.push(url); ok(respond(url)); };
    },
    Storage: { field: () => false, cache: () => [], get: () => '', set: () => {} },
    Utils: { addUrlComponent: (u, p) => u + (u ? '&' : '?') + p, hash: () => 'h' },
    Arrays: { extend: (a, b) => { for (const k in b) if (b[k] !== undefined) a[k] = b[k]; return a; } },
    Lang: { translate: (k) => k },
    Template: { get: () => { const o = { append() { return o; }, find() { return o; }, on() { return o; } }; return o; } },
    Timeline: { render: () => null, details: false }
  };
  const component = {
    proxy: () => '', proxyLink: (u) => u, reset: () => {}, getLastEpisode: () => null, watchView: () => null,
    filter: (items, choice) => filters.push({ items: JSON.parse(JSON.stringify(items)), choice: Object.assign({}, choice) }),
    append: () => {}, contextmenu: () => {}, start: () => {}, loading: () => {},
    empty: () => {}, emptyForQuery: () => {},
    containsAnyTitle: (a, b) => a.some((x) => b.includes(x)),
    equalAnyTitle: (a, b) => a.some((x) => b.includes(x)),
    cleanTitle: (s) => s, formatEpisodeTitle: (s, e) => 'S' + s + 'E' + e
  };
  const object = { movie: { id: 1, title: 'Show', kinopoisk_id: 42, imdb_id: 'tt1' }, search: 'Show', search_date: 2020 };
  const factory = new Function('Lampa', 'Utils', 'watch', 'component', 'atob', 'setTimeout', 'clearTimeout', '$', 'window', 'document', 'console',
    'episodeRanges', 'skipOf', 'playWithoutPreroll', 'startsWith', code + '\nreturn kodik;');
  const kodik = factory(Lampa, { decodeSecret: () => 'tok' }, {}, component, (s) => Buffer.from(s, 'base64').toString(),
    setTimeout, clearTimeout, () => ({}), {}, {}, console, () => '', () => null, () => {}, (s, p) => String(s).startsWith(p));
  const open = (saved) => {
    filters.length = 0; requests.length = 0;
    const inst = {};
    kodik.call(inst, component, object, {});
    inst.extendChoice(saved);
    inst.search(object, 42);
    return filters[0];
  };

  // no saved season: the list is [Season 1, Season 2, Season 0], index 0 is Season 1
  let got = open({});
  assert.equal(got.choice.season, 0);
  assert.equal(got.choice.season_id, undefined);
  assert.equal(got.items.season[got.choice.season], 'torrent_serial_season 1');
  assert.equal(open({ season: undefined }).choice.season, 0);

  // old save by index (season 0 first then): index 1 was Season 1, index 0 was season 0
  got = open({ season: 1 });
  assert.equal(got.choice.season_id, '1');
  assert.equal(got.choice.season, 0);
  got = open({ season: 0 });
  assert.equal(got.choice.season_id, '0');
  assert.equal(got.choice.season, 2);

  // save with a season id opens that season directly
  got = open({ season: 0, season_id: '2' });
  assert.equal(got.choice.season_id, '2');
  assert.equal(got.choice.season, 1);
  assert.deepEqual(requests, [
    'https://kodik-api.com/search?token=tok&limit=100&kinopoisk_id=42',
    'https://kodik-api.com/search?token=tok&limit=100&with_episodes=true&kinopoisk_id=42'
  ]);
}

// Turbo: the helper /search answers no Turbo iframe for kinopoisk=, so imdb= is asked next
{
  const code = sliceBetween('    function turbo(component, _object, config) {', '\n    turbo.initSettings');
  const requests = [];
  const empties = [];
  let respond = () => ({ data: [] });
  const Lampa = {
    Reguest: function () {
      this.clear = () => {}; this.timeout = () => {}; this.errorDecode = () => 'err';
      this.native = (url, ok) => { requests.push(url); ok(respond(url)); };
    },
    Storage: { get: () => '', set: () => {} },
    Lang: { translate: (k) => k }
  };
  const component = { empty: (m) => empties.push(m), loading: () => {}, reset: () => {}, emptyForQuery: (m) => empties.push('q:' + m) };
  const object = { movie: { title: 'Show', imdb_id: 'tt9' }, search: 'Show' };
  const factory = new Function('Lampa', 'component', 'Utils', 'withReferrer', 'helperToken', 'helperTurbo', 'KINOBOX',
    'kinoboxGet', 'rememberKinobox', '$', 'window', 'console', code + '\nreturn turbo;');
  const turbo = factory(Lampa, component, { helperServer: () => 'https://helper' }, (f) => f(), () => '', () => '', {},
    (net, api, ok, fail) => fail(), () => {}, () => ({}), {}, console);
  const search = (kp) => {
    requests.length = 0; empties.length = 0;
    const inst = {};
    turbo.call(inst, component, object, {});
    inst.search(object, kp);
  };

  search(7);
  assert.deepEqual(requests, ['https://helper/search?kinopoisk=7', 'https://helper/search?imdb=tt9']);
  assert.deepEqual(empties, ['online_mod_turbo_no_embed']);

  // a Turbo iframe from the kinopoisk search is used without asking imdb
  respond = (url) => {
    if (url.includes('kinopoisk=7')) return { data: [{ type: 'Turbo', iframeUrl: 'https://a.obrut.show/embed/ID/content/x' }] };
    if (url.includes('/turbo/playlist')) return { file: [] };
    return { data: [] };
  };
  search(7);
  assert.deepEqual(requests, [
    'https://helper/search?kinopoisk=7',
    'https://helper/turbo/playlist?url=https%3A%2F%2Fa.obrut.show%2Fembed%2FID%2Fcontent%2Fx'
  ]);
  assert.deepEqual(empties, ['q:Show']);
}

console.log('online-kodik-turbo OK');
