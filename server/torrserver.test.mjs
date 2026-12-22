import assert from 'node:assert';
import { torrserverTarget, bodyAllowed, mergeSets, defaultsFor, handleTorrserver } from './torrserver.mjs';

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
assert.equal(torrserverTarget(B, '/ts/gst'), null);
// a GET with an http link is refused before TorrServer fetches it
let denied = {};
const res = { writeHead(code) { denied.code = code; }, end(msg) { denied.msg = msg; }, on() {} };
assert.equal(handleTorrserver({ method: 'GET', headers: {} }, res, new URL('http://x/ts/stream?link=http://192.168.1.1/x.torrent'), 'http://127.0.0.1:1'), true);
assert.equal(denied.code, 403);
console.log('torrserver paths OK');

assert.equal(bodyAllowed('/torrents', '{"action":"add","link":"magnet:?xt=urn:btih:dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c"}'), true);
assert.equal(bodyAllowed('/torrents', '{"action":"add","link":"dd8255ecdc7ca55fb0bbf81323d87062db1f6d1c"}'), true);
assert.equal(bodyAllowed('/torrents', '{"action":"add","link":"http://192.168.1.1/x.torrent"}'), false);
assert.equal(bodyAllowed('/torrents', '{"action":"get","hash":"x"}'), true);
assert.equal(bodyAllowed('/settings', '{"action":"get"}'), true);
assert.equal(bodyAllowed('/settings', '{"action":"set","sets":{}}'), true); // what is set is decided by mergeSets
assert.equal(bodyAllowed('/settings', '{"action":"set"}'), false);
// only the allowed keys, in their bounds, go into the current settings
const cur = { CacheSize: 64 << 20, ConnectionsLimit: 25, PreloadCache: 50, ReaderReadAHead: 95, TorrentsSavePath: '/x', EnableDLNA: false };
assert.deepEqual(mergeSets(cur, { CacheSize: 256 << 20, ConnectionsLimit: 100, TorrentsSavePath: '/etc', EnableDLNA: true }), { ...cur, CacheSize: 256 << 20, ConnectionsLimit: 100 });
assert.equal(mergeSets(cur, { CacheSize: 1 }), null); // out of bounds: nothing
assert.equal(mergeSets(cur, { PreloadCache: '50' }), null); // not a number
assert.equal(mergeSets(null, { CacheSize: 256 << 20 }), null);
// first start: cache, connections and the peers' port; later only a port still random; a chosen value stays
const d = defaultsFor({ ...cur, PeersListenPort: 0 });
assert.deepEqual([d.CacheSize >> 20, d.ConnectionsLimit, d.PeersListenPort, d.TorrentsSavePath], [256, 100, 6881, '/x']);
assert.equal(defaultsFor(d), null);
assert.deepEqual(defaultsFor({ ...cur, CacheSize: 128 * 2 ** 20, PeersListenPort: 0 }), { ...cur, CacheSize: 128 * 2 ** 20, PeersListenPort: 6881 });
assert.equal(bodyAllowed('/torrents', 'not json'), false);
console.log('torrserver bodies OK');
