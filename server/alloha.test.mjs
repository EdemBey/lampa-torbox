import assert from 'node:assert';
// No curl at this path, so signing fails at once, the way a refused renewal does.
process.env.CURL_IMPERSONATE = '/nonexistent/curl-impersonate';
const { recoverOnce, searchQuery, searchAnswer } = await import('./alloha.mjs');

// /search: the plugin's onomovie query, Alloha's answer back in onomovie's shape
assert.strictEqual(searchQuery(new URLSearchParams('kinopoisk=361')), 'kp=361');
assert.strictEqual(searchQuery(new URLSearchParams('imdb=tt0137523')), 'imdb=tt0137523');
assert.strictEqual(searchQuery(new URLSearchParams('imdb=x&y')), '');
assert.strictEqual(searchQuery(new URLSearchParams('kinopoisk=1&x')), 'kp=1');
assert.deepStrictEqual(searchAnswer('{"status":"success","data":{"iframe":"https://a.stravers.live/?token_movie=m&token=t"}}'),
  { data: [{ type: 'Alloha', iframeUrl: 'https://a.stravers.live/?token_movie=m&token=t' }] });
assert.deepStrictEqual(searchAnswer('{"status":"error","error_info":"not movie"}'), { data: [] });
assert.deepStrictEqual(searchAnswer('junk'), { data: [] });

const s = { info: { src: 'https://x.stravers.live/e/1', origin: 'https://x.stravers.live', id: '1' } };
// A failed recovery must reject, or the caller's backoff between tries never runs.
await assert.rejects(recoverOnce('k', s));
// ...and it must not start the quiet window: the next try signs again instead of passing as recovered.
await assert.rejects(recoverOnce('k', s));
console.log('alloha ok');
// The file's housekeeping timer would keep the test process alive.
process.exit(0);
