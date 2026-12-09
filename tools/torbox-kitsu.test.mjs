import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

// LampaX's TorBoxRowsTest.testKitsu: an anime's torrents asked by Kitsu's id too
const k = new Function(slice(read('torbox-lampa-plugin.js'), 'kitsu') + '\nreturn Kitsu;')();

assert.strictEqual(k.url(40031), 'https://kitsu.app/api/edge/mappings?filter%5BexternalSite%5D=myanimelist/anime&filter%5BexternalId%5D=40031&include=item');
assert.strictEqual(k.of({ data: [{ type: 'mappings' }], included: [{ type: 'anime', id: '960' }] }), 960);
assert.strictEqual(k.of({}), 0);
assert.strictEqual(k.of(null), 0);

// a TMDB season is YummyAnime's TV part of the same place and size, else none
assert.strictEqual(k.malFor([24, 13], ['100', '200'], { 1: 24, 2: 13 }, 2), '200');
assert.strictEqual(k.malFor([24, 13], ['100', '200'], { 1: 24, 2: 12 }, 2), '');
assert.strictEqual(k.malFor([24, 12], ['100', '200'], { 1: 24, 2: 13 }, 1), '');
assert.strictEqual(k.malFor([24, 13], ['100', '200'], { 1: 24 }, 1), '');
assert.strictEqual(k.malFor(0, ['100'], { 1: 24 }, 1), '');
assert.strictEqual(k.malFor([8], [''], { 1: 8 }, 1), '');
assert.strictEqual(k.malFor([8], ['40031'], { 1: 8 }, 1), '40031');

// Torrentio's path: Kitsu numbers each entry's episodes from 1; a film is its episode 1, asked as a series
assert.strictEqual(k.path(960, true, 5), 'series/kitsu:960:5');
assert.strictEqual(k.path(960, false, 0), 'series/kitsu:960:1');

console.log('torbox-kitsu OK');
