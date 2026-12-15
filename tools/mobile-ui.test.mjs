import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { categories, grouped, groupOf, pageTitle } = new Function(slice(read('mobile_ui.js'), 'mobile-core') + '\nreturn { categories, grouped, groupOf, pageTitle };')();

const items = [
  { action: 'main', title: 'Главная' }, { action: 'tv', title: 'Сериалы' }, { action: 'cartoon', title: 'Мультфильмы' },
  { action: '', title: 'YummyAnime' }, { action: '', title: 'Русское' }, { action: 'history', title: 'История', hidden: true },
  { action: 'subscribes', title: 'Подписки' }, { action: 'settings', title: 'Настройки' }, { action: '', title: '' },
];
assert.deepStrictEqual(categories(items, ['Подписки']).map((i) => i.title), ['Мультфильмы', 'YummyAnime', 'Русское']);

// the sheet's groups: sections by default, mine, services (Settings is added by the plugin); empty groups left out
const all = categories(items.concat([{ action: 'mytorrents', title: 'Торренты' }]), []).concat([{ action: 'settings', title: 'Настройки' }]);
assert.deepStrictEqual(
  grouped(all).map((g) => [g.key, g.items.map((i) => i.title)]),
  [['sections', ['Мультфильмы', 'YummyAnime', 'Русское']], ['mine', ['Подписки']], ['services', ['Торренты', 'Настройки']]],
);
assert.deepStrictEqual(grouped([{ action: 'cartoon', title: 'Мультфильмы' }]).map((g) => g.key), ['sections']);
assert.strictEqual(groupOf({ action: '', title: 'Расписание' }), 'mine');
assert.strictEqual(groupOf({ action: 'settings', title: 'x' }), 'services');
assert.strictEqual(pageTitle('Главная - TMDB'), 'Главная');
assert.strictEqual(pageTitle('Аниме - CUB'), 'Аниме');
assert.strictEqual(pageTitle('Spider-Man - Brand New Day - TMDB'), 'Spider-Man - Brand New Day');
assert.strictEqual(pageTitle('Лента'), 'Лента');
// Shots is the bottom bar's tab, Lampa's «Лента» goes to the sheet
const tabbed = categories([{ action: '', title: 'Shots' }, { action: 'feed', title: 'Лента' }], []).map((i) => i.title);
assert.deepStrictEqual(tabbed, ['Лента']);
console.log('mobile-ui OK');
