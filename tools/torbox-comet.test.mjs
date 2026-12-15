import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const src = read('torbox-lampa-plugin.js');
const R = new Function(slice(src, 'comet') + '\nreturn StreamsRows;')();

// The native's TorBoxRowsTest.testComet / testDedupe (LampaX b3a8735), made-up streams shaped as Comet sends them with a key
const A = '9c1cf8aa4f0a00fda70d149238e7d0fe0b352a00';
const B = '1'.repeat(40);
const streams = R.cometStreams([
  {
    name: '[TB⚡] Comet 2160p',
    description: '📄 Dune.2160p.REMUX.HDR.mkv\n📹 hevc • HDR\n💾 62.9 GB 🔎 Comet|TorBox|toloka\n🌎/🇬🇧/🇷🇺',
    behaviorHints: { bingeGroup: 'comet|torbox|' + A, filename: 'Dune.2160p.REMUX.HDR.mkv' },
    url: 'https://comet.example/CFG/playback/' + A + '/0/0/n/n'
  },
  {
    name: '[TB⬇️] Comet 480p',
    description: '📄 Dune.480p.mp4\n💾 250.0 MB 🔎 Comet|StremThru',
    behaviorHints: { bingeGroup: 'comet|torbox|' + B, filename: 'Dune.480p.mp4' },
    url: 'https://comet.example/CFG/playback/' + B + '/0/0/n/n'
  }
]);
assert.strictEqual(streams[0].title, 'Dune.2160p.REMUX.HDR.mkv\n👤 0 💾 62.9 GB ⚙️ Comet|TorBox|toloka\n🌎/🇬🇧/🇷🇺\n📹 hevc • HDR');
assert.strictEqual(streams[1].url, undefined, 'an uncached release goes through TorBox');
assert(streams[0].url.includes('/playback/'), 'a cached one plays by Comet\'s link');
assert.strictEqual(R.bytesOf(streams[0].title), 62.9e9);

// config: the native's key order and values
const cfg = (k) => JSON.parse(Buffer.from(R.cometConfig(k), 'base64').toString('utf8'));
assert.deepStrictEqual(Object.keys(cfg('K')), ['maxResultsPerResolution', 'maxSize', 'cachedOnly', 'removeTrash', 'deduplicateStreams', 'enableTorrent', 'debridServices', 'languages']);
assert.deepStrictEqual(cfg('K-1').debridServices, [{ service: 'torbox', apiKey: 'K-1' }]);
assert.strictEqual(cfg('K-1').maxResultsPerResolution, 50);
assert.strictEqual(cfg('K-1').enableTorrent, false);
assert.deepStrictEqual(cfg('').debridServices, []);
assert.strictEqual(cfg('').enableTorrent, true);
assert.deepStrictEqual(cfg('').languages, { required: [], allowed: ['en', 'ru'], exclude: [], preferred: ['ru'] });

// dedupe: the same file and size once, the playable copy kept
const a = { Title: 'Dune', _filename: 'Dune.mkv', _bytes: 62.93e9, _directUrl: '' };
const b = { Title: 'Dune', _filename: 'dune.MKV', _bytes: 62.9e9, _directUrl: 'https://x/p' };
const other = { Title: 'Dune', _filename: 'Dune.mkv', _bytes: 4e9, _directUrl: '' };
const d = R.dedupe(new Map([['a', a], ['b', b], ['o', other]]));
assert.deepStrictEqual([...d.keys()], ['b', 'o']);
assert.strictEqual(d.get('b'), b);

// merge: Torrentio's row keeps its own, Comet's fills name, index and link; new hashes are added
const m = R.merge(new Map([['h', { Title: 'T', _filename: '', _fileIdx: null, _directUrl: '' }]]), new Map([['h', { Title: 'C', _filename: 'f', _fileIdx: 2, _directUrl: 'u' }], ['n', { Title: 'N' }]]));
assert.deepStrictEqual(m.get('h'), { Title: 'T', _filename: 'f', _fileIdx: 2, _directUrl: 'u' });
assert.strictEqual(m.get('n').Title, 'N');
