import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { playlistAround } = new Function(slice(read('online_mod.js'), 'playlist-around') + '\nreturn { playlistAround };')();
const eps = Array.from({ length: 40 }, (_, i) => ({ title: 'E' + (i + 1), url: 'u' + (i + 1) }));
const nums = (l) => l.map((e) => +e.title.slice(1));

// LampaX OnlineList.playlist: max around the pressed one, as many before as after where the season allows
assert.deepStrictEqual(nums(playlistAround(eps, eps[19], 5)), [18, 19, 20, 21, 22]);
assert.deepStrictEqual(nums(playlistAround(eps, eps[0], 5)), [1, 2, 3, 4, 5]);
assert.deepStrictEqual(nums(playlistAround(eps, eps[39], 5)), [36, 37, 38, 39, 40]);
assert.deepStrictEqual(nums(playlistAround(eps, eps[9], 1)), [10]);
assert.strictEqual(playlistAround(eps, eps[9], 0).length, 40); // unlimited
assert.strictEqual(playlistAround(eps.slice(0, 3), eps[1], 25).length, 3);
// first matched by url and title when it is a copy
assert.deepStrictEqual(nums(playlistAround(eps, { title: 'E30', url: 'u30' }, 3)), [29, 30, 31]);
assert.strictEqual(playlistAround(null, eps[0], 5), null);
console.log('playlist-around OK');
