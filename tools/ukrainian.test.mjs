// The Ukrainian interface: our labels have their Ukrainian text, and what reads a label back knows it
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const online = read('online_mod.js');
const said = online.split('\n').filter((l) => /^\s+online_mod_\w+: \{ ru: /.test(l));
assert(said.length > 90);
assert.deepStrictEqual(said.filter((l) => !/ uk: ['"]/.test(l)), [], 'online_mod: no Ukrainian');

const STR = new Function(read('ddd_player.js').match(/var STR = \{[\s\S]*?\n  \};/)[0] + 'return STR;')();
assert.deepStrictEqual(Object.keys(STR).filter((k) => STR[k].length !== 3 || !STR[k][2]), [], 'ddd_player: no Ukrainian');

const voiceKeys = new Function(slice(online, 'voice-keys') + '\nreturn voiceKeys;')();
assert.deepStrictEqual(voiceKeys('Оригінал'), voiceKeys('Оригинал'), 'one voice in both languages');
assert.deepStrictEqual(voiceKeys('Субтитри'), voiceKeys('Субтитры'), 'one row of subtitles');
console.log('ukrainian: ok');
