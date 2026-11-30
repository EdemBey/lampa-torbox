import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { bbSize, bbCount } = new Function(slice(read('theme.js'), 'theme-bbsize') + '\nreturn { bbSize, bbCount };')();

// window (css px) -> body font-size as Lampa sets it: max(W / 84.17, 10.6)
const fs = (w) => Math.max(w / 84.17, 10.6);
const rows = [
  // [W, H, rows top, card em]
  [1440, 900, 476, 0.68], // MacBook 16:10: the row is pinned to the bottom edge, no dead strip under it (was 380)
  [960, 540, 257, 0.68], // 1080p TV at DPR 2: the old 51% limit, card keeps its size
  [1000, 650, 355, 0.68], // taller than 16:9 (the screenshot with a strip under the cards)
  [1920, 1080, 514, 0.68],
  [1280, 720, 343, 0.68],
  [2560, 1440, 686, 0.68],
  [1280, 560, 251, 0.51] // short window: the row would not fit, cards shrink
];
for (const [w, h, top, ck] of rows) {
  const z = bbSize(h, fs(w));
  assert.strictEqual(z.rows, top, w + 'x' + h + ' rows');
  assert.strictEqual(z.ck, ck, w + 'x' + h + ' card em');
  // the row (5.5 fs + 26.4 card em + 1.35 fs) ends at the bottom edge: inside the window, and no more than a px short of it
  const end = z.rows + fs(w) * (6.85 + 26.4 * z.ck);
  assert(end <= h + 0.5 && end >= h - 1, w + 'x' + h + ' row ends at the bottom: ' + end);
}
// all offsets scale with fs
const a = bbSize(900, 17.1), b = bbSize(540, 11.4);
assert.strictEqual(a.gap, 34);
assert.strictEqual(b.fade[1], Math.round(3.3 * 11.4));
// cards in a row: window width over the card width (13.8 em), rounded up; no em -> nothing to add
assert.strictEqual(bbCount(960, 0.68 * fs(960)), 9); // TV 960x540: 8.97 -> 9
assert.strictEqual(bbCount(1440, 0.68 * fs(1440)), 9);
assert.strictEqual(bbCount(1920, 0.68 * fs(1920)), 9);
assert.strictEqual(bbCount(960, 0), 0);
assert.strictEqual(bbCount(NaN, 10), 0);
assert.strictEqual(bbCount(0, 10), 0);
assert.strictEqual(bbCount(1920, 0.5), 20); // anomalous em: capped
console.log('theme-bbsize ok');
