// Russian, English, Ukrainian and Belarusian: no label without its text in all four, and what reads a label back knows them all
import assert from 'node:assert';
import { readdirSync } from 'node:fs';
import { read, slice } from './_slice.mjs';

const CYR = /[А-Яа-яЁёІіЇїЄєҐґЎў]/;
const LANGS = ['ru', 'en', 'uk', 'be'];
const holes = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
const STR = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g;
const files = readdirSync(new URL('../plugin/', import.meta.url)).filter((f) => f.endsWith('.js'));

// Lampa.Lang dictionaries: { ru: …, en: …, uk: …, be: … }
let entries = 0;
for (const f of files) {
  for (const [, key, body] of read(f).matchAll(/\b(\w+): \{(\s*(?:\w+: (?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")(?: \+ \w+ \+ '(?:[^'\\\n]|\\.)*')?,?\s*)+)\}/g)) {
    const at = new RegExp('(?:^|[\\s,])(' + LANGS.join('|') + '): (\'(?:[^\'\\\\\\n]|\\\\.)*\'|"(?:[^"\\\\\\n]|\\\\.)*")', 'g');
    const said = {};
    for (const [, l, s] of body.matchAll(at)) said[l] = new Function('return ' + s)();
    if (said.ru === undefined || said.en === undefined) continue;
    entries++;
    for (const l of LANGS) {
      assert(said[l], `${f} ${key}: no ${l}`);
      assert.strictEqual(holes(said[l]), holes(said.ru), `${f} ${key}: ${l} lost a placeholder`);
    }
  }
}
assert(entries > 450, 'dictionaries found: ' + entries);

// ddd_player's STR: [ru, en, uk, be]
const DDD = new Function(read('ddd_player.js').match(/var STR = \{[\s\S]*?\n  \};/)[0] + 'return STR;')();
for (const k in DDD) assert(DDD[k].length === 4 && DDD[k].every(Boolean), 'ddd_player ' + k);

// snow's packs have the same keys
const PACKS = new Function(read('snow.js').match(/var SNOWFX_I18N = \{[\s\S]*?\n  \};/)[0] + 'return SNOWFX_I18N;')();
for (const l of LANGS) assert.deepStrictEqual(Object.keys(PACKS[l]).sort(), Object.keys(PACKS.ru).sort(), 'snow ' + l);

// SAY: the Russian text -> [English, Ukrainian, Belarusian], read by T()
for (const f of files) {
  const src = read(f), block = src.match(/var SAY = \{[\s\S]*?\n\s*\};/);
  if (!block) continue;
  const SAY = new Function(block[0] + 'return SAY;')();
  for (const k in SAY) {
    assert(SAY[k].length === 3 && SAY[k].every(Boolean), `${f} «${k}»`);
    assert(!CYR.test(SAY[k][0]), `${f} «${k}»: English`);
    SAY[k].forEach((s) => assert.strictEqual(holes(s), holes(k), `${f} «${k}»: a placeholder`));
  }
  for (const [, s] of src.matchAll(/\bT\(('(?:[^'\\\n]|\\.)*')/g)) assert(SAY[new Function('return ' + s)()], `${f}: T(${s}) is not in SAY`);
  const T = (lang) => new Function('Lampa', src.match(/function T\(ru\) \{[\s\S]*?\n\s*\}/)[0] + block[0] + 'return T;')({ Storage: { get: () => lang } });
  const k = Object.keys(SAY)[0];
  assert.deepStrictEqual(['ru', 'en', 'uk', 'be', 'zh'].map((l) => T(l)(k)), [k, ...SAY[k], SAY[k][0]], f);
  assert.strictEqual(T('uk')('no such text'), 'no such text');
}

// A Cyrillic string outside all of these is not a label: a source's word to match, a console line. A new one is a missed text
const DATA = {
  'WikiFind.js': 28, 'cache.js': 3, 'garland.js': 9, 'mobile_ui.js': 1, 'rating.js': 1, 'rating_omdb.js': 3, 'seasons.js': 3,
  'shikimori.js': 1, 'theme.js': 4 /* the presets' own notes, never shown */, 'vote_colour.js': 2, 'yummyani.js': 2
};
const found = {};
for (const f of files) {
  if (f === 'online_mod.js' || f === 'torbox-lampa-plugin.js' || f === 'ddd_player.js' || f === 'buttons.js' || f === 'snow.js') continue; // read by hand: sources' words
  const code = read(f).replace(/var SAY = \{[\s\S]*?\n\s*\};/, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '')
    .replace(/\b(?:ru|en|uk|be|bg|zh|pt|cs|ro|he): (?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g, '').replace(/\bT\('(?:[^'\\\n]|\\.)*'/g, '');
  const SAY = (read(f).match(/var SAY = \{[\s\S]*?\n\s*\};/) || ['var SAY = {};'])[0];
  const known = new Function(SAY + 'return SAY;')();
  const loose = (code.match(STR) || []).filter((s) => CYR.test(s) && !known[s.slice(1, -1)]);
  if (loose.length) found[f] = loose;
}
for (const f in found) assert(found[f].length <= (DATA[f] || 0), `${f}: ${found[f].length} texts not translated: ${found[f].join(' ')}`);

const voiceKeys = new Function(slice(read('online_mod.js'), 'voice-keys') + '\nreturn voiceKeys;')();
for (const s of ['Оригінал', 'Арыгінал']) assert.deepStrictEqual(voiceKeys(s), voiceKeys('Оригинал'), s);
for (const s of ['Субтитри', 'Субтытры']) assert.deepStrictEqual(voiceKeys(s), voiceKeys('Субтитры'), s);
console.log('languages: ok,', entries, 'entries');
