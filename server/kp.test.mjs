import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { answered, idCard, kpFinder, kpQuery, nameCards, sureCard } from './kp.mjs';

const luxury = { name: 'Тяжёлый люкс', original_name: 'Тяжёлый люкс', year: 2026, id_kp: 12643436, id_imdb: null, category: 'Сериал' };
const list = (...data) => JSON.stringify({ status: 'success', data });
const none = '{"status":"error","error_info":"not movie"}';
assert.deepEqual(nameCards(list(luxury, { name: 'no id' })),
  [{ kp_id: 12643436, imdb_id: '', title: 'Тяжёлый люкс', orig_title: 'Тяжёлый люкс', year: '2026', serial: true }]);
assert.deepEqual([nameCards(none), nameCards('junk')], [[], []]);

const q = kpQuery(new URLSearchParams({ type: 'tv', imdb: 'tt52720249', tmdb: '337738', name: 'Тяжелый люкс', year: '2026' }));
const sure = (card, by = {}) => sureCard(nameCards(list(...[].concat(card))), { ...q, ...by });
assert.equal(sure(luxury), 12643436); // ё or е
assert.equal(sure(luxury, { name: 'люкс' }), 0);
assert.equal(sure(luxury, { year: 2019 }), 0);
assert.equal(sure(luxury, { year: 0 }), 0);
assert.equal(sure(luxury, { serial: false }), 0);
assert.equal(sure({ ...luxury, id_imdb: 'tt1' }), 0);
assert.equal(sure({ ...luxury, year: 2025 }), 0); // no IMDb id of its own: the very year
assert.equal(sure({ ...luxury, year: 2025, id_imdb: q.imdb }), 12643436);
assert.throws(() => answered('{"status":"error","error_info":"not valid token"}'));
answered('{"status":"error","error_info":"not movies"}');
assert.throws(() => answered('<html>'));
assert.equal(sure([luxury, { ...luxury, id_kp: 5 }]), 0); // two of them
const one = JSON.stringify({ status: 'success', data: { id_kp: 404900, seasons: { 1: {} } } });
const tv = { serial: true, imdb: 'tt0903747' };
assert.deepEqual([idCard(one, tv), idCard(one, { ...tv, serial: false }), idCard(none, tv), idCard('junk', tv)], [404900, 0, 0, 0]);
const by = (id_imdb) => JSON.stringify({ status: 'success', data: { id_kp: 404900, id_imdb, seasons: {} } });
assert.deepEqual([idCard(by('tt0903747'), tv), idCard(by('tt1'), tv), idCard(by('tt1'), { ...tv, imdb: '' })], [404900, 0, 404900]); // another IMDb id: another title
assert.equal(kpQuery(new URLSearchParams('imdb=x&tmdb=1%26kp%3D2')), null);

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'kp-')), 'sub', 'kp.json');
let asked = [];
let time = 1e12;
const ask = async (query) => { asked.push(query); return query.startsWith('list') ? list(luxury) : none; };
let find = kpFinder(file, () => time);
assert.deepEqual(await Promise.all([find(q, ask), find(q, ask)]), [12643436, 12643436]); // all sources ask at once
assert.deepEqual(asked, ['imdb=tt52720249', 'tmdb=337738', 'list=1&name=' + encodeURIComponent('Тяжелый люкс')]);
const down = async () => { throw new Error('down'); };
await new Promise((ok) => setTimeout(ok, 3300)); // written once, a moment later
find = kpFinder(file, () => time); // after a restart, with Alloha down
assert.equal(await find(q, down), 12643436);
time += 25 * 3600 * 1000;
asked = [];
assert.equal(await find(q, down), 12643436); // found by name: asked again after a day, yesterday's answer when it fails
assert.equal(await find(q, ask), 12643436);
assert.equal(asked.length, 3);
// «none» for a day; a failure or a refusal is not remembered
const other = { ...q, imdb: 'tt5', tmdb: '', name: '' };
await assert.rejects(find(other, down));
await assert.rejects(find(other, async () => '{"status":"error","error_info":"token"}'));
asked = [];
assert.equal(await find(other, ask), 0);
assert.equal(await find(other, ask), 0);
assert.equal(asked.length, 1);
time += 25 * 3600 * 1000;
assert.equal(await find(other, async () => one), 404900);
time += 300 * 24 * 3600 * 1000;
assert.equal(await find(other, down), 404900); // by its own id: for good
console.log('kp ok');
