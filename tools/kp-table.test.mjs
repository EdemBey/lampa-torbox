// online_mod.js kpByTable: our own tables of Kinopoisk ids, one request a file for all the sources that ask at once
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const asked = [];
let reply;
let now = 1e12;
const Lampa = { Reguest: function () { this.timeout = () => {}; this.silent = this.native = (url, ok, fail) => { asked.push(url); reply = { ok, fail }; }; } };
let server = 'http://s';
const { kpByTable, kpByHelper } = new Function('Lampa', 'Date', 'helperServer', 'helperToken', slice(read('online_mod.js'), 'kp-table') + '\nreturn { kpByTable, kpByHelper };')(Lampa, { now: () => now }, () => server, () => '');
const got = [];
const ask = (imdb_id) => kpByTable({ imdb_id }, (id) => got.push(id));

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

// by the TMDB number first, films and series apart; what is not there, by the IMDb one
got.length = asked.length = 0;
now += 120001;
const card = (movie) => kpByTable(movie, (id) => got.push(id));
card({ id: 603, title: 'x', imdb_id: 'tt0000042' });
assert.deepEqual(asked, ['https://edembey.github.io/kp-mirror/m/603.json']);
reply.ok({ 603: 301 });
card({ id: 603, name: 'x', source: 'cub', imdb_id: 'tt0000042' });
assert.match(asked[1], /\/t\/603\.json$/);
reply.ok({});
assert.match(asked[2], /\/i\/042\.json$/);
reply.ok({ 42: 7 });
card({ id: 603, title: 'x', source: 'kp' }); // not TMDB's number
assert.deepEqual(got, [301, 7, 0]);
assert.equal(asked.length, 3);

// the helper: one question for all the sources; without a helper none
got.length = asked.length = 0;
const show = { id: 337738, name: 'Severe Luxury', imdb_id: 'tt52720249', first_air_date: '2026-11-13', source: 'tmdb' };
const help = (movie) => kpByHelper(movie, 'Люкс', (id) => got.push(id));
help(show);
help(show);
assert.deepEqual(asked, ['http://s/kp?type=tv&imdb=tt52720249&tmdb=337738&name=' + encodeURIComponent('Люкс') + '&year=2026']);
reply.ok({ kp: 12643436 });
help(show);
assert.deepEqual(got.splice(0), [12643436, 12643436, 12643436]);
help({ id: 5, title: 'x', source: 'kp' });
assert.match(asked[1], /type=movie&imdb=&tmdb=&/); // not TMDB's number
reply.fail();
server = '';
help(show);
assert.deepEqual(got, [0, 0]);
assert.equal(asked.length, 2);
console.log('kp-table ok');
