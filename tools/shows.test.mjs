import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { rewrite, kindOf, drawn } = new Function(slice(read('shows.js'), 'shows-core') + '\nreturn { rewrite, kindOf, drawn };')();
const S = '10763%7C10764%7C10767';

// Series: the shows' genres go, Popular (trending) as discover's popularity
assert.strictEqual(rewrite('discover/tv?first_air_date_year=2025', 'tv', false), 'discover/tv?first_air_date_year=2025&without_genres=' + S);
assert.strictEqual(rewrite('trending/tv/week', 'tv', false), 'discover/tv?sort_by=popularity.desc&without_genres=' + S);
// Shows: only the shows' genres; Lampa's own discover/trending prefix (genres set) fixed
assert.strictEqual(rewrite('discover/trending/tv/week?with_genres=' + S, 'shows', false), 'discover/tv?sort_by=popularity.desc&with_genres=' + S);
assert.strictEqual(rewrite('discover/tv?with_genres=' + S + '&page=1', 'shows', false), 'discover/tv?with_genres=' + S + '&page=1');
assert.strictEqual(rewrite('discover/tv', 'shows', false), 'discover/tv?with_genres=' + S);
// Hide animation: Movies and Series only
assert.strictEqual(rewrite('discover/movie?with_release_type=1', 'movie', true), 'discover/movie?with_release_type=1&without_genres=16');
assert.strictEqual(rewrite('discover/tv', 'tv', true), 'discover/tv?without_genres=' + S + '%7C16');
assert.strictEqual(rewrite('discover/movie', 'movie', false), 'discover/movie');
assert.strictEqual(rewrite('discover/tv', 'shows', true), 'discover/tv?with_genres=' + S);
// Home's «Популярные сериалы»: no shows, no animation; its other rows as they were; CUB's Home is another
assert.strictEqual(rewrite('trending/tv/week', 'home', false), 'discover/tv?sort_by=popularity.desc&without_genres=16%7C' + S);
for (const u of ['trending/movie/week', 'tv/top_rated', 'discover/tv?with_genres=' + S]) assert.strictEqual(rewrite(u, 'home', true), u);
assert.deepStrictEqual(['tmdb', undefined, 'cub'].map((source) => kindOf({ component: 'main', source })), ['home', 'home', '']);
// Other requests and screens: unchanged
for (const u of ['movie/upcoming', 'tv/123', 'search/multi?query=x', 'person/5']) assert.strictEqual(rewrite(u, 'tv', true), u);
assert.strictEqual(rewrite('trending/tv/week', '', true), 'trending/tv/week');

assert.strictEqual(kindOf({ component: 'category', url: 'tv', source: 'tmdb' }), 'tv');
assert.strictEqual(kindOf({ component: 'category', url: 'movie' }), 'movie');
assert.strictEqual(kindOf({ component: 'category_full', url: 'trending/tv/week', genres: '10763%7C10764%7C10767', source: 'tmdb' }), 'shows');
assert.strictEqual(kindOf({ component: 'category_full', url: 'trending/tv/week', genres: '18', source: 'tmdb' }), '');
assert.strictEqual(rewrite('discover/trending/tv/week?with_genres=10763%7C10764%7C10767&page=2', 'shows', false), 'discover/tv?sort_by=popularity.desc&with_genres=10763%7C10764%7C10767&page=2');
assert.strictEqual(kindOf({ component: 'category', url: 'tv', lx_shows: true, genres: S, source: 'tmdb' }), 'shows');
assert.strictEqual(kindOf({ component: 'category', url: 'movie', genres: 16 }), '');
assert.strictEqual(kindOf({ component: 'category', url: 'tv', source: 'cub' }), 'tv'); // CUB's Series too (Lampa's default source)
assert.strictEqual(kindOf({ component: 'category', url: 'tv', source: 'yani' }), '');
assert.strictEqual(kindOf({ component: 'category_full', url: 'discover/tv' }), '');
assert.strictEqual(kindOf(null), '');
console.log('shows OK');
// drawn: by genre ids, by genre objects, by an episode card's show
assert.strictEqual(drawn({ genre_ids: [18, 16] }), true);
assert.strictEqual(drawn({ genres: [{ id: 16, name: 'Анимация' }] }), true);
assert.strictEqual(drawn({ episode_number: 3, card: { genre_ids: [16] } }), true);
assert.strictEqual(drawn({ genre_ids: [18, 80] }), false);
assert.strictEqual(drawn(null), false);
console.log('shows drawn OK');
