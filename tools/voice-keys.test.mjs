import assert from 'node:assert';
import { read, slice } from './_slice.mjs';

const { voiceKeys, voiceSame, voiceLabel, voiceMerge, cdnBest, narutoBest, filmixVoice, narutoNamed, dddAscii, collapsAudio, cdnVideoUrl, filmixAbuse, filmixBlocked } = new Function(
  slice(read('online_mod.js'), 'voice-keys') + '\nreturn { voiceKeys, voiceSame, voiceLabel, voiceMerge, cdnBest, narutoBest, filmixVoice, narutoNamed, dddAscii, collapsAudio, cdnVideoUrl, filmixAbuse, filmixBlocked };',
)();
const same = voiceSame;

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

// The cases below are the native's own (WhereTest, 8bc02cc, 089ac6d, 6b155f4, d7324f4)
assert(same('Дубляж Red Head Sound', 'Red Head Sound') && same('RedHeadSound', 'Дубляж Red Head Sound') && same('Dubляж', 'Дубляж') && same('Яроцкий Михаил | Kyberpunk', 'Яроцкий') && same('Яроцкий Михаил', 'Яроцкий'));
for (const [a, b] of [['А. Гаврилов', 'Андрей Гаврилов'], ['В. Королев', 'Королев'], ['Рус. Дублированный', 'Дубляж'], ['Назаров Вадим', 'В. Назаров'], ['Ю. Сербин', 'Юрий Сербин'], ['Андрей Гаврилов', 'Гаврилов'], ['Гаврилов', 'Андрей Гаврилов'], ['Назаров Вадим', 'Назаров']]) assert(same(a, b), a + ' / ' + b);
for (const a of ['Eng.Original', '(PT) Original', 'Original [Eng]', 'Оригинальная дорожка', 'Original (EN)']) assert(same(a, 'Оригинал'), a);
assert(!same('Original Sound', 'Оригинал'));
for (const a of ['Украинский дублированный', 'Укр. Дубльований', 'Украинский дубляж', 'Укр. дубляж', 'Український дубляж', 'Дубльований', 'Дубляж [Ukr]', 'Украинский', 'Укр.', 'Українська', 'Ukrainian', '(UA) Дубляж', 'Ukr Dub', 'Ukrainian dubbed', 'Українське дублювання']) {
  assert(same(a, 'Украинский дубляж'), a);
  assert(!same(a, 'Дубляж'), a);
}
assert(!same('Укр. Субтитры', 'Украинский') && !same('Украинский многоголосый', 'Украинский'));
assert(same('(RU) MVO | AniMaunt', 'AniMaunt') && !same('(RU) MVO | AniMaunt', '(RU) MVO | AniLibria') && !same('MVO', 'DVO'));
for (const [a, b] of [['Андрей Гаврилов', 'Королев'], ['Укр. Дубльований', 'Дубляж'], ['Андрей Гаврилов', 'Андрей Ярославцев']]) assert(!same(a, b), a + ' / ' + b);

const found = (src, voice) => ({ src, title: src, voice });
for (const order of [['Андрей Гаврилов', 'Гаврилов', 'Андрей Ярославцев'], ['Гаврилов', 'Андрей Ярославцев', 'Андрей Гаврилов']]) {
  const v = voiceMerge(order.map((n, i) => found('S' + i, n)));
  assert.strictEqual(v.length, 2);
  assert(v.some((x) => x.name === 'Гаврилов' && x.all.length === 2));
}
// a merged alias shows its own Russian name, not the shortest of its sources' («Dub»)
let d = voiceMerge([found('kodik', 'Dub'), found('filmix', 'Дубляж [1080, Rus]'), found('alloha', 'Original')]);
assert(d.length === 2 && d[0].name === 'Дубляж' && d[0].all.length === 2 && d[1].name === 'Оригинал');
// one source's two dubs (Collaps «Дубляж» and «Рус. Дублированный») are one «Дубляж» too
d = voiceMerge([found('collaps', 'Дубляж'), found('collaps', 'Рус. Дублированный'), found('alloha', 'Eng.Original'), found('alloha', 'Original')]);
assert(d.length === 2 && d.every((x) => x.all.length === 2));
// Naruto Based's «Dub» is a voice of its own, named Naruto Based (d7324f4)
d = voiceMerge([found('kodik', 'Дубляж'), { src: 'narutobased', title: 'Naruto Based', voice: 'Dub' }, { src: 'narutobased', title: 'Naruto Based', voice: 'Subtitles' }]);
assert(d.length === 3 && d.some((x) => x.name === 'Naruto Based' && x.all.length === 1 && x.all[0].src === 'narutobased') && d.some((x) => x.name === 'Дубляж' && x.all[0].src === 'kodik'));
// in Russian the plugin hands the label already translated (online_mod_dub «Озвучка»): the same own voice
d = voiceMerge([found('kodik', 'Дубляж'), { src: 'narutobased', title: 'Naruto Based', voice: 'Озвучка' }]);
assert(d.length === 2 && d.some((x) => x.name === 'Naruto Based' && x.all[0].src === 'narutobased'));
assert.strictEqual(voiceMerge([found('kodik', '(RU) MVO | AniMaunt')])[0].name, 'AniMaunt');

// Where.label (6b155f4): the tag and the kind before the bar are not shown; a language other than Russian stays after the name
for (const [a, b] of [['(RU) MVO | AniMaunt', 'AniMaunt'], ['(RU) VO | AniLibria', 'AniLibria'], ['(UA) DVO | X Studio', 'X Studio (UA)'], ['MVO | AniMaunt', 'AniMaunt'], ['(ru) | AniMaunt', 'AniMaunt'], ['[EN] AVO|Jaskier', 'Jaskier (EN)'], ['(RUS) VO | AniDUB', 'AniDUB']]) assert.strictEqual(voiceLabel(a), b, a);
for (const n of ['Яроцкий Михаил | Kyberpunk', 'AniMaunt', 'Рус. Дублированный', '(RU) MVO', '']) assert.strictEqual(voiceLabel(n), n, n);

// CdnVideoHubRows.best: the plugin's 4K key is 2160
assert.strictEqual(cdnBest({ sources: { mpeg2kUrl: 'https://v/4k', mpegFullHdUrl: 'https://v/fhd' } }), 2160);
assert.strictEqual(cdnBest({ sources: { mpegFullHdUrl: 'https://v/fhd', mpegHighUrl: 'https://v/hd' } }), 1080);
assert.strictEqual(cdnBest({ sources: { hlsUrl: 'https://v/x.m3u8' } }), 0);
assert.strictEqual(cdnBest(null), 0);
// NarutoBasedRows.height: 1080 here, 0 when only «auto» or nothing is listed
assert.strictEqual(narutoBest({ sources: [{ quality: '480p', src: 'a' }, { quality: '1080p', src: 'b' }, { quality: 'auto', src: 'c' }] }), 1080);
assert.strictEqual(narutoBest({ sources: [{ quality: 'auto', src: 'a' }] }), 0);
assert.strictEqual(narutoBest({ src: '//x/y.mp4', quality: '480p' }), 480);
assert.strictEqual(narutoBest({}), 0);
assert.strictEqual(narutoBest(null), 0);

// CdnVideoHubRows.videoUrl: the playlist's vt goes with the video id
assert.strictEqual(cdnVideoUrl('https://p/', '19095060830942', ''), 'https://p/video/19095060830942');
assert.strictEqual(cdnVideoUrl('https://p/', '19267664960222', ' tpu24b.8M '), 'https://p/video/19267664960222?vt=tpu24b.8M');
assert.strictEqual(cdnVideoUrl('https://p/', '1', undefined), 'https://p/video/1');

// FilmixRows.voice
for (const v of ['LostFilm, 4K', 'LostFilm (4K)', 'LostFilm [4k]', 'LostFilm,4K ', 'LostFilm, UHD', 'LostFilm (2160p)']) assert.strictEqual(filmixVoice(v), 'LostFilm', v);
assert.strictEqual(filmixVoice('Дубляж [1080, Rus]'), 'Дубляж [1080, Rus]');
assert(filmixVoice('4K') === '4K' && filmixVoice('Studio 4K') === 'Studio 4K');

// NarutoBasedRows.named: only a name of the card's counts (the catalog matches by substring)
const norm = (t) => String(t).toLowerCase().replace(/[^a-zа-яё0-9]+/g, '');
const catalog = [{ slug: 'orphen', titleEnglish: 'Sorcerous Stabber Orphen' }, { slug: 'jjk', titleRussian: 'Магическая Битва', titleRomaji: 'Jujutsu Kaisen' }, { slug: 'e', showTitle: 'Jujutsu  kaisen!' }];
assert.strictEqual(narutoNamed(catalog, ['Breaking Bad', 'BB', 'Во все тяжкие'], norm).length, 0);
const jjk = narutoNamed(catalog, ['магическая битва', null, ''], norm);
assert(jjk.length === 1 && jjk[0].slug === 'jjk');
assert.strictEqual(narutoNamed(catalog, ['Jujutsu Kaisen'], norm).length, 2);
assert.strictEqual(narutoNamed(null, ['x'], norm).length, 0);

// DddExtras.ascii: DDD's okhttp refuses «Рус.» in X-DDD-Audio
assert.strictEqual(dddAscii('{"names":["Рус."],"pick":0}'), '{"names":["\\u0420\\u0443\\u0441."],"pick":0}');
assert.strictEqual(JSON.parse(dddAscii('{"n":"Рус. Дублированный"}')).n, 'Рус. Дублированный');

// CollapsRows.audio: by audio.order (none: 1000), «delete» dropped, a name twice once; pick the index in the raw names
const raw = { names: ['Eng', 'delete', 'Дубляж', 'Дубляж'], order: [2, 0, 1] };
assert.deepStrictEqual(collapsAudio(raw), [{ name: 'Дубляж', pick: 2 }, { name: 'Eng', pick: 0 }]);
assert.deepStrictEqual(collapsAudio({}), []);

// FilmixRows.isAbuse/blocked (07604ea): the copyright stub is no voice; all film links the stub and no playlist: blocked
const stub = { translation: 'Заблокировано правообладателем!', link: 'https://x/s/abc/abuse_1.mp4' };
const real = { translation: 'LostFilm', link: 'https://x/s/abc/1.mp4' };
assert(filmixAbuse(stub) && !filmixAbuse(real) && !filmixAbuse({ translation: stub.translation, link: 'https://x/1.mp4' }) && !filmixAbuse(null));
assert(filmixBlocked({ player_links: { movie: { 1: stub } } }));
assert(!filmixBlocked({ player_links: { movie: { 1: stub, 2: real } } }));
assert(!filmixBlocked({ player_links: { movie: { 1: stub }, playlist: { 1: {} } } }));
assert(!filmixBlocked({ player_links: { movie: {} } }) && !filmixBlocked(null));

console.log('voice-keys OK');
