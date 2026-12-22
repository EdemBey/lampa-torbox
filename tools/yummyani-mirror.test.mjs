// yummyani.js reads YummyAnime only from the static mirror: URL -> mirror file, list paging, videos, and a miss is a miss (no other request).
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = readFileSync(fileURLToPath(new URL('../plugin/yummyani.js', import.meta.url)), 'utf8');
const i = src.indexOf('  var cache = {};'), j = src.indexOf('  function yearOf');
assert(i > 0 && j > i);
const requested = [];
let files = {};
const Lampa = { Reguest: function () {
  this.timeout = () => {};
  this.silent = (url, ok, fail) => { requested.push(url); const f = url.replace('https://edembey.github.io/yani-mirror/', ''); Promise.resolve().then(() => (f in files && url.startsWith('https://edembey') ? ok(files[f]) : fail())); };
} };
const m = new Function('Lampa', src.slice(i, j) + '; return { get, mirrorPlan, listFile, videosFile, recsFile, indexFile, recordFile, MIRROR_LIST_CHUNK };')(Lampa);
const ask = (path, fresh) => new Promise((r) => m.get(path, (v) => r({ hit: v }), () => r({ miss: true }), fresh));
const rows = (n, from = 0) => Array.from({ length: n }, (_, k) => ({ anime_id: from + k, anime_url: 'u' + (from + k) }));

// plan: numeric record -> id index, videos, list chunks
assert.deepStrictEqual(m.mirrorPlan('/anime/5/videos'), { kind: 'videos', file: m.videosFile(5), key: '5' });
assert.match(m.videosFile(5), /^v\/\d{4}\.json$/);
assert.strictEqual(m.mirrorPlan('/anime/123?need_videos=false').file, 'i/id/23.json');
const q = 'status=ongoing&sort=views&sort_forward=false';
assert.strictEqual(m.mirrorPlan(`/anime?limit=20&offset=140&${q}`).file, 'l/status-ongoing-sort-views-sort_forward-false.1.json');
assert.strictEqual(m.mirrorPlan(`/anime?limit=20&${q}`).file, 'l/status-ongoing-sort-views-sort_forward-false.0.json');

files = {
  [m.listFile(q, 0)]: rows(100), [m.listFile(q, 100)]: rows(30, 100),
  [m.videosFile(5)]: { 5: { v: [{ number: '1', data: { player: 'Kodik', dubbing: 'AniDUB' }, skips: { opening: { time: 1, length: 2 }, ending: null } }], _t: 1 }, 1029: { v: [], _t: 1 } },
  [m.recsFile(7)]: { 7: { ai: [], users: [{ anime_id: 9 }], _t: 1 } },
  [m.indexFile('id', 7)]: { 7: 'seven' }, [m.indexFile('kp', 42)]: { 42: 'seven' },
  [m.recordFile('seven')]: { seven: { anime_id: 7, anime_url: 'seven', description: 'd' } }
};
// pages of 20 across the whole list, the last one short, then the end: an empty list, not an error
const page = async (offset) => (await ask(`/anime?limit=20&offset=${offset}&${q}`)).hit;
assert.deepStrictEqual((await page(0)).map((a) => a.anime_id), rows(20).map((a) => a.anime_id));
assert.deepStrictEqual((await page(80)).map((a) => a.anime_id), rows(20, 80).map((a) => a.anime_id));
assert.strictEqual((await page(100))[0].anime_id, 100);
assert.strictEqual((await page(120)).length, 10);
assert.deepStrictEqual(await page(140), []);
// videos, recommendations, records by id / kp id
assert.strictEqual((await ask('/anime/5/videos')).hit[0].skips.opening.length, 2);
assert.deepStrictEqual((await ask('/anime/1029/videos')).hit, []);
assert.deepStrictEqual(await ask('/anime/6/videos'), { miss: true });
assert.deepStrictEqual((await ask('/anime/7/recommendations?from_ai=true')).hit, []);
assert.strictEqual((await ask('/anime/7/recommendations?from_ai=false')).hit[0].anime_id, 9);
assert.strictEqual((await ask('/anime/7?need_videos=false')).hit.description, 'd');
assert.strictEqual((await ask('/anime?limit=1&kp_ids=42')).hit[0].anime_url, 'seven');
// a miss is a miss, and nothing but the mirror is ever asked
assert.deepStrictEqual(await ask('/anime?limit=1&kp_ids=43'), { miss: true });
assert.deepStrictEqual(await ask('/anime/nothere?need_videos=false'), { miss: true });
assert.deepStrictEqual(await ask('/anime?limit=5&q=frieren'), { miss: true });
assert(requested.length && requested.every((u) => u.startsWith('https://edembey.github.io/yani-mirror/')), requested.join('\n'));
assert(!/api\.yani\.tv|yummyani\.me|\/yani\b/.test(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), 'a live API address is left in yummyani.js');
console.log('yummyani-mirror ok');
