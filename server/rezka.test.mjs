import assert from 'node:assert';
import { once } from 'node:events';
import http from 'node:http';
import https from 'node:https';
import { parseProxyPath, isRezkaPath, handleRezka } from './rezka.mjs';

const enc2 = '/enc2/' + encodeURIComponent(Buffer.from('param/User-Agent=okhttp%2F4.12.0/cookie_plus/param/Cookie=a%3D1%3B%20b%3D2/https://rezka.ag/ajax/login/').toString('base64')) + '/login?jacred.test';
const r1 = parseProxyPath(enc2);
assert.equal(r1.url, 'https://rezka.ag/ajax/login/');
assert.deepEqual(r1.headers, { 'User-Agent': 'okhttp/4.12.0', Cookie: 'a=1; b=2' });
assert.equal(r1.cookiePlus, true);
console.log('rezka enc2 OK');

const raw = '/param/Origin=https%3A%2F%2Frezka.ag/https://rezka.ag/ajax/get_cdn_series/?t=1';
const r2 = parseProxyPath(raw);
assert.equal(r2.url, 'https://rezka.ag/ajax/get_cdn_series/?t=1');
assert.equal(r2.cookiePlus, false);
console.log('rezka raw OK');

const evil = '/enc2/' + encodeURIComponent(Buffer.from('https://evil.com/').toString('base64'));
assert.equal(parseProxyPath(evil), null);
assert.equal(parseProxyPath('/enc2/!!!/x'), null);
console.log('rezka null OK');

assert.equal(parseProxyPath('/https://rezka.evil.com/'), null);
assert.equal(parseProxyPath('/http://rezka.ag/'), null);
assert.equal(parseProxyPath('/https://rezka.ag:8080/'), null);
assert.ok(parseProxyPath('/https://hdrezka.ag/x'));
console.log('rezka host guards OK');

assert.equal(isRezkaPath('/enc2/x'), true);
assert.equal(isRezkaPath('/page'), false);
console.log('rezka isRezkaPath OK');

// FanSerials' player page goes the same way (a browser gets no CORS from it); nothing else, not even its subdomains' lookalikes
assert.ok(parseProxyPath('/param/Referer=https%3A%2F%2Fx.test%2F/https://malsed.site/met/404900'));
assert.equal(parseProxyPath('/https://malsed.site.evil.com/met/1'), null);
assert.equal(parseProxyPath('/http://malsed.site/met/1'), null);
assert.equal(parseProxyPath('/https://evilmalsed.site/met/1'), null);
assert.ok(parseProxyPath('/https://kodikplayer.com/video/84440/e22/720p'));
assert.equal(parseProxyPath('/https://kodikplayer.com.evil.com/video/1'), null);
assert.equal(parseProxyPath('/https://cloud.kodik-storage.com/x.m3u8'), null);
// online_mod's enc form: base64('https://') then host/path
assert.equal(parseProxyPath('/enc/' + encodeURIComponent(Buffer.from('https://').toString('base64')) + '/kodikplayer.com/video/1/h/720p').url, 'https://kodikplayer.com/video/1/h/720p');
assert.equal(parseProxyPath('/enc/' + encodeURIComponent(Buffer.from('https://').toString('base64')) + '/evil.com/x'), null);
console.log('rezka fanserials OK');

// Aksor: its API and its files, with its Referer; the files are passed on byte for byte
assert.ok(parseProxyPath('/param/Referer=https%3A%2F%2Fplayer.aksor.tv%2F/https://player.aksor.tv/api/anime/1'));
assert.equal(parseProxyPath('/https://player.aksor.tv.evil.com/api'), null);
assert.equal(parseProxyPath('/https://tut-video.net/x'), null);
{
  const bytes = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  const seen = [];
  let left;
  const gone = new Promise((ok) => { left = ok; });
  const files = http.createServer((req, res) => {
    seen.push(req);
    if (req.url === '/cut') { res.write('x'); return setTimeout(() => res.destroy(), 20); }
    if (req.url === '/slow') { res.on('close', left); return res.write('x'); }
    res.writeHead(req.url === '/deleted' ? 404 : 200, { 'content-type': 'video/iso.segment' }).end(bytes);
  }).listen(0);
  const srv = http.createServer((req, res) => handleRezka(req, res)).listen(0);
  await Promise.all([once(files, 'listening'), once(srv, 'listening')]);
  const real = https.request;
  let asked;
  https.request = (url, o) => { asked = url; return http.request(`http://127.0.0.1:${files.address().port}${new URL(url).pathname}`, o); };
  const at = (path, o) => fetch(`http://127.0.0.1:${srv.address().port}/enc/` + encodeURIComponent(Buffer.from('param/Referer=https%3A%2F%2Fplayer.aksor.tv%2F/https://').toString('base64')) + '/old.tut-video.net' + path, o);
  const got = await at('/static13/a%20b/chunk.m4s');
  assert.deepEqual(Buffer.from(await got.arrayBuffer()), bytes);
  assert.equal(got.headers.get('access-control-allow-origin'), '*');
  assert.equal(got.headers.get('content-type'), 'video/iso.segment');
  assert.equal(asked, 'https://old.tut-video.net/static13/a%20b/chunk.m4s');
  assert.equal(seen[0].headers.referer, 'https://player.aksor.tv/');
  assert.equal((await at('/deleted')).status, 404);
  assert.equal((await at('/x', { method: 'HEAD' })).status, 200);
  assert.equal(seen.at(-1).method, 'HEAD');
  await assert.rejects(at('/cut').then((r) => r.text())); // cut half way: not passed off as whole
  const leave = new AbortController();
  await at('/slow', { signal: leave.signal });
  leave.abort();
  await gone; // the viewer left: the file is not fetched on
  https.request = real;
  srv.close(); files.close(); srv.closeAllConnections(); files.closeAllConnections();
}
console.log('rezka aksor OK');
