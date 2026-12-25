// online_mod.js dddIds: the TMDB numbers handed to the DDD player for its subtitle search
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = readFileSync(fileURLToPath(new URL('../plugin/online_mod.js', import.meta.url)), 'utf8');
const from = src.indexOf('// @module ddd-ids'), to = src.indexOf('// @end ddd-ids');
assert(from > 0 && to > from, 'dddIds not found in plugin/online_mod.js');
const dddIds = new Function(src.slice(from, to) + 'return dddIds;')();

const show = { id: 1396, name: 'Show', source: 'tmdb' };
assert.deepStrictEqual(dddIds(show, [
  { url: 'a', title: 'S2 / Серия 3' }, {}, { url: 'b', season: 2, episode: 4 },
  { url: 'c', season: 21, episode: 1112, timeline: { card: 'tv_1396', season: 22, episode: 24 } }, { url: 'd', title: 'x' },
]), {
  0: { tmdb: 1396, type: 'tv', season: 2, episode: 3 }, 1: { tmdb: 1396, type: 'tv', season: 2, episode: 4 },
  2: { tmdb: 1396, type: 'tv', season: 22, episode: 24 },
});
assert.deepStrictEqual(dddIds({ id: 603, title: 'The Matrix' }, [{ url: 'a' }]), { 0: { tmdb: 603, type: 'movie' } });
// yani's own id is not TMDB's
assert.strictEqual(dddIds({ id: 5768, source: 'yani', name: 'A' }, [{ url: 'a', season: 1, episode: 1 }]), null);
assert.deepStrictEqual(dddIds({ id: 5768, source: 'yani', name: 'A', tmdb: { id: 7, method: 'movie' } }, [{ url: 'a' }]), { 0: { tmdb: 7, type: 'movie' } });
assert.strictEqual(dddIds({ id: 42, source: 'kp', title: 'K' }, [{ url: 'a' }]), null);
console.log('ddd ids: ok');
