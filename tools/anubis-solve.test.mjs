// anubisSolve: the SHA-256 nonce search runs in timer slices and finds the same nonce as before
import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = readFileSync(fileURLToPath(new URL('../plugin/online_mod.js', import.meta.url)), 'utf8');
const from = src.indexOf('    function anubisSha256Hex(ascii) {');
const to = src.indexOf('    function anubisPass(');
assert(from > 0 && to > from, 'anubis solver not found in plugin/online_mod.js');

const timers = [];
const setTimeoutStub = function (fn, ms) { timers.push(ms); setTimeout(fn, ms); };
const anubisSolve = new Function('setTimeout', src.slice(from, to) + '\nreturn anubisSolve;')(setTimeoutStub);

// difficulty 4: the answer lies in the second 20 000-nonce slice
{
  let calls = 0;
  timers.length = 0;
  const result = await new Promise(function (resolve) {
    anubisSolve({ randomData: 'anubis-test-16', difficulty: 4 }, function (solved) {
      calls++;
      resolve(solved);
    });
    assert.strictEqual(calls, 0, 'the solver must not run inline');
    assert.deepStrictEqual(timers, [0], 'the first slice is scheduled with setTimeout(..., 0)');
  });
  assert.strictEqual(calls, 1);
  assert.strictEqual(result.nonce, 20996);
  assert.strictEqual(result.hash, '000096e6ee683844ad8ea3d06149475416fd255bb389ab0ec4c367890c352db3');
  assert.strictEqual(typeof result.elapsed, 'number');
  assert.strictEqual(timers.length, 2, 'a long search takes a timer slice per 20 000 nonces');
}

// odd difficulty: an extra leading zero hex digit is required
{
  timers.length = 0;
  const result = await new Promise(function (resolve) {
    anubisSolve({ randomData: 'anubis-test-16', difficulty: 3 }, resolve);
  });
  assert.strictEqual(result.nonce, 4181);
  assert.strictEqual(result.hash, '0004bad3eb341286a93686da7885543fb0eaa95d3dff3389df4ee7717c973a3a');
  assert.strictEqual(timers.length, 1);
}

// alive() false: the search stops at the next slice and reports null
{
  let alive = true;
  const result = await new Promise(function (resolve) {
    anubisSolve({ randomData: 'anubis-test-16', difficulty: 4 }, resolve, function () { return alive; });
    alive = false;
  });
  assert.strictEqual(result, null);
}

// anubisPass: a clear() on the network during the solve (screen closed, or another request) sends no pass request
{
  const passFrom = src.indexOf('    function anubisPass(');
  const passTo = src.indexOf('    // With returnHeaders the Android bridge');
  const anubisPass = new Function('anubisSolve', 'anubisCookieFromHeaders', 'Lampa', src.slice(passFrom, passTo) + '\nreturn anubisPass;')(
    function (c, done, alive) { setTimeout(function () { done(alive() ? { hash: 'h', nonce: 1, elapsed: 0 } : null); }, 5); },
    function () { return ''; },
    { Storage: { get: function () { return ''; } } }
  );
  const net = () => {
    const n = { sent: 0, cleared: 0 };
    n.clear = function () { n.cleared++; };
    n.timeout = function () {};
    n['native'] = function () { n.sent++; };
    return n;
  };
  const closed = net();
  anubisPass(closed, 'https://x/y', { headers: {} }, { id: 'i' }, {}, assert.fail, assert.fail);
  closed.clear();
  const open = net();
  anubisPass(open, 'https://x/y', { headers: {} }, { id: 'i' }, {}, assert.fail, assert.fail);
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(closed.sent, 0, 'cleared during the solve: no pass request');
  assert.strictEqual(open.sent, 1, 'not cleared: the pass request goes out');
}

console.log('anubis-solve OK');
