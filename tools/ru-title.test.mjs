// The sources are asked by the Russian title when the interface is in another language; one TMDB read a card
import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

let lang = 'en';
let asked = 0;
let reply;
const Lampa = {
  Storage: { field: () => lang, get: () => lang },
  TMDB: { api: (path) => path, key: () => 'k' },
  Reguest: function () { this.timeout = () => {}; this.silent = (url, ok, fail) => { asked++; reply = { url, ok, fail }; }; }
};
const ruTitle = new Function('Lampa', slice(read('online_mod.js'), 'ru-title') + '\nreturn ruTitle;')(Lampa);
const got = [];
const ask = (movie) => ruTitle(movie, (r) => got.push(r && r.title));

const show = { id: 337738, name: 'Severe Luxury', title: 'Severe Luxury', source: 'tmdb' };
ask(show);
ask(show); // the other sources ask at the same moment
assert.equal(asked, 1);
assert.match(reply.url, /^tv\/337738\?.*language=ru-RU/);
reply.ok({ name: 'Тяжёлый люкс', alternative_titles: { results: [{ title: 'Тяжелый люкс' }] } });
ask(show);
assert.deepEqual(got.splice(0), ['Тяжёлый люкс', 'Тяжёлый люкс', 'Тяжёлый люкс']);
assert.equal(asked, 1);
// no answer: the card's own title, and asked again next time
ask({ id: 1, title: 'x' });
reply.fail();
ask({ id: 1, title: 'x' });
assert.equal(asked, 3);
assert.deepEqual(got.splice(0), [null]);
// a Russian interface, a card that is not TMDB's: nothing to ask
lang = 'ru';
ask({ id: 2, title: 'x' });
lang = 'en';
ask({ id: 3, title: 'x', source: 'kp' });
assert.deepEqual(got.splice(0), [null, null]);
assert.equal(asked, 3);
console.log('ru-title ok');
