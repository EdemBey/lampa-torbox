import assert from 'node:assert';
import vm from 'node:vm';
import { read, slice } from './_slice.mjs';

// The worker's script is the page's own functions as text over the worker's globals: run it alone, in strict mode (a name it uses
// but does not declare throws), and let it snow on one wide card.
const src = read('snow.js');
const tail = /\n  boot\(\);\n\}\)\(\);\s*$/;
assert(tail.test(src), 'snow.js no longer ends with boot(); })();');
const win = {}, doc = {};
const script = new Function('window', 'document', 'navigator', 'localStorage', 'return ' + src.replace(/^[\s\S]*?\(function \(\) \{/, '(function () {').replace(tail, '\n  return workerSource();\n})();'))(win, doc, { userAgent: '' }, { getItem: () => null });
assert(script && script.length > 2000, 'workerSource() gave no script');

let raf = null, flush = null, drawn = 0;
const posted = [];
const ctx2d = { clearRect() {}, setTransform() {}, drawImage() { drawn++; }, beginPath() {}, arc() {}, fill() {}, moveTo() {}, lineTo() {}, stroke() {} };
class OffscreenCanvas { constructor(w, h) { this.width = w; this.height = h; } getContext() { return ctx2d; } }
const self = { OffscreenCanvas, requestAnimationFrame: (f) => { raf = f; return 1; }, cancelAnimationFrame: () => { raf = null; }, setInterval: (f) => { flush = f; }, postMessage: (m) => posted.push(m), Math, onmessage: null };
self.self = self;
vm.runInNewContext('"use strict";\n' + script, self);
assert.strictEqual(typeof self.onmessage, 'function', 'the worker listens');

const canvas = new OffscreenCanvas(1, 1);
const cfg = { W: 400, H: 800, dpr: 2, fps: 50, settle: 1, flake_style: 0, size_mult: 1, fall_mult: 1, flakes: 200, mobile: true };
self.onmessage({ data: { canvas } });
self.onmessage({ data: { cfg } });
assert.deepStrictEqual([canvas.width, canvas.height], [800, 1600], 'the worker sizes its canvas');
self.onmessage({ data: { surfaces: [{ x1: -20, x2: 420, y: 100, i: 0 }], gen: 7 } });
self.onmessage({ data: { run: true } });
assert(raf, 'run starts the loop');
for (let k = 1; k <= 3000; k++) raf(k * 16.67);
assert(drawn > 200 * 1000, 'frames are drawn: ' + drawn);
flush();
assert.strictEqual(posted.length, 1, 'one message for all landings since the last flush');
const { gen, landed } = posted[0];
assert.strictEqual(gen, 7);
assert(landed.length >= 5 * 100 && landed.length % 5 === 0, 'landings: ' + landed.length / 5);
// the card is wider than the screen, so nothing reaches the floor; cx is inside the card, r and a are the flake's
for (let i = 0; i < landed.length; i += 5) {
  assert.strictEqual(landed[i], 0);
  assert(landed[i + 1] >= -20 && landed[i + 1] <= 420 && landed[i + 3] > 0 && landed[i + 4] > 0 && landed[i + 4] <= 1);
}
flush();
assert.strictEqual(posted.length, 1, 'nothing landed, nothing posted');

// new surfaces: the landings counted so far go out first, under the old gen
for (let k = 3001; k <= 4000; k++) raf(k * 16.67);
self.onmessage({ data: { surfaces: [], gen: 8 } });
assert.strictEqual(posted.length, 2);
assert.strictEqual(posted[1].gen, 7);
// no cards: the floor (-1) takes them
for (let k = 4001; k <= 9000; k++) raf(k * 16.67);
flush();
assert(posted[2].gen === 8 && posted[2].landed.length && posted[2].landed.every((v, i) => i % 5 || v === -1), 'floor landings');

// stop: no frame is asked for any more; another flake style: all flakes are new, the count stays
self.onmessage({ data: { run: false } });
assert.strictEqual(raf, null);
const before = drawn;
self.onmessage({ data: { cfg: { ...cfg, flake_style: 1, flakes: 120 } } });
self.onmessage({ data: { gust: 1 } });
self.onmessage({ data: { run: true } });
raf(1e6); raf(1e6 + 40);
assert.strictEqual(drawn - before, 120, 'one frame of 120 flakes');

// Late frames (60 ms apart) for 3 s: the worker draws half as often; 12 s of frames on time: back to every second 60 Hz frame
const perSec = (t0, step) => { const d0 = drawn; for (let t = t0; t < t0 + 1000; t += step) raf(t); return (drawn - d0) / 120; };
let t = 2e6;
const full = (n) => n >= 29 && n <= 31; // every second frame of a 60 Hz screen
assert(full(perSec(t, 16.67)));
for (let k = 0; k < 50; k++) raf(t += 60);
assert(perSec(t += 16.67, 16.67) <= 21, 'half the frames when the device is late');
for (let k = 0; k < 720; k++) raf(t += 16.67);
assert(full(perSec(t + 16.67, 16.67)), 'and all of them again');

const paceStep = new Function(slice(src, 'snow-pace') + '\nreturn paceStep;')();
assert.deepStrictEqual(paceStep(1, 30, 100, 3), [2, 0]);
assert.deepStrictEqual(paceStep(3, 90, 100, 0), [3, 0], 'never below a third');
assert.deepStrictEqual(paceStep(2, 5, 100, 3), [2, 0], 'a few late frames: stay, the calm count starts again');
assert.deepStrictEqual(paceStep(2, 0, 100, 3), [2, 4]);
assert.deepStrictEqual(paceStep(2, 0, 100, 4), [1, 0]);
assert.deepStrictEqual(paceStep(1, 0, 100, 4), [1, 5]);
assert.deepStrictEqual(paceStep(1, 0, 0, 0), [1, 1], 'no frames at all (paused)');
console.log('snow-worker ok');
