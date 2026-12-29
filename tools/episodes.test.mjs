import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { before } = new Function(slice(read('episodes.js'), 'episodes-core') + '\nreturn { before };')();

// LampaX's TimelineTest: the earlier seasons' too, no specials
assert.deepStrictEqual(before({ 1: 2, 2: 9 }, 2, 3, 1), [[1, 1], [1, 2], [2, 1], [2, 2]]);
assert.deepStrictEqual(before({ 1: 2, 2: 9 }, 1, 1, 1), []);
// a season's number TMDB skips
assert.deepStrictEqual(before({ 1: 1, 3: 2 }, 3, 2, 1), [[1, 1], [3, 1]]);
// TMDB counts on through the seasons (One Piece S2 = 62..77): its own numbers, as Lampa's timeline has them
const op = before({ 1: 61, 2: 16, 3: 14 }, 3, 79, 78);
assert.strictEqual(op.length, 78);
assert.deepStrictEqual([op[0], op[60], op[61], op[76], op[77]], [[1, 1], [1, 61], [2, 62], [2, 77], [3, 78]]);
// ... also where the season is longer than what came before it
assert.deepStrictEqual(before({ 1: 2, 2: 100 }, 2, 4, 3), [[1, 1], [1, 2], [2, 3]]);

console.log('episodes: ok');
