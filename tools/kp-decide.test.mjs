// online_mod.js kpDecide: LampaX KpRatings.decide — which Kinopoisk card a TMDB title is, only when sure.
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { kpDecide } = new Function(slice(read('online_mod.js'), 'kp-decide') + 'return { kpDecide };')();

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
console.log('kp-decide ok');
