import assert from 'node:assert';
// No curl at this path, so signing fails at once, the way a refused renewal does.
process.env.CURL_IMPERSONATE = '/nonexistent/curl-impersonate';
const { recoverOnce, searchQuery, searchAnswer, isApiAnswer, trackOf, tokenFor } = await import('./alloha.mjs');

// the server's own token wins; else a sent one is used and kept, then the kept one when none is sent
assert.deepStrictEqual(tokenFor('own', 'abcdef12', ''), { token: 'own' });
assert.deepStrictEqual(tokenFor('', 'abcdef12', ''), { token: 'abcdef12', keep: 'abcdef12' });
assert.deepStrictEqual(tokenFor('', 'abcdef12', 'abcdef12'), { token: 'abcdef12' });
assert.deepStrictEqual(tokenFor('', null, 'abcdef12'), { token: 'abcdef12' });
assert.deepStrictEqual(tokenFor('', 'x&y=1', 'abcdef12'), { token: 'abcdef12' }); // not a kinobox token: not used, not kept
assert.deepStrictEqual(tokenFor('', '', ''), { token: '' });

// /search: the plugin's onomovie query, Alloha's answer back in onomovie's shape
assert.strictEqual(searchQuery(new URLSearchParams('kinopoisk=361')), 'kp=361');
assert.strictEqual(searchQuery(new URLSearchParams('imdb=tt0137523')), 'imdb=tt0137523');
assert.strictEqual(searchQuery(new URLSearchParams('imdb=x&y')), '');
assert.strictEqual(searchQuery(new URLSearchParams('kinopoisk=1&x')), 'kp=1');
assert.deepStrictEqual(searchAnswer('{"status":"success","data":{"iframe":"https://a.stravers.live/?token_movie=m&token=t"}}'),
  { data: [{ type: 'Alloha', iframeUrl: 'https://a.stravers.live/?token_movie=m&token=t' }] });
assert.deepStrictEqual(searchAnswer('{"status":"error","error_info":"not movie"}'), { data: [] });
assert.deepStrictEqual(searchAnswer('junk'), { data: [] });

// the mirror is asked unless api.alloha.tv answered its JSON
assert.ok(isApiAnswer(200, '{"status":"success"}'));
assert.ok(!isApiAnswer(200, '<html>blocked</html>'));
assert.ok(!isApiAnswer(403, '{}'));
// track_id: the asked voice's audioId, else the default's, else the first's, else '1'
const sources = [{ label: 'A', audioId: '7' }, { label: 'B', audioId: 9, default: true }, { label: 'C', audioId: null }];
assert.strictEqual(trackOf({ sources }, 'https://x/e?audio=A'), '7');
assert.strictEqual(trackOf({ sources }, 'https://x/e'), '9');
assert.strictEqual(trackOf({ sources }, 'https://x/e?audio=C'), '1');
assert.strictEqual(trackOf({ sources: [] }, 'https://x/e'), '1');

const s = { info: { src: 'https://x.stravers.live/e/1', origin: 'https://x.stravers.live', id: '1' } };
// A failed recovery must reject, or the caller's backoff between tries never runs.
await assert.rejects(recoverOnce('k', s));
// ...and it must not start the quiet window: the next try signs again instead of passing as recovered.
await assert.rejects(recoverOnce('k', s));
console.log('alloha ok');
// The file's housekeeping timer would keep the test process alive.
process.exit(0);
