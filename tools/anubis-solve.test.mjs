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

console.log('anubis-solve OK');
