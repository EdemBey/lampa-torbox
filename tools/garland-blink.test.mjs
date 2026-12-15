import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

// The compositor's bulbs blink by the keyframes BLINK; the redrawn canvas (TVs) by blinkState. One curve: the keyframes,
// interpolated as the browser does, give blinkState's alpha at every moment of the period.
const { blinkState, BLINK } = new Function(slice(read('garland.js'), 'garland-blink') + '\nreturn { blinkState: blinkState, BLINK: BLINK };')();
assert.deepStrictEqual([BLINK[0][0], BLINK[BLINK.length - 1][0]], [0, 1]);
assert.strictEqual(BLINK[0][1], BLINK[BLINK.length - 1][1], 'the loop closes without a jump');
for (let k = 1; k < BLINK.length; k++) assert(BLINK[k][0] >= BLINK[k - 1][0], 'offsets in order');
// at an offset shared by two keyframes the later one holds
function at(p) {
  let k = BLINK.length - 1;
  while (k > 0 && BLINK[k][0] > p) k--;
  if (k === BLINK.length - 1) return BLINK[k][1];
  const [o1, a1] = BLINK[k], [o2, a2] = BLINK[k + 1];
  return a1 + (a2 - a1) * (p - o1) / (o2 - o1);
}
for (let i = 0; i < 10000; i++) {
  const p = i / 10000;
  assert(Math.abs(at(p) - blinkState(p).a) < 1e-9, 'p=' + p + ': ' + at(p) + ' vs ' + blinkState(p).a);
}
console.log('garland-blink ok');
