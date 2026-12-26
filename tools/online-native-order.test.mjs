// online_mod.js: the source order of LampaX's Online.ORDER and the zero filter (Online.of: an OVA or a season's episode 0 asks Kodik and Alloha only).
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const src = read('online_mod.js');
const { nativeOrder } = new Function(slice(src, 'balancer-order') + '\nreturn { nativeOrder };')();
const { zeroOnly } = new Function(slice(src, 'zero-only') + '\nreturn { zeroOnly };')();

const names = ['lumex', 'rezka2', 'collaps', 'collaps-dash', 'filmix', 'fancdn', 'fanserials', 'cdnvideohub', 'anilibria2', 'kodik', 'narutobased', 'aksor', 'alloha', 'turbo', 'kinopub'];
// unlisted sources stay first, in their place; the rest as ORDER
assert.deepStrictEqual(nativeOrder(names), ['lumex', 'kinopub', 'alloha', 'kodik', 'rezka2', 'collaps', 'collaps-dash', 'filmix', 'fancdn', 'fanserials', 'cdnvideohub', 'anilibria2', 'narutobased', 'turbo', 'aksor']);

const all = names.map((name) => ({ name }));
const only = (l) => l.map((b) => b.name).join();
assert.strictEqual(only(zeroOnly(all, true, 0, -1)), 'kodik,alloha'); // an OVA
assert.strictEqual(only(zeroOnly(all, false, 2, 0)), 'kodik,alloha'); // a season's episode 0
assert.strictEqual(zeroOnly(all, false, 2, 1), all); // another episode: all
assert.strictEqual(zeroOnly(all, false, 0, -1), all); // a film: all
console.log('online-native-order OK');
