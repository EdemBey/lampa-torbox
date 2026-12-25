// online_mod.js kpDecide: LampaX KpRatings.decide — which Kinopoisk card a TMDB title is, only when sure.
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { kpDecide, kpOffer } = new Function(slice(read('online_mod.js'), 'kp-decide') + 'return { kpDecide, kpOffer };')();

// by IMDb id: sure at once
assert.strictEqual(kpDecide([{ kinopoiskId: 5, imdbId: 'tt1', nameRu: 'X' }, { kinopoiskId: 6, imdbId: 'tt2' }], 'tt1', [], 'Y', 2020), 5);
// by the original title in its year
const films = [
  { filmId: 1, nameRu: 'Твоё имя', nameEn: 'Your Name.', year: '2016' },
  { filmId: 2, nameRu: 'Твоё имя', nameEn: 'Your Name', year: '1999' },
];
assert.strictEqual(kpDecide(films, '', ['Your Name.'], 'Твоё имя', 2016), 1);
// a title that only contains the wanted one is not a sure match
assert.strictEqual(kpDecide([{ filmId: 3, nameRu: 'Реинкарнация безработного 2', year: '2023' }], '', [], 'Реинкарнация безработного', 2023), 0);
// the year more than one off: not sure
assert.strictEqual(kpDecide([{ filmId: 4, nameRu: 'Дюна', year: '1984' }], '', [], 'Дюна', 2021), 0);
// ё and punctuation don't matter
assert.strictEqual(kpDecide([{ filmId: 7, nameRu: 'Ёлки!', year: '2010' }], '', [], 'Елки', 2010), 7);
assert.strictEqual(kpDecide([], 'tt1', [], 'X', 2020), 0);
// «Одесса» (2026 series, KP year null) among films of the same name and partial matches: the type and the exact name decide
const odessa = [
  { filmId: 4853493, nameRu: 'Одесса', type: 'TV_SERIES', year: 'null' },
  { filmId: 1176435, nameRu: 'Одесса', type: 'FILM', year: '2019' },
  { filmId: 645466, nameRu: 'Одесса-мама', type: 'TV_SERIES', year: '2012' },
  { filmId: 1100366, nameRu: 'Ментовские войны. Одесса', type: 'TV_SERIES', year: '2017' },
  { filmId: 820882, nameRu: 'Одесса', nameEn: 'Odessa', type: 'FILM', year: '2015' },
];
assert.strictEqual(kpDecide(odessa, '', ['Одесса'], 'Одесса', 2026, 'tv'), 4853493);
assert.strictEqual(kpDecide(odessa, '', ['Одесса'], 'Одесса', 2026, 'movie'), 0); // three films named so, none of 2025-2027
// «Лиля» 2026: a series and a film of one name and year
const lilya = [
  { filmId: 8237728, nameRu: 'Лиля', type: 'FILM', year: '2026' },
  { filmId: 14273325, nameRu: 'Лиля', type: 'TV_SERIES', year: '2026' },
  { filmId: 15016376, nameRu: 'Лиля Брик. Муза. Святая. Ведьма', type: 'FILM', year: '2026' },
];
assert.strictEqual(kpDecide(lilya, '', ['Лиля'], 'Лиля', 2026, 'tv'), 14273325);
assert.strictEqual(kpDecide(lilya, '', ['Лиля'], 'Лиля', 2026, 'movie'), 8237728);
assert.strictEqual(kpDecide([lilya[0]], '', ['Лиля'], 'Лиля', 2026, 'tv'), 0); // only the film is there: not opened for the series
assert.strictEqual(kpDecide([{ ...lilya[0], type: 'UNKNOWN' }], '', ['Лиля'], 'Лиля', 2026, 'tv'), 8237728); // KP does not know its kind
// the list to pick from: its kind first, then the exact name of the other kind; all when there is neither
const offer = (cards, name, type) => kpOffer(cards, [name], type).map((c) => c.filmId);
assert.deepStrictEqual(offer(lilya, 'Лиля', 'tv'), [14273325, 8237728]);
assert.deepStrictEqual(offer(lilya, 'Другая', 'tv'), [14273325]);
assert.deepStrictEqual(offer([lilya[0]], 'Другая', 'tv'), [8237728]);
console.log('kp-decide ok');
