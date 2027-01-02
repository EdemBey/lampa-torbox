import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const m = new Function(slice(read('filter.js'), 'filter-core') + '\nreturn { query, keeps, offers, jwBody, jwIds, noAnime, ALL, JW_COUNTRIES, rowKind, regional, kpList, unknown, airs };')();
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

// CountryRowsTest: the rows by a country
const home = (row) => m.rowKind({ component: 'main' }, row, true), page = (act, row, plain = true) => m.rowKind({ component: 'category', ...act }, row, plain);
assert.deepStrictEqual(['tmdb_popular_movie', 'tmdb_popular_tv', 'lx_popular_shows', 'tmdb_top_tv', undefined].map(home), ['films', 'tv', 'shows', '', '']);
assert.deepStrictEqual([page({ url: 'movie' }, 'popular'), page({ url: 'movie' }, 'popular', false), page({ url: 'movie' }, 'upcoming'), page({ url: 'tv' }, 'this_week'), page({ url: 'tv' }, 'popular', false), page({ url: 'tv' }, 'christmas')], ['movie', 'films', '', 'tv/week', 'series', '']);
assert.deepStrictEqual([page({ url: 'tv', genres: 'x', lx_shows: true }, 'popular'), page({ url: 'tv', genres: 'x', lx_shows: true }, 'this_week'), page({ url: 'movie', genres: 16, lx_cartoons: true }, 'popular'), page({ url: 'movie', genres: 28 }, 'popular'), page({ url: 'anime' }, 'popular')], ['shows', '', 'multmovie', '', '']);
assert.deepStrictEqual(['movie', 'tv/week', 'shows', 'multmovie'].map(m.kpList), ['films', 'weekSeries', 'shows', '']);
assert.deepStrictEqual(m.jwBody(f('tv', { country: 'US' }), 2, 30).variables, { c: 'US', n: 30, o: 30, f: { objectTypes: ['SHOW'], excludeGenres: ['ani', 'rly'] } });
assert.deepStrictEqual(m.jwBody(f('shows', { country: 'US' }), 1, 30).variables.f, { objectTypes: ['SHOW'], genres: ['rly'] });
assert.deepStrictEqual(['movie/now_playing', 'discover/movie?with_release_type=1&page=1', 'discover/tv?with_genres=35', 'trending/tv/week', 'movie/123', 'discover/tv?with_original_language=ja'].map((u) => m.regional(u, 'SK')),
  ['movie/now_playing?region=SK', 'discover/movie?with_release_type=1&page=1&region=SK', 'discover/tv?with_genres=35&watch_region=SK&with_watch_monetization_types=flatrate%7Cfree%7Cads%7Crent%7Cbuy', 'trending/tv/week', 'movie/123', 'discover/tv?with_original_language=ja']);
const film = (original_language, vote_count, title = 'Сцена', more) => ({ original_language, vote_count, title, original_title: 'The Scene', ...more });
assert(m.unknown(film('hi', 20), 'US', 'ru', 'en', 100) && m.unknown(film('hi', 900, 'The Scene'), 'US', 'ru', 'en', 100) && !m.unknown(film('hi', 900), 'US', 'ru', 'en', 100));
for (const [x, c, lang, spoken] of [[film('en', 1), 'RU', 'ru', 'ru'], [film('ru', 1), 'US', 'ru', 'en'], [film('ru', 1), 'BY', 'be', 'be'], [film('hi', 1), 'IN', 'ru', 'hi'], [film('ta', 1, 'Сцена', { origin_country: ['IN'] }), 'IN', 'ru', 'hi']]) assert(!m.unknown(x, c, lang, spoken, 100));
const now = Date.parse('2026-12-31');
assert(m.airs({ last_episode_to_air: { air_date: '2026-12-25' } }, now) && m.airs({ last_episode_to_air: { air_date: '2026-11-01' }, next_episode_to_air: { air_date: '2027-01-07' } }, now) && !m.airs({ last_episode_to_air: { air_date: '2026-12-01' }, next_episode_to_air: null }, now) && !m.airs({}, now));

// «Ещё» of a row of TMDB's: the foreign titles few have seen are left out there too, an emptied page is passed over
{
  const pages = { 1: [film('hi', 5)], 2: [film('hi', 5), film('en', 1, 'Dune')] }, nothing = () => {};
  const tmdb = { list: (p, ok) => ok({ results: pages[p.page].map((x, id) => ({ id: id + 1, ...x })), total_pages: 2 }) };
  const Lampa = {
    Storage: { get: (k, d) => ({ language: 'ru', tmdb_lang: 'ru' })[k] ?? d }, Lang: { translate: (k) => k }, SettingsApi: { addParam: nothing },
    Listener: { follow: nothing }, Select: { show: nothing }, ContentRows: { call: nothing }, TMDB: { api: (u) => u },
    Activity: { active: () => null }, Api: { sources: { tmdb } },
  };
  new Function('window', 'Lampa', 'setTimeout', read('filter.js'))({ appready: true }, Lampa, nothing);
  const more = (act) => {
    let got;
    tmdb.list({ component: 'category_full', source: 'tmdb', url: 'trending/all/week', page: 1, ...act }, (json) => { got = json.results.map((x) => x.original_language); });
    return got;
  };
  assert.deepStrictEqual([more({ lx_kind: 'home' }), more({})], [['en'], ['hi']]); // one opened from elsewhere stays whole
}

console.log('filter: ok');
