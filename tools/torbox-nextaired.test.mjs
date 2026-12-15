import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

// LampaX's LocalMine.Show.after (029fbef): the aired episode after the one watched
const n = new Function(slice(read('torbox-lampa-plugin.js'), 'nextaired') + '\nreturn NextAired;')();
const seasons = [{ season: 0, episodes: 3 }, { season: 1, episodes: 10 }, { season: 2, episodes: 8 }, { season: 4, episodes: 5 }];
const last = { season_number: 2, episode_number: 3 };

assert.deepStrictEqual(n.after(seasons, last, 1, 4), { season: 1, episode: 5 });
assert.deepStrictEqual(n.after(seasons, last, 1, 10), { season: 2, episode: 1 }); // a season's last: the next season's first
assert.deepStrictEqual(n.after(seasons, last, 2, 2), { season: 2, episode: 3 });
assert.strictEqual(n.after(seasons, last, 2, 3), null); // not aired yet
assert.strictEqual(n.after(seasons, { season_number: 4, episode_number: 1 }, 2, 8)?.season, 4); // a skipped season number
assert.strictEqual(n.after(seasons, last, 4, 5), null); // the last of all
assert.strictEqual(n.after(seasons, last, 9, 1), null); // season unknown
assert.strictEqual(n.after(seasons, null, 1, 1), null); // nothing aired known
console.log('torbox-nextaired OK');
