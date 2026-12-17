import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { services, line } = new Function(slice(read('providers.js'), 'providers-core') + '\nreturn { services, line };')();

const p = (n, d) => ({ provider_name: n, display_priority: d });
const answer = {
  results: {
    US: {
      flatrate: [p('Netflix', 0), p('Netflix Standard with Ads', 1), p('Disney Plus', 2), p('Amazon Prime Video', 5), p('Apple TV Plus', 9)],
      free: [p('Tubi TV', 3)],
      ads: [p('Peacock Premium Plus', 4)],
      rent: [p('Apple TV', 1)], // rented or bought: not a way to watch it for the subscription
      buy: [p('Vudu', 1)]
    },
    DE: { flatrate: [p('Paramount Plus', 1), p('Paramount+ Amazon Channel', 2), p('Paramount Plus Apple TV Channel', 3)] }
  }
};
// a tier merges into its service, at most four, JustWatch's order across the kinds
assert.deepStrictEqual(services(answer, 'US'), ['Netflix', 'Disney+', 'Tubi TV', 'Peacock']);
assert.strictEqual(line(answer, 'US', 'On'), 'On Netflix · Disney+ · Tubi TV · Peacock');
// "Paramount Plus" and its resale through other services' channels are one service, spelled with the plus
assert.deepStrictEqual(services(answer, 'DE'), ['Paramount+']);
// a country with no answer, and no answer at all
assert.strictEqual(line(answer, 'FR', 'On'), '');
assert.strictEqual(line(null, 'US', 'On'), '');
assert.strictEqual(line({ results: { US: { rent: [p('Vudu', 1)] } } }, 'US', 'На'), '');
// equal priorities keep the order they came in; a missing priority goes last
assert.deepStrictEqual(services({ results: { US: { flatrate: [{ provider_name: 'Zed' }, p('B', 1), p('A', 1)] } } }, 'US'), ['B', 'A', 'Zed']);
console.log('providers ok');
