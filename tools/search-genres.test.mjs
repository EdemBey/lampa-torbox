import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { GENRES, target } = new Function(slice(read('search_genres.js'), 'search-genres-core') + '\nreturn { GENRES, target };')();

// LampaX's nineteen genres, each opening somewhere: films when it has them, else series
assert.strictEqual(GENRES.length, 19);
assert.deepStrictEqual(GENRES.map((g) => g[1]).slice(0, 3), ['Action', 'Adventure', 'Animation']);
assert.deepStrictEqual(target(GENRES.find((g) => g[1] === 'Horror')), { url: 'movie', id: 27 });
assert.deepStrictEqual(target(GENRES.find((g) => g[1] === 'Kids')), { url: 'tv', id: 10762 });
assert(GENRES.every((g) => target(g).id > 0), 'every genre has a TMDB id');
assert.strictEqual(new Set(GENRES.map((g) => g[0])).size, 19, 'one name key each');
console.log('search-genres ok');
