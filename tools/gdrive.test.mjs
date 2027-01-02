import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const core = new Function(slice(read('gdrive.js'), 'gdrive-core') + '\nreturn core;')();

const card = (id, type) => [id, type, 'T' + id, '', '', 0, ''];
const store = (points, history, marks) => ({ points, history, book: [], marks });

// LampaX's DriveRowsTest, case for case: a change on one side wins; on both, the newer one (a point's time, a
// title's day; a mark: this device's); a removal is a change too, so what one device took out does not come back.
{
  const base = store({ a: [10, 100, 10, 1000, 'tv_1', 1, 1], b: [5, 100, 5, 1000, 'tv_1', 1, 2] },
    [[1000, card(1, 'tv')], [900, card(2, 'movie')]], { movie_2: 'viewed' });
  const local = store({ a: [50, 100, 50, 3000, 'tv_1', 1, 1], b: [5, 100, 5, 1000, 'tv_1', 1, 2] },
    [[1000, card(1, 'tv')]], { movie_2: 'viewed' });
  const remote = store({ a: [30, 100, 30, 2000, 'tv_1', 1, 1], c: [7, 100, 7, 2500, 'tv_3', 1, 1] },
    [[2500, card(3, 'tv')], [1000, card(1, 'tv')], [900, card(2, 'movie')]], { movie_2: 'viewed', tv_3: 'thrown' });
  const got = core.merge(base, local, JSON.stringify(remote));
  assert.strictEqual(got.points.a[0], 50);
  assert(!('b' in got.points));
  assert.strictEqual(got.points.c[0], 7);
  assert.deepStrictEqual(got.history.map((e) => e[1][0]), [3, 1]);
  assert.deepStrictEqual(got.marks, { movie_2: 'viewed', tv_3: 'thrown' });

  const first = core.merge('', local, remote);
  assert.strictEqual(Object.keys(first.points).length, 3);
  assert.strictEqual(first.points.a[0], 50);
  assert.strictEqual(first.history.length, 3);
  assert.strictEqual(core.merge('', local, '').points.a[0], 50);
  assert.strictEqual(core.merge('', local, '<html>').history.length, 1);
  const both = core.merge('', { like: [[5, card(7, 'tv')]], wath: [[6, card(8, 'movie')]] }, { like: [[9, card(9, 'tv')]] });
  assert(both.like.length === 2 && both.wath.length === 1 && both.book.length === 0);
}

// The Drive file missing, empty or broken (HTML error page, truncated JSON): the old base must not take local
// entries for removed
{
  const base = store({ a: [10, 100, 10, 1000, 'tv_1', 1, 1] }, [[1000, card(1, 'tv')]], { movie_2: 'viewed' });
  base.last = { movie_2: [1, 2, 'online:Kodik', -1, 'AniLibria', 1000] };
  const local = JSON.parse(JSON.stringify(base));
  for (const remote of ['', '<html>', '{"trunc']) {
    const got = core.merge(base, local, remote);
    assert.strictEqual(got.points.a[0], 10);
    assert.strictEqual(got.history.length, 1);
    assert.deepStrictEqual(got.marks, { movie_2: 'viewed' });
    assert.deepStrictEqual(got.last, base.last);
  }
}

// LampaX's last choices pass through untouched by a browser and merge by their time (index 5)
{
  const k = [0, 0, 'online:Kodik', -1, 'AniLibria', 1000], t = [1, 3, 'online:Alloha', -1, 'HDrezka', 2000];
  const newer = [1, 4, 'online:Kodik', -1, 'AniLibria', 3000];
  const got = core.merge('', { last: { movie_1: k, tv_2: t } }, { last: { tv_2: newer } });
  assert.deepStrictEqual(got.last, { tv_2: newer, movie_1: k });
}

// Lampa's storage to the file and back
{
  const movie = { id: 603, title: 'Матрица', original_title: 'The Matrix', release_date: '1999-03-30', poster_path: '/m.jpg', backdrop_path: '/b.jpg', vote_average: 8.2 };
  const show = { id: 1399, name: 'Игра престолов', original_name: 'Game of Thrones', first_air_date: '2011-04-17', poster_path: '/g.jpg', vote_average: 8.4 };
  const yani = { id: 77, name: 'Аниме', original_name: 'Anime', source: 'yani' };
  const fav = { card: [movie, show, yani], history: [1399, 77, 603], book: [603], like: [], wath: [], look: [1399], viewed: [603], scheduled: [], continued: [], thrown: [] };
  const viewed = {
    111: { time: 600.4, duration: 3000, percent: 20, updated: 5000, card: 'tv_1399', season: 1, episode: 2 },
    222: { time: 10, duration: 100, percent: 10, updated: 0 },
    'x': { time: 1 },
    333: 45 // Lampa's oldest kind: a bare percent
  };
  const local = core.fromLampa(viewed, fav, {}, [], 10000);
  assert.deepStrictEqual(local.points['111'], [600, 3000, 20, 5000, 'tv_1399', 1, 2]);
  assert.deepStrictEqual(local.points['222'], [10, 100, 10, 0, '', 0, 0]);
  assert.deepStrictEqual(Object.keys(local.points).sort(), ['111', '222']);
  // newest first, YummyAnime's title left out (not TMDB's), times kept in the list's order
  assert.deepStrictEqual(local.history.map((e) => e[1].slice(0, 2)), [[1399, 'tv'], [603, 'movie']]);
  assert(local.history[0][0] > local.history[1][0]);
  assert.deepStrictEqual(local.history[1][1], [603, 'movie', 'Матрица', '1999', '/m.jpg', 82, '/b.jpg']);
  assert.deepStrictEqual(local.marks, { movie_603: 'viewed' }); // look is Lampa's own

  // Unchanged since the last sync: the same times, so nothing looks changed
  const merged = core.merge({}, local, '');
  const again = core.fromLampa(viewed, fav, merged, [], 99999);
  assert.strictEqual(core.canon(core.merge(merged, again, merged)), core.canon(merged));
  // Moved up (watched again): stamped newer than the rest
  const up = Object.assign({}, fav, { history: [603, 1399, 77] });
  const moved = core.fromLampa(viewed, up, merged, [], 20000);
  assert.deepStrictEqual(moved.history.map((e) => e[1][0]), [603, 1399]);
  assert(moved.history[0][0] > moved.history[1][0]);

  // A point that lost its card in Lampa keeps the one the file had
  const bare = core.fromLampa({ 111: { time: 600, duration: 3000, percent: 20, updated: 5000 } }, null, merged, [], 1);
  assert.deepStrictEqual(bare.points['111'], [600, 3000, 20, 5000, 'tv_1399', 1, 2]);
  // CUB keeps the bookmarks: the file's stay as they were
  assert.deepStrictEqual(bare.history, merged.history);
  assert.deepStrictEqual(bare.marks, merged.marks);

  // Back into Lampa: another device's title, point and mark arrive; one it took out leaves; YummyAnime's stays
  const file = JSON.parse(JSON.stringify(merged));
  file.history = [[30000, [1, 'tv', 'Новый', '2024', '/n.jpg', 70, '']], file.history[0]]; // 603 taken out there
  file.points['444'] = [5, 50, 10, 25000, 'tv_1', 1, 1];
  file.points['111'] = [900, 3000, 30, 26000, 'tv_1399', 1, 2];
  file.marks = { tv_1: 'thrown', movie_999: 'scheduled' }; // 603 unmarked there; 999: no card known here
  const lv = JSON.parse(JSON.stringify(viewed));
  lv['111'].updated = 27000; // played on here while Drive answered: kept for the next sync
  const lf = JSON.parse(JSON.stringify(fav));
  const got = core.toLampa(file, lv, lf);
  assert(got.changed.viewed && got.changed.fav);
  assert.strictEqual(lv['111'].time, 600.4);
  assert.deepStrictEqual(lv['444'], { time: 5, duration: 50, percent: 10, profile: 0, updated: 25000, card: 'tv_1', season: 1, episode: 1 });
  assert.deepStrictEqual(lf.history, [1, 1399, 77]);
  assert.deepStrictEqual(lf.viewed, []);
  assert.deepStrictEqual(lf.thrown, [1]);
  assert.deepStrictEqual(lf.look, [1399]);
  assert.deepStrictEqual(got.hidden, ['movie_999']);
  const added = lf.card.find((c) => c.id === 1);
  assert.deepStrictEqual(core.array(added), [1, 'tv', 'Новый', '2024', '/n.jpg', 70, '']);
  assert(lf.card.find((c) => c.id === 603)); // still in Bookmarks
  // The hidden mark goes back up as the file had it, not as removed
  const next = core.fromLampa(lv, lf, file, got.hidden, 40000);
  assert.strictEqual(next.marks.movie_999, 'scheduled');
  assert.strictEqual(core.merge(file, next, file).marks.movie_999, 'scheduled');
  // Applying the same file twice changes nothing
  assert.deepStrictEqual(core.toLampa(file, lv, lf).changed, { viewed: false, fav: false });
}

// «viewed» (LampaX LocalMine.viewed, testViewedPointThroughDrive): where a series' «Просмотрено» starts goes with the mark
{
  const got = { id: 1399, name: 'Игра престолов', original_name: 'Game of Thrones', first_air_date: '2011-04-17', poster_path: '', vote_average: 0 };
  const fav = (viewed, cards) => ({ card: cards, history: [], book: [], like: [], wath: [], look: [], viewed, scheduled: [], continued: [], thrown: [] });
  const start = [5000, core.array(got), 2, 2];
  const tv = { points: {}, runs: [], runsAt: 0, seen: {}, history: [], book: [], like: [], wath: [], marks: { tv_1399: 'viewed' }, viewed: [start], last: {}, later: { a: 1 } };

  // a browser that never had it takes the mark, the start and the card the file has for it; and gives the file back whole
  const here = fav([], []);
  let local = core.fromLampa({}, here, {}, [], 9000, '');
  let merged = core.merge({}, local, JSON.stringify(tv));
  assert.strictEqual(core.canon(merged), core.canon(tv));
  assert.deepStrictEqual(core.toLampa(merged, {}, here).hidden, []);
  assert.deepStrictEqual(here.viewed, [1399]);
  let starts = core.startsOf(merged, '', here);
  assert.deepStrictEqual(starts, [start]);
  // nothing changed since: nothing to write
  assert.strictEqual(core.canon(core.merge(merged, core.fromLampa({}, here, merged, [], 9999, starts), merged)), core.canon(merged));
  // the base of a version that did not know the field: the file's is not taken for removed
  const old = Object.assign({}, merged); delete old.viewed;
  assert.deepStrictEqual(core.merge(old, core.fromLampa({}, here, old, [], 9999, ''), tv).viewed, [start]);
  // CUB keeps the bookmarks: the file's stay
  assert.deepStrictEqual(core.merge(merged, core.fromLampa({}, null, merged, [], 9999, starts), tv).viewed, [start]);

  // the newer start wins, whichever side has it
  const later = [7000, core.array(got), 3, 1];
  local = core.fromLampa({}, here, merged, [], 9999, [later]);
  assert.deepStrictEqual(core.merge(merged, local, tv).viewed, [later]);
  assert.deepStrictEqual(core.merge(merged, core.fromLampa({}, here, merged, [], 9999, starts), Object.assign({}, tv, { viewed: [later] })).viewed, [later]);

  // unmarked here: the start goes with the mark, from the file too
  local = core.fromLampa({}, fav([], [got]), merged, [], 9999, starts);
  assert.deepStrictEqual([local.viewed, core.merge(merged, local, tv).viewed, core.merge(merged, local, tv).marks], [[], [], {}]);
  // unmarked there
  assert.deepStrictEqual(core.startsOf({ marks: {}, viewed: [] }, starts, here), []);
  // marked on the TV before its card was known (no name): kept in the file, not shown as a film
  {
    const bare = Object.assign({}, tv, { viewed: [[5000, [1399, 'tv', '', '', '', 0, ''], 2, 2]] }), lf = fav([], []);
    const t = core.toLampa(bare, {}, lf), back = core.fromLampa({}, lf, bare, t.hidden, 9999, core.startsOf(bare, '', lf));
    assert.deepStrictEqual([lf.card, t.hidden, back.marks, back.viewed], [[], ['tv_1399'], bare.marks, bare.viewed]);
  }
  // a film of this device with the series' id stays: Lampa keeps one card an id
  {
    const film = { id: 1399, title: 'Фильм', original_title: 'Film', release_date: '2000-01-01', poster_path: '', vote_average: 0 };
    const lf = Object.assign(fav([], [film]), { history: [1399] }), first = core.fromLampa({}, lf, {}, [], 9000, '');
    const both = core.merge({}, first, tv), hidden = core.toLampa(both, {}, lf).hidden;
    const next = core.fromLampa({}, lf, both, hidden, 9999, core.startsOf(both, '', lf));
    assert.deepStrictEqual([next.history.map((e) => e[1][1]), next.marks, next.viewed], [['movie'], tv.marks, [start]]);
  }
  // with CUB on this device's start never gets into the file: an older one there does not replace it
  assert.deepStrictEqual(core.startsOf(tv, [later], null), [later]);
  // written by a version without them: this device's stay
  assert.deepStrictEqual(core.startsOf({ marks: { tv_1399: 'viewed' } }, starts, here), [start]);
}

// Past the limit the ticks made by hand go before where something was left (LocalMine.prune, DriveRows.map)
{
  const points = { 1: [600, 3000, 20, 5, 'movie_1', 0, 0] };
  for (let i = 0; i < core.POINTS_MAX; i++) points[1000 + i] = [0, 0, 100, 9000, 'tv_1', 1, i + 1];
  const got = core.merge('', { points }, '').points;
  assert.strictEqual(Object.keys(got).length, core.POINTS_MAX);
  assert.deepStrictEqual(got['1'], points['1']);
}

// Marks by hand as runs, LampaX's MarkRunsTest case for case
{
  const NOW = 1800000000000, titles = { tv_37854: ['One Piece'] };
  const mark = (points, s, from, to, t, percent = 100) => { for (let e = from; e <= to; e++) points[core.hashOf('One Piece', s, e)] = [0, 0, percent, t, 'tv_37854', s, e]; return points; };
  assert.strictEqual(core.hashOf('Foo', 1, 5), '46902274'); // LampaX's TimelineTest: Lampa's own keys
  assert.strictEqual(core.hashOf('Foo', 11, 5), '1996049771');
  const points = mark(mark({}, 1, 1, 61, NOW), 23, 1, 9, NOW);
  const runs = [['tv_37854', 'One Piece', [[1, 1, 61, NOW, 100], [23, 1, 9, NOW, 100]]]];
  const base = core.merge('', { points }, '', titles);
  assert.deepStrictEqual([base.runs, base.points], [runs, {}]);
  assert.deepStrictEqual(core.merge('', { points }, '').runs, [], 'the title is not known: points, as before');
  assert.deepStrictEqual(core.pointsOf(base, {}), points);
  // stamped by Lampa in the episodes' order within a minute: one run
  const lampa = {};
  for (let e = 1; e <= 25; e++) Object.assign(lampa, mark({}, 23, e, e, NOW + 23000 + e));
  assert.deepStrictEqual(core.merge('', { points: lampa }, '', titles).runs[0][2], [[23, 1, 25, NOW + 23001, 100, 1]]);

  // one taken back here, the next ones marked on the TV
  const here = mark(mark({ ...points }, 1, 5, 5, NOW + 1, 0), 1, 5, 5, NOW + 1, 0);
  const file = core.merge(base, { points: mark({ ...points }, 23, 10, 12, NOW + 2) }, base);
  const all = core.merge(base, { points: here }, JSON.stringify(file)), got = core.pointsOf(all, {});
  assert.deepStrictEqual(all.runs[0][2], [[1, 1, 4, NOW, 100], [1, 5, 5, NOW + 1, 0], [1, 6, 61, NOW, 100], [23, 1, 9, NOW, 100], [23, 10, 12, NOW + 2, 100]]);
  assert.strictEqual(Object.keys(got).length, 73);
  assert.strictEqual(core.canon(core.merge(all, { points: got }, all)), core.canon({ ...all }), 'nothing to write again');
  // into Lampa's storage and back
  const view = {};
  assert(core.toLampa(all, view, null).changed.viewed);
  assert.deepStrictEqual(view[core.hashOf('One Piece', 23, 12)], { time: 0, duration: 0, percent: 100, profile: 0, updated: NOW + 2, card: 'tv_37854', season: 23, episode: 12 });
  assert.strictEqual(core.canon(core.merge(all, core.fromLampa(view, null, all, [], NOW), all)), core.canon(all));
  assert(!core.toLampa(all, view, null).changed.viewed);
  // a version without them wrote the file: they stay
  const old = JSON.parse(JSON.stringify(all));
  delete old.runs;
  old.points['42'] = [600, 3000, 20, 7, 'movie_1', 0, 0];
  assert.strictEqual(Object.keys(core.pointsOf(core.merge(all, { points: got }, old), {})).length, 74);
  // that file taken by a device that never saw episode 12: this one, seeing the runs were put back, still has it
  const wiped = JSON.parse(JSON.stringify(base));
  delete wiped.runs;
  const again = core.merge(base, { points }, wiped);
  assert.strictEqual(core.canon(core.pointsOf(core.merge(all, { points: got }, again), {})), core.canon(got));
  // beside the limit of points, and a broken file fills no memory
  const many = { 1: [600, 3000, 20, 5, 'movie_1', 0, 0] };
  for (let s = 1; s <= 6; s++) mark(many, s, 1, 1500, NOW + s);
  const kept = core.pointsOf(core.merge('', { points: many }, '', titles), {});
  assert.strictEqual(Object.keys(kept).length, core.HAND_MAX + 1);
  // a series of 10000 episodes: its first ones don't fit, and another series keeps its last watched
  const long = mark({}, 23, 1, 9, NOW - 9);
  for (let e = 1; e <= 10000; e++) long[core.hashOf('Long', 1, e)] = [0, 0, 100, NOW, 'tv_5', 1, e];
  const fit = core.pointsOf(core.merge('', { points: long }, '', { ...titles, tv_5: ['Long'] }), {});
  assert.strictEqual(Object.keys(fit).length, core.HAND_MAX);
  assert(fit[core.hashOf('Long', 1, 10000)] && !fit[core.hashOf('Long', 1, 4001)] && fit[core.hashOf('Long', 1, 4002)]);
  assert(fit[core.hashOf('One Piece', 23, 9)] && !fit[core.hashOf('One Piece', 23, 8)]);
  assert(kept['1'] && kept[core.hashOf('One Piece', 6, 1500)] && !kept[core.hashOf('One Piece', 1, 1)]);
  assert.strictEqual(Object.keys(core.pointsOf({ runs: [['tv_1', 'X', [[1, 1, 2e9, 5, 100], [0, 1, 3, 5, 100], 'bad']], 7, ['movie_1', 'Y', [[1, 1, 1, 1, 100]]]] }, {})).length, core.HAND_MAX);
  assert.deepStrictEqual(core.titlesOf({ card: [{ id: 1, original_name: 'A' }, { id: 2, original_title: 'B' }] }, { tv_3: 'C' }), { tv_3: ['C'], tv_1: ['A'] });
}

// Two devices writing at once (LampaX's DriveRowsTest.testTwoWritingAtOnceLoseNothing)
{
  const film = { 1: [600, 3000, 20, 5, 'movie_1', 0, 0] }, other = { 2: [700, 3000, 23, 6, 'movie_2', 0, 0] }, old = { 3: [9, 90, 10, 1, 'movie_3', 0, 0] };
  const at = (base, safe, points, remote, device) => core.merge(base, { points }, remote, {}, safe, device);
  const was = at({}, {}, old, '', 'a');
  assert.deepStrictEqual(at({}, {}, old, was, 'b'), was);
  const byA = at(was, {}, film, was, 'a'), byB = at(was, {}, { ...old, ...other }, was, 'b');
  const again = at(byA, was, film, byB, 'a');
  assert.deepStrictEqual(Object.keys(again.points), ['1', '2']);
  assert.deepStrictEqual(Object.keys(at(byB, was, { ...old, ...other }, again, 'b').points), ['1', '2']);
  assert.strictEqual(core.canon(at(again, byB, again.points, again, 'a')), core.canon(again));
  // the file deleted and made again by another device: what that one took out doesn't come back
  const both = { ...film, ...other }, whole = at({}, {}, both, '', 'a');
  assert.deepStrictEqual(Object.keys(at(whole, {}, both, at(whole, {}, film, '', 'a'), 'b').points), ['1']);
  const more = at(byA, was, { ...film, ...old }, byA, 'a');
  assert.strictEqual(Object.keys(at(more, byA, { ...film, ...old }, byB, 'a').points).length, 3);
}

console.log('gdrive: ok');

// A first sync stamps nothing as played now: what the TV played today stays in the file, at its time, in front of this device's old history
{
  const NOW = 1.8e12, DAY = 864e5, film = (id) => ({ id, title: 'F' + id, original_title: 'F' + id, source: 'tmdb' });
  const tv = { points: {}, runs: [], history: [], book: [], like: [], wath: [], marks: {}, viewed: [] };
  for (let i = 0; i < 60; i++) tv.history.push([NOW - 3600e3 - i * DAY, core.array(film(1000 + i))]);
  const ids = [7, 1059, 8]; // F7 was played here ten days ago, 1059 is the TV's oldest, the rest have no time
  for (let i = 0; i < 90; i++) ids.push(2000 + i);
  const fav = { card: ids.map(film), history: ids, book: [2001], like: [], wath: [] };
  const viewed = { [core.hashOf('F7', '', '')]: { time: 9, duration: 90, percent: 10, updated: NOW - 10 * DAY } };
  const sync = (base, file, f) => core.merge(base, core.fromLampa(viewed, f, base, [], NOW, '', JSON.stringify(file)), JSON.stringify(file), {}, {}, 'ph');
  const got = sync({}, tv, fav), at = (id) => (got.history.find((e) => e[1][0] === id) || [])[0];
  assert.strictEqual(got.history.length, 100);
  for (const e of tv.history) assert.strictEqual(at(e[1][0]), e[0]); // all sixty, at their own times
  assert.strictEqual(at(7), NOW - 10 * DAY);
  assert(at(8) < at(1059) && at(2000) < at(8));
  assert(got.book[0][0] <= NOW - 30 * DAY);
  // and one opened after that is new
  const next = sync(got, got, { ...fav, history: [5].concat(got.history.map((e) => e[1][0])), card: [film(5)].concat(got.history.map((e) => film(e[1][0])), film(2001)) });
  assert.strictEqual(next.history[0][1][0], 5);
  assert(next.history[0][0] >= NOW - 1000);
  // the first device of all: no file yet
  assert(core.fromLampa({}, fav, {}, [], NOW, '', '').history.every((e) => e[0] < NOW - 29 * DAY));
  console.log('gdrive first sync: ok');
}
