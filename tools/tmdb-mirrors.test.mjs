import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const makeMirrors = new Function(slice(read('tmdb_mirrors.js'), 'tmdb-mirrors-core') + '\nreturn makeMirrors;')();
const KNOWN = /^(https?:\/\/)(image\.tmdb\.org\/|(?:[a-z]+\.)?imagetmdb\.[a-z.]+\/)/;
const A = 'http://image.tmdb.org/t/p/w300/a.jpg?email=';
function make(last = '') {
  const t = { asked: [], won: [], later: [], now: 0 };
  t.m = makeMirrors({
    known: KNOWN, limit: 5, id: (u) => u.split('?')[0], hosts: ['image.tmdb.org/', 'imagetmdb.com/', 'nl.imagetmdb.com/'], last,
    probe: (h, done) => t.asked.push([h, done]), won: (h) => t.won.push(h), now: () => t.now, later: (f) => t.later.push(f),
  });
  t.answer = (h, ok) => t.asked.filter((a) => a[0] === h).pop()[1](ok);
  return t;
}

// The first whole answer wins; a later one changes nothing
let t = make();
assert.strictEqual(t.m.url(A), A, 'before it: Lampa\'s own');
t.m.run(true);
assert.strictEqual(t.asked.length, 3);
t.answer('image.tmdb.org/', false);
t.answer('nl.imagetmdb.com/', true);
t.answer('imagetmdb.com/', true);
assert.deepStrictEqual(t.won, ['nl.imagetmdb.com/']);
assert.strictEqual(t.m.url(A), 'http://nl.imagetmdb.com/t/p/w300/a.jpg?email=');
assert.strictEqual(t.m.url('https://imagetmdb.cub.best/t/p/w300/a.jpg'), 'https://nl.imagetmdb.com/t/p/w300/a.jpg');
assert.strictEqual(t.m.url('http://image.tmdb.org/t/p/w300//a.jpg'), 'http://nl.imagetmdb.com/t/p/w300/a.jpg');
// Someone's own proxy and other sites' pictures stay
for (const u of ['http://my.proxy/http://image.tmdb.org/t/p/w300/a.jpg', 'https://example.com/a.jpg', '']) assert.strictEqual(t.m.url(u), u);

// The last winner is used at once and runs alone first; the others start after it
t = make('imagetmdb.com/');
assert(t.m.url(A).startsWith('http://imagetmdb.com/'));
t.m.run(true);
assert.deepStrictEqual(t.asked.map((a) => a[0]), ['imagetmdb.com/']);
t.answer('imagetmdb.com/', true);
t.later[0]();
assert.strictEqual(t.asked.length, 1, 'it won: nobody else is asked');
t = make('imagetmdb.com/');
t.m.run(true);
t.later[0]();
t.answer('image.tmdb.org/', true);
assert(t.m.url(A).startsWith('http://image.tmdb.org/'), 'silent: another takes over');
assert.strictEqual(make('gone.example.com/').m.url(A), A, 'a mirror no longer listed');

// Nobody: what was, and the race can be run again
t = make('imagetmdb.com/');
t.m.run(true);
t.later[0]();
for (const h of ['image.tmdb.org/', 'imagetmdb.com/', 'nl.imagetmdb.com/']) t.answer(h, false);
assert(t.won.length === 0 && t.m.url(A).startsWith('http://imagetmdb.com/'));

// Five different addresses of the one in use within 20 s; the same one again, another host's an old one or those within a minute of the last race don't count
const bad = (n, host = 'imagetmdb.com') => t.m.broken(`http://${host}/t/p/w300/${n}.jpg?email=`);
const before = t.asked.length;
for (let i = 0; i < 9; i++) bad('same');
for (let i = 0; i < 9; i++) bad(i, 'nl.imagetmdb.com');
t.m.broken(undefined);
t.now = 59000;
for (let i = 0; i < 9; i++) bad('early' + i);
t.now = 80000;
for (let i = 0; i < 4; i++) bad('b' + i);
assert.strictEqual(t.asked.length, before);
bad('b4');
assert.strictEqual(t.asked.length, before + 3, 'all at once: no lead');
t.answer('nl.imagetmdb.com/', true);
assert(t.m.url(A).startsWith('http://nl.imagetmdb.com/'));
console.log('tmdb-mirrors ok');
