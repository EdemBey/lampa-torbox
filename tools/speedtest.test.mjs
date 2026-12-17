import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { mbps, speedLine } = new Function(slice(read('speedtest.js'), 'speedtest-core') + '\nreturn { mbps, speedLine };')();

// 25 MB in 8 s is 25 Mbit/s; 1 MB a second is 8
assert.strictEqual(mbps(25e6, 8000), 25);
assert.strictEqual(mbps(1e6, 1000), 8);
assert.strictEqual(mbps(5, 0), 0);
// LampaX's line: a decimal below 10, whole above; nothing came: not reachable
assert.strictEqual(speedLine(7.84, false), '7.8 Mbps');
assert.strictEqual(speedLine(94.6, false), '95 Mbps');
assert.strictEqual(speedLine(94.6, true), '95 Мбит/с');
assert.strictEqual(speedLine(0, false), 'Not reachable');
assert.strictEqual(speedLine(NaN, true), 'Недоступно');
console.log('speedtest ok');
