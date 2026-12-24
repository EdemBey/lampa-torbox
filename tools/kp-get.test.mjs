// Kinopoisk's API that takes the connection and never answers holds a source up once, not at every question
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const asked = [];
let answer;
let now = 1e12;
const net = { timeout(ms) { assert.ok(ms <= 6000); }, silent(url, ok, fail) { asked.push(url); answer(ok, fail); } };
const get = new Function('network$4', 'Utils', 'atob', 'Date', 'setTimeout', 'var total_cnt = 0, proxy_cnt = 0, good_cnt = 0;\n' + slice(read('online_mod.js'), 'kp-get') + '\nreturn get;')(
  net, { decodeSecret: () => 'k' }, () => '', { now: () => now }, (f) => f());
const ask = () => { let r; get('api/x', (json) => { r = json; }, () => { r = 'failed'; }); return r; };

answer = (ok, fail) => fail({ status: 0, statusText: 'timeout' }, 'timeout');
assert.equal(ask(), 'failed');
assert.equal(ask(), 'failed');
assert.equal(asked.length, 1);
// asked again two minutes later
now += 120001;
answer = (ok) => ok({ items: [1] });
assert.deepEqual(ask(), { items: [1] });
assert.equal(asked.length, 2);
// a refusal is an answer: the next question is asked
answer = (ok, fail) => fail({ status: 404, statusText: 'error' }, 'error');
ask();
ask();
assert.equal(asked.length, 4);
console.log('kp-get ok');
