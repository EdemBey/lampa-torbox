import assert from 'node:assert';
import { torrserverTarget, bodyAllowed } from './torrserver.mjs';

const B = 'http://torrserver:8090';
assert.equal(torrserverTarget(B, '/ts/echo'), 'http://torrserver:8090/echo');
assert.equal(torrserverTarget(B + '/', '/ts/stream/a.mkv', '?link=abc&index=1&play'), 'http://torrserver:8090/stream/a.mkv?link=abc&index=1&play');
assert.equal(torrserverTarget(B, '/ts/ffp/abc/2'), 'http://torrserver:8090/ffp/abc/2');
assert.equal(torrserverTarget(B, '/tsx/echo'), null);
assert.equal(torrserverTarget('', '/ts/echo'), null);
assert.equal(torrserverTarget(undefined, '/ts/echo'), null);
// not what Lampa uses: shutdown, uploads, the web UI
assert.equal(torrserverTarget(B, '/ts/shutdown'), null);
assert.equal(torrserverTarget(B, '/ts/torrent/upload'), null);
assert.equal(torrserverTarget(B, '/ts'), null);
assert.equal(torrserverTarget(B, '/ts/streamx'), null);
console.log('torrserver paths OK');

assert.equal(bodyAllowed('/torrents', '{"action":"add","link":"magnet:?xt=urn:btih:dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c"}'), true);
assert.equal(bodyAllowed('/torrents', '{"action":"add","link":"dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c"}'), true);
assert.equal(bodyAllowed('/torrents', '{"action":"add","link":"http://192.168.1.1/x.torrent"}'), false);
assert.equal(bodyAllowed('/torrents', '{"action":"get","hash":"x"}'), true);
assert.equal(bodyAllowed('/settings', '{"action":"get"}'), true);
assert.equal(bodyAllowed('/settings', '{"action":"set","sets":{}}'), false);
assert.equal(bodyAllowed('/torrents', 'not json'), false);
console.log('torrserver bodies OK');
