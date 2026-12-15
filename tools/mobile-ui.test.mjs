import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { categories, pageTitle } = new Function(slice(read('mobile_ui.js'), 'mobile-core') + '\nreturn { categories, pageTitle };')();

const items = [
  { action: 'main', title: 'Главная' }, { action: 'tv', title: 'Сериалы' }, { action: 'cartoon', title: 'Мультфильмы' },
  { action: '', title: 'YummyAnime' }, { action: '', title: 'Русское' }, { action: 'history', title: 'История', hidden: true },
  { action: 'subscribes', title: 'Подписки' }, { action: 'settings', title: 'Настройки' }, { action: '', title: '' },
];
assert.deepStrictEqual(categories(items, ['Подписки']).map((i) => i.title), ['Мультфильмы', 'YummyAnime', 'Русское']);
assert.strictEqual(pageTitle('Главная - TMDB'), 'Главная');
assert.strictEqual(pageTitle('Аниме - CUB'), 'Аниме');
assert.strictEqual(pageTitle('Spider-Man - Brand New Day - TMDB'), 'Spider-Man - Brand New Day');
assert.strictEqual(pageTitle('Лента'), 'Лента');
console.log('mobile-ui OK');
