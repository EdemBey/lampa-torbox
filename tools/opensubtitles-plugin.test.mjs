import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const plugin = fs.readFileSync(new URL('../plugin/opensubtitles.js', import.meta.url), 'utf8');
assert.match(plugin, /opensubtitles\/search/);
assert.match(plugin, /opensubtitles\/download\.vtt/);
assert.match(plugin, /Lampa\.Player\.subtitles/);
assert.match(plugin, /video_list|subtitles/);
assert.match(plugin, /opensubs_pick_/);
console.log('opensubtitles plugin contract: ok');

test('Lampa subtitle echo keeps the selected track and loader alive', () => {
  const events = {};
  const listener = { follow(name, callback) { events[name] = callback; } };
  const settings = { opensubtitles_server: 'http://localhost:8790', opensubtitles_languages: 'en' };
  const timers = [];
  let tracks, loading, installs = 0;
  const Lampa = {
    Storage: { get: (key, fallback) => settings[key] ?? fallback, set(key, value) { settings[key] = value; } },
    PlayerVideo: { listener },
    Controller: { toggle() {}, enabled: () => ({ name: 'player' }) },
    Noty: { show() {} },
    Select: { show: menu => menu.items[0].onSelect() }, // «Искать» at once
    Player: { listener, subtitles(list) {
      installs++;
      loading = null;
      tracks = JSON.parse(JSON.stringify(list));
      for (const track of tracks) {
        if (!track.ready) Object.defineProperty(track, 'mode', { set(mode) {
          if (mode === 'showing') loading = track.url;
        } });
        track.ready = true;
      }
      events.subs({ subs: tracks });
    } }
  };
  class XMLHttpRequest {
    open(method, url) { this.url = url; }
    setRequestHeader() {}
    send() {
      this.status = 200;
      this.responseText = JSON.stringify(this.url.includes('/search?')
        ? { items: [{ fileId: 123, language: 'en' }] } : { enabled: false });
      this.onload();
    }
  }
  const window = { Lampa, appready: true };
  vm.runInNewContext(plugin, { window, Lampa, XMLHttpRequest,
    setTimeout(callback) { timers.push(callback); } });
  events.start({ imdb_id: 'tt0137523' });
  assert.equal(installs, 0);
  window.OpenSubtitles.find();
  const selected = tracks.find(track => track.opensubtitles);
  selected.mode = 'showing';
  selected.selected = true;
  events.loadeddata();
  for (const callback of timers.splice(0)) callback();
  events.timeupdate();
  events.timeupdate();
  assert.equal(installs, 1);
  assert.equal(loading, 'http://localhost:8790/subtitles/download.vtt?id=123');
  assert.equal(settings['opensubs_pick_imdb:0137523:0:0:en'], '123');
  events.subs({ subs: [{ label: 'Original', url: 'original.vtt', ready: true }] });
  for (const callback of timers.splice(0)) callback();
  assert.equal(installs, 2);
  tracks[0].mode = 'showing';
  assert.equal(loading, 'original.vtt');
  assert.equal(timers.length, 0);
});

test('card counts all languages, episode uses only its own track totals', () => {
  const settings = { opensubtitles_server: 'http://localhost:8790', opensubtitles_languages: 'ja' };
  const Lampa = { Storage: { get: (key, fallback) => settings[key] ?? fallback } };
  const window = { Lampa };
  const requests = [];
  class XMLHttpRequest {
    open(method, url) { this.url = new URL(url); }
    setRequestHeader() {}
    send() {
      const params = this.url.searchParams;
      requests.push(this.url);
      const result = this.url.pathname.endsWith('/status') ? { enabled: false }
        : params.has('languages') ? { items: [{ fileId: 1, language: 'ja' }] }
        : params.has('episode_number') ? { total: 33, languages: {} }
        : { total: 1, languages: { en: 154, ja: 4, 'zh-tw': 6 } };
      this.status = 200;
      this.responseText = JSON.stringify(result);
      this.onload();
    }
  }
  vm.runInNewContext(plugin, { window, Lampa, XMLHttpRequest });
  let summary;
  const card = { id: 1396, name: 'Breaking Bad', original_name: 'Breaking Bad' };
  window.OpenSubtitles.summary({ card }, result => { summary = result; });
  assert.equal(summary.total, 164);
  assert.equal(summary.languages.length, 3);
  assert.equal(requests[0].searchParams.get('type'), 'tv');
  window.OpenSubtitles.summary({ card, season_number: 2, episode_number: 3 }, result => { summary = result; });
  assert.equal(summary.total, 33);
  assert.equal(summary.languages.length, 1);
  assert.equal(summary.languages[0].language, 'ja');
});

test('search source shows only popular cards with preferred subtitle languages', () => {
  const settings = { opensubtitles_server: 'http://localhost:8790', opensubtitles_languages: 'en', opensubtitles_home_enabled: true, language: 'ru' };
  const handlers = {};
  const added = [];
  const homeRows = [];
  const Lampa = {
    Storage: { get: (key, fallback) => settings[key] ?? fallback },
    TMDB: { key: () => 'tmdb-key', api: path => 'https://tmdb.test/' + path },
    ContentRows: { add: row => homeRows.push(row) },
    Search: {
      addSource: source => added.push(source),
      listener: { follow: (name, callback) => { handlers[name] = callback; } }
    },
    Player: { listener: { follow() {} } },
    PlayerVideo: { listener: { follow() {} } }
  };
  class XMLHttpRequest {
    open(method, url) { this.url = new URL(url); }
    setRequestHeader() {}
    send() {
      const result = this.url.hostname === 'tmdb.test'
        ? (assert.match(this.url.pathname, /movie\/popular$/), { results: [
            { id: 10, media_type: 'movie', title: 'Has English', popularity: 50 },
            { id: 11, media_type: 'tv', name: 'Russian only', popularity: 40 },
            { id: 12, media_type: 'person', name: 'Not a title', popularity: 90 }
          ] })
        : this.url.pathname.endsWith('/status') ? { enabled: false }
        : this.url.searchParams.get('tmdb_id') === '10'
          ? { total: 14, languages: { en: 14 } }
          : { total: 4, languages: { ru: 4 } };
      this.status = 200;
      this.responseText = JSON.stringify(result);
      this.onload();
    }
  }
  const timers = [];
  const window = { Lampa, appready: true };
  vm.runInNewContext(plugin, { window, Lampa, XMLHttpRequest, setTimeout: callback => timers.push(callback) });
  assert.equal(added.length, 1);
  assert.equal(homeRows.length, 1);
  assert.equal(homeRows[0].name, 'opensubtitles_popular');
  assert.equal(homeRows[0].screen, 'main');
  settings.opensubtitles_home_enabled = false;
  assert.deepEqual(Array.from(homeRows[0].call()), []);
  settings.opensubtitles_home_enabled = true;
  assert.equal(typeof homeRows[0].call(), 'function');
  let homeResult;
  homeRows[0].call() (data => { homeResult = data; });
  assert.equal(homeResult.title, '\u041f\u043e\u043f\u0443\u043b\u044f\u0440\u043d\u043e\u0435 \u0441 \u0441\u0443\u0431\u0442\u0438\u0442\u0440\u0430\u043c\u0438');
  assert.deepEqual(Array.from(homeResult.results, card => card.id), [10]);
  const source = added[0];
  assert.equal(source.title, 'Популярное с субтитрами · EN');
  let result;
  let create;
  handlers.sources({ sources: { listener: { follow: (name, callback) => { create = callback; } } } });
  create({ source, result: { search(query, immediately) {
    assert.equal(query, 'popular subtitles');
    assert.equal(immediately, true);
    source.search({ query }, data => { result = data; });
  } } });
  assert.equal(result.length, 1);
  assert.deepEqual(Array.from(result[0].results, card => card.id), [10]);
  assert.deepEqual(Array.from(result[0].results[0].__opensubsLanguages), ['en']);
  assert.match(result[0].title, /Популярное с субтитрами/);
  assert.equal(source.params.lazy, true);
  assert.equal(timers.length, 0);
});

// A Lampa with the parts asked for; replies wait in `replies` until run()
function world(settings, parts) {
  const replies = [];
  const requests = [];
  class XMLHttpRequest {
    open(method, url) { this.url = new URL(url); requests.push(this.url); }
    setRequestHeader() {}
    send() {
      replies.push(() => {
        this.status = 200;
        this.responseText = JSON.stringify(this.url.pathname.endsWith('/status') ? { enabled: false } : { items: [{ fileId: 7, language: 'ru' }], total: 1, languages: { ru: 1 } });
        this.onload();
      });
    }
  }
  const notes = [];
  const Lampa = { Storage: { get: (key, fallback) => settings[key] ?? fallback, set(key, value) { settings[key] = value; }, field: key => settings[key] },
    Controller: { toggle() {}, enabled: () => ({ name: 'player' }) }, Noty: { show: note => notes.push(note) },
    Select: { show: menu => menu.items[0].onSelect() }, ...parts };
  const window = { Lampa, appready: true };
  vm.runInNewContext(plugin, { window, Lampa, XMLHttpRequest, setTimeout() {}, clearTimeout() {} });
  return { window, notes, OpenSubtitles: window.OpenSubtitles, requests, run() { while (replies.length) replies.shift()(); } };
}

test('the subtitles being shown stay on when the found ones are added', () => {
  const events = {};
  const listener = { follow(name, callback) { events[name] = callback; } };
  let tracks, shown;
  // as Lampa's Subtitles.custom: the shown track stops, copies come, nothing is started
  const install = list => {
    shown = null;
    tracks = list.map(track => {
      const copy = JSON.parse(JSON.stringify(track));
      Object.defineProperty(copy, 'mode', { set(mode) { if (mode === 'showing') shown = copy.url; } });
      return copy;
    });
    events.subs({ subs: tracks });
  };
  const w = world({ opensubtitles_server: 'http://s' }, { PlayerVideo: { listener }, Player: { listener, subtitles: install } });
  const own = [{ label: 'A', url: 'a.vtt' }, { label: 'B', url: 'b.vtt' }];
  const play = pick => {
    const data = { imdb_id: 'tt0133093', subtitles: own };
    events.start(data);
    install(own);
    if (pick >= 0) { tracks[pick].selected = true; tracks[pick].mode = 'showing'; }
    w.OpenSubtitles.find();
    w.run();
  };
  play(1);
  assert.equal(tracks.length, 3);
  assert.equal(shown, 'b.vtt');
  assert.deepEqual(tracks.filter(track => track.selected).map(track => track.url), ['b.vtt']);
  assert.ok(own.every(track => !track.selected));
  // pressed again: the track picked since then stays
  tracks.forEach(track => { track.selected = false; });
  tracks[2].selected = true;
  w.OpenSubtitles.find();
  w.run();
  assert.equal(shown, tracks[2].url);
  assert.equal(tracks.filter(track => track.selected).length, 1);
  play(-1);
  assert.equal(shown, null); // off stays off
  // the browser's own track: its language is read-only, and only the patched Lampa keeps it working in a new list
  const embedded = Object.defineProperty({ label: 'Own' }, 'language', { get: () => 'en', enumerable: true });
  for (const patched of [false, true]) {
    w.window.lx_subtitles_patched = patched;
    tracks = null;
    events.start({ imdb_id: patched ? 'tt0133094' : 'tt0133095' }); // not from the search cache: the answer comes after the tracks
    events.subs({ subs: [embedded] });
    w.OpenSubtitles.find();
    w.run();
    assert.equal(tracks && tracks.length, patched ? 2 : null);
  }
});

test('nothing is asked for before «Найти субтитры»; the episode is the one playing, never a guess', () => {
  const events = {};
  const listener = { follow(name, callback) { events[name] = callback; } };
  const show = { id: 1396, name: 'Show', original_name: 'Show', imdb_id: 'tt0903747' };
  // the screen stays on the episode the player was opened from
  const w = world({ opensubtitles_server: 'http://s', opensubtitles_languages: 'ru' }, { PlayerVideo: { listener }, Player: { listener, subtitles() {} },
    Activity: { active: () => ({ movie: show, pin: { season: 1, episode: 1 } }) } });
  const asked = data => {
    w.requests.length = 0;
    events.start(data);
    w.run();
    assert.equal(w.requests.length, 0);
    w.OpenSubtitles.find();
    w.OpenSubtitles.find(); // the second press asks nothing twice
    w.run();
    const search = w.requests.filter(url => url.pathname === '/subtitles/search');
    assert.ok(search.length < 2);
    return search[0] ? search[0].searchParams.get('season_number') + 'x' + search[0].searchParams.get('episode_number') : null;
  };
  assert.equal(asked({ title: 'S2 / Серия 3 - 100 дней' }), '2x3');
  assert.equal(asked({ title: 'Сезон 2 / Серия 4' }), '2x4');
  assert.equal(asked({ title: 'Сезон 2, серія 10' }), '2x10');
  assert.equal(asked({ title: 'Сезон 2, серыя 11' }), '2x11');
  assert.equal(asked({ title: 'Show · S2 E5' }), '2x5');
  assert.equal(asked({ title: 'x', season: 2, episode: 6 }), '2x6');
  // TMDB's numbers of the timeline, not the source's own
  assert.equal(asked({ title: 'S21 / Серия 1112', timeline: { card: 'tv_1396', season: 22, episode: 24 } }), '22x24');
  assert.equal(asked({ title: 'Сезон 2 / Серія 8' }), '2x8');
  assert.equal(asked({ title: 'Сезон 2 / 9 серия' }), '2x9');
  assert.equal(asked({ title: 'Серия 7' }), null);
  assert.match(w.notes.pop(), /какая это серия/);
  // the episode «Где смотреть» was opened on, a special included
  assert.equal(asked({ title: 'x', season: 3, episode: 9, ddd_place: { season: 0, episode: 2 } }), '0x2');
  // a YummyAnime card: its id is yani's, TMDB's is in tmdb; with no match, no number at all
  Object.keys(show).forEach(key => delete show[key]);
  Object.assign(show, { id: 5768, source: 'yani', name: 'Anime', original_name: 'Anime', tmdb: { id: 209867, method: 'tv' } });
  asked({ title: 'S1 / Серия 1' });
  assert.equal(w.requests.find(url => url.pathname === '/subtitles/search').searchParams.get('tmdb_id'), '209867');
  show.tmdb = 0;
  asked({ title: 'S1 / Серия 2' });
  assert.equal(w.requests.find(url => url.pathname === '/subtitles/search').searchParams.get('tmdb_id'), null);
  // a film whose file name looks like an episode
  Object.keys(show).forEach(key => delete show[key]);
  Object.assign(show, { id: 170, title: '28 Days Later', original_title: '28 Days Later', imdb_id: 'tt0289043' });
  assert.equal(asked({ title: '28.Days.Later.2002.mkv', season: 0, episode: 28 }), 'nullxnull');
});

test('a typed title is searched instead of the card, without its ids', () => {
  const events = {};
  const listener = { follow(name, callback) { events[name] = callback; } };
  let menu, typing = 'x';
  const w = world({ opensubtitles_server: 'http://s', opensubtitles_languages: 'ru' }, { PlayerVideo: { listener }, Player: { listener, subtitles() {} },
    Select: { show(params) { menu = params; } }, Input: { edit(params, done) { done(typing); } } });
  events.start({ title: 'x', imdb_id: 'tt0133093' });
  w.OpenSubtitles.find();
  menu.items[1].onSelect(); // Back: the value comes back untouched, nothing is typed
  menu.items[0].onSelect();
  w.run();
  assert.equal(w.requests.find(url => url.pathname === '/subtitles/search').searchParams.get('typed'), null);
  w.requests.length = 0;
  typing = 'Akira (1988)';
  menu.items[1].onSelect();
  assert.equal(menu.items[1].title, 'Название: Akira (1988)');
  menu.items[0].onSelect();
  w.run();
  const asked = w.requests.find(url => url.pathname === '/subtitles/search').searchParams;
  assert.deepEqual(['query', 'year', 'typed', 'type', 'imdb_id'].map(key => asked.get(key)), ['Akira', '1988', '1', 'movie', null]);
});

test('a card asks for nothing; «Найти субтитры» asks for the languages first and only for the marked ones', () => {
  const events = {};
  const listener = { follow(name, callback) { events[name] = callback; } };
  const settings = { opensubtitles_server: 'http://s', opensubtitles_languages: 'ru,en' };
  let full, menu;
  const w = world(settings, { PlayerVideo: { listener }, Player: { listener, subtitles() {} }, Select: { show(params) { menu = params; } },
    Listener: { follow(name, callback) { if (name === 'full') full = callback; } } });
  assert.equal(full, undefined);
  events.start({ title: 'x', imdb_id: 'tt0133093' });
  w.OpenSubtitles.find();
  w.run();
  assert.equal(w.requests.length, 0);
  assert.equal(menu.items[0].title, 'Искать');
  assert.deepEqual(Array.from(menu.items.slice(1, 4), row => [row.language, row.checked]).flat(), ['ru', true, 'en', true, 'uk', false]);
  const mark = (at, checked) => { menu.items[at].checked = checked; menu.onCheck(menu.items[at]); };
  mark(1, false);
  mark(3, true);
  assert.equal(settings.opensubtitles_languages, 'en,uk');
  menu.items[0].onSelect();
  w.run();
  assert.deepEqual(w.requests.filter(url => url.pathname === '/subtitles/search').map(url => url.searchParams.get('languages')), ['en', 'uk']);
  // other languages while the first search still runs: the last one counts
  events.start({ title: 'y', imdb_id: 'tt0133094' });
  menu.items[0].onSelect();
  mark(2, false);
  menu.items[0].onSelect();
  const before = w.notes.length;
  w.run();
  assert.equal(w.notes.length - before, 1);
  mark(2, true);
  w.requests.length = 0;
  mark(2, false);
  mark(3, false);
  menu.items[0].onSelect();
  w.run();
  assert.equal(w.requests.length, 0);
  assert.match(w.notes.pop(), /хотя бы один язык/);
});

test('a server with no subtitle routes: SubtitleDB is asked from the device', () => {
  const events = {};
  const listener = { follow(name, callback) { events[name] = callback; } };
  const settings = { opensubtitles_server: 'http://127.0.0.1:18790', opensubtitles_languages: 'en' };
  const asked = [];
  let tracks;
  const Lampa = {
    Storage: { get: (key, fallback) => settings[key] ?? fallback, set(key, value) { settings[key] = value; } },
    PlayerVideo: { listener },
    Controller: { toggle() {}, enabled: () => ({ name: 'player' }) },
    Noty: { show() {} },
    Select: { show: menu => menu.items[0].onSelect() },
    Player: { listener, subtitles(list) { tracks = list; events.subs({ subs: list }); } }
  };
  class XMLHttpRequest {
    open(method, url) { this.url = url; }
    setRequestHeader() {}
    send() {
      asked.push(this.url);
      this.status = this.url.startsWith('http://127.0.0.1') ? 404 : 200;
      this.responseText = JSON.stringify({ subtitles: { items: [{ id: 7, language: 'en', format: 'srt' }, { id: 8, language: 'en', format: 'sub' }] } });
      this.onload();
    }
  }
  const window = { Lampa, appready: true };
  vm.runInNewContext(plugin, { window, Lampa, XMLHttpRequest, setTimeout() {} });
  events.start({ imdb_id: 'tt0137523' });
  window.OpenSubtitles.find();
  assert.equal(tracks.filter(track => track.opensubtitles).map(track => track.url).join(), 'https://api.thesubtitledb.org/get/7?client=lampax/0.3');
  assert.ok(asked.some(url => url.startsWith('https://api.thesubtitledb.org/v1/by-imdb/tt0137523?')));
});
