import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const m = new Function(slice(read('filter.js'), 'filter-core') + '\nreturn { query, keeps, offers, jwBody, jwIds, noAnime, ALL, JW_COUNTRIES };')();
const f = (cat, more) => Object.assign({ cat, rating: null, genres: [], langs: [], years: null, span: false, not: [], sort: '', country: '' }, more);
const q = (cat, more) => m.query(f(cat, more), '2026-12-29');
const SHOWS = '10763%7C10764%7C10767';

// LampaX's MenuListsTest.testFilterKindsDoNotMix
assert(q('tv', { genres: [35] }).includes('discover/tv?without_genres=16%7C' + SHOWS + '&with_genres=35&'));
assert(q('shows').includes('discover/tv?with_genres=' + SHOWS + '&'));
assert(q('shows', { genres: [10764] }).includes('discover/tv?with_genres=10764&'));
assert(q('anime').includes('with_genres=16&with_original_language=ja&'));
for (const cat of ['multmovie', 'multtv']) assert(q(cat).endsWith('445,210024'));
assert(!q('tv').includes('210024') && q('movie').startsWith('discover/movie?without_genres=16&'));
assert(m.noAnime(f('multtv')) && !m.noAnime(f('multtv', { langs: ['ja'] })) && !q('multtv', { langs: ['ja'] }).includes('210024'));
assert(m.offers('shows', 10767) && !m.offers('shows', 35) && !m.offers('tv', 10767) && !m.offers('tv', 16) && m.offers('multtv', 35));
assert(q('tv', { langs: ['ru', 'no|nb|nn'], rating: [6, 8] }).includes('?vote_average.gte=6&vote_average.lte=8&') && q('tv', { langs: ['ru', 'no|nb|nn'] }).includes('=ru%7Cno%7Cnb%7Cnn&'));

// testFilterSortsAndLeavesCountriesOut
assert(!/sort_by|origin_country/.test(q('tv')));
assert(q('tv', { sort: 'rating' }).includes('&sort_by=vote_average.desc&vote_count.gte=200&'));
assert(q('tv', { sort: 'votes' }).includes('&sort_by=vote_count.desc&'));
assert(q('tv', { sort: 'new' }).includes('first_air_date.lte=2026-12-29&') && q('tv', { sort: 'new' }).includes('&sort_by=first_air_date.desc&vote_count.gte=1&'));
assert(q('movie', { sort: 'new', years: [2022, 2027], span: true }).startsWith('discover/movie?primary_release_date.lte=2026-12-29&primary_release_date.gte=2022-01-01&'));
assert(q('movie', { years: [2016, 2020], span: true }).startsWith('discover/movie?primary_release_date.lte=2020-12-31&primary_release_date.gte=2016-01-01&'));
assert(q('tv', { years: [2024, 2024] }).startsWith('discover/tv?first_air_date_year=2024&'));
const no = q('tv', { not: ['US', 'JP'] });
assert(no.includes('with_origin_country=AD%7C') && no.includes('%7CKR%7C') && !/%7C(US|JP)%7C/.test(no));
assert(m.ALL.length === 249 && m.JW_COUNTRIES.length === 138);

// testFilterKeepsWhatItAsksFor: a title that is not from discover is held to the same filter
const show = { genres: [{ id: 35 }, { id: 18 }], original_language: 'ko', vote_average: 8.1, first_air_date: '2018-05-01', origin_country: ['KR', 'US'], keywords: { results: [{ id: 5 }] } };
assert(m.keeps(f('tv'), show) && m.keeps(f('tv', { rating: [8], genres: [35, 18], langs: ['zh|ko'], years: [2016, 2020], span: true }), show));
for (const x of [f('tv', { rating: [6, 8] }), f('tv', { genres: [80] }), f('tv', { langs: ['en'] }), f('tv', { years: [2019, 2019] }), f('tv', { not: ['US'] }), f('shows'), f('anime'), f('multtv')]) assert(!m.keeps(x, show), JSON.stringify(x));
const reality = { genres: [{ id: 10764 }, { id: 35 }], original_language: 'ko' };
assert(!m.keeps(f('tv'), reality) && m.keeps(f('shows'), reality) && !m.keeps(f('shows', { genres: [10767] }), reality));
const anime = { genres: [{ id: 16 }], original_language: 'ja' };
assert(!m.keeps(f('tv'), anime) && m.keeps(f('anime'), anime) && !m.keeps(f('multtv'), anime));
assert(!m.keeps(f('tv'), { keywords: { results: [{ id: 155477 }] } }) && !m.keeps(f('movie'), { adult: true }));

// PopularTest: JustWatch asked and read
const v = m.jwBody(f('tv', { country: 'SK', years: [2016, 2020] }), 3).variables;
assert.deepStrictEqual([v.c, v.n, v.o, v.f], ['SK', 20, 40, { objectTypes: ['SHOW'], releaseYear: { min: 2016, max: 2020 } }]);
assert.deepStrictEqual(m.jwBody(f('multmovie', { country: 'SK' }), 1).variables.f, { objectTypes: ['MOVIE'] });
const node = (tmdbId) => ({ node: { content: { externalIds: { tmdbId } } } });
assert.deepStrictEqual(m.jwIds({ data: { popularTitles: { edges: [node('247718'), node(null), node('5920'), { node: null }, node('5920')] } } }), { ids: ['247718', '5920'], last: false });
assert.deepStrictEqual(m.jwIds({ data: { popularTitles: { edges: [] } } }), { ids: [], last: true });
assert.strictEqual(m.jwIds({ errors: [{}] }), null, 'an error is no empty list');

console.log('filter: ok');
