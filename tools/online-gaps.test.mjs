// online_mod parity with LampaX: same-named voices stay two, the Filter's Episode, kinobox's 6 hours of quiet.
import assert from 'node:assert/strict';
import { read, slice } from './_slice.mjs';
const src = read('online_mod.js');
const load = (name, ret) => new Function(slice(src, name) + '\nreturn ' + ret + ';')();

// voice-unique (LampaX ef95c10: Goliath S3 "TVShows" English and Russian)
const { uniqueVoice } = load('voice-unique', '{ uniqueVoice }');
const seen = {};
assert.deepEqual(['TVShows', 'Дубляж', 'TVShows', 'TVShows'].map((n) => uniqueVoice(n, seen)), ['TVShows', 'Дубляж', 'TVShows 2', 'TVShows 3']);
assert.equal(uniqueVoice('', {}), '');

// episode-filter (LampaX 6e41928)
const { episodeKeys, episodeShown } = load('episode-filter', '{ episodeKeys, episodeShown }');
const rows = [{ season: '1', episode: 1 }, { season: '1', episode: 2 }, { season: '1', episode: 'sp1' }, { season: '1', episode: 2 }, { title: 'film' }, null];
assert.deepEqual(episodeKeys(rows), ['1', '2', 'sp1']);
assert.deepEqual(episodeKeys([{ title: 'film' }]), []);
assert.equal(episodeShown(null, rows[0]), true);
assert.equal(episodeShown('2', rows[0]), false);
assert.equal(episodeShown('2', rows[1]), true);
assert.equal(episodeShown('sp1', rows[2]), true);
assert.equal(episodeShown('2', rows[4]), true); // a film is never hidden

// kinobox-quiet (LampaX 0cd05e6)
const { kinoboxQuietUntil, KINOBOX_QUIET_MS } = load('kinobox-quiet', '{ kinoboxQuietUntil, KINOBOX_QUIET_MS }');
assert.equal(KINOBOX_QUIET_MS, 6 * 3600 * 1000);
assert.equal(kinoboxQuietUntil(403, '', 1000), 1000 + KINOBOX_QUIET_MS);
assert.equal(kinoboxQuietUntil(429, '', 1000), 1000 + KINOBOX_QUIET_MS);
assert.equal(kinoboxQuietUntil(200, '\0'.repeat(4e6), 1000), 1000 + KINOBOX_QUIET_MS); // the bot answer
assert.equal(kinoboxQuietUntil(200, '{"data":[]}', 1000), 0);
assert.equal(kinoboxQuietUntil(500, '', 1000), 0);
assert.equal(kinoboxQuietUntil(undefined, '', 1000), 0);
console.log('online-gaps OK');
