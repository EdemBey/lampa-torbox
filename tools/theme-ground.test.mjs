import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { GROUNDS, groundOf, groundCss } = new Function(slice(read('theme.js'), 'theme-ground') + '\nreturn { GROUNDS, groundOf, groundCss };')();

// LampaX GroundsTest.testPalette: ten, each once; graphite for none and for a key no longer known; indigo as it was; black has no glow
assert.strictEqual(GROUNDS.length, 10);
assert.strictEqual(new Set(GROUNDS.map((g) => g.key)).size, 10);
assert.strictEqual(groundOf(null).key, 'graphite');
assert.strictEqual(groundOf('gone').key, 'graphite');
assert.deepStrictEqual(groundOf('indigo').glow, [0x21, 0x2b, 0x55, 1]);
assert.strictEqual(groundOf('black').glow, null);
assert.strictEqual(groundOf('black').second, null);

// the native's colours (Grounds.java) all in: glow rgb and second rgb + alpha byte
const NATIVE = { graphite: [0xff1e2026, 0x50282a32], coal: [0xff241e1a, 0x502e2620], midnight: [0xff19203a, 0x60241c3a], indigo: [0xff212b55, 0x90341f4f], violet: [0xff281c40, 0x703c1c3c], wine: [0xff331820, 0x603c1a28], forest: [0xff15291c, 0x50122a24], teal: [0xff112a32, 0x50142436], amber: [0xff30240f, 0x50341a0e] };
for (const [k, [glow, second]] of Object.entries(NATIVE)) {
  const g = groundOf(k);
  assert.deepStrictEqual(g.glow.slice(0, 3), [(glow >> 16) & 255, (glow >> 8) & 255, glow & 255], k);
  assert.deepStrictEqual(g.second.slice(0, 3), [(second >> 16) & 255, (second >> 8) & 255, second & 255], k);
  assert.strictEqual(Math.round(g.second[3] * 255), second >>> 24, k);
}

// the CSS: black is bg and its bottom fade only; the rest have both glows, the bottom fade first (on top)
assert.strictEqual(groundCss('black'), 'linear-gradient(0deg,rgb(7,8,12) 0,rgba(7,8,12,0) 45%),rgb(7,8,12)');
const c = groundCss('indigo');
assert(c.startsWith('linear-gradient(0deg') && c.endsWith(',rgb(7,8,12)'));
assert(c.includes('radial-gradient(circle 70vw at 75% 38%,rgba(33,43,85,1),rgba(7,8,12,0))'));
assert(c.includes('radial-gradient(circle 45vw at 100% 85%,rgba(52,31,79,0.565),rgba(52,31,79,0))'));
assert(c.indexOf('45vw') < c.indexOf('70vw'));
