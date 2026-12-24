import assert from 'node:assert';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
// A stand-in curl: logs the url it was handed (always the last argument), refuses host x.* the way a failed
// renewal does, signs /sarn and /vorf for any other host, and answers 404 for the player page.
const dir = mkdtempSync(join(tmpdir(), 'alloha-test-'));
const fake = join(dir, 'curl');
const log = join(dir, 'urls');
writeFileSync(log, '');
writeFileSync(fake, `#!/usr/bin/env node
const u = process.argv[process.argv.length - 1];
require('fs').appendFileSync(${JSON.stringify(log)}, u + '\\n');
if (/^https:\\/\\/x\\./.test(u)) { console.error('refused'); process.exit(1); }
const out = (s, b) => process.stdout.write('HTTP/1.1 ' + s + '\\r\\n\\r\\n' + b);
if (/\\/sarn$/.test(u)) out('200 OK', '{"nonce":"n","uap":"u","challenge":"c"}');
else if (/\\/vorf$/.test(u)) out('200 OK', '{"token":"g"}');
else out('404 Not Found', '');
`, { mode: 0o755 });
process.env.CURL_IMPERSONATE = fake;
const { recoverOnce, searchQuery, searchAnswer, nameCards, isApiAnswer, trackOf, tokenFor } = await import('./alloha.mjs');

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
assert.deepStrictEqual(nameCards('{"status":"success","data":[{"name":"Тяжёлый люкс","original_name":"Тяжёлый люкс","year":2026,"id_kp":12643436,"id_imdb":null,"category":"Сериал"},{"name":"no id"}]}'),
  [{ kp_id: 12643436, imdb_id: '', title: 'Тяжёлый люкс', orig_title: 'Тяжёлый люкс', year: '2026', serial: true }]);
assert.deepStrictEqual(nameCards('{"status":"error"}'), []);
assert.deepStrictEqual(nameCards('junk'), []);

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

// Recovery re-signs with the session's own voice: info.src is whichever voice resolved the episode first.
const pages = () => readFileSync(log, 'utf8').split('\n').filter((u) => u && !/\/(sarn|vorf)$/.test(u));
const voiceA = 'https://y.stravers.live/e?token_movie=m&token=t&audio=A';
const voiceB = voiceA.replace('audio=A', 'audio=B');
await assert.rejects(recoverOnce('k2', { src: voiceB, q: '1080', info: { src: voiceA, origin: 'https://y.stravers.live', id: '1' } }));
assert.deepStrictEqual(pages(), [voiceB]);

// curl is handed the url the allow-list checked: WHATWG turns the backslash into a slash, so the host stays stravers.live.
const evil = 'https://y.stravers.live\\@192.168.1.1:8443/admin?token_movie=z&token=t';
await assert.rejects(recoverOnce('k3', { src: evil, q: '1080', info: { src: evil, origin: 'https://y.stravers.live', id: '1' } }));
const sent = pages().pop();
assert.strictEqual(sent, new URL(evil).href);
assert.strictEqual(new URL(sent).hostname, 'y.stravers.live');
assert.ok(!sent.includes('\\'));

// A CORS preflight is answered for every path, /ts and /smart (early handlers that proxy) included.
const port = await new Promise((ok) => { const n = net.createServer().listen(0, () => { const p = n.address().port; n.close(() => ok(p)); }); });
const child = spawn(process.execPath, [new URL('./alloha.mjs', import.meta.url).pathname], { env: { ...process.env, PORT: String(port), TORRSERVER: '' }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((ok) => child.stdout.once('data', ok));
try {
for (const path of ['/ts/torrents', '/smart/source', '/qualities']) {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } });
  assert.strictEqual(r.status, 204, path);
  assert.strictEqual(r.headers.get('access-control-allow-origin'), '*', path);
  assert.strictEqual(r.headers.get('access-control-allow-headers'), 'content-type', path);
}
} finally { child.kill(); }
console.log('alloha ok');
// The file's housekeeping timer would keep the test process alive.
process.exit(0);
