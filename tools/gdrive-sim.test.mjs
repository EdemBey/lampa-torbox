// The sync played through: LampaX TVs and Lampa with plugin/gdrive.js, today's versions and the ones in the field
// (tools/fixtures/gdrive-core-bd91f59.js), around one lampax.json in a Drive that has no lock. Devices play, bookmark, mark and remove;
// syncs run into each other, die half-way, meet a first sync, another profile, a cache cleared, a store lost, the file deleted.
// After every stretch the devices sync in turn and the file is held against what really happened:
//   nothing played or bookmarked is gone, unless its owner took it out or the history's limit dropped what is not newer than all that stays;
//   no time is later than its title came (one opened in Lampa with nothing saved for it is dated when that device next syncs, or
//   under the title that stands over it in Lampa's list);
//   a resume point is never lost, and is the last one made; every device shows the file, and has nothing more to write;
//   what was taken out stays out and a mark stays as set, with at most one other device writing at that moment.
// Beside the field's versions less can be held: no point leaves a device of today's version, and the file has every point of theirs.
// The same worlds on the field's versions alone must fail, and the named cases say where each of those loses or makes up data.
// Synthetic titles only. GDRIVE_SIM_DUMP=<file>: the merges made, for LampaX's DriveRows.merge to repeat.
import assert from 'node:assert';
import { readFileSync, writeFileSync } from 'node:fs';
import { read, slice } from './_slice.mjs';

const load = (src) => new Function(src + '\nreturn core;')();
const NEW = load(slice(read('gdrive.js'), 'gdrive-core'));
const OLD = load(readFileSync(new URL('./fixtures/gdrive-core-bd91f59.js', import.meta.url), 'utf8'));
// before 2027-01-02 (bd91f59) a first sync stamped the whole list from now as every other sync did: the same core, told its base has lists
const PRE = Object.assign({}, OLD, { fromLampa: (v, f, base, h, now, st) => OLD.fromLampa(v, f, f ? Object.assign({ history: [], book: [], like: [], wath: [] }, base) : base, h, now, st) });
const CORES = { new: NEW, old: OLD, pre: PRE };

const DAY = 864e5, LIMIT = 100, MARKS = ['viewed', 'scheduled', 'thrown', 'look', 'continued'], LISTS = ['history', 'book', 'like', 'wath'].concat(MARKS);
const card = (id) => ({ id, title: 'F' + id, original_title: 'F' + id, release_date: 2015 + id % 10 + '-06-01', source: 'tmdb' }); // out before it is played here
const hash = (id) => NEW.hashOf('F' + id, '', '');
const clone = (o) => JSON.parse(JSON.stringify(o));
const dump = [];
let now = 0;

function rng(seed) {
  let s = seed >>> 0;
  return (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor(s / 4294967296 * n);
  };
}

// ---- Drive: files by id, the newest found by name; whoever writes last has the file ----
function drive() {
  const G = { files: {}, writes: 0, made: 0 };
  G.find = () => Object.keys(G.files).sort((a, b) => G.files[b].at - G.files[a].at)[0] || '';
  G.read = (id) => (G.files[id] ? G.files[id].text : null);
  G.put = (id, text, by) => {
    id = id || 'f' + ++G.made;
    G.files[id] = { text, by, at: ++G.writes };
    return id;
  };
  return G;
}

function merged(core, ...args) {
  const out = core.merge(...args);
  if (core === NEW && process.env.GDRIVE_SIM_DUMP && dump.length < 4000) dump.push(JSON.stringify([args, out]));
  return out;
}

// ---- LampaX: its store keeps the times (LocalMine), Drive.sync ----
function tv(name, ver, G) {
  const core = CORES[ver], old = ver !== 'new', blank = () => ({ points: {}, history: [], book: [], marks: {} });
  const d = { name, kind: 'tv', ver, mine: blank(), base: '', safe: '', file: '' };
  const put = (list, id) => { d.mine[list] = [[now, NEW.array(card(id))]].concat(d.mine[list].filter((e) => e[1][0] !== id)).slice(0, list === 'history' ? LIMIT : 500); };
  d.ids = (list) => d.mine[list].map((e) => e[1][0]);
  d.play = (id) => { d.mine.points[hash(id)] = [600, 6000, 10, now, 'movie_' + id, 0, 0]; put('history', id); };
  d.book = (id) => put('book', id);
  d.remove = (list, id) => { d.mine[list] = d.mine[list].filter((e) => e[1][0] !== id); };
  d.mark = (id, m) => { if (m) d.mine.marks['movie_' + id] = m; else delete d.mine.marks['movie_' + id]; };
  d.points = () => Object.fromEntries(Object.keys(d.mine.points).map((h) => [h, d.mine.points[h][3]]));
  // the store emptied or not to be read: LocalStore.attach takes the last sync's copy for it (2.2.4 started empty, with that copy kept)
  d.lose = () => { d.mine = old || !d.base ? blank() : { points: Object.assign({}, d.base.points), history: d.base.history, book: d.base.book, marks: Object.assign({}, d.base.marks) }; };
  d.begin = () => {
    let id = old ? d.file || G.find() : G.find() || d.file, text = id ? G.read(id) : null; // 2.2.4 looked for the file only when it kept no id
    if (text === null) { id = ''; text = ''; }
    const was = JSON.stringify(d.mine), out = merged(core, d.base, JSON.parse(was), text, {}, d.safe, name, now);
    let write = !text || core.canon(out) !== core.canon(JSON.parse(text));
    if (!write && old && G.files[id].by !== name) { // 2.2.4 compares the text: another writer's order of keys is a change
      out.seen[name] = (out.seen[name] || 0) + 1;
      write = true;
    }
    return { id, text, out, write, was };
  };
  d.commit = (s, dies) => {
    if (s.write) s.id = G.put(s.id, JSON.stringify(s.out), name);
    if (dies) return; // killed before anything was kept
    if (s.write) d.safe = s.text;
    d.file = s.id;
    d.base = s.out;
    // LocalMine.take: what was played or marked while Drive answered stays, for the next sync
    const take = JSON.stringify(d.mine) === s.was ? s.out : core.merge(JSON.parse(s.was), clone(d.mine), s.out);
    d.mine = { points: Object.assign({}, take.points), history: take.history, book: take.book, marks: Object.assign({}, take.marks) };
    return true;
  };
  return d;
}

// ---- Lampa: lists without times (Favorite), the timeline (file_view), and the plugin's sync() ----
function lampa(name, ver, G) {
  const core = CORES[ver], fresh = ver === 'new';
  const d = { name, kind: 'lampa', ver, fav: { card: [] }, view: {}, side: 'file_view', st: { base: '', safe: '', hidden: [], side: '', file: '', starts: [] } };
  LISTS.forEach((l) => { d.fav[l] = []; });
  const remove = (list, id) => { // Favorite.remove: a card goes with the last list that held it
    d.fav[list] = d.fav[list].filter((x) => x !== id);
    if (!LISTS.some((l) => d.fav[l].includes(id))) d.fav.card = d.fav.card.filter((c) => c.id !== id);
  };
  const add = (list, id, limit) => { // Favorite.add: first in the list, and past the limit the last ones are taken out
    if (!d.fav.card.some((c) => c.id === id)) d.fav.card.push(typeof id === 'number' ? card(id) : { id, name: id, original_name: id, source: 'yani' });
    d.fav[list] = [id].concat(d.fav[list].filter((x) => x !== id));
    while (limit && d.fav[list].length > limit) remove(list, d.fav[list][d.fav[list].length - 1]);
  };
  d.ids = (list) => d.fav[list].filter((x) => typeof x === 'number');
  d.open = (id) => add('history', id, LIMIT); // opened with nothing saved for its card
  d.play = (id) => { d.open(id); d.view[hash(id)] = { time: 600, duration: 6000, percent: 10, updated: now, profile: 0 }; };
  d.book = (id) => add('book', id);
  d.remove = remove;
  d.mark = (id, m) => { MARKS.forEach((x) => remove(x, id)); if (m) add(m, id); };
  d.points = () => Object.fromEntries(Object.keys(d.view).map((h) => [h, d.view[h].updated]));
  d.clear = () => { d.view = {}; }; // «Очистить кэш»: the timeline goes, the plugin's own keys stay
  d.profile = () => { d.side = 'file_view_' + now; d.view = {}; }; // another profile: its own timeline, the same lists
  d.begin = () => {
    const st = d.st;
    let id = fresh ? G.find() || st.file : st.file || G.find(), text = id ? G.read(id) : null; // the field's looked for the file only when it kept no id
    if (text === null) { id = ''; text = ''; }
    let base = st.base || {}, safe = st.safe || {}, next = st.next || {};
    if (st.side && st.side !== d.side) base = safe = next = {};
    const snapshot = JSON.stringify(d.fav);
    const local = core.fromLampa(d.view, JSON.parse(snapshot), base, st.hidden, now, st.starts, text, next);
    const out = merged(core, base, local, text, core.titlesOf(d.fav, {}), safe, name, now), remote = text ? JSON.parse(text) : null;
    return { id, text, out, remote, snapshot, side: d.side, write: !remote || core.canon(out) !== core.canon(remote) };
  };
  // dies: 1 once the file is written, 2 half-way through what is kept here
  d.commit = (s, dies) => {
    const st = d.st, note = () => { st.base = s.out; st.side = s.side; st.next = ''; };
    if (fresh) st.next = s.out; // what this sync sends and takes in, until it is noted
    if (s.write) s.id = G.put(s.id, JSON.stringify(s.out), name);
    if (dies === 1) return;
    st.file = s.id;
    if (s.write) st.safe = s.remote || {};
    // the lists changed while Drive answered: the file's are not taken in, and the next sync merges against the old base
    const still = JSON.stringify(d.fav) === s.snapshot;
    if (!fresh && still) note(); // the field's order: the last sync noted before Lampa's own storage has it
    if (!fresh && dies) return;
    const view = clone(d.view), fav = clone(d.fav), got = core.toLampa(s.out, view, still ? fav : null);
    if (still) st.hidden = got.hidden;
    st.starts = core.startsOf(s.out, st.starts, still ? fav : null);
    if (got.changed.viewed) d.view = view;
    if (got.changed.fav) d.fav = fav;
    if (fresh && still && !dies) note();
    return still && !dies; // whether the last sync is this one now
  };
  return d;
}

// ---- the named cases: true when the data came through ----
const make = (kind, ver, G, name) => (kind === 'tv' ? tv : lampa)(name || kind, ver, G);
const sync = (d, dies) => d.commit(d.begin(), dies);
const file = (G) => JSON.parse(G.read(G.find()));
const start = () => { now = Date.UTC(2026, 5, 1); return drive(); };
// a TV that played a title a day for a hundred days, the last one yesterday, and synced
function tvOfAHundred(G, ver) {
  const t = make('tv', ver, G);
  now -= 101 * DAY;
  for (let i = 0; i < LIMIT; i++) { now += DAY; t.play(1000 + i); }
  now += DAY;
  sync(t);
  return t;
}
const keeps = (G, from, to) => { const ids = file(G).history.map((e) => e[1][0]); for (let i = from; i < to; i++) if (!ids.includes(i)) return false; return true; };
const timesOf = (G) => Object.fromEntries(file(G).history.map((e) => [e[1][0], e[0]]));

const CASES = {
  // the owner's history, 2027-01-02: a phone signs in (or changes its profile) with a hundred old titles of its own
  'a first sync with an old list': (ver) => {
    const G = start(), t = tvOfAHundred(G, 'new'), p = make('lampa', ver, G);
    for (let i = 0; i < LIMIT; i++) p.open(2000 + i);
    sync(p);
    sync(t);
    return keeps(G, 1000, 1100) && t.ids('history').length === LIMIT && t.ids('history').every((id) => id < 2000);
  },
  // ... and its newest title is one the TV played yesterday: the other 99 were put beside it
  'a first sync, one title dated': (ver) => {
    const G = start(), t = tvOfAHundred(G, 'new'), p = make('lampa', ver, G);
    for (let i = 0; i < LIMIT - 1; i++) p.open(2000 + i);
    p.open(1099);
    sync(p);
    sync(t);
    return keeps(G, 1000, 1100);
  },
  // the profile changed on a phone that was in step: its list is the file's, and must stay as the file has it
  'another profile': (ver) => {
    const G = start(), t = tvOfAHundred(G, 'new'), p = make('lampa', ver, G);
    sync(p);
    const before = timesOf(G);
    now += DAY;
    p.profile();
    sync(p);
    return JSON.stringify(timesOf(G)) === JSON.stringify(before);
  },
  // a later sync: one title nothing dates, low in the list (another plugin put it there). All above it were stamped from now
  'a title nothing dates, low in the list': (ver) => {
    const G = start(), t = tvOfAHundred(G, 'new'), p = make('lampa', ver, G);
    sync(p);
    const before = timesOf(G);
    now += DAY;
    p.fav.card.push(card(7));
    p.fav.history.splice(60, 0, 7);
    sync(p);
    const after = timesOf(G);
    return Object.keys(before).filter((id) => after[id] !== undefined).every((id) => after[id] === before[id]);
  },
  // two titles of one time in the file (bookmarks taken together): the ones above them were stamped from now
  'two titles of one time': (ver) => {
    const G = start(), t = make('tv', 'new', G), p = make('lampa', ver, G);
    now -= 9 * DAY;
    t.play(1);
    t.play(2);
    now += DAY;
    t.play(3);
    now += DAY;
    sync(t);
    sync(p);
    const before = timesOf(G);
    now += DAY;
    p.play(4);
    sync(p);
    const after = timesOf(G);
    return [1, 2, 3].every((id) => after[id] === before[id]);
  },
  // Lampa's «Очистить кэш» drops its timeline and keeps the plugin's keys: every point read as taken out, here and on the TV
  'the cache cleared in Lampa': (ver) => {
    const G = start(), t = tvOfAHundred(G, ver === 'new' ? 'new' : 'old'), p = make('lampa', ver, G);
    sync(p);
    p.clear();
    sync(p);
    sync(t);
    return Object.keys(file(G).points).length === LIMIT && Object.keys(t.mine.points).length === LIMIT;
  },
  // the TV's store lost (emptied, or not to be read) while Drive's last sync is still kept: everything read as taken out
  'the store lost on a TV': (ver) => {
    const G = start(), t = tvOfAHundred(G, ver === 'new' ? 'new' : 'old'), p = make('lampa', 'new', G);
    t.book(5);
    sync(t);
    sync(p);
    t.lose();
    sync(t);
    sync(p);
    const f = file(G);
    return f.history.length === LIMIT && f.book.length === 1 && Object.keys(f.points).length === LIMIT && p.ids('history').length === LIMIT;
  },
  // a mark keeps no time: a phone that was away signs in again with the old one
  'a first sync with an old mark': (ver) => {
    const G = start(), t = make('tv', ver === 'new' ? 'new' : 'old', G), p = make('lampa', ver, G);
    p.mark(9, 'scheduled');
    t.play(9);
    t.mark(9, 'viewed');
    sync(t);
    sync(p);
    sync(t);
    return file(G).marks.movie_9 === 'viewed' && t.mine.marks.movie_9 === 'viewed';
  },
  // the app closed in the middle of a sync that brought the TV's new titles: at the next one they read as taken out here, or as opened now
  'a sync cut short': (ver) => {
    const G = start(), t = tvOfAHundred(G, 'new'), p = make('lampa', ver, G);
    sync(p);
    now += DAY;
    t.play(3000);
    t.play(3001);
    sync(t);
    const before = timesOf(G);
    now += DAY;
    sync(p, 2);
    now += DAY;
    sync(p);
    const after = timesOf(G);
    return after[3000] === before[3000] && after[3001] === before[3001];
  },
  // ... or once the file was written and before anything was kept here: the title sent is the file's already, not opened again now
  'a sync cut short after the write': (ver) => {
    const G = start(), t = tvOfAHundred(G, 'new'), p = make('lampa', ver, G);
    sync(p);
    now += DAY;
    p.open(3000);
    sync(p, 1);
    const before = timesOf(G);
    now += DAY;
    sync(p);
    return timesOf(G)[3000] === before[3000];
  },
  // two devices sign in at once: neither sees a file, each makes one and keeps its id, and they never meet again
  'two sign in at once': (ver) => {
    const G = start(), t = make('tv', ver === 'new' ? 'new' : 'old', G), p = make('lampa', ver, G);
    t.play(1);
    p.play(2);
    const a = t.begin(), b = p.begin();
    t.commit(a);
    p.commit(b);
    for (let i = 0; i < 2; i++) { now += DAY; sync(t); sync(p); }
    return t.ids('history').length === 2 && p.ids('history').length === 2;
  },
  // lampax.json deleted in Drive while two devices keep its id: each made a file of its own
  'the file deleted in Drive': (ver) => {
    const G = start(), t = tvOfAHundred(G, ver === 'new' ? 'new' : 'old'), p = make('lampa', ver, G);
    sync(p);
    delete G.files[G.find()];
    now += DAY;
    p.play(3000);
    sync(p);
    t.play(3001);
    sync(t);
    sync(p);
    return p.ids('history').includes(3001) && t.ids('history').includes(3000);
  },
  // titles of another source (YummyAnime) are not in the file; put after the file's, Lampa's limit of 100 took them out first
  'titles of another source': (ver) => {
    const G = start(), t = tvOfAHundred(G, 'new'), p = make('lampa', ver, G);
    p.open('yani-1');
    sync(p);
    now += DAY;
    p.open(3000);
    return p.fav.history.includes('yani-1');
  },
  // a film and a series of one id: Lampa keeps one card an id, and the other read as taken out here
  'a film and a series of one id': (ver) => {
    const G = start(), t = make('tv', 'new', G), p = make('lampa', ver, G);
    t.play(5);
    t.mine.history.unshift([now - 5, [5, 'tv', 'S5', '', '', 0, '']]);
    sync(t);
    sync(p);
    now += DAY;
    sync(p);
    return file(G).history.length === 2;
  }
};
// where each version in the field loses or makes up data: true = came through
const FIELD = {
  'a first sync with an old list': { pre: false, old: true },
  'a first sync, one title dated': { pre: false, old: false },
  'another profile': { pre: false, old: true },
  'a title nothing dates, low in the list': { pre: false, old: false },
  'two titles of one time': { pre: false, old: false },
  'the cache cleared in Lampa': { pre: false, old: false },
  'the store lost on a TV': { pre: false, old: false },
  'a first sync with an old mark': { pre: false, old: false },
  'a sync cut short': { pre: false, old: false },
  'a sync cut short after the write': { pre: false, old: false },
  'two sign in at once': { pre: false, old: false },
  'the file deleted in Drive': { pre: false, old: false },
  'titles of another source': { pre: false, old: false },
  'a film and a series of one id': { pre: false, old: false }
};
for (const name of Object.keys(CASES)) {
  const got = { pre: CASES[name]('pre'), old: CASES[name]('old'), new: CASES[name]('new') };
  assert.deepStrictEqual(got, Object.assign({}, FIELD[name], { new: true }), name + ': ' + JSON.stringify(got));
}
console.log('gdrive cases: ok (' + Object.keys(CASES).length + '; the field\'s versions fail ' + Object.values(FIELD).filter((f) => !f.old).length + ' of them, the ones before 2027-01-02 ' + Object.values(FIELD).filter((f) => !f.pre).length + ')');

// ---- the random worlds ----
// who: [kind, version, whether it signs in from the start]. strict: every device is today's, and the file is held against the truth.
// once: the first thing broken ends it
function world(seed, who, steps, strict, once) {
  const R = rng(seed), G = drive(), POOL = 260, broken = [], flight = new Map(), pick = (a) => a[R(a.length)];
  now = Date.UTC(2026, 0, 1);
  const devices = who.map(([kind, ver], i) => Object.assign(make(kind, ver, G, kind + i), { joined: false, later: !who[i][2], pending: new Map(), played: {}, began: 0 }));
  // the truth. hi: the latest time a title's entry may carry; lo: the time it was surely played or opened at (for what the limit may drop)
  const T = { hi: { history: {}, book: {} }, lo: { history: {}, book: {} }, alive: { history: new Set(), book: new Set() }, point: {}, marks: {} };
  const fail = (what) => { if (broken.length < 20) broken.push(what); };
  const joined = () => devices.filter((d) => d.joined);
  const dated = (list, id, t) => { T.hi[list][id] = Math.max(T.hi[list][id] || 0, t); T.lo[list][id] = Math.max(T.lo[list][id] || 0, t); };
  const has = (d, list, id) => { if (d.joined) T.alive[list].add(id); };

  // what a device did before it signed in is nobody's yet: the truth has it from its first sync
  const acts = {
    play(d, id) {
      d.play(id);
      d.played[id] = now;
      d.pending.delete('history:' + id);
      if (!d.joined) return;
      T.point[hash(id)] = now;
      dated('history', id, now);
      has(d, 'history', id);
    },
    open(d, id) { // Lampa alone: nothing saved, so nothing says when; unseen when it already stands first
      if (d.kind !== 'lampa' || d.ids('history')[0] === id) return;
      d.open(id);
      d.pending.set('history:' + id, now);
      has(d, 'history', id);
    },
    book(d, id) {
      if (d.ids('book')[0] === id) return;
      d.book(id);
      if (d.kind !== 'tv') d.pending.set('book:' + id, now); else if (d.joined) dated('book', id, now);
      has(d, 'book', id);
    }
  };
  // What a Lampa device added with no time of its own is dated by the sync that sends it: a later sync at that moment, a first one never
  const begin = (d) => {
    if (!d.joined) {
      d.joined = true;
      const points = d.points();
      for (const h in points) T.point[h] = Math.max(T.point[h] || 0, points[h]);
      for (const list of ['history', 'book']) {
        d.ids(list).forEach((id) => {
          T.alive[list].add(id);
          if (d.kind === 'tv') dated(list, id, d.mine[list].find((e) => e[1][0] === id)[0]);
          else if (list === 'history' && points[hash(id)]) dated(list, id, points[hash(id)]); // a play of its own says when
        });
      }
    }
    const later = d.kind === 'lampa' && d.st.base && !(d.st.side && d.st.side !== d.side);
    const at = (o, list, id) => ((o && o[list] || []).find((e) => e[1][0] === Number(id)) || [])[0] || 0;
    const next = d.kind === 'lampa' && d.st.next, s = d.begin(), theirs = s.text ? JSON.parse(s.text) : {}, order = d.ids('history');
    for (const [k, t] of d.pending) {
      const [list, id] = k.split(':'), known = Math.max(at(theirs, list, id), at(next, list, id));
      T.hi[list][id] = Math.max(T.hi[list][id] || 0, later ? now : t);
      // Nothing says when a title was opened. It is surely dated no earlier than that, unless: another device put it into the file
      // meanwhile (it keeps that time), or one above it in the list is older than its opening and was opened again after it with
      // nothing saved (one of the last sync, or one played here before): this one is put under that one's time, as a title opened
      // before a play stands the same way
      const under = list === 'history' && order.slice(0, order.indexOf(Number(id))).some((x) => !(d.played[x] > t) && (d.played[x] > d.began || at(d.st.base, list, x)));
      // ... and one the last sync had already, opened again, shows only by where it stands: first, over a newer one of that sync.
      // One played here since that sync and opened again stands as one only played: it keeps its play's time
      const was = at(d.st.base, list, id), shows = !was || order[0] === Number(id) && order.some((x) => at(d.st.base, list, x) > was);
      const own = list === 'history' && d.played[id] > ((((d.st.base || {}).points || {})[hash(id)] || [])[3] || 0);
      if (later && !(known > was && known < t) && !under && shows && !own) T.lo[list][id] = Math.max(T.lo[list][id] || 0, t);
    }
    d.dead = false;
    d.began = now;
    flight.set(d, Object.assign(s, { dated: new Map(d.pending) }));
  };
  const commit = (d, dies) => {
    const had = d.points(), s = flight.get(d);
    flight.delete(d);
    const noted = d.commit(s, dies);
    if (noted) for (const [k, t] of s.dated) if (d.pending.get(k) === t) d.pending.delete(k); // else the next sync dates them anew
    const left = d.points();
    // beside the field's versions a point's time may go back (see MIXED below); the point itself stays
    if (d.ver === 'new') for (const h in had) if (strict ? !(left[h] >= had[h]) : left[h] === undefined) fail(d.name + ' lost the point ' + h);
    if (dies) d.dead = true; // the app is closed: its next start syncs before anything else is done in it
    else if (!noted) begin(d); // Lampa's lists changed while Drive answered: the plugin syncs once more right after
  };
  const run = (d) => {
    while (flight.has(d)) commit(d, 0);
    begin(d);
    while (flight.has(d)) commit(d, 0);
  };

  const check = () => {
    if (!G.find()) return; // nobody has signed in yet
    // the field's versions keep the id of a file deleted in Drive and go on with one of their own each: today's sync into the newest
    if (!strict && Object.keys(G.files).length > 1) joined().filter((d) => d.ver === 'new').forEach(run);
    const f = file(G), w = G.writes;
    for (const d of joined()) {
      const own = d.ver === 'new' ? d.points() : {};
      for (const h in own) if (!f.points[h] || strict && f.points[h][3] < own[h]) fail('the file lacks the point ' + h + ' of ' + d.name);
    }
    if (!strict) return;
    joined().forEach(run);
    if (G.writes !== w) fail('not settled: ' + (G.writes - w) + ' more writes');
    for (const d of joined()) {
      for (const list of ['history', 'book']) if (String(d.ids(list)) !== String(f[list].map((e) => e[1][0]))) fail(d.name + ' shows another ' + list);
      const own = d.points();
      for (const h in f.points) if (own[h] !== f.points[h][3]) fail(d.name + ' has another point ' + h);
    }
    for (const list of ['history', 'book']) for (const [t, a] of f[list]) if (!(t <= T.hi[list][a[0]])) fail(list + ' ' + a[0] + ' dated ' + (t - (T.hi[list][a[0]] || 0)) + ' ms after it came');
    for (const h in T.point) if (!f.points[h] || f.points[h][3] !== T.point[h]) fail('point ' + h);
    const there = new Set(f.history.map((e) => e[1][0]));
    for (const id of T.alive.history) {
      if (there.has(id)) continue;
      const older = f.history.filter(([, a]) => T.hi.history[a[0]] < (T.lo.history[id] || 0));
      if (f.history.length < LIMIT || older.length) fail('history lost ' + id + (older.length ? ' while ' + older.length + ' older ones stay' : ' with room left'));
      else T.alive.history.delete(id); // the limit's
    }
    if (String([...T.alive.book].sort()) !== String(f.book.map((e) => e[1][0]).sort())) fail('bookmarks: ' + [...T.alive.book].sort() + ' are ' + f.book.map((e) => e[1][0]).sort());
    for (const id in T.marks) if ((f.marks['movie_' + id] || '') !== T.marks[id]) fail('mark ' + id + ': ' + f.marks['movie_' + id] + ', set ' + T.marks[id]);
  };
  const settle = () => {
    for (let k = 0; k < 3; k++) joined().forEach(run);
    check();
  };

  devices.forEach((d) => { // what each had before it ever signed in: a year of it
    now -= 300 * DAY;
    for (let i = 0, n = 20 + R(110); i < n; i++) { now += R(2 * DAY); acts[pick(['play', 'play', 'open', 'book'])](d, 1 + R(POOL)); }
    now = Date.UTC(2026, 0, 1);
  });
  for (let step = 0; step < steps && !(once && broken.length); step++) {
    now += 1000 + R(R(10) ? 3600e3 : 3 * DAY);
    const d = pick(devices), x = R(100), free = !flight.has(d);
    if (d.dead) begin(d);
    else if (x < 50) {
      if (!free && R(8)) commit(d, 0); // a sync takes seconds: it is mostly over before the next thing is done on its device
      acts[pick(['play', 'play', 'play', 'open', 'book'])](d, 1 + R(POOL));
    }
    else if (x < 70) { if (free && (d.joined || !d.later || step > steps / 3)) begin(d); }
    else if (x < 91) { if (!free) commit(d, R(8) ? 0 : 1 + R(2)); }
    else if (x < 94) { // what a device loses of its own: sent first, or it was never anywhere else
      if (free && d.joined) {
        run(d);
        if (d.kind === 'tv') d.lose(); else if (R(2)) d.clear(); else { d.profile(); run(d); } // Lampa starts anew with a profile, and the plugin syncs
      }
    } else if (x < 95) { // lampax.json deleted by hand: every copy of it (an older one left would come back as the file, with what was taken out since)
      if (!flight.size && joined().length && G.find()) { G.files = {}; run(pick(joined())); }
    } else if (x < 97 && step % 7 === 0 || step === steps - 1) {
      settle();
      // what the user takes out or marks must go everywhere and stay, also when one other device writes at the same moment (what is
      // written over comes back at that device's next sync). A mark keeps no time and a removal leaves no trace: of three devices that
      // write in the same seconds the last one decides, so neither is held then
      const gone = [];
      for (let k = R(4); k > 0 && joined().length; k--) {
        const r = pick(joined()), list = pick(['history', 'book', 'marks']), ids = list === 'marks' ? [1 + R(POOL)] : r.ids(list);
        if (!ids.length) continue;
        const id = pick(ids), other = pick(joined());
        if (list === 'marks') {
          T.marks[id] = pick(['viewed', 'scheduled', 'thrown', '']);
          r.mark(id, T.marks[id]);
        } else {
          r.remove(list, id);
          T.alive[list].delete(id);
          delete T.lo[list][id]; // one that comes back with a device's first sync comes with that device's time for it
          gone.push([list, id]);
        }
        begin(r);
        if (other !== r && R(2)) { acts.book(other, 1000 + step); run(other); } // a bookmark nobody else has: it says nothing of what is taken out
        run(r);
      }
      if (gone.length) {
        settle();
        const f = file(G);
        if (strict) for (const [list, id] of gone) if (f[list].some((e) => e[1][0] === id)) fail(list + ' ' + id + ' came back');
      }
    }
  }
  settle();
  return { broken, writes: G.writes, files: Object.keys(G.files).length, history: file(G).history.length };
}

const TODAY = [['tv', 'new', 1], ['tv', 'new', 0], ['lampa', 'new', 1], ['lampa', 'new', 1], ['lampa', 'new', 0]];
const MIXED = [['tv', 'new', 1], ['tv', 'old', 1], ['lampa', 'new', 1], ['lampa', 'old', 1], ['lampa', 'pre', 0]];
const as = (ver) => TODAY.map(([kind, , from]) => [kind, ver, from]);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], STEPS = 1200;
let writes = 0;
for (const seed of SEEDS) {
  const got = world(seed, TODAY, STEPS, true);
  assert.deepStrictEqual(got.broken, [], 'seed ' + seed + ': ' + got.broken.join('; '));
  writes += got.writes;
}
console.log('gdrive worlds: ok (' + SEEDS.length + ' seeds of ' + STEPS + ' steps, 5 devices of today\'s version, ' + writes + ' writes)');
// today's beside the field's: whatever those do, no point leaves a device of today's version, and the file has every point it has.
// (Its time may go back: a sync of the field's plugin cut short notes the file's points before Lampa has them, and sends the older
// ones it still has as set back here. Nothing tells that from a title started over, so today's devices take it)
for (const seed of SEEDS.slice(0, 6)) {
  const got = world(seed, MIXED, STEPS, false);
  assert.deepStrictEqual(got.broken, [], 'mixed, seed ' + seed + ': ' + got.broken.join('; '));
}
console.log('gdrive mixed worlds: ok (6 seeds: a TV and a Lampa of today\'s beside the field\'s)');
// ... and the same worlds on the field's versions alone are not held: the check has teeth
for (const ver of ['old', 'pre']) {
  const bad = SEEDS.filter((seed) => world(seed, as(ver), STEPS, true, true).broken.length);
  assert.strictEqual(bad.length, SEEDS.length, ver + ': held in seeds ' + SEEDS.filter((s) => !bad.includes(s)));
}
console.log('gdrive field worlds: every seed breaks on the field\'s versions, as it must');
if (process.env.GDRIVE_SIM_DUMP) writeFileSync(process.env.GDRIVE_SIM_DUMP, dump.join('\n') + '\n');
