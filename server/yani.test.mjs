import assert from 'node:assert';
import { yaniTarget, readCapped } from './yani.mjs';

assert.equal(yaniTarget('/yani/search', '?q=%D0%A4&limit=10'), 'https://old.yummyani.me/api/search?q=%D0%A4&limit=10');
assert.equal(yaniTarget('/yani/anime/frieren', '?need_videos=false'), 'https://old.yummyani.me/api/anime/frieren?need_videos=false');
assert.equal(yaniTarget('/yani/anime/12/recommendations', '?from_ai=true'), 'https://old.yummyani.me/api/anime/12/recommendations?from_ai=true');
assert.equal(yaniTarget('/yani/anime/x', ''), 'https://old.yummyani.me/api/anime/x');
for (const bad of ['/yani', '/yani/', '/yaniX/a', '/yani/../etc', '/yani//evil.com/x', '/yani/a b', '/other/a', '/yani/@evil.com', '/yani/a:80']) assert.equal(yaniTarget(bad, ''), null, bad);
assert.equal(yaniTarget('/yani/a', '?q=1 2'), null);
let pulled = 0;
const stream = new ReadableStream({ pull(c) { pulled++; c.enqueue(new Uint8Array(10)); } });
assert.equal(await readCapped(stream, 25), null);
assert.ok(pulled < 10, 'stops reading at the cap');
assert.equal((await readCapped(new Response('{"a":1}').body, 100)).toString(), '{"a":1}');
assert.equal((await readCapped(null, 10)).length, 0);
console.log('yani OK');
