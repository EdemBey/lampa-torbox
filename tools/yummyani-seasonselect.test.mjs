// yummyani.js, the episodes screen as LampaX Episodes.java: season select (seasons then «OVA»), the OVA season, Left/Right, the «00» row.
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { seasonSelectItems, ovaSeason, seasonNeighbour, zeroEpisode, withZero, seasonKey } = new Function('T',
  slice(read('yummyani.js'), 'ova-select') + 'return { seasonSelectItems, ovaSeason, seasonNeighbour, zeroEpisode, withZero, seasonKey };')((s) => s);
const { zeroRow, zeroVerdict } = new Function(slice(read('online_mod.js'), 'zero-row') + 'return { zeroRow, zeroVerdict };')();

const lampa = [3, 2, 1].map((n) => ({ title: 'Сезон ' + n, season: n, selected: n === 3 }));
const out = seasonSelectItems(lampa, [{}, {}], 3);
assert.deepStrictEqual(out.map((i) => i.title), ['Сезон 1', 'Сезон 2', 'Сезон 3', 'OVA']);
assert.strictEqual(out[3].subtitle, '2');
assert(out[3].ova && out[2].selected && !out[3].selected);
assert(seasonSelectItems(lampa, [{}], 'ova')[3].selected);
assert.strictEqual(seasonSelectItems(lampa, [], 3), null); // no OVA: Lampa's own list
assert.strictEqual(seasonSelectItems([{ title: 'x' }], [{}], 3), null); // not a season select

// the OVA season: header name, a numbered row each, Enter opens the OVA even after Lampa writes its own params
const opened = [];
const s = ovaSeason([{ title: 'Eris', kind: 'Спешл', year: 2022, vote: 7.9, rel: 'дополнение', url: 'a', img: 'i' }, { title: 'Fitz', url: 'b' }], (o) => opened.push(o.url));
assert.strictEqual(s.name, 'OVA');
assert.deepStrictEqual(s.episodes.map((e) => e.episode_number), [1, 2]);
assert.strictEqual(s.episodes[0].name, 'Eris · ★ 7.9 • 2022 • Спешл • дополнение'); // YaniOrder.ovaMeta
assert.strictEqual(s.episodes[1].name, 'Fitz');
assert.strictEqual(s.episodes[0].img, 'i');
s.episodes[1].params = { createInstance: 1, module: 2, onEnter: () => opened.push('lampa') };
assert.strictEqual(s.episodes[1].params.createInstance, 1);
s.episodes[1].params.onEnter();
assert.deepStrictEqual(opened, ['b']);

// Left/Right: seasons from the first, OVA after the last, nothing past either end
assert.strictEqual(seasonNeighbour(3, 1, 3, true), 'ova');
assert.strictEqual(seasonNeighbour('ova', -1, 3, true), 3);
assert.strictEqual(seasonNeighbour(3, 1, 3, false), null);
assert.strictEqual(seasonNeighbour(1, -1, 3, true), null);
assert.strictEqual(seasonNeighbour('ova', 1, 3, true), null);
assert.strictEqual(seasonNeighbour(2, 1, 3, true), 3);

assert.strictEqual(zeroEpisode(2, { original_name: 'X' }).episode_number, 0);

// the OVA season keeps the real season count, and its rows are marked apart from TMDB's specials (season 0)
assert.strictEqual(ovaSeason([{ title: 'a' }], () => {}, 4).seasons_count, 4);
assert.strictEqual(ovaSeason([{ title: 'a' }], () => {}, 4).episodes[0].season_number, 'ova');

// the «00» row goes into a copy: Lampa's cached season data is not written to, the split's episodes_original gets it too
const row = zeroEpisode(2, {});
const tmdb = { episodes: [{ episode_number: 1 }], episodes_original: [{ episode_number: 1 }, { episode_number: 2 }] };
const w = withZero(tmdb, row);
assert.strictEqual(tmdb.episodes.length, 1);
assert.strictEqual(tmdb.episodes_original.length, 2);
assert.strictEqual(w.episodes[0], row);
assert.strictEqual(w.episodes_original.length, 3);
const same = { episodes: [{ episode_number: 1 }] };
same.episodes_original = same.episodes;
assert.strictEqual(withZero(same, row).episodes_original.length, 2);
assert.strictEqual(same.episodes.length, 1);

// Left/Right on the header: held or busy is ignored (no rebuild per repeat); past either end falls through to Lampa
assert.strictEqual(seasonKey(2, false, false), 'go');
assert.strictEqual(seasonKey(2, true, false), 'ignore');
assert.strictEqual(seasonKey(2, false, true), 'ignore');
assert.strictEqual(seasonKey(null, false, false), 'pass');
assert.strictEqual(seasonKey(null, true, false), 'pass');

// online_mod's zeroRow: only a row numbered 0 in that season; absolute numbering never makes one
const place = (s, e) => ({ element: { season: 1, episode: 5, watch_place: { season: s, episode: e } } });
assert(zeroRow([place(2, 0)], 2));
assert(!zeroRow([place(1, 12)], 2)); // S1's finale, which a guess() would hand to S2's episode 0
assert(!zeroRow([place(1, 0)], 2));
assert(zeroRow([{ element: { season: '2', episode: '0' } }], 2)); // unplaced: its own numbers
assert(!zeroRow([{ element: { season: 2, episode: 1 } }], 2));
assert(!zeroRow([{ element: { season: 3, episode: 0 } }], 2));
assert(!zeroRow([{ element: {} }, {}], 2));
assert(!zeroRow(null, 2));
// only a read list is an answer; an error or a pick is not cached
assert.deepStrictEqual(zeroVerdict({ status: 'ok', rows: [place(2, 0)] }, 2), { hit: true, proven: true });
assert.deepStrictEqual(zeroVerdict({ status: 'ok', rows: [place(1, 12)] }, 2), { hit: false, proven: true });
assert.deepStrictEqual(zeroVerdict({ status: 'none', rows: [] }, 2), { hit: false, proven: true });
assert.deepStrictEqual(zeroVerdict({ status: 'error', rows: [] }, 2), { hit: false, proven: false });
assert.deepStrictEqual(zeroVerdict({ status: 'choose', rows: [] }, 2), { hit: false, proven: false });
assert.deepStrictEqual(zeroVerdict(null, 2), { hit: false, proven: false });
// a list cut short (60 s timeout) or not covering the season is no proven miss
assert.deepStrictEqual(zeroVerdict({ status: 'ok', rows: [place(1, 12)], cut: true }, 2, true), { hit: false, proven: false });
assert.deepStrictEqual(zeroVerdict({ status: 'ok', rows: [place(1, 12)] }, 2, false), { hit: false, proven: false });
assert.deepStrictEqual(zeroVerdict({ status: 'ok', rows: [place(2, 0)], cut: true }, 2, true), { hit: true, proven: false });

// partCard: an OVA as a film of its own for «Где смотреть» (LampaX YaniFilm.ova)
const { partCard, sharedKp } = new Function(slice(read('yummyani.js'), 'ova-part') + 'return { partCard, sharedKp };')();
const rec = { anime_id: 777, title: 'Эрис', other_titles: ['Eris', 'x'], year: 2022, description: 'd', poster: { big: '//p/b.jpg' }, remote_ids: { shikimori_id: 49, kp_id: 1312 } };
const base = { id: 94664, yani_show_urls: ['s1', 'ova', 's2'], yani_shikimori: ['1'] };
const pc = partCard(rec, base, 'ova');
assert.strictEqual(pc.id, 777); // its own id: marks apart from the show's (tmdb_94664)
assert.strictEqual(pc.source, 'yani');
assert.strictEqual(pc.kinopoisk_id, 1312);
assert.strictEqual(pc.yani_only_shikimori, 49);
assert.strictEqual(pc.yani_part_index, 1);
assert.deepStrictEqual(pc.yani_show_urls, ['s1', 'ova', 's2']);
assert.strictEqual(pc.original_title, 'Eris');
assert.deepStrictEqual(pc.yani_shikimori, ['49']); // the part's own, not the show's ['1']
assert.deepStrictEqual(partCard({ anime_id: 2, title: 't', remote_ids: { shikimori_id: 49, myanimelist_id: 50 } }, base, 'ova').yani_shikimori, ['50']);
assert.deepStrictEqual(partCard({ anime_id: 1, title: 't', remote_ids: { kp_id: 5 } }, base, 'ova').yani_shikimori, []);
assert.strictEqual(pc.release_date, '2022');
assert.strictEqual(pc.img, 'https://p/b.jpg');
assert(!pc.name && !pc.original_name && !pc.number_of_seasons); // a film
assert.deepStrictEqual(partCard(rec, {}, 'ova').yani_show_urls, ['ova']); // not in the order: alone
assert.strictEqual(partCard({ title: 'x', remote_ids: {} }, base, 'ova'), null); // nothing to ask a source with
assert.strictEqual(partCard(null, base, 'ova'), null);
assert.strictEqual(partCard({ anime_id: 1, title: 't', remote_ids: { kp_id: 5 } }, base, 'ova').yani_only_shikimori, undefined); // Alloha only
// an OVA filed under its show's Kinopoisk id (Mashle's special) is not asked by it, or the show's first episode plays
const special = { anime_id: 9, anime_url: 'pismo', title: 't', remote_ids: { kp_id: 5332447 } };
const shared = (a, show, list) => { let out; sharedKp(a, show, (path, ok, fail) => { assert.strictEqual(path, '/anime?limit=1&kp_ids=5332447'); list ? ok(list) : fail(); }, (v) => { out = v; }); return out; };
assert.strictEqual(shared(special, 0, [{ anime_url: 'magiya-i-muskuly' }]), true);
assert.strictEqual(shared(special, 0, [{ anime_url: 'pismo' }]), false);
assert.strictEqual(shared(special, 5332447, null), true); // the show's own card says it
assert.strictEqual(shared(special, 0, []), false);
assert.strictEqual(shared(special, 0, null), false);
sharedKp({ remote_ids: {} }, 0, assert.fail, (v) => assert.strictEqual(v, false));
const alone = partCard(special, base, 'pismo', true);
assert.ok(alone && !alone.kinopoisk_id && !alone.kp_id); // still a page: Alloha by its title
console.log('ok');
