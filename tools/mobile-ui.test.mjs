import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { standard, foreignBar, historyDays, episodesOf, dayOf } = new Function(slice(read('mobile_ui.js'), 'mobile-core') + '\nreturn { standard, foreignBar, historyDays, episodesOf, dayOf };')();

// a grid only for rows of Lampa's own cards
assert(standard(['card selector layer--visible', 'card selector', 'card-more selector']));
assert(standard(['card-episode selector layer--visible', 'card-episode selector']));
assert(!standard([]));
assert(!standard(['card selector', 'my-plugin-tile selector']));
assert(!standard(['cardx', 'card']));
// wide cards of other plugins keep their own row
assert(!standard(['card card--wide selector', 'card card--wide selector']));
// a bottom bar another plugin rebuilt is left alone
assert(!foreignBar(['back', 'main', 'search', 'settings'], false));
assert(!foreignBar(['back', 'main', 'lxm_shots', 'search', 'lxm_history', 'settings'], false));
assert(foreignBar(['main', 'movie', 'tv', 'search'], false)); // navigation_bar.js copies the menu's items
assert(foreignBar(['back', 'main', 'search', 'settings'], true)); // tricks NavyBar hides it
// History by day: each title once, on the day of its last play, newest first; the undated last, in Lampa's order
const at = (d, h) => new Date(2026, 11, d, h).getTime();
const roads = {
  a: { card: 'tv_1', season: 2, episode: 3, percent: 100, time: 3000, updated: at(15, 20) },
  b: { card: 'tv_1', season: 2, episode: 4, percent: 40, time: 1200, updated: at(15, 21) },
  c: { card: 'tv_1', season: 2, episode: 2, percent: 100, time: 3000, updated: at(12, 21) }, // an earlier day: not shown
  d: { card: 'movie_7', percent: 62, time: 600, updated: at(14, 23) },
  e: { card: 'movie_9', percent: 0, time: 0, updated: at(15, 23) }, // a mark taken back to the start is no play
  f: 55, // Lampa's old format: a bare percent, no date
  g: { card: 'movie_404', percent: 50, time: 5, updated: at(15, 1) } // not in the history: not shown
};
const days = historyDays(['movie_8', 'movie_9', 'movie_7', 'tv_1', 'movie_5'], roads, { movie_5: at(14, 9), movie_7: at(13, 1) });
assert.deepStrictEqual(days.map((d) => [d.day, d.items.map((i) => i.key)]), [
  [dayOf(at(15, 0)), ['tv_1']],
  [dayOf(at(14, 0)), ['movie_7', 'movie_5']],
  [0, ['movie_8', 'movie_9']]
]);
assert.deepStrictEqual(days[0].items[0].marks.map((m) => m.hash), ['b', 'a']);
assert.strictEqual(days[1].items[1].marks.length, 0); // dated by the log alone
assert.strictEqual(episodesOf(days[0].items[0].marks), 'S2 E3, E4');
const ep = (season, episode) => ({ road: { season, episode } });
assert.strictEqual(episodesOf([ep(1, 6)]), 'S1 E6');
assert.strictEqual(episodesOf([ep(1, 7), ep(1, 5), ep(1, 6)]), 'S1 E5–E7');
assert.strictEqual(episodesOf([ep(2, 1), ep(1, 9)]), 'S2 E1'); // two seasons in a day: the newest
assert.strictEqual(episodesOf([{ road: {} }]), ''); // a film
console.log('mobile-ui OK');
