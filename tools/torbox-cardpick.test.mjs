import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

// online_mod's «00» (episode 0 of an anime season) keeps its season: the TorBox screen shows that season's torrents
const cardPick = new Function(slice(read('torbox-lampa-plugin.js'), 'cardpick') + '\nreturn cardPick;')();
assert.deepStrictEqual(cardPick({ season_number: 2, episode_number: 0 }), { season: 2, episode: 0, title: '' });
assert.deepStrictEqual(cardPick({ season_number: 1, episode_number: 5 }), { season: 1, episode: 5, title: '' });
assert.deepStrictEqual(cardPick({ season: 3, episode: '0' }), { season: 3, episode: 0, title: '' });
assert.strictEqual(cardPick({ season_number: 2 }), null, 'a season with no episode named: the picker/last watched');
assert.strictEqual(cardPick({ episode_number: 0 }), null);
assert.strictEqual(cardPick(null), null);
