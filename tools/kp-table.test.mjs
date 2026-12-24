// online_mod.js kpByImdb: our own table of Kinopoisk ids, one request a file for all the sources that ask at once
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const asked = [];
let reply;
let now = 1e12;
const Lampa = { Reguest: function () { this.timeout = () => {}; this.silent = (url, ok, fail) => { asked.push(url); reply = { ok, fail }; }; } };
const kpByImdb = new Function('Lampa', 'Date', slice(read('online_mod.js'), 'kp-table') + '\nreturn kpByImdb;')(Lampa, { now: () => now });
const got = [];
const ask = (imdb) => kpByImdb(imdb, (id) => got.push(id));

ask('tt0133093');
ask('tt0133093');
assert.deepEqual(asked, ['https://edembey.github.io/kp-mirror/i/997.json']);
reply.ok({ 133093: 301 });
ask('tt0133093');
ask('tt' + (997 + 1024)); // the same file, a title it lacks
assert.deepEqual(got.splice(0), [301, 301, 301, 0]);
assert.equal(asked.length, 1);
// the file's name: three digits, four from 1000
ask('tt0000005');
reply.fail();
ask('tt0000005'); // not asked for two minutes, then again: no answer is not «none»
assert.equal(asked.length, 2);
now += 120001;
ask('tt0000005');
ask('tt0001023');
assert.deepEqual(asked.slice(1).map((u) => u.split('/').pop()), ['005.json', '005.json', '1023.json']);
ask('');
ask(undefined);
assert.deepEqual(got, [0, 0, 0, 0]);
console.log('kp-table ok');
