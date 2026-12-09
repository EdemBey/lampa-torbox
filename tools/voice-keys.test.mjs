import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { voiceKeys } = new Function(slice(read('online_mod.js'), 'voice-keys') + '\nreturn { voiceKeys };')();
const same = (a, b) => voiceKeys(a).some((k) => voiceKeys(b).includes(k));

// one voice, named apart by two sources
for (const [a, b] of [
  ['Амедиа (Amedia)', 'Amedia'],
  ['Амедиа', 'Amedia'],
  ['лостфильм (LostFilm)', 'LostFilm'],
  ['Лостфильм', 'Lost Film'],
  ['Дубляж', 'Дублированный'],
  ['HDrezka в Кубе (Kubik³)', 'Кубик в Кубе'],
  ['Оригинал (+субтитры)', 'Оригинальный'],
  ['TVShows', 'TV Shows'],
  ['Кураж-Бамбей', 'Kurazh Bambey'],
  ['Шёпот', 'Шепот'],
  ['Pazl Voice', 'Pazl'],
  ['Студия Пифагор', 'Пифагор'],
]) assert(same(a, b), a + ' and ' + b + ' should be one voice');

// two voices
for (const [a, b] of [
  ['AniDUB', 'AniDUB Online'],
  ['Украинский дубляж', 'Дубляж'],
  ['Кубик в Кубе (украинский)', 'Кубик в Кубе'],
  ['Украинский', 'Украинский многоголосый'],
  ['Сербин', 'Гоблин'],
  ['Английский (+субтитры)', 'Японский (+субтитры)'],
  ['Jaskier (EN)', 'Red Head Sound (EN)'],
]) assert(!same(a, b), a + ' and ' + b + ' should be two voices');

// one studio under its old and new names (the owner's list, 2026-12-09)
for (const a of ['AniLiberty', 'AniLibria.TV', 'Анилибрия', 'Анилиберти', 'L [AniLibria]', 'AniLibria.top']) assert(same(a, 'AniLibria'), a + ' should be AniLibria');

// quality and Russian in brackets are not the voice (Filmix «Дубляж [1080+, Rus]», the owner's report, 2026-12-09)
for (const a of ['Дубляж [Rus]', 'Дубляж (1080+)', 'Дубляж [HDR10+]', 'Дубляж [1080+, Rus]', 'Дубляж (4K, рус)', 'DUB', 'Dub', 'Dubbing']) assert(same(a, 'Дубляж'), a + ' should be Дубляж');
assert(same('LostFilm [1080]', 'LostFilm') && same('Кубик в Кубе [Rus]', 'Кубик в Кубе'));
// another language keeps a voice of its own; a studio's dub and a second dub are not the plain one
assert(!same('Дубляж [Ukr]', 'Дубляж') && same('Дубляж [Ukr]', 'Дублированный (укр)') && !same('Дубляж (Eng)', 'Дубляж [Ukr]'));
assert(!same('LostFilm [1080]', 'Jaskier [1080]') && !same('Дубляж Red Head Sound', 'Дубляж') && !same('Дубляж 2', 'Дубляж'));

// a name of service words only still has a key of its own
assert.deepStrictEqual(voiceKeys('Озвучка'), ['озвучка']);

console.log('voice-keys OK');
