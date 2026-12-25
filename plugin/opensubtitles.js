(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Выберите хотя бы один язык': ['Pick at least one language', 'Виберіть хоча б одну мову', 'Выберыце хаця б адну мову'],
    'Не удалось понять, какая это серия': ['Could not tell which episode this is', 'Не вдалося зрозуміти, яка це серія', 'Не ўдалося зразумець, якая гэта серыя'],
    'Ищу субтитры': ['Looking for subtitles', 'Шукаю субтитри', 'Шукаю субтытры'],
    ' к S': [' for S', ' до S', ' да S'],
    'Субтитры найдены по названию: ': ['Subtitles found by title: ', 'Субтитри знайдено за назвою: ', 'Субтытры знойдзены па назве: '],
    'Название': ['Title', 'Назва', 'Назва'],
    'Субтитры не найдены': ['No subtitles found', 'Субтитри не знайдено', 'Субтытры не знойдзены'],
    'Найденные субтитры не удалось добавить к этому видео': ['The subtitles found could not be added to this video', 'Знайдені субтитри не вдалося додати до цього відео', 'Знойдзеныя субтытры не ўдалося дадаць да гэтага відэа'],
    'Субтитры найдены, они в меню субтитров': ['Subtitles found: they are in the subtitles menu', 'Субтитри знайдено, вони в меню субтитрів', 'Субтытры знойдзены, яны ў меню субтытраў'],
    'Языки субтитров': ['Subtitle languages', 'Мови субтитрів', 'Мовы субтытраў'],
    'Искать': ['Search', 'Шукати', 'Шукаць'],
    'Субтитры': ['Subtitles', 'Субтитри', 'Субтытры'],
    'Пункт «Найти субтитры» в меню субтитров плеера': ['Find subtitles in the player\'s subtitles menu', 'Пункт «Знайти субтитри» в меню субтитрів плеєра', 'Пункт «Знайсці субтытры» ў меню субтытраў плэера'],
    'Популярное с субтитрами': ['Popular with subtitles', 'Популярне із субтитрами', 'Папулярнае з субтытрамі'],
    'Популярные фильмы, для которых есть субтитры на ваших языках: ряд на главной и вкладка в поиске (вкладка — после перезапуска).': ['Popular films with subtitles in your languages: a main-screen row and a search tab (the tab after a restart).', 'Популярні фільми, для яких є субтитри вашими мовами: ряд на головній і вкладка в пошуку (вкладка — після перезапуску).', 'Папулярныя фільмы, для якіх ёсць субтытры на вашых мовах: рад на галоўнай і ўкладка ў пошуку (укладка — пасля перазапуску).'],
    'Предпочитаемые языки': ['Preferred languages', 'Бажані мови', 'Пажаданыя мовы'],
    'На каких языках искать субтитры. Те же языки можно выбрать в плеере перед поиском.': ['Which languages to look for subtitles in. The same can be picked in the player before a search.', 'Якими мовами шукати субтитри. Ті самі мови можна вибрати в плеєрі перед пошуком.', 'На якіх мовах шукаць субтытры. Тыя ж мовы можна выбраць у плэеры перад пошукам.'],
    'OpenSubtitles API key (необязательно)': ['OpenSubtitles API key (optional)', 'OpenSubtitles API key (необов’язково)', 'OpenSubtitles API key (неабавязкова)'],
    'Ключ OpenSubtitles.com. Если есть свой сервер LampaX, он сохранится на нём.': ['An OpenSubtitles.com key. With your own LampaX server it is kept there.', 'Ключ OpenSubtitles.com. Якщо є власний сервер LampaX, він збережеться на ньому.', 'Ключ OpenSubtitles.com. Калі ёсць свой сервер LampaX, ён захаваецца на ім.'],
    'Ключ сохранён на сервере': ['The key is saved on the server', 'Ключ збережено на сервері', 'Ключ захаваны на серверы'],
    'Сервер не принял ключ': ['The server did not accept the key', 'Сервер не прийняв ключ', 'Сервер не прыняў ключ'],
    'Ключ удалён с сервера': ['The key is removed from the server', 'Ключ видалено з сервера', 'Ключ выдалены з сервера'],
    'Ключ меняется только из домашней сети, по локальному адресу сервера': ['The key is changed from the home network only, by the server\'s local address', 'Ключ змінюється лише з домашньої мережі, за локальною адресою сервера', 'Ключ мяняецца толькі з хатняй сеткі, па лакальным адрасе сервера'],
    'Адрес сервера субтитров': ['Subtitle server address', 'Адреса сервера субтитрів', 'Адрас сервера субтытраў'],
    'Оставьте пустым для адреса из настройки Lampac/Alloha.': ['Leave empty to use the address from the Lampac/Alloha setting.', 'Залиште порожнім для адреси з налаштування Lampac/Alloha.', 'Пакіньце пустым для адраса з налады Lampac/Alloha.'],
    'Нет популярных фильмов с вашими субтитрами': ['No popular films with your subtitles', 'Немає популярних фільмів із вашими субтитрами', 'Няма папулярных фільмаў з вашымі субтытрамі'],
    'Поиск фильмов с вашими субтитрами...': ['Looking for films with your subtitles...', 'Пошук фільмів із вашими субтитрами...', 'Пошук фільмаў з вашымі субтытрамі...'],
    'Выберите языки в настройках субтитров': ['Pick languages in the subtitle settings', 'Виберіть мови в налаштуваннях субтитрів', 'Выберыце мовы ў наладах субтытраў']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }
  if (window.lampa_opensubtitles_ready) return;
  window.lampa_opensubtitles_ready = true;

  var API = 'https://api.opensubtitles.com/api/v1';
  var statusCache = {};
  var searchCache = {};
  var searchPending = {};
  var current = null;
  var nativeSubs = [];
  var openSubs = [];
  var session = 0;
  var popularSource = null;
  var popularCache = {};
  var popularGeneration = 0;

  function storage(name, def) {
    try { return Lampa.Storage.get(name, def); } catch (e) { return def; }
  }
  function text(v) { return String(v == null ? '' : v).trim(); }
  function enabled() {
    var v = storage('opensubtitles_enabled', true);
    return v !== false && v !== 'false';
  }
  function server() {
    var value = text(storage('opensubtitles_server', '') || storage('online_mod_alloha_server', ''));
    if (!value || /^file:/i.test(value)) return '';
    return value.replace(/\/+$/, '');
  }
  var FLAGS = {
    'ab': 'ge',
    'af': 'za',
    'sq': 'al',
    'am': 'et',
    'ar': 'sa',
    'an': 'es',
    'hy': 'am',
    'as': 'in',
    'at': 'es',
    'az-az': 'az',
    'eu': 'es',
    'be': 'by',
    'bn': 'bd',
    'bs': 'ba',
    'br': 'fr',
    'bg': 'bg',
    'my': 'mm',
    'ca': 'es',
    'ze': 'cn',
    'zh-ca': 'hk',
    'zh-cn': 'cn',
    'zh-tw': 'tw',
    'hr': 'hr',
    'cs': 'cz',
    'da': 'dk',
    'pr': 'af',
    'nl': 'nl',
    'en': 'gb',
    'eo': 'un',
    'et': 'ee',
    'ex': 'es',
    'fi': 'fi',
    'fr': 'fr',
    'gd': 'gb',
    'gl': 'es',
    'ka': 'ge',
    'de': 'de',
    'el': 'gr',
    'he': 'il',
    'hi': 'in',
    'hu': 'hu',
    'is': 'is',
    'ig': 'ng',
    'id': 'id',
    'ia': 'fr',
    'ga': 'ie',
    'it': 'it',
    'ja': 'jp',
    'kn': 'in',
    'kk': 'kz',
    'km': 'kh',
    'ko': 'kr',
    'ku': 'iq',
    'lv': 'lv',
    'lt': 'lt',
    'lb': 'lu',
    'mk': 'mk',
    'ms': 'my',
    'ml': 'in',
    'ma': 'in',
    'mr': 'in',
    'mn': 'mn',
    'me': 'me',
    'nv': 'us',
    'ne': 'np',
    'se': 'no',
    'no': 'no',
    'oc': 'fr',
    'or': 'in',
    'fa': 'ir',
    'pl': 'pl',
    'pt-pt': 'pt',
    'pt-br': 'br',
    'pm': 'mz',
    'ps': 'af',
    'ro': 'ro',
    'ru': 'ru',
    'sx': 'in',
    'sr': 'rs',
    'sd': 'pk',
    'si': 'lk',
    'sk': 'sk',
    'sl': 'si',
    'so': 'so',
    'az-zb': 'ir',
    'es': 'es',
    'sp': 'es',
    'ea': 'mx',
    'sw': 'tz',
    'sv': 'se',
    'sy': 'sy',
    'tl': 'ph',
    'ta': 'in',
    'tt': 'ru',
    'te': 'in',
    'tm-td': 'tl',
    'th': 'th',
    'tp': 'un',
    'tr': 'tr',
    'tk': 'tm',
    'uk': 'ua',
    'ur': 'pk',
    'uz': 'uz',
    'vi': 'vn',
    'cy': 'gb'
  };
  function flagCode(lang) { var l = String(lang || '').toLowerCase(); return FLAGS[l] || (/^[a-z]{2}$/.test(l) ? l : ''); }
  // 40 px PNGs from flagcdn.com (public domain), kept here so that no other site is asked for them
  var FLAG_PNG = {
    'af': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAA3lBMVEUAAADgYFXeWE3VLR7cTEDkdmzdUUbTIBEAejbhZVqMFQuNPRzXNSjbRjrUJxnmfXPUIxTWMSLaQjbng3njcGXZPC9rsoneVkrqkoroi4IkjVJcqn3iaV+WTS9oaGfuqKACezcLgD4rKyvEkYSYyayIwaDwsapcXFtUVFMiIiJLoXEzlV6tVk+WKiGDg4K0b2OpbFN1dXSdTjd4uJPsm5P75+MUFBSPj47JopJ8fHsMDAydnZyZLiW9eHLtoZrxtq+4hnGTIxr30cz++vjzwLpDQ0M7OzvPrp+Xl5bPnpn27NEbAAABbElEQVQ4y63Tx04DMRAG4HUdDPb2zfb03jukhw7v/0IcuOTgjZDCnD9prN//GMbl3MPFPNxdjnETtP8CHZdTIZRpX4eOoMpkFCQNnWtwxAlAwFgAYKq8Wgg7kwDABM7BBAjOabUAvu8OAApL6gbIBWg0+3q47jzOARTCrqIhBZg205oW1rvjEXGoj2zgGSckb6UDLez2Onsni3+jJJzM06SvhbNN73m5rPgxRxULR8s8KZW0sLwZP69e2l5IwW37b6u8tdDD7qw8eeVvzI9ds8346zld6FfXt8boxa5YlMZO27dX82ot0a8ufx0URFJKZMUEVKNZ8MZ6edZA5hELJDzmgHhalPTxrB9331aIMRYIY8y9z2ZLH7hRHw8lihgJJGERktNWUvDX2499fPK4IERw6xTlg1pRe3pDKzqyzMsYqyytSVLcx6EQSIXExTQTYnqluA1fMOah0PKY8J+qV2/GphJAUvt/z/Um+AOBSy3XX79tTgAAAABJRU5ErkJggg==',
    'al': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAdCAMAAADvl95BAAAAPFBMVEX/AABnAACkAABEAAD2AAB/AADgAAABAAB0AABdAACaAACQAAATAADrAAC9AADCAACxAAAuAADKAAAZAAAlx7TxAAAAt0lEQVQYGd3BOXLEMAwEwCEJcACeOv7/VyuwN4NL8Xbja00AdQkgqwKYiPgh+RynyDnOLEdCpCb3ZWOvocs9VUTMjbx8jLRJc0MkNyOtkMVIaxmRSxM/kl6IdHN+uDVEjlT4Z5R0IFKX3fx126qINLXDCx/Fs2lDZBftTfnQ1rVsRGqGOPe4N12QKyLZLFuvZO2Wk2VEap99qpOus89eERE8mpHW8BD8a2opOvGCkIJXUsI7gm/3AyE0B0hs6PPBAAAAAElFTkSuQmCC',
    'am': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUBAMAAAANaGKIAAAAD1BMVEUAM6DZABLyqACiDTW2iij28IfTAAAAHklEQVQY02MQxAIY6CZojAUwDCxwwQIYlLAAugkCAEqQITXWYUwoAAAAAElFTkSuQmCC',
    'az': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUBAMAAAANaGKIAAAALVBMVEXvM0BQni8AteKFezROiqz6tbrwRVH+8fL4naTxV2HzZW/7x8vvO0f0dX73jZXov+ByAAAAN0lEQVQY02NQwgIY6CboggUwwEDqjmcMGCCUgWsOhmAVA2stcYIRDJyY2lEsMsYCGASxALoJAgC9Mikr8l0ABQAAAABJRU5ErkJggg==',
    'ba': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAOVBMVEUAI5VBW7DS2OxedLzMqR0GKJc9V67+ywCfjDcTL4o3UqwrSKedqtf9/f4VNZ2yvN8lQqTf4/Jua1TIVZ/nAAAAeElEQVQoz4XPWQ6AIAxF0QKCCjjg/herMYShLfT9NTlpcgH+pQTnvqxkG/Sz1qpLMRLDb+YwQCUD3e1CIJKBAF5rjyULIUZSxEKuiP/IFI0gKRpBUjSGqGgMUdHkY180hW3RFLZFAqxFAqxF0sdSJMNcJMNc9JTzBSoWCO7gk5l3AAAAAElFTkSuQmCC',
    'bd': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAYBAMAAAB6qqLzAAAAHlBMVEX0KkEAak6JRUYwXEq2OUPjLUEFZ03GNUPeL0JrTUfISCBBAAAAYklEQVQY02MQxAIYqCNo5BqijC6YxAAEaqiCwgUgQXZDFEEhBjBQRBE0gAgyowgqQASZUAQLIIIsKIIBEEEOFMEGbIIO2LRjtQjqpGAUQUmI4EQUQTGINxMJBwj2oKNqHAEAY1EgMcMScm8AAAAASUVORK5CYII=',
    'bg': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAYAgMAAAD16ldTAAAACVBMVEXWJhIAlm7///+uJ0PXAAAAFUlEQVQY02NYBQcMVGWGwgF1mTQCAF49T7GuEQs4AAAAAElFTkSuQmCC',
    'br': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAcCAMAAAAkyw3kAAAAkFBMVEUAlED/ywAwJoEOlzwemjdQSI83oDHjxQZKpC2fthhGN3NAM3VZU5fywAjEmyQ/NYf5yQFoU101K4OVd0OvuRRzdKTSwQuOshx8ryFjqifCvQ+p0MFGP4y8w8q+0tKXrLjwyATrxwXltRC+lyhkXp+JdW12XlWkgji0uM+rqnXr8vDS593K4tmZflSJj7ROQ3x/jyqZAAAA70lEQVQ4y82T2RKCMAxFTaEKBSwUcQEUF9y3//87IwVxpEp9cbyPmTNZbpJO56/U7WphxghgZLRzVg9QPasFM20oZX9MOpmDFwaOE4QeLCbv08UAfUYKsT5AbKq5sY8ceQhJf6zyZIiNeawGmYeB4atThhxiPzsektku4i6SW8VQ0hOAtStE6kZZMkVyI2NPTpmDypOqMo2SLGVVdGA2QAchLtnLKWqAdemAins+eifzaaN0PUzICTYniurpWb2hwp6lQzjFjJzQnC5V9lSGr8ppXC5Wbwx/WeH1wwr1j+KLM9M/XPkKvs4r6D/Xz3QDO1IMs+uu/zEAAAAASUVORK5CYII=',
    'by': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAASFBMVEUAfDDdWmDYQUnniI3rn6PicHbWOUHOFyA0YyzaT1b21dfgaG6Qa1XokJXlgoflf4XeYGbSKzTTLjfQICmdQjWKSzXxvL7xvb+w/E4wAAAAbklEQVQoz63SSRLAIAgEQEXQoHHJ/v+fpsgHnEM4d0kNjhO640jzcbESbwgslKNHoHZphMARuCoC/cEJgrsmxcLkmKEwpTFDqyUE8b/C0sHVcBg7z7nM5zv46oCxL4SglQKCVjMIWnEvBAo90IsvXK4Q3osKdDkAAAAASUVORK5CYII=',
    'cn': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAOVBMVEXuHCX3jRL//wDuISPyURvvLCH6ugrwPh7xSRz0ZxjwNyD1ehX+6QP7wgn/+AH5ow793wX3lhHzXBqicYSuAAAAX0lEQVQYGe3BSRKCQBAAweplVgYB//9YY/QMdHgmk7+kxB1janvhhjD5mzvD+XHn3CKbriIJsG3lXMqqOipTMa4MVSegvo5d+KqdC61gwmQ5GyG9E+ALMS0XYhKPR9wHPPwBnsz8tAoAAAAASUVORK5CYII=',
    'cz': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAASFBMVEX////J1eIpV4slP3NiMFTMFR709/nXFBoRRX7rio0SRHx4lrZniK01YZGdITa6ydovPW6lIDIUR4BiXoPr7/SrHi+yHCyJo78AN5mYAAAAgElEQVQ4y43MVw6DMAAEUfouDqGX+98UAoowxfbO99NE1RhpmaTRIMmqECGlKfeE6QGZxCKk+RQaDE5p5Z3akN9YhOzdU96kc8q77BcNbg3lS09oMrz1gO0MBZoshwLbCRCge3eFaQcI0LuzoH93wsDuD9MaUGB4t0Nl94PSbmsFe0sUwB2zTMMAAAAASUVORK5CYII=',
    'de': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAYAgMAAAD16ldTAAAACVBMVEUAAADdAAD/zgDGIigcAAAAFUlEQVQY02NgoBEIhQPqMlfBAVWZANYST7G6bxb2AAAAAElFTkSuQmCC',
    'dk': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAeBAMAAACs80HuAAAAElBMVEXIEC7////WTGPYV2zJFjPigZEAQ1emAAAAJ0lEQVQoz2NgAANHQWEGDDDsBZXAQFFQVAkBGASxAEoFsVo0gkMeAIyVE9snzfM0AAAAAElFTkSuQmCC',
    'ee': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAZBAMAAACx9nFWAAAAD1BMVEUAAAAAHDQAcs5AQED///80rM3yAAAAHklEQVQoz2NQwgIYBqGgIBbAMAiBMRbA4IIFDEJBACXuRRGWf4hoAAAAAElFTkSuQmCC',
    'es': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAApVBMVEX6vQCtFRnBPxP3tgCkSRTxsQC9miCtkjL3ugDcdwrVkwndpwauUEi3k3ecLQyvGx01YomtXy3Zhha+gw+4LiCzn4jKeBKyYgjmoAOkXUK/RhC1kJmmKh+0oKCbYwN5OAWWHxSVi0HypQNcdGsDAgC9g1j6vgSWhnLfsSXCn169cE24eBuaNwzQaiOYagW8bxWIOhqoKhPLdq4yUHR+UgVZLWaBHkAs3esWAAAAk0lEQVQ4y+WTVxLDIAxESQwBAwb33tKc3sv9j5YbWJp8JvurNzsrzYpMkCI/BU6RIt9phqIcJSOpEGBu7c2WA+iXOWmbtTmTACh42PdelSgwp+d2nXdvTjuAc3X5vL6qJo4XQEZ9qd8PXaR7yDE5GFOf6XbNRrmB8cgcKaUraJm5z4NiE4RLH3FyIUaG6Pb85XN9AIg9CvrV7UGSAAAAAElFTkSuQmCC',
    'et': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAY1BMVEUHiTAUSqtqgW53iWVEnSbjRhaBkF3aEhr83QkPR69Ha4cnVp0ZUKKnp0POFCEHekuUm1A4YZHKvSuuHTp7KV5TNHtNRoEuPZdfMXMLXYMJamoLYHzw1hAkanVXdXozXpbhRRf5w2YuAAAArElEQVQoz83OyRKCMBBFUbqjjTcDBCdwxP//SrcESty48C7zTnWlqv6o9nq5XNvv7gYAt2/nYhQ6j8Q4P7opeoBHDQ+Pcql20+4CsXPWRZB7MZUwoWbJ5Wzm2K9Ah5g3sKcDW4EKQTMxaQC3ArP40aulpx89aQXuAaeqzmD+x+201xmsCyFkOBfLtqqLml4gBET6plxmsG4GEIFh5hawrg/H0+l4WDwv4Yd+D9+JchLxuc7iKwAAAABJRU5ErkJggg==',
    'fi': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAYBAMAAAB6qqLzAAAAElBMVEW/ytoAL2z///8bRHw2W4sBL2zkHzVXAAAAKElEQVQY02NQAgFlQUERJQRgGISCYMAMFGRAAoKYQJR+glidNETCEwBPSDATCt0c6gAAAABJRU5ErkJggg==',
    'fr': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAD1BMVEUAJlT////OESbvr7aqtsYrjF9NAAAAGUlEQVQoz2NgAAMWQTAwUgIDhlHBUUG8ggBpKyX5efKDZQAAAABJRU5ErkJggg==',
    'gb': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAANlBMVEX////w8vfyxcx8jbJCWpAOLHFVa5sBIWnIEC7WTGLnv8qAkLTheYpecqHx0digrMfz3+T21dqBS5WQAAAApUlEQVQoz8WTyxpFMAyEpyqOuhTv/7IntImmurAzC59kfsIIhA5wnn6iASMLgzbIT2Fk6joUaAUKBsiJm+kJ0iyuR1mQBam8Cex1dINkZ6EesSZwrR8JfdYWl7AcbCRw5ypytYmPpy6w3X6jL8HXL6PxOODgTPYEcnXmFe94cuBsdJzwpIFrRwK3WPkJLQqL2aUoUVisXjOvLizWWNyMVljrV0gz/wdhEi0lRIbcAAAAAElFTkSuQmCC',
    'ge': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAPFBMVEX/////AQH/k5P/2tr/VVX/0ND/8PD/AAD/v7//VFT//Pz/o6P/eXn/5OT/6Oj/ra3/QED/bW3/AgL/goIzX1AkAAAAmElEQVQ4y9WUwRKDIAwFMTQsBRGx//+vvWpkKnZ66TsyO0wCmzhn8wR4uOtcgCH6HuhjMKAy98AZPWBJKq2qBbU2qqQ9CUC2YAbgcKN6RBcLLipb0WRqfPVr9LbrUHpgCeH2O0abFWA9HbuJoUx/AQ53fdvH0Z8Z9dEXJJztCcLi9/akTz4eQMk0ORsubcvyrY+jU/i7BfAG2HUPLD1uY6EAAAAASUVORK5CYII=',
    'gr': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAElBMVEX///8NXq/l7vceabQ5e73T4vEDTXxUAAAAL0lEQVQoz2MQFBRmUBREBQwkCzowIAPiBaEgEMVM4gUptJ1Cv1MIBLEAEgQH1HYACa0Xnvxthh0AAAAASUVORK5CYII=',
    'hk': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAVFBMVEXuHCX1eH794+T3mJzyU1rxRUv2io7/////+fn//v7uJC32g4j7vsH5pqn6t7rwOkL81dfzXGL/9PX0bnT3kJX7y8393N3+7e71fYLzY2nwNT35sLPTyISVAAAAmUlEQVQYGe3B13XDMBAEwEXcOyQSzJb679NugBC/9TyDbzeZjieycsIDQUmPBxyrVnwQABS7MPacPe75eWs/zcq188+ccKeTIpdcUeczkxF3JtXK1Znc3xSJBrccRawPoRlXPEaM1aOG1S024YOw+lZWXSrGXgsp+1sOTRiKdMp4SqPHSD94sqRNyAkjYZfZAHjZgme2hH/AL5JVBleYonGCAAAAAElFTkSuQmCC',
    'hr': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAflBMVEUXF5b/i4v/z8//MzP/VFT/bGz/RET/////AABkZLlZk7H/f3//ubn/vLyOi6v1FRhdMoqHZ6isdo5rWaFPcpCmWosrhIr4DA7rsr6tmbGIO3ksFIf/q6v/X1//5OR7DFTgRlC+UVZWSYHnh456M3t+XR/rhozhPkchoeE/gXy+3cuTAAAAjUlEQVQoz9XNxw4DIQxFUQZiQ4Bhem/p5f9/MFGyMwuQssqVV09HMlORsV9g10XArGxGraumzALQteP2rK916wLw/qguWp/c8UDhjjTc4N15oDuTJBQSUQqkuweTxHwuCDlXaao4D0IUK+Ia8RoWC2AXCEL7fW09uCcVZgaYTUF35pX3iH3OYpom9p+9ACjyE1njVuFIAAAAAElFTkSuQmCC',
    'hu': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUBAMAAAANaGKIAAAAD1BMVEVHcFDOKTn///91lHzaXmqHQA4RAAAAHklEQVQY02MQxAIY6CboggUwKGEB9BM0xgIYBhQAADUyITX9PIBgAAAAAElFTkSuQmCC',
    'id': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbAgMAAABzfiX9AAAACVBMVEX/AAD/////f3/sDLJDAAAAFUlEQVQY02NgGFxgFRwwhMLBYGACAOpnMc9afqfwAAAAAElFTkSuQmCC',
    'ie': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUBAMAAAANaGKIAAAAD1BMVEUWm2L/iD7///+y3sv/174BQJ8QAAAAGElEQVQY02NgAANmJTBwFAQDhlHBwSQIALIxHTlPIfkHAAAAAElFTkSuQmCC',
    'il': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAdCAMAAADvl95BAAAAM1BMVEUAOLiOpuDe5fZ2k9k+aMn3+f1Kcc3///+/ze1aftEhUsEPQ7xjhdSmueYzX8bCz+7Aze2vtD63AAAAaElEQVQ4y+2TUQ7AIAhDUYGKOt39T7sLLINk/izZ+25KgZQQhMLCGoS+QHiZN3c0iwkr8+kKJZl11W6W5NmRy9Dj4FHYGZ0bARBq2cs4FQB0wneUkOMsgyMZ41sDWMxr72f+Kmyqwi0X1aYXnak9dEQAAAAASUVORK5CYII=',
    'in': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAMFBMVEUEajj/aCD////f3/GpqNhPTa7MzOiOjMthX7f5+fxubLyFg8b4+Py+veF1dMD9/f41r+HyAAAATElEQVQoz2MQxAIYhoqgEhRoloZPgrHhgqZuKcEYgotNnK3QBfXb/J5koAsq722NuG2Ern2Z95YsDDOLTZzNMQRPuKX0YAiiuHMoAwA5/S6KfoLQ6QAAAABJRU5ErkJggg==',
    'iq': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAMFBMVEXNESUAAAD///9+vJy83Mxkr4lxtpNUp33b7OSHwaMljVjV6d/1+veczLM/nG3k8erANtJ8AAAATUlEQVQoz2NgGMpACQtAETyELqh2aJLSlvtogiFKSUquFiiCh7ZNCU5SCUUVTH/+rrxk1ypjFMGpyca2Vz4be6IINuF2ElxQEAsYKoIAxoYwlops4bIAAAAASUVORK5CYII=',
    'ir': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAXCAMAAABODP0nAAAAVFBMVEXaAAAjn0D////wkZHkSUme1KtfunRduHOo2bTjRERYtW7xmpriPT2k17DujIzxl5f+9PT96enxnZ30sLBDrVzfJyeKy5nrd3fsfn7tg4P4y8v0s7NKuoUCAAAAkElEQVQoz+WPRxLDMAhFlSBLVrOae+5/zyCcsrAXrBPKvIH/FyBuzBA/ZRyVtlprq9QbloDdoOyhj2LuuxC6nvKF7xw+8yzu58j5Ynk2pr0+9sQwuhpLLQxjWcGtHCNsw7AB58bsfebciF+nq68XBxAhDggAR4jQgI1FAuqLmKSRHkvKBmMaDEHS1hz6JP4ynkIfCksRzajdAAAAAElFTkSuQmCC',
    'is': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAdBAMAAAAqZzNAAAAAGFBMVEX///8CUpzcHjXA1Ob40taZudfN3ezt8/jpsXWEAAAAMklEQVQoz2MQBAExJyVWQQRgGH6CxiBg7qTEbowADBDgpMSADJSwABIEsZqJ1faREfIAYs8yr+qW0IYAAAAASUVORK5CYII=',
    'it': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAElBMVEXOKzcAkkb///+q28EBkkbvt7tlcfnnAAAAGUlEQVQoz2NwFAQBYSUwCGCAgFHBUUG8ggBTFC/I4rFoIQAAAABJRU5ErkJggg==',
    'jp': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAOVBMVEW8AC3dfJPMPF7ILFHQTGvuvcjADzn////55urjkaXyzte9BTHqrbvDHEP++fr77/Hst8PmobHXZ4H4lhdsAAAAcUlEQVQ4y9XTuw6AIAyF4XKVclXf/2FNjDF0OMjgwj9/YWgLbZPRkjA4Zhc+YbB0Z8MYHp6efB7BmOgtRQyroQ6aCmEm0Q6hklBBqCXUEHoJPYRm9kUr4QkhS8gQttK70vBmHM1tRkyS/7me+Xtc+hdeTWcZDIhvaeAAAAAASUVORK5CYII=',
    'kh': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAaCAMAAADyku75AAAAXVBMVEXgACXX09TTwMPS0tLke4rW1tbaACJxF2IDLqHj4+PLycreIUDWn6fh4ODLvL7Ozc3XETHZ2dnMxcbEdoHPjJbUq7LVGDjKSV3NtLjSbX3ae4vMsbXQRFu6qqy6pqpccB/uAAAAo0lEQVQ4y+WTOQ4CMQxFs9mQTJw9swL3PyYjqJBIlBpe8eXiFV+Wza6DsJ8SL4OwL8yBjZHzgDQxhsLha+ixCGRBynDat54XLM2YTco4k+01LSI+hDfGi3sUpSNukq9SAkjpON96Fb13xnAwxnm/tD20Lh11TWmtR3IWm+JOAETv4JH25g65jkBaA2h9ipq3djkpVapSytozalHqQxw+ir/8mSd3phfnaLovsAAAAABJRU5ErkJggg==',
    'kr': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAvVBMVEX///8AR6DNLjrt7e6cnJwKCgoaGhrY2NiMjIxAQEB5eXmvr6+8vLyEhIQdQ5IgICCYmJivMUn59vfExMQ6OjrGxsaJiYlkZGReXl5wcHDQR1P55OYMT6TyyczH1ur+/f0RERGVlZWhoaEhISFoiLzZ4/HmvsZnOWx7n84HRZzlk5rOND/FLj3109XOMT3Ozs5HR0ff398zMzMgXqyFNl3dcXmWkrfkjpVKPXvCgpUmYq65zOXIqLuwvtqfudvB4UIoAAABKklEQVQ4y7WTWXeCMBCFmZCEQEBRW8oiKuC+Vbvv//9nFdLIaRPl+GDvS3KG73CTmRvD+D9Zpl4zLb02vHN6aq3nXOkgawfU/fNT06WsjVVuTzjB5PZ36ZpkJA9UczvahXb0s082XbHe2OFONccFpgGtvifLGCH0mFTeDqe5Yo75yCduuUlXSGiVCnOfcuWUlmeH5TLdIqltKsw9vUGsvHI3RrXiypydaPr0QHXWCG0apvMksRYsZmjZAI4fJFfq5bkBnMNsLTmA1wZwALCQGMDHCai6tfEGtVrDo7eWfRz0a/DzaB/rydTkVxUz4o+UyeQFo5mYtTm/B+iP38WsXZqpQbMjzg7pmUwMmR7GtejuyzT6ah59grU8Gqzw9IR7esLPfzNnv8KL6RtMsRLeZtvj3wAAAABJRU5ErkJggg==',
    'kz': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAANlBMVEUAq8KJznF+y3cbsrFCvJpNv5Qwt6VVwY//7C1gxIgNrrojtKxsx4I4uaHu6DZxyH6X0mm921N+8QkYAAAAn0lEQVQYGa3BOYIDIQwEwJbQgThn///ZtSMDTghchXuigiv8BK4EK644GQ5SLeGLh2NT3D084RSu2HgbOZMXHBoFVsVHfomKgzbDolTNb81QsOHH8VEpycgvbtSxCVJ86J8Ej5yp2WBsdBoW3KuEuKT5dGwaORYmFpKqR2fsYipWPVVhtmQ4+HTsSpg8Eyclw6FIT/gSpLjSWHFFXfBL/4qzBKnNC5pZAAAAAElFTkSuQmCC',
    'lk': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAe1BMVEWNFTrccQXwpir6qh7xqCvwpyvcpyf/vikAU07rdACLEzicKzf9tiTRkyKEEjXuriXcqSn2tSX9vCe9cialVyWGHi6vVyyjRSzoqSSzXynDfSSOHDSbOS+QLi2WQSbcoCJ8ES+eMzKPOiWMKC7loiaxaCSmTirdmSXCiR4lgVLLAAABEElEQVQoz42S2W7DIBBFp2mSaUmAsBjwhhe8/f8X1rh9aGpT5bwgoaPhirmALwKIj8g9IvF8OR8SxetH5O1z5R27vAQAAs+Y7vRXtNwA1P5HYIzFoxJmJ97KibChYswqpT2Vw0QI2JrsxThHtgPnV9osXqtm1DHMoRhkqyk6x5UotNZ5UqxlS6lrOA3tpPuekqR4Z5lv6NL0xhhFFSREonlVDoI7J7efLlIi+KVXv1Yyp54mbSFoNL4H/jMx0FkIiYKrkQvEOpmx51lRUfQMiOMDhuTELI/bwHHNZrC+F8cZuyneE9W4dc12FqMMUNn9Cq3I40sky2I0FrI2lIel6PIb7CjzrWbPxT1dDtka/hpfXzgfThA9A20AAAAASUVORK5CYII=',
    'lt': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAYAgMAAAD16ldTAAAACVBMVEUAakTBJy39uROFpPmTAAAAFUlEQVQY02NYBQcMVGXSCoTCAVWZADw2T7GdUBaTAAAAAElFTkSuQmCC',
    'lu': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAYAgMAAAD16ldTAAAACVBMVEUAod7tKTn////17qLaAAAAFUlEQVQY02MIhQMGqjJXwQF1mTQCADw2T7EmcircAAAAAElFTkSuQmCC',
    'lv': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUAQMAAADFiO34AAAABlBMVEWdIjX///941e63AAAAEklEQVQI12NgIBH8BwEsJIkAAKwEE+3AWvguAAAAAElFTkSuQmCC',
    'me': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAb1BMVEXjAAD/wADllQ7iJwTomQ7jAwDhLQbkbAv0rAXjUgrkXQrjeQ3wogjsngzgIAXkZAvkWArrggriFQPkSQjriwrnpA1lfXDjOAVypjePi0j4swRrkFKgjES+ii3IdCCZkDnLaR29jS7thwnRWhm8kS/nQ3OfAAAAnUlEQVQoz63SxxHDMAwEQAjMmVSOllP/NboCQ5yx770fHA6aykADVfkNtqwCCgCmnAQQF9ACMEQJYGnIypS9jD7JnpGw4xhLcX3suSGhxbW8HsddrVyRMAf93PdxdDokEpow6PF4L9qHloTSYli27eRo6KuFEXmY5yHFm6B7NB0qrRV3KGnYOZE5TzC1Vy+UYL1XdaOI7N8z+wIr8wEEVwbyZYrUMgAAAABJRU5ErkJggg==',
    'mk': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAUVBMVEXYISbtoyvhWCjaKSXxvivgUyfqkSr46S7wuSv0yyzeSCb24C3dPyfiXSjkZyjaMCXneynywizsmirogSn11S335i7lcSnurivYICbphintqCskklz4AAAA2UlEQVQoz42TWRaDIAxFQYYgIKg4tftfaElBbYta34cnObmSgUCEgijKyKYaoN49TzGuRDTf6CC2UA/Qb44YVgxVISrXQx2AyyaTiFX7+aTiMZ/OyQB8snSsgn9iGR1DLjKXGMYSQzUcuEVDSvza6DbkWE1nJsyINUzmFEvozByljs3dL2ZqRWXrhM1N64BzC7kxZoVrJVW1IbAp/RJLi+I2hfdoCXYnYJEaZwyPMnXRjO+V6n3ZTDmeRevlcjwHAz+6l5tXeL4U37tzvWbrNt5c3L9P4ZmewgtmuwzwCdCZ6AAAAABJRU5ErkJggg==',
    'mm': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAASFBMVEX+ywDb8tvtRFM6tDnpKDg0sjLM7Ms0sjPqKDn////2naX82Nr+21D8/fVWv1Wr4Kv0jJXp9+n+8PLwZ3PqLDz/7ai147V9znwEGTPiAAAAmElEQVQ4y92Q3Q6DIAxGxermB/KnqO//plOnWWBYuVuycwFNc8LXUlV/Tt8XitNUKGpdmAzksttnigXsV7PNiB7wrEj2sSGwIvbSUv5FmhEx02X0oj+aXrgZjTg9Yfhl6DAF3W3tD/Hue8wZbVKx6SLk6sjtcHG/SUWFYezCOEDxYg1V77dCzYpOhnc/SMe/mC1zM17xS/EFx3gWYdKMbi4AAAAASUVORK5CYII=',
    'mn': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAM1BMVEXaIDHiRSXwhxPcKC33pwvmWyDzlhAAZrJJTYb/0wDlUyL7uwbteBfqbRvnYB9IT4beNCpZBJz/AAAAZElEQVQoz63TSw6AMAgE0ALTWvqz9z+t2zbRZIzO+gUCgRDW5GPJGZ6zwXwnxDhoKGRFnRwcNRkDDe5CVeypcXAqNYynUtvwSEAASkHRESlYgU62dg5K6/HfYcj1vLnHT3B/hQso5gpTJ2zCGgAAAABJRU5ErkJggg==',
    'mx': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAXCAMAAABODP0nAAAAh1BMVEUAaEfOESb///+qzMHvrrXR0rWKYUHe4dHy7+fW069pPyP8/PnBxKJwra/ur7a2upL19ezm28vRtKOng3HIrHHnzserlmmSblSgelzQ6OJRkpB4VDxkRjXDs4r889m4296Bp6mfZj9/Tie5r6i7083Dtq7b2MLcwpGUlI+Ogmu5iVulyszYwIRdbSBmAAAAfElEQVQoz+XTtxbCMAxAUUMid+P0XihpkPz/92U1A0dkzpvvIh2JEDfv6nS7uJHf0D8TVGH0oOkfUCQfKiVHYTe1RSOfMQYD1c60LmiuEKhTveVNPb4sAsVgljV7xyEgkENpqsrcgWHDMCiTrBeAr4drFtngbNdzHH5/4Q77sAk1toKo3AAAAABJRU5ErkJggg==',
    'my': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAP1BMVEUAAGbPNjkWElwtJFPlf3/YPz9mADPyv7/////MAAD+ywBKO0hkUD3tvQd5YTXPpRKZeiiLby4NCmC1kR2kgyQNwyLcAAAAiElEQVQoz62ROw7DQAgFJ2AnMftf+/5nTWFLSYHWW2Q6xBMjABw2h6ulrYZvcHE4Oy0F6F36Wb4cAMhJAYkxylhtFSCUVMJwoloEtJpZ1VFQrAESk6UsQ/VegB5yy2M1Ug4AVb07T99Lvja+OThdfz7zduDp4KofDquDq3HV6yTzwf+rl0mm1R+RJBEw0tYURgAAAABJRU5ErkJggg==',
    'mz': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAulBMVEUAAADVHy+pCynncxtAQED98H9/t7P84QDSEDQAcWiVCCPDDS/YLDE7Ag1PUFRvNELaWR7NETR2CBz62AHuoQ31vwfNDDDwqwzX06+mJD4FbmYjYF/BFziIMUXRDzMPaWMZAQbTFTLaNSrstxvmixLfaBprTUjLphxuVwp9fX1ycnL1x3HdRCf4zAUoAwnFKEaNmJzUxlTEgHcVDgBUBBOHcGJMRArq0SbX19asp4BhERCAYgCteAisrKwYLAGlAAAA2ElEQVQ4y43Rx1bDMBBAUckC9JBL4sQtjeD0Ru/t/3+LRSA72fPW94w0kpoML0UpBiMhZJwIIWlnKIPUg6kMpoxHIgikiRByNZkKoAa4u79o6LiMiSAs0s6ZPwW459wELgB6yh849bn+igMAgmsv1Iunzfx1sy5LAxDG3on6+yHZbt/fzN/2t96ji9Uu+dk9Hl3DxDB++aiqalW03BHXK/vLzHZd69Y6n8Eyg7Z3jGqAiGh/3tDpr+n2bVP/sF5YK4F6bkXwcGNF0FgrgTqzIjjLrQi2vMqpXyhaI3u2jbk/AAAAAElFTkSuQmCC',
    'ng': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUAgMAAACCKJcoAAAACVBMVEUAh1H///+q18VeAlDgAAAAFUlEQVQI12NgYGBQDQ2NYICAYcUEAOKRFw2YFuXeAAAAAElFTkSuQmCC',
    'nl': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbAgMAAABzfiX9AAAACVBMVEX///8hRouuHChfbmbQAAAAFUlEQVQY02NYBQcMtGLSAYTCAa2YAJQLWaccQRfwAAAAAElFTkSuQmCC',
    'no': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAdBAMAAAAqZzNAAAAAJFBMVEUAIFv///+6DC+/x9bNSmS6wtKircPAIUHGN1T//v56iqmMmrWaaF9zAAAAO0lEQVQoz2NQAoHCAIbEJiU4YBh+ghMFQQAoKAgHkgzGYLCBYbExAjBQCLCaidV2FxBwBAq6IMDwC3kAfHpfnYepGtcAAAAASUVORK5CYII=',
    'np': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAxCAMAAACf+RsMAAAAqFBMVEVHcEwAN5IANZoANpMANZEAN5MANpMAOJMANpUAN5IAN5MAN5MAN5QAN5IAN5MAN5PcFDwAOJP///96I2JuJmelHVEjMYTKFkMXM4ngLlLCF0XdGUD85uv/+/z40dnxna7mVnPiOlzeIkjlTWxALXn1usbuip7+9vjnX3rqb4j62N/yp7bRFT+0GktYKXDsfJL98PL74OX2w82VH1eEIV73ydPsgZfzrrwXs67IAAAAEHRSTlMA3ghyLPAhQBjnjtdYtMSiHda7ywAAAblJREFUOMuN1Ol2gjAQBWAXcKnWTlCRGHZkt4K22vd/syYGZREw8/s7WeZOMvicDcQKyWNBqKKVJATX3yr6EIIAazScCkHYH9DXTAQC/GjyUgjC8YRWExEIsFXl8UgEwnGDFpIIBGCdGolAgF80XwpB1qn2+Jvw3qlxHyTkealTW/wFjCLLt3HfpSj0AOw0VBQ9w0A8Tjcv8VMYYIgNhZaJIXPKS9XjpxCb2GdO0QP7UulUPX52xkBPODRDp3L93aEaP4PkqhSV1Tu11cr4+a2t+xl1u9lT2qlH/EV7XC+LHWipZ6cqyey3rXXg8VfgTkVdReOvZk3leNpeUn0odqosCQ1un3xC/EZySDtjeUBwj+QwtXD455hRz5ocBvk5zBPD4bvPpXboXv2UR2hdrE7JVozCkM+EeXaLNSetEKeP6bkR6JJo7aZG8oCJHndJdsbYf0DLJtAh2dbOuXB5+RJ2WkNSSJL8cneGbwTl0DUk2xpDYOqKYeoYKsPbkMVTONuKGRte/RuqSQ5vLvgR2I03Q+XsdXo88vpg9tpw1v2bdch+WJFvYCnfQSoXd4kOmzdFPwsmkUhR+Q/ZIli4rTA2ZgAAAABJRU5ErkJggg==',
    'ph': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAhFBMVEX////80RT+8bf95Xj/+dz+7qj9314AOKjOESb//Or93Ej81Sz39PfQGi7++vb+6Y3gaHV5l9LTKj07ZbwRRa4IPquou+LM1+7m6/f75+nplZnXPU7+65r+6Iz///siUrP/9tLtqbDkfon1y9BihMn209dZfcbaS1vvsbjCz+qVqtD20NSywA8qAAAAnUlEQVQoz43QyRaCQAxE0Qc0mICgIiKKCs7T//+fC5WNQnet70kq4d6MnALZo3CCmmh1cprYKiznDvCdsnGDyni2cIAmAKqLDQah2WpkhqsCmChOYn8HUBYD0A8jz/PCjYI/6a36Aw+p/E23OtwB7HORftgdc6xFhuDnPaupiA2iZOtUHCC3XMQCW4XzVWxBEx0u1020lfvCZy1OeQEPchhbsTsymgAAAABJRU5ErkJggg==',
    'pk': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAASFBMVEUBQRw0Z0ro7era494PTCnE08oIRiL///8AQBsYUzFtknxCclaAoI6dtqjy9fN5m4cjWzpdhm6Pq5v5+vlKd122yL5SfmWovrFMT0WcAAAAqUlEQVQ4y82T2RKDIAxFWQIxgIJr//9Pq8UqrQN0+mReuAlnCAmB4WGsbDcEm81YUwMBdrwM0pAcXAB7Sa9VQ0peQT66XanFn9mvoEQexdKNoXDHCbsoghfYFkCH6r3XAuk8qFAe1actuoDdV+ubHCgR+w8wl/qBKOAX0K8yKZZniwGxakW7ZyD/hHZzxDBpHazipaFwZ8xUpmeOkZmqg0vWGEt3/1x/g0+JGQvLRID/bQAAAABJRU5ErkJggg==',
    'pl': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAZAgMAAAA+toT2AAAACVBMVEXcFDz////tip5hJkzaAAAAFElEQVQY02MIhQOGAWOuggOGQQAAG50ufcR4g+sAAAAASUVORK5CYII=',
    'pt': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAA3lBMVEX/AAAAZgDjeAn6AAAEYwDcogDtUwqbtwDmXhr5QT76fHz+/v62xOLf5PJ6pgC/zgCpvAD1LwCYswCjuADuYyutwwD6MC/1ZwDXxADjjADuSgDsAADllgDkqgDo3wDkswDvIwDZ1wDSqQBclgDopwDpxADoaxJ+rADcjwreTADrNwCKqwA1fgBRhgDM0gAZbQDq6gDrOgD8EhLvRAr22M3qk1L6OTbsfip4lMmZrNg7hADjFADRggDyBADkmDXcvzH0dFOTrhryRjl9jiS2ozbcXEvrMwAAWgDz9fry9PltbfP7AAAA0ElEQVQ4y+XTxxKCQBAEUNgl56CIAZUgihkQzDn//w95t8rBs/b5naZ7CPItxKf8MKRGEf4CDstl0+s47SLYNaj7KKqvexUYDjTuhuMY9zkvhOBkOg0ZIcsEJtzYGICKMbZ4UZJE3toiBoAGq3ElUZbFEkdXEQDH7ATNF8vlYo7ajg1AljXz/CnLD4unG1UA+gp11WeSNNMPnaAGQMo1zygVhBTtm806dEdFHVxOScLvWi5d0Iw2JI+9fq1RKep6paoaHbT0b9bjM/j/fuYzfAEwIRPN3DfXmAAAAABJRU5ErkJggg==',
    'ro': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAD1BMVEXOESYAK3/80RaomTjtjxouJjzTAAAAGElEQVQoz2MQBANhJTBwYICAUcFRQbyCAK7MKQicBg83AAAAAElFTkSuQmCC',
    'rs': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAABBVBMVEXGNjxJRGvlwMLRbj/jubvhxMXo2dn///8MQHYOQnfTkyLjoqTIUjTOXjT37u/z3d7w5OTHO0FLRm3XhnvNcyvHPDjViFDlrK7IPULTiy3XgobhzM3d1tfXmJvKcXXQkpbQfYD35ebXkmDir3DGRkvKR0vVd1v89vfNayrTf2buycvhqFjflZWgVmfNU1TgsLHMbzrQiCjn0dLCMjjQamvRlTDcvb7Zqqzq4uLTfoLdp6nCW1/TiIrdnmHTaVi1R0mUZ1DRf0XVeC+YRllOSW/etGvEpKrBlZ+7j5nEdhnPbVGteTi0hI6oaHesVEK0gIzYw8TRb3TKV0fTjnawijjcrJjQjZB8qrT0AAAA/ElEQVQ4y8XP1U7EUBCA4dJjS720WzfW3aUrsLi7vf+jcAPZhDQdbgj/7XyZyXDc31aUf+cqm6OKDrNa2TLPUfmgCji9ZMlSe9yWStDGYzREQ+QODsFPrgVBEIQG5HTn1p2+udMHJ3te+Gr3dPLy6vWW6Lm6V8hoC7t1bqCE71LHBuClIo6ptnBUZScfXtA0npE5Sf2zfHjlz6I1DkNCgNN3gR95rSSmT8DpR0rWtrqMNQLAe8pHCV58aDwAu6P+fIVXhMfZkH0nGtYkCJLmjaGwjLZQNeUiTbF80mT5kHUatRHlTWkfgnXDw7jf4xkEGWuJop297wfM6x/hJ8++KS46k8A4AAAAAElFTkSuQmCC',
    'ru': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbAgMAAABzfiX9AAAACVBMVEUAOabVKx7///95ANL1AAAAFUlEQVQY02NYBQcMtGLSAYTCAa2YAJQLWaccQRfwAAAAAElFTkSuQmCC',
    'sa': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAQlBMVEUAVDBvnoohakoTYD9bkHkGWDU7e2ACVTFDgWaBq5kmbU95pZJRinFVjXU1d1pLhm2Os6OiwbMtclRkl4EKWje50MYuwG0pAAAAnklEQVQ4y+XTuQ4DMQgEULABj+9r9/9/NV0qK0qRajP1k9AgoEBfJdBDoRJdpD5cpEtTUtJ0HWEraXNp1sCoq0ssUo/QbY3ZyoZUKa5ice9H2GXbkI6SknCrSFHkCCtszlmQMTJ2he98Hg0Doy1nc9y5GXuzcoQ2B3oemfdwbQgyO3feYwruIu+8Nu8V60FHoZ/K+BzfueOUf3iFH8EXincH0Y/Lci4AAAAASUVORK5CYII=',
    'se': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAZAgMAAAA+toT2AAAACVBMVEUAUpP+ywB/j0kXq4KkAAAAGklEQVQY02NgYGCYmsAAA7RmhsIBSUy6OhIASfMjv9uXrDcAAAAASUVORK5CYII=',
    'si': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAAM1BMVEUAAP/a1/ynp/9uLr+/v/+hcM4qANX/////AAC/AEASEuxtJbiOjv9LS/8SEv9qauLr6/+FJ1TWAAAATElEQVQoz93MOw6AMAwE0XViOyH/+5+WgrSgbRASrx4NEgmvhdLmbEKEhlJgVDjGc6gX6yLd9B4217XUQYghRKaD10oNv3CQkEm/Ck8iCRCF/9URPQAAAABJRU5ErkJggg==',
    'sk': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAYFBMVEULTqLvJi+tepjwNz/6ubyqgqHuICnuHCX////sGyUZTZ394ePzWWAqYqx+c6H7wMPqZG3sSVLJJDn4mJz7ysz4pajoNkFDcLF1gbHog4793t/2h4yfLVCiLU/4pqn5p6vdKimDAAAAqElEQVQ4y93NSQrDMBQE0S8rVkWD59mZ7n/LLAyGQCx5GVKb3jxouZ5M/hD6y56PwkoZY7rOGKOqODRA1wHmCG7l8Oq975+QS6wcQhiGEFIwQ9dhGEKtyRKwWXvv+7VJwFwBtxug4telBpYF0GUUTk37aJ1r720zSfzbiRNx4uLPIsW87VwcCcvWWIqIlCPfsztEZ0WRadIQVdeKM9BayylIxH1CfhS+ARdpGeOgHpAXAAAAAElFTkSuQmCC',
    'so': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAJFBMVEVBj97///+exu9anuOLu+vb6vlMleDD3PX4+/6GuOrN4vd1ruc9QY5FAAAAT0lEQVQoz2NgGMSA2QCLIJMCFkHWACyChsIYQk5KheJKKmiC6YJAUIau1ENQsAXTckFBTOu5BAUXYAgmds4QwxB0NWCOxBDcwMDAzTDEAADNMwhkSNqHUwAAAABJRU5ErkJggg==',
    'sy': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAKlBMVEX///8AAAAAej3OESb76+3zw8jniZTeW2raSVnRIzf0x8zrnqfidIHsoKljD70uAAAAQElEQVQoz2NQwgIYhoogTsDigEJAAPcFFAIMXCNaQ5AICGAzNk5AIqBg5SwUAgKKzVEICEjgQSFwAEEsYKgIAgCaTzULiSFuhgAAAABJRU5ErkJggg==',
    'th': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbAgMAAABzfiX9AAAADFBMVEUtKkqlGTHMh5T09fiioZ6bAAAAIElEQVQY02MIhQMGgsxVcMDwHw4IM+kASHEOki9I8DwAW5h3iXM3AMAAAAAASUVORK5CYII=',
    'tl': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAMAAADImI+JAAAASFBMVEUAAAChfRteSQ/3wCr2nygJBwUsIgfaKRz/xyzjUB/TpSTY2Ng0NDR1dXVbOg7LhCCampr///9WVlbBwcH4+PhOTk6BgYFkZGTLD0Z9AAAAeklEQVQoz5XT2xqAEBAE4CkpohId3v9N0/EO017/n2F3YdQdVUA7aQ5CVo2mIFCLMr0g2l6V6A1jvCpQvFWLPD3NHk+84nP0hGFzwxOfphF4Mxv5xacoYJ2ZF0vAeMewDpKIhrdPL0uPkWx7fjScHSG5FOyasYvLfoUD7jwUBc8QxYoAAAAASUVORK5CYII=',
    'tm': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAABXFBMVEUAhD3ULS6xVC96QzcGhkE8oWqPYjAzcDcqcDm6aS/SJjCdRS/FNi6pRi9vuZGs18AummDZQC6nUS5SbT6ERTGwZzCHUkvAQS96WzHaRS2EVzitYzBdSDKnWDHSSi1FpXGPyaqGTzGDTDx0UEg6cTbAPTPdTC6/Uy+oMTG5dC+CPjOWXFCNSztZTzSOdD0rbTe1lpmiXV+4Oy2vcDvbWSyZNDCLPi9/OTCne221nZOcdF1oajc9cDZKXjQ3WTUgk1XC4dDH5NQTjUuiPC9/ZEeMUDu6ZDC4YTB5cDSAZ1HXOS+ghYJnVD9QSThAYTaEc2yJZGeBX1O2Vy9+VTHdTy6kej2VSjKkOy/SJi+AZi5WcUC/gzKXjXSaUEJtRjRrXy+lY1TRUS2pXzDFSC6bQEC7Ri2Jb1S2hXani1JaZzNhXzSWg1vqfS3LfS83fz5PZDuHaDN/XFDuiC1hhEtbSmH7AAABMklEQVQYGYXB5VYCURgF0DN57wBDdyupWDQCdndjd3e9/1qO/h759sYvFpHUwka/DxQWLK/7/SNzoPClVGpzrXcWBgVdDA+sFFcXh2ZgSMgKEvhHeqG0Fe4JzMOQlBU47TDHNNu2O5fRAEWZhmEK5liP6lE9QTcAOSkDzkmY44Mda6zW64VBBuCwwxzzqkdhz44Vf5wOhwxz6T6b6M4F+vBLsU/gPyyii6K47wOFec+jZ9FDKyi8Hr1p1geroLDaoyRJLSsoTNNjMVHXQGlHbEJICPhAYfHg++eYeg0K//geaj2/XYEyXBkbl8afLkFhWvzr9SWugdLWSuE7/60GCus8lBv3Jzoo/LRZHCk08qDwzOjoxfGeDRQeslT784ILFJ7dPbAIlWVQuCXrEkIuC7r4AbCnJKjkThDgAAAAAElFTkSuQmCC',
    'tr': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAARVBMVEXjChf70dPqRlDnMDvnLDflIi383N7jCxj////kFCHmJjL4v8Pwe4LvbnbtZW3sUlv+8PHlHSn0naL3trrpO0XyjZPyiZBeDlMuAAAAjUlEQVQ4y+WTyxKDIAwAw0NYQETR9v8/tQenehHl3ObE7OxAQhLx0hVeflZctOkQ/egAlf2DODhQU1zKdC/6BHk/xVvxBfWgw9AUPRAOapNYcy0aUCfVzC5ciwXWLwsVKI2nI7iTbrNTjRtl7sxRRnj3VC2SYP/qYB86o6BuIY65r9er7pse+4c7cyd+AOKjBXOHX0j9AAAAAElFTkSuQmCC',
    'tw': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAPFBMVEX+AAAAAJSAAEqbm9YNDZm2tuH+/v8uLqdOTrQ/P651dcUeHqBtbcHBwebs7PeBAUrn5/Tm5vTT0+3Q0OxOVgUiAAAAaUlEQVQ4y+2RSwqAMAxEq5NpE+vf+9/VunClkgoufQSyeQwkE5obwh1vxdSkMjUi+56+KJ1iGKCdeImJc4zLGfksGhgLhHmJGYeI7B4DchxJuMeIbMBalvseM1XTqmayfFTh1F4JPz817I2ZAvisYi9BAAAAAElFTkSuQmCC',
    'tz': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAclBMVEUAAADezR8NptOwkg70yhUiHAIXEwEetToAo9380RZ3YwpHsaTnzRxRvDEDAwDFpBH50BfWyjNfTwjswxQmtjijxiNqWAm9nBCXvmUvJwQttzZivi6SwyY0rbRTRQfNqhEFBACHu3GpwVezxyHnvxR9uno462DgAAAAwklEQVQ4y43M2RaCIBRAUVQ0LjmPaaVW9v+/GGQr9SLgeT5rk5OpawheQOYMW/eCqSfEOq45wyi4YuH0I+JIuz92FRT5ahs5JYe4ATJi52JO0zdTxwhxfgLZnSljWQHF3MNlyhg50Pgqh0fJ1XscGvXcZsQcqSlcXKaMgks2XAPZmTE8lreU8ljL/Ucb9xvt3DxiLmjAQdx3xFxeqJwcHRjaNeftcXKkfLRzcjzEyXHLPV1mHQUX6rj12E8GbhktnOgDZmwc2UAyvogAAAAASUVORK5CYII=',
    'ua': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbAgMAAABzfiX9AAAACVBMVEUAW7v/1QCAmF1B+3A0AAAAFUlEQVQY02NgGFxgFRwwhMLBYGACAOpnMc9afqfwAAAAAElFTkSuQmCC',
    'un': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAOVBMVEUAnttQvOYwsOJBt+RvyOsLot17ze0CntsUpt4hqt+V1/Bcweg3s+OG0e655PWi3PL1/P7Q7fnF6fdfz72MAAAArklEQVQ4y+XTtxXDMAwEUCISiUHaf1gvYMqubdT/obgDWm9fTW+/DpHsIxTqguYmQvIEkc3F0Gm4cZ2hKEsVEcAcpipHmFniAF4whhDDEcJyM5oxLyXHdYY5MTM2656ZNfMIOZxvTrw2mHvweaMW72l67UQrPW+sCCP2vPdAi6hzjiPUjdCXua7xELitUCTA1jWWPFWIGkwAxKH42HV3HiACg/3z9Vhr9oc/8xa+AAPCB1zdfbV3AAAAAElFTkSuQmCC',
    'us': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAVBAMAAADGNLEtAAAALVBMVEX////GU3LZjKGzGUINM2PsxtAYPWotT3hed5enma46WoBPa46zGkMkR3Jrgp+6ntXWAAAAiklEQVQY02Nwc0lJcQMSxghgw+CRVdaWkVXWooQEGFxaPLxKWjxcGJCBn1fJExAWRAJglUuAKlEEPdyXgA1A0e62LTu9bFt2CopF3iCh9LItKE5yX5tVe31tVgmq9pL0NLcy95RQJMAAdiUQo2ifCQUoKrECY0xgw6CEBWDXLogFYBfECrBahM1JAItMTcEiMDpsAAAAAElFTkSuQmCC',
    'uz': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUBAMAAAANaGKIAAAAJFBMVEUwgfcwhzj///+re2areK43hPdyp/hamviCs/mpy/xHjvfm8P7YfxOJAAAASklEQVQY02NgYGAPYABBFMA+lZUhNbUBVZCzgAFTJXcAQ1VqQgKqIEcDawAQoAoylKWlZ7WimumCBTAoYQH0EzTGAhgEsQC6CQIAdRErqdkY5wwAAAAASUVORK5CYII=',
    'vn': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbBAMAAAD8PtBdAAAAMFBMVEX/AAD/6wD/1QD/OAD/ggD/SgD/nAD/4QD/GgD/6gD/WgD/CQD/vAD/kwD/IgD/QQDiVXETAAAAY0lEQVQoz2NgoDvg3oBFkDUAiyBbAhbB7dVYBANFsQhelEUX6REEgxOoop4gsSloSvkVBQWFDNAN6BQUnIFhj6GgoDCGoKOQogiGoGL2NiF0MeYqBobl6BZxPWBg4FvAMGgBAGCuDd0kl5lmAAAAAElFTkSuQmCC',
    'za': 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAbCAMAAAA5zj1cAAAAhFBMVEUAd0ngPDEAFIkAAAD///+/3dH/uBwUfEUIe0+8pyf8/vw3lHBhjzcxIwXU6ODwtB7iRjwNII+SxbHpcWmhoCyIYg6DXg7XmxfSmBYrjmd6uKCYoM/87Ovm6PP1v7vl7u7osiBJV6vzsa3d7edMijuLwaxIiTyEvaerstheRAo7SqT87+6ZeG5DAAAAyElEQVQ4y63T2RaCIBAG4IkhKsvM9t0W29///YIsRByQi/7r/3yHZQZAZR3x/ajlDRRZDflrElJsRmEAJbr1oCB6nW+ze4v4yYnCUiQa7XtQwLkw0IsTBcS4gp4dqCxiFR1zEv0UMV6Iw1WjGSdSFBFnQkxLtF3Pr1hFqaCOiXqL+DDu9AdRnTEPOGPgrSWX5AHvaP/MJmW1EH+9ezJGFe3poThVtOZxd2R0rAl3cKpo7oyTU0W9hZzfU9ZYlFzm4XRRLrWXk3kD8dcRLMX+MrkAAAAASUVORK5CYII='
  };
  function flagUrl(lang) { var png = FLAG_PNG[flagCode(lang)]; return png ? 'data:image/png;base64,' + png : ''; }

  function languageList() {
    var value = text(storage('opensubtitles_languages', 'ru,en')).toLowerCase();
    if (value === 'none') return [];
    var out = [];
    value.split(',').forEach(function (part) {
      part = part.trim();
      if (/^[a-z]{2,3}(?:-[a-z]{2,4})?$/.test(part) && out.indexOf(part) < 0) out.push(part);
    });
    return out;
  }
  function active() {
    try { return Lampa.Activity && Lampa.Activity.active ? Lampa.Activity.active() : null; } catch (e) { return null; }
  }
  function movie() {
    var a = active() || {};
    return a.movie || a.card || a.data && (a.data.movie || a.data.card) || {};
  }
  function number(value) {
    var n = parseInt(value, 10);
    return isNaN(n) || n < 0 ? 0 : n;
  }
  function episodeFromTitle(value) {
    var s = text(value);
    var m = /(?:^|[ ._-])S(\d{1,3})[ ._-]*E(\d{1,3})(?:$|[ ._-])/i.exec(s);
    if (m) return { season: number(m[1]), episode: number(m[2]) };
    // online_mod's «S2 / Серия 3 - Name» (formatEpisodeTitle), «Сезон 2 / 5 серия»; the word for an episode is in any language
    m = /(?:^|[^a-zа-яё0-9])(?:S|сезон|season)\s*(\d{1,3}) \/ \D*(\d{1,4})/i.exec(s);
    if (m) return { season: number(m[1]), episode: number(m[2]) };
    m = /(?:сезон|season)\s*(\d+).*?(?:серия|серія|серыя|episode|эпизод|епізод|эпізод)\s*(\d+)/i.exec(s);
    return m ? { season: number(m[1]), episode: number(m[2]) } : null;
  }
  function metadata(item, card) {
    var m = card || movie();
    // The timeline of online_mod's watch is keyed by TMDB's own season and episode, the numbers the search wants. Nothing is
    // taken from the screen the player was opened from: it stays on the first episode when the playlist goes on
    var line = item && item.timeline || {};
    var from = line.card && line.season !== undefined ? line : item || {};
    var season = number(from.season_number != null ? from.season_number : from.season);
    var episode = number(from.episode_number != null ? from.episode_number : from.episode);
    if (from !== line && (!season || !episode)) {
      var fromTitle = episodeFromTitle(item && item.title);
      if (fromTitle) { season = fromTitle.season; episode = fromTitle.episode; }
    }
    // online_mod's proven TMDB place of the episode; season 0 is the specials
    var placed = item && item.ddd_place;
    if (placed) { season = number(placed.season); episode = number(placed.episode); }
    // a film's file name may look like an episode: 28.Days.Later, DTS5.1
    if (m.title && !m.name && !m.original_name && !m.number_of_seasons && !m.seasons) season = episode = 0;
    var movieTitle = text(m.original_title || m.title || m.name);
    var title = movieTitle || text(item && (item.original_title || item.title || item.name));
    var imdb = text(item && (item.imdb_id || item.imdb)) || text(m.imdb_id || m.imdb);
    // Only TMDB's own cards carry its number in id: a YummyAnime card has yani's there and the matched one in tmdb
    var matched = m.source === 'yani' && m.tmdb || null;
    var own = !m.source || m.source === 'tmdb' || m.source === 'cub';
    var tmdb = text(item && (item.tmdb_id || item.tmdb)) || text(matched ? matched.id : own ? m.id : '');
    imdb = imdb.replace(/^tt/i, '');
    tmdb = /^\d+$/.test(tmdb) ? tmdb : '';
    if (!title && !imdb && !tmdb) return null;
    var year = text(m.release_date || m.first_air_date).slice(0, 4);
    // yani says which kind the matched TMDB card is; TMDB numbers films and shows apart
    if (matched && matched.method === 'movie') season = episode = 0;
    var key = (imdb ? 'imdb:' + imdb : tmdb ? 'tmdb:' + tmdb : 'title:' + title.toLowerCase() + ':' + year) + ':' + season + ':' + episode;
    var mediaType = matched && matched.method ? matched.method : season || episode || m.media_type === 'tv' || m.original_name || (m.name && !m.title && m.media_type !== 'movie') ? 'tv' : 'movie';
    return { placed: !!placed, title: title, year: year, imdb: imdb, tmdb: tmdb, season: season, episode: episode, mediaType: mediaType, key: key };
  }
  function query(meta, lang, limit) {
    var q = [];
    function add(k, v) { if (v !== undefined && v !== null && text(v)) q.push(encodeURIComponent(k) + '=' + encodeURIComponent(text(v))); }
    add('languages', lang);
    add('limit', limit || 20);
    if (meta.imdb && meta.episode && (meta.season || meta.placed)) add('parent_imdb_id', meta.imdb); else if (meta.imdb) add('imdb_id', meta.imdb);
    if (meta.tmdb) add('tmdb_id', meta.tmdb);
    if (meta.season || meta.placed && meta.episode) add('season_number', String(meta.season));
    if (meta.episode) add('episode_number', meta.episode);
    if (meta.title) add('query', meta.title);
    return q.join('&');
  }
  function request(url, method, body, key, done, fail) {
    fail = typeof fail === 'function' ? fail : function () {};
    var xhr = new XMLHttpRequest();
    xhr.open(method || 'GET', url, true);
    xhr.setRequestHeader('Accept', 'application/json');
    if (key) xhr.setRequestHeader('Api-Key', key);
    if (body) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 15000;
    xhr.onload = function () {
      if (xhr.status < 200 || xhr.status >= 300) return fail(xhr.status);
      var value;
      try { value = JSON.parse(xhr.responseText); } catch (e) { return fail(0); }
      done(value);
    };
    xhr.onerror = xhr.ontimeout = function () { fail(0); };
    try { xhr.send(body ? JSON.stringify(body) : null); } catch (e) { fail(0); }
  }
  function helperStatus(base, done) {
    var cached = statusCache[base];
    if (cached && cached.until > Date.now()) return done(cached.ok);
    request(base + '/opensubtitles/status', 'GET', null, '', function (answer) {
      var ok = !!(answer && answer.enabled);
      statusCache[base] = { ok: ok, until: Date.now() + 300000 };
      done(ok);
    }, function () {
      statusCache[base] = { ok: false, until: Date.now() + 30000 };
      done(false);
    });
  }
  function resolveMetadata(meta, done) {
    if (!meta || meta.imdb || !meta.tmdb || !window.Lampa || !Lampa.TMDB || !Lampa.TMDB.api || !Lampa.TMDB.key) return done(meta);
    var m = movie();
    var type = meta.mediaType || (m && (m.name || m.original_name) ? 'tv' : 'movie');
    var url, tmdbKey;
    try { tmdbKey = typeof Lampa.TMDB.key === 'function' ? Lampa.TMDB.key() : Lampa.TMDB.key; url = Lampa.TMDB.api(type + '/' + meta.tmdb + '/external_ids?api_key=' + encodeURIComponent(tmdbKey)); } catch (e) { return done(meta); }
    request(url, 'GET', null, '', function (answer) {
      var imdb = text(answer && answer.imdb_id).replace(/^tt/i, '');
      if (imdb) {
        meta.imdb = imdb;
        meta.key = 'imdb:' + imdb + ':' + meta.season + ':' + meta.episode;
      }
      done(meta);
    }, function () { done(meta); });
  }
  function normalizeRows(answer, lang) {
    var rows = Array.isArray(answer && answer.items) ? answer.items : Array.isArray(answer && answer.data) ? answer.data : [];
    var out = [];
    rows.forEach(function (row) {
      var a = row && row.attributes || row || {};
      var files = Array.isArray(a.files) ? a.files : [];
      var file = row.fileId != null || row.file_id != null ? row : files[0];
      var id = file && (file.file_id != null ? file.file_id : file.fileId);
      if (!/^\d+$/.test(text(id))) return;
      var l = text(row.language || a.language || lang).toLowerCase();
      var release = text(row.release || a.release || a.feature_details && a.feature_details.title || file.file_name || file.fileName);
      out.push({
        fileId: parseInt(id, 10), via: row.via || '', language: l || lang, release: release,
        label: text(row.label || release || l || lang), forced: !!(row.forced || a.foreign_parts_only),
        hearingImpaired: !!(row.hearingImpaired || a.hearing_impaired),
        downloadCount: Number(row.downloadCount || a.download_count) || 0,
      });
    });
    out.sort(function (a, b) { return Number(b.forced) - Number(a.forced) || Number(b.downloadCount) - Number(a.downloadCount) || a.label.localeCompare(b.label); });
    return out;
  }
  // With no server of one's own, or one without subtitles (the phone app's helper), SubtitleDB is asked from here: it
  // allows any origin, and Lampa reads its SRT itself. By id only
  var SUBTITLEDB = 'https://api.thesubtitledb.org';
  function subtitleDb(meta, lang, done) {
    var tail = '?client=lampax/0.3';
    var params = tail + '&limit=20&lang=' + encodeURIComponent(lang);
    var path = '';
    if (meta.episode) {
      if (meta.tmdb) path = '/v1/by-tmdb/tv/' + meta.tmdb + '/season/' + meta.season + '/episode/' + meta.episode;
    } else if (meta.imdb) path = '/v1/by-imdb/tt' + meta.imdb;
    else if (meta.tmdb) path = '/v1/by-tmdb/' + meta.mediaType + '/' + meta.tmdb;
    if (!path) return done([]);
    request(SUBTITLEDB + path + params, 'GET', null, '', function (answer) {
      var out = [];
      (answer && answer.subtitles && answer.subtitles.items || []).forEach(function (row) {
        if (!row || !/^\d+$/.test(text(row.id)) || row.format && !/^(srt|vtt|ass|ssa)$/i.test(row.format)) return;
        var release = text(row.release_name || row.release);
        out.push({ fileId: parseInt(row.id, 10), via: 'subtitledb', url: SUBTITLEDB + '/get/' + row.id + tail, language: lang,
          release: release, label: release || lang, forced: !!row.forced, hearingImpaired: !!row.hearing_impaired, downloadCount: 0 });
      });
      done(out);
    }, function () { done([]); });
  }
  function searchOne(meta, lang, done) {
    var base = server();
    var key = (base || 'direct') + '|' + meta.mediaType + '|' + meta.key + '|' + lang;
    var cached = searchCache[key];
    if (cached && cached.until > Date.now()) return done(cached.list.slice(), cached.summary);
    if (searchPending[key]) return searchPending[key].push(done);
    searchPending[key] = [done];
    var finish = function (list, summary) {
      var keys = Object.keys(searchCache);
      if (keys.length >= 300) delete searchCache[keys[0]];
      searchCache[key] = { list: list, summary: summary, until: Date.now() + (list.length || summary ? 300000 : 10000) };
      var waiting = searchPending[key] || [];
      delete searchPending[key];
      waiting.forEach(function (cb) { try { cb(list.slice(), summary); } catch (e) {} });
    };
    var askDirect = function () {
      if (!lang) return finish([]);
      subtitleDb(meta, lang, function (found) {
        var apiKey = text(storage('opensubtitles_api_key', ''));
        if (!apiKey) return finish(found);
        request(API + '/subtitles?' + query(meta, lang, 20), 'GET', null, apiKey, function (answer) { var list = normalizeRows(answer, lang); list.forEach(function (x) { x.via = 'direct'; }); finish(found.concat(list)); }, function () { finish(found); });
      });
    };
    if (!base) return askDirect();
    var keyless = [];
    var doneKeyless = false;
    var finishKeyless = function (list) {
      if (doneKeyless) return;
      doneKeyless = true;
      keyless = list || [];
      helperStatus(base, function (available) {
        if (!available) return finish(keyless);
        request(base + '/opensubtitles/search?' + query(meta, lang, 20), 'GET', null, '', function (answer) {
          var extra = normalizeRows(answer, lang);
          extra.forEach(function (x) { x.via = 'helper'; });
          finish(keyless.concat(extra));
        }, function () { finish(keyless); });
      });
    };
    // the year is for the server's title search only: OpenSubtitles filters by it, and a show's year is its first season's
    request(base + '/subtitles/search?' + query(meta, lang, lang ? 20 : 1) + '&type=' + meta.mediaType + (/^\d{4}$/.test(meta.year) ? '&year=' + meta.year : '') + (meta.typed ? '&typed=1' : ''), 'GET', null, '', function (answer) {
      if (!lang) return finish([], answer);
      var list = normalizeRows(answer, lang);
      list.forEach(function (x) { x.via = 'subtitledb'; x.matched = answer.matched; });
      finishKeyless(list);
    }, function (status) {
      if (!lang) return finish([]);
      if (status === 404) askDirect(); else finishKeyless([]);
    });
  }
  function searchMeta(meta, langs, done) {
    if (!meta || !langs.length) return done([]);
    var all = [], left = langs.length;
    langs.forEach(function (lang) {
      searchOne(meta, lang, function (list) {
        all = all.concat(list);
        if (!--left) {
          var seen = {};
          all = all.filter(function (x) {
            var k = (x.via || '') + ':' + x.fileId + ':' + x.language;
            if (seen[k]) return false;
            seen[k] = true;
            return true;
          });
          done(all);
        }
      });
    });
  }
  function savedKey(meta, lang) { return 'opensubs_pick_' + meta.key + ':' + lang; }
  function savedId(meta, lang) { return text(storage(savedKey(meta, lang), '')); }
  function saveSelected() {
    if (!current || !current.meta || !current.installed) return;
    current.installed.some(function (item) {
      if (!item.selected || !item.osFileId) return false;
      if (current.saved !== item) {
        try { Lampa.Storage.set(savedKey(current.meta, item.language || ''), String(item.osFileId)); current.saved = item; } catch (e) {}
      }
      return true;
    });
  }
  function label(item) {
    var out = (item.via === 'subtitledb' ? 'SDB ' : 'OS ') + String(item.language || '').toUpperCase();
    if (item.forced) out += ' · Forced';
    if (item.hearingImpaired) out += ' · SDH';
    if (item.label) out += ' · ' + item.label.slice(0, 64);
    return out;
  }
  function subtitleUrl(item) {
    var base = server();
    if (!base || item.url || item.via === 'direct') return item.url || '';
    if (item.via === 'subtitledb') return base + '/subtitles/download.vtt?id=' + encodeURIComponent(item.fileId);
    return base + '/opensubtitles/download.vtt?file_id=' + encodeURIComponent(item.fileId);
  }
  var LANGUAGE_NAMES = { russian: 'ru', ukrainian: 'uk', english: 'en', belarusian: 'be', polish: 'pl', german: 'de', french: 'fr', spanish: 'es', italian: 'it', japanese: 'ja', chinese: 'zh', korean: 'ko', turkish: 'tr', portuguese: 'pt', arabic: 'ar' };
  function inferLanguage(track) {
    if (track && track.language) return String(track.language).toLowerCase();
    var value = String(track && (track.label || track.name || track.title) || '').toLowerCase();
    var m = /\(([^)]+)\)/.exec(value);
    var name = m ? m[1].trim() : value;
    if (LANGUAGE_NAMES[name]) return LANGUAGE_NAMES[name];
    for (var key in LANGUAGE_NAMES) if (name.indexOf(key) >= 0) return LANGUAGE_NAMES[key];
    return '';
  }
  function decorateTrackObject(track) {
    if (!track || (track.__opensubsDraw && track.onDraw)) return track;
    var lang = inferLanguage(track);
    if (!lang) return track;
    try { track.language = lang; } catch (e) {} // read-only in a browser's own TextTrack
    var oldDraw = track.onDraw;
    track.onDraw = function (node) {
      if (oldDraw) try { oldDraw(node, track); } catch (e) {}
      drawTrack(node, track);
    };
    track.__opensubsDraw = true;
    return track;
  }

  function drawTrack(node, track) {
    var title = node && node.find ? node.find('.selectbox-item__title') : null;
    var src = flagUrl(track && track.language);
    if (!title || !title.length || !src) return;
    title.empty();
    $('<img>').addClass('opensubs-track-flag').attr({ src: src, alt: track.language, loading: 'lazy' }).appendTo(title);
    $('<span>').text(track.label || track.language.toUpperCase()).appendTo(title);
  }
  function buildTrack(item, url) {
    var track = { label: label(item), url: url, language: item.language, flagCode: flagCode(item.language), opensubtitles: true, osFileId: item.fileId, forced: item.forced, hearingImpaired: item.hearingImpaired, saved: !!item.saved };
    track.onDraw = function (node) { drawTrack(node, track); };
    return track;
  }
  function materializeDirect(meta, items, done) {
    var direct = items.filter(function (x) { return x && x.via === 'direct'; });
    if (!direct.length) return done([]);
    var picked = direct.filter(function (x) { return savedId(meta, x.language) && String(x.fileId) === savedId(meta, x.language); })[0] || direct[0];
    downloadDirect({ osFileId: picked.fileId }, function (url) {
      done(url ? [buildTrack(picked, url)] : []);
    });
  }

  function languageRank(lang) {
    var list = languageList();
    var i = list.indexOf(String(lang || '').toLowerCase());
    return i < 0 ? list.length + 1 : i;
  }
  function makeTracks(items, meta) {
    var out = [];
    items.forEach(function (item) {
      var saved = savedId(meta, item.language);
      item.saved = saved && String(item.fileId) === saved;
      var url = subtitleUrl(item);
      if (!url) return;
      out.push(buildTrack(item, url));
    });
    out.sort(function (a, b) { return languageRank(a.language) - languageRank(b.language) || Number(b.saved) - Number(a.saved) || a.label.localeCompare(b.label); });
    return out;
  }
  function sourceTracks(data) {
    var list = data && Array.isArray(data.subtitles) ? data.subtitles : [];
    return list.filter(function (x) { return x && x.url && x.label != null; }).map(function (x) { return decorateTrackObject(x); });
  }
  function sameTrack(a, b) { return a && b && (a.osFileId && b.osFileId ? a.osFileId === b.osFileId && a.label === b.label : a.url && b.url ? a.url === b.url : a.label === b.label && a.language === b.language); }
  // without what the player and ddd_player.js set on an installed track
  function copyTrack(item) {
    var copy = {};
    Object.keys(item).forEach(function (key) {
      if (key !== 'ready' && key !== 'mode' && key !== 'dddSubDraw' && key !== 'selected') copy[key] = item[key];
    });
    return copy;
  }
  function mergeTracks(data) {
    // Lampa without tools/patch-lampa-subtitles.mjs clones the list, and the video's own tracks (no url) stop working in it
    if (!window.lx_subtitles_patched && nativeSubs.some(function (x) { return x && !x.url && x.index !== -1; })) return;
    var was = (current && current.subs || []).filter(function (x) { return x && x.selected && x.index !== -1; })[0];
    var out = sourceTracks(data);
    nativeSubs.forEach(function (item) {
      item = decorateTrackObject(item);
      if (!item || item.index === -1 || out.some(function (x) { return sameTrack(x, item); })) return;
      if (!item.url) return out.push(item);
      out.push(copyTrack(item));
    });
    openSubs.forEach(function (item) {
      if (item && !out.some(function (x) { return sameTrack(x, item); })) out.push(item);
    });
    // found in another language before and still on
    if (was && was.opensubtitles && !out.some(function (x) { return sameTrack(x, was); })) out.push(was);
    if (!out.length) return;
    // a copy: the mark must not stay in the source's own list
    out = out.map(function (x) {
      if (!x.url || !sameTrack(x, was)) return x;
      var copy = copyTrack(x);
      copy.selected = true;
      return copy;
    });
    if (Lampa.Player && typeof Lampa.Player.subtitles === 'function') {
      try {
        Lampa.Player.subtitles(out);
        // Lampa stops the shown track when it gets a new list, and does not start the selected one
        (current && current.subs || []).forEach(function (x) { if (x.selected && x.index !== -1) x.mode = 'showing'; });
        return;
      } catch (e) {}
    }
    if (current && current.data) current.data.subtitles = out;
  }
  function applySearch(meta, results, my, done) {
    if (my !== session || !current) return;
    current.meta = meta;
    var direct = results.some(function (x) { return x && x.via === 'direct'; });
    if (direct) return materializeDirect(meta, results, function (tracks) {
      if (my !== session || !current) return;
      openSubs = makeTracks(results.filter(function (x) { return x && x.via !== 'direct'; }), meta).concat(tracks);
      mergeTracks(current.data);
      done();
    });
    openSubs = makeTracks(results, meta);
    mergeTracks(current.data);
    done();
  }
  function onStart(data) {
    session++;
    current = { data: data, meta: null };
    nativeSubs = [];
    openSubs = [];
  }
  // «Найти субтитры» in the player's subtitle menu (ddd_player.js): the languages first, nothing is asked for before «Искать»
  function findSubtitles() {
    Lampa.Controller.toggle('player_panel'); // the menu it was pressed in is closed
    chooseLanguages(searchSubtitles, current);
  }
  function searchSubtitles() {
    Lampa.Controller.toggle('player_panel');
    var langs = languageList();
    if (!langs.length) return Lampa.Noty.show(T('Выберите хотя бы один язык'));
    if (!current) return;
    var playback = current;
    var my = session;
    var meta = typedMeta(metadata(playback.data), playback.typed);
    if (meta && meta.mediaType === 'tv' && !(meta.episode && (meta.season || meta.placed))) return Lampa.Noty.show(T('Не удалось понять, какая это серия'));
    var mine = playback.search = {}; // a new search replaces the one still running
    Lampa.Noty.show(T('Ищу субтитры') + (meta && meta.episode ? T(' к S') + meta.season + ' E' + meta.episode : '') + '…');
    resolveMetadata(meta, function (resolved) {
      searchMeta(resolved, langs, function (results) {
        if (playback.search !== mine) return;
        applySearch(resolved, results, my, function () {
          if (!openSubs.length) return Lampa.Noty.show(T('Субтитры не найдены'));
          if (!playback.installed) return Lampa.Noty.show(T('Найденные субтитры не удалось добавить к этому видео'));
          // found by the name, not by an id: say which film it was, it may be the wrong one
          var byName = results.filter(function (x) { return x.matched; })[0];
          if (byName) return Lampa.Noty.show(T('Субтитры найдены по названию: ') + byName.matched.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
          if (Lampa.Controller.enabled().name === 'player_panel') $('.player-panel__subs').trigger('hover:enter');
          else Lampa.Noty.show(T('Субтитры найдены, они в меню субтитров'));
        });
      });
    });
  }
  function onSubs(e) {
    if (!current || !e || !Array.isArray(e.subs)) return;
    current.subs = e.subs;
    var installed = e.subs.filter(function (track) { return track && track.opensubtitles; });
    if (installed.length) {
      current.installed = installed.map(decorateTrackObject);
      return;
    }
    current.installed = null;
    nativeSubs = e.subs.slice();
    var playback = current;
    if (openSubs.length) setTimeout(function () {
      if (current === playback && !playback.installed) mergeTracks(playback.data);
    }, 0);
  }
  function onLoaded() {
    if (current && !current.installed && openSubs.length) mergeTracks(current.data);
  }
  function onDestroy() {
    saveSelected();
    session++;
    current = null;
    nativeSubs = [];
    openSubs = [];
  }
  function downloadDirect(item, done) {
    var key = text(storage('opensubtitles_api_key', ''));
    if (!key || !item || !item.osFileId) return done('');
    request(API + '/download', 'POST', { file_id: item.osFileId, sub_format: 'vtt' }, key, function (answer) { done(text(answer && answer.link)); }, function () { done(''); });
  }
  function cardLanguageItems(results) {
    var counts = {};
    var order = languageList();
    (results || []).forEach(function (x) {
      var lang = x && String(x.language || '').toLowerCase();
      if (lang) counts[lang] = (counts[lang] || 0) + 1;
    });
    return order.concat(Object.keys(counts)).filter(function (x, i, a) { return counts[x] && a.indexOf(x) === i; }).map(function (lang) {
      return { language: lang, count: counts[lang] };
    });
  }
  var LANGUAGE_OPTIONS = [
    ['ab', 'Abkhazian'],
    ['af', 'Afrikaans'],
    ['sq', 'Albanian'],
    ['am', 'Amharic'],
    ['ar', 'Arabic'],
    ['an', 'Aragonese'],
    ['hy', 'Armenian'],
    ['as', 'Assamese'],
    ['at', 'Asturian'],
    ['az-az', 'Azerbaijani'],
    ['eu', 'Basque'],
    ['be', 'Belarusian'],
    ['bn', 'Bengali'],
    ['bs', 'Bosnian'],
    ['br', 'Breton'],
    ['bg', 'Bulgarian'],
    ['my', 'Burmese'],
    ['ca', 'Catalan'],
    ['ze', 'Chinese bilingual'],
    ['zh-ca', 'Chinese Cantonese'],
    ['zh-cn', 'Chinese Simplified'],
    ['zh-tw', 'Chinese Traditional'],
    ['hr', 'Croatian'],
    ['cs', 'Czech'],
    ['da', 'Danish'],
    ['pr', 'Dari'],
    ['nl', 'Dutch'],
    ['en', 'English'],
    ['eo', 'Esperanto'],
    ['et', 'Estonian'],
    ['ex', 'Extremaduran'],
    ['fi', 'Finnish'],
    ['fr', 'French'],
    ['gd', 'Gaelic'],
    ['gl', 'Galician'],
    ['ka', 'Georgian'],
    ['de', 'German'],
    ['el', 'Greek'],
    ['he', 'Hebrew'],
    ['hi', 'Hindi'],
    ['hu', 'Hungarian'],
    ['is', 'Icelandic'],
    ['ig', 'Igbo'],
    ['id', 'Indonesian'],
    ['ia', 'Interlingua'],
    ['ga', 'Irish'],
    ['it', 'Italian'],
    ['ja', 'Japanese'],
    ['kn', 'Kannada'],
    ['kk', 'Kazakh'],
    ['km', 'Khmer'],
    ['ko', 'Korean'],
    ['ku', 'Kurdish'],
    ['lv', 'Latvian'],
    ['lt', 'Lithuanian'],
    ['lb', 'Luxembourgish'],
    ['mk', 'Macedonian'],
    ['ms', 'Malay'],
    ['ml', 'Malayalam'],
    ['ma', 'Manipuri'],
    ['mr', 'Marathi'],
    ['mn', 'Mongolian'],
    ['me', 'Montenegrin'],
    ['nv', 'Navajo'],
    ['ne', 'Nepali'],
    ['se', 'Northern Sami'],
    ['no', 'Norwegian'],
    ['oc', 'Occitan'],
    ['or', 'Odia'],
    ['fa', 'Persian'],
    ['pl', 'Polish'],
    ['pt-pt', 'Portuguese European'],
    ['pt-br', 'Portuguese Brazilian'],
    ['pm', 'Portuguese Mozambique'],
    ['ps', 'Pushto'],
    ['ro', 'Romanian'],
    ['ru', 'Russian'],
    ['sx', 'Santali'],
    ['sr', 'Serbian'],
    ['sd', 'Sindhi'],
    ['si', 'Sinhalese'],
    ['sk', 'Slovak'],
    ['sl', 'Slovenian'],
    ['so', 'Somali'],
    ['az-zb', 'South Azerbaijani'],
    ['es', 'Spanish'],
    ['sp', 'Spanish European'],
    ['ea', 'Spanish Latin American'],
    ['sw', 'Swahili'],
    ['sv', 'Swedish'],
    ['sy', 'Syriac'],
    ['tl', 'Tagalog'],
    ['ta', 'Tamil'],
    ['tt', 'Tatar'],
    ['te', 'Telugu'],
    ['tm-td', 'Tetum'],
    ['th', 'Thai'],
    ['tp', 'Toki Pona'],
    ['tr', 'Turkish'],
    ['tk', 'Turkmen'],
    ['uk', 'Ukrainian'],
    ['ur', 'Urdu'],
    ['uz', 'Uzbek'],
    ['vi', 'Vietnamese'],
    ['cy', 'Welsh']
  ];
  // Settings → Субтитры, and the player before a search (then `go`: the first line that starts it)
  // What the user typed instead of the card's title: no ids then, «Title», «Title 1999» or «Title S2E3»
  function typedMeta(meta, typed) {
    if (!typed) return meta;
    var marker = /[ ._-]*S(\d{1,2})[ ._-]*E(\d{1,3})\s*$/i.exec(typed);
    var title = marker ? typed.slice(0, marker.index) : typed;
    // in parentheses only: «Blade Runner 2049» is a name
    var year = /\s*\(((?:19|20)\d\d)\)\s*$/.exec(title);
    if (year) title = title.slice(0, year.index);
    title = text(title);
    // the episode being played stays; a special (season 0) is looked for as a film of its own. A show with an unknown
    // episode stays a show, so that it is said rather than a film's subtitles loaded
    var special = !!meta && meta.placed && !meta.season;
    var show = !!marker || !!meta && meta.mediaType === 'tv' && !special;
    var season = marker ? number(marker[1]) : show ? meta.season : 0;
    var episode = marker ? number(marker[2]) : show ? meta.episode : 0;
    year = year ? year[1] : '';
    return { typed: true, title: title, year: year, imdb: '', tmdb: '', season: season, episode: episode,
      mediaType: show ? 'tv' : 'movie', key: 'typed:' + title.toLowerCase() + ':' + year + ':' + season + ':' + episode };
  }
  function editTitle(playback, back, done) {
    var meta = metadata(playback.data);
    var shown = playback.typed || meta && meta.title || '';
    Lampa.Input.edit({ title: T('Название'), value: shown, free: true, nosave: true }, function (value) {
      Lampa.Controller.toggle(back);
      if (playback !== current) return; // the episode changed or the player closed while typing
      // Back answers with the value untouched: that types nothing. Empty: the card's own again
      if (text(value) !== shown) playback.typed = text(value);
      done();
    });
  }
  function chooseLanguages(go, playback) {
    var back = Lampa.Controller.enabled().name;
    var chosen = languageList();
    var names;
    try { names = new Intl.DisplayNames([storage('language', 'ru')], { type: 'language', fallback: 'none' }); } catch (e) {}
    var rows = LANGUAGE_OPTIONS.map(function (entry) {
      var name = entry[1];
      try { if (names) name = names.of(entry[0] === 'zh-ca' ? 'yue' : entry[0]) || name; } catch (e) {}
      return { title: name, language: entry[0], checkbox: true, checked: chosen.indexOf(entry[0]) >= 0, onDraw: function (node, item) {
        drawTrack(node, { language: item.language, label: item.title });
      } };
    });
    // the chosen ones, then the usual ones, then by name
    var order = chosen.concat(['ru', 'en', 'uk']);
    var rank = function (row) { var at = order.indexOf(row.language); return at < 0 ? order.length : at; };
    rows.sort(function (a, b) { return rank(a) - rank(b) || a.title.localeCompare(b.title, storage('language', 'ru')); });
    var head = go ? [{ title: T('Искать'), onSelect: go }] : [];
    if (go && playback && Lampa.Input && Lampa.Input.edit) {
      var meta = metadata(playback.data);
      head.push({ title: T('Название') + ': ' + (playback.typed || meta && meta.title || '—').replace(/&/g, '&amp;').replace(/</g, '&lt;'), onSelect: function () {
        Lampa.Controller.toggle(back);
        editTitle(playback, back, function () { chooseLanguages(go, playback); });
      } });
    }
    Lampa.Select.show({
      title: T('Языки субтитров'),
      items: head.concat(rows),
      onCheck: function (row) {
        var next = languageList().filter(function (lang) { return lang !== row.language; });
        if (row.checked) next.push(row.language);
        Lampa.Storage.set('opensubtitles_languages', next.join(',') || 'none');
      },
      onBack: function () {
        Lampa.Controller.toggle(back);
        if (!go) Lampa.Settings.update();
      }
    });
  }

  function keepKey(value) {
    searchCache = {}; // what was found without this key
    var base = server();
    if (!base) return;
    request(base + '/opensubtitles/key', 'POST', { key: text(value) }, '', function () {
      delete statusCache[base];
      searchCache = {};
      Lampa.Noty.show(T(text(value) ? 'Ключ сохранён на сервере' : 'Ключ удалён с сервера'));
    }, function (status) {
      // a helper that keeps no key (the phone app's): it stays on the device and is used from here
      if (status !== 404) Lampa.Noty.show(T(status === 403 ? 'Ключ меняется только из домашней сети, по локальному адресу сервера' : 'Сервер не принял ключ'));
    });
  }

  function addSettings() {
    if (!Lampa.SettingsApi) return;
    if (!document.getElementById('opensubs-style')) { var css = document.createElement('style'); css.id = 'opensubs-style'; css.textContent = '.opensubs-track-flag{width:28px;height:18px;object-fit:cover;border-radius:4px;vertical-align:-4px;margin-right:.55em;box-shadow:0 1px 3px rgba(0,0,0,.35)}'; document.head.appendChild(css); }
    Lampa.SettingsApi.addComponent({ component: 'opensubtitles', name: T('Субтитры'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5h16v11H4z"/><path d="M8 20h8M12 16v4"/><path d="M7 9h10M7 12h6"/></svg>' });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_enabled', type: 'trigger', default: true }, field: { name: T('Субтитры'), description: T('Пункт «Найти субтитры» в меню субтитров плеера') } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_home_enabled', type: 'trigger', default: false }, field: { name: T('Популярное с субтитрами'), description: T('Популярные фильмы, для которых есть субтитры на ваших языках: ряд на главной и вкладка в поиске (вкладка — после перезапуска).') } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_languages_picker', type: 'button' }, field: { name: T('Предпочитаемые языки'), description: T('На каких языках искать субтитры. Те же языки можно выбрать в плеере перед поиском.') }, onRender: function (item) { item.find('.settings-param__value').text(languageList().map(function (x) { return x.toUpperCase(); }).join(', ')); }, onChange: function () { chooseLanguages(); } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_provider_title', type: 'title' }, field: { name: 'OpenSubtitles' } });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_api_key', type: 'input', values: '', default: '', placeholder: 'API key' }, field: { name: T('OpenSubtitles API key (необязательно)') , description: T('Ключ OpenSubtitles.com. Если есть свой сервер LampaX, он сохранится на нём.') }, onChange: keepKey });
    Lampa.SettingsApi.addParam({ component: 'opensubtitles', param: { name: 'opensubtitles_server', type: 'input', values: '', default: '', placeholder: 'http://192.168.1.50:8790' }, field: { name: T('Адрес сервера субтитров'), description: T('Оставьте пустым для адреса из настройки Lampac/Alloha.') } });
  }
  function searchPublic(item, done) {
    done = typeof done === 'function' ? done : function () {};
    var card = item && item.card ? item.card : item;
    var meta = metadata(item && item.card ? item : {}, card);
    resolveMetadata(meta, function (resolved) {
      if (!resolved) return done([]);
      searchMeta(resolved, languageList(), done);
    });
  }
  function summaryPublic(item, done) {
    var card = item && item.card ? item.card : item;
    var meta = metadata(item && item.card ? item : {}, card);
    var base = server();
    function combine(summary, tracks) {
      var counts = summary && summary.languages || {};
      var titleCounts = Object.keys(counts).length > 0;
      var total = titleCounts ? 0 : Number(summary && summary.total) || 0;
      var languages = Object.keys(counts).map(function (code) {
        total += counts[code];
        return { language: code, count: counts[code] };
      });
      var extra = tracks.filter(function (track) { return track.via !== 'subtitledb'; });
      cardLanguageItems(titleCounts ? extra : tracks).forEach(function (item) {
        var match = languages.filter(function (row) { return row.language === item.language; })[0];
        if (match) match.count += item.count; else languages.push(item);
      });
      done({ total: Math.max(total + extra.length, tracks.length), languages: languages });
    }
    if (!meta) return combine(null, []);
    if (!base) return searchPublic(item, function (tracks) { combine(null, tracks); });
    searchOne(meta, '', function (unused, summary) {
      helperStatus(base, function (available) {
        if (!available && summary && summary.languages && Object.keys(summary.languages).length) return combine(summary, []);
        searchPublic(item, function (tracks) { combine(summary, tracks); });
      });
    });
  }
  function searchPopularWithSubtitles(done) {
    var languages = languageList();
    var key = languages.join(',') + '|' + text(storage('language', 'ru'));
    var cached = popularCache[key];
    if (cached && cached.until > Date.now()) return done(cached.rows.slice());
    if (!languages.length || !window.Lampa || !Lampa.TMDB || !Lampa.TMDB.api || !Lampa.TMDB.key) return done([]);
    var tmdbKey;
    var language = text(storage('tmdb_lang', storage('language', 'ru')));
    var endpoint;
    try {
      tmdbKey = typeof Lampa.TMDB.key === 'function' ? Lampa.TMDB.key() : Lampa.TMDB.key;
      endpoint = Lampa.TMDB.api('movie/popular?api_key=' + encodeURIComponent(tmdbKey) + '&language=' + encodeURIComponent(language) + '&page=1');
    } catch (e) { return done([]); }
    var generation = ++popularGeneration;
    request(endpoint, 'GET', null, '', function (answer) {
      if (generation !== popularGeneration) return;
      var candidates = Array.isArray(answer && answer.results) ? answer.results.filter(function (item) {
        return item && item.id;
      }).slice(0, 20) : [];
      var rows = [];
      var at = 0;
      var active = 0;
      function next() {
        if (generation !== popularGeneration) return;
        while (active < 4 && at < candidates.length) {
          (function (card) {
            card.media_type = 'movie';
            active++;
            summaryPublic(card, function (summary) {
              active--;
              if (generation !== popularGeneration) return;
              var found = (summary.languages || []).filter(function (item) { return languages.indexOf(item.language) >= 0; });
              if (found.length) {
                card.source = 'tmdb';
                card.__opensubsLanguages = found.map(function (item) { return item.language; });
                rows.push(card);
              }
              if (at >= candidates.length && active === 0) {
                rows.sort(function (a, b) { return b.__opensubsLanguages.length - a.__opensubsLanguages.length || Number(b.popularity || 0) - Number(a.popularity || 0); });
                popularCache[key] = { rows: rows.slice(), until: Date.now() + 15 * 60 * 1000 };
                done(rows.slice());
              } else next();
            });
          })(candidates[at++]);
        }
        if (!candidates.length && !active) done([]);
      }
      next();
    }, function () { if (generation === popularGeneration) done([]); });
  }
  function installPopularHomeRow() {
    if (!Lampa.ContentRows || typeof Lampa.ContentRows.add !== 'function' || Lampa.__opensubtitlesHomeRow) return;
    Lampa.__opensubtitlesHomeRow = true;
    Lampa.ContentRows.add({
      name: 'opensubtitles_popular',
      title: T('Популярное с субтитрами'),
      screen: 'main',
      index: 5,
      call: function () {
        var enabled = storage('opensubtitles_home_enabled', false);
        if (enabled !== true && enabled !== 'true') return [];
        return function (done) {
          searchPopularWithSubtitles(function (rows) {
            if (!rows.length) return done();
            done({ title: T('Популярное с субтитрами'), results: rows, total: rows.length, total_pages: 1, page: 1 });
          });
        };
      }
    });
  }
  function installPopularSearch() {
    var on = storage('opensubtitles_home_enabled', false);
    if (on !== true && on !== 'true') return;
    if (!Lampa.Search || typeof Lampa.Search.addSource !== 'function' || !Lampa.Search.listener || popularSource) return;
    popularSource = {
      title: '',
      params: { lazy: true, card_view: 6, nofound: T('Нет популярных фильмов с вашими субтитрами') },
      search: function (params, done) {
        searchPopularWithSubtitles(function (rows) {
          var group = { title: T('Популярное с субтитрами'), type: 'mixed', results: rows, total: rows.length, total_pages: 1 };
          done(rows.length ? [group] : []);
        });
      }
    };
    function updateTitle() {
      var languages = languageList();
      popularSource.title = T('Популярное с субтитрами') + (languages.length ? ' · ' + languages.map(function (lang) { return lang.toUpperCase(); }).join(', ') : '');
      popularSource.params.start_typing = languages.length ? T('Поиск фильмов с вашими субтитрами...') : T('Выберите языки в настройках субтитров');
    }
    updateTitle();
    Lampa.Search.addSource(popularSource);
    Lampa.Search.listener.follow('sources', function (event) {
      if (!event || !event.sources || !event.sources.listener) return;
      updateTitle();
      event.sources.listener.follow('create', function (entry) {
        if (entry && entry.source === popularSource && entry.result) entry.result.search('popular subtitles', true);
      });
    });
  }
  window.OpenSubtitles = {
    enabled: enabled,
    summary: summaryPublic,
    find: findSubtitles,
    version: '0.3.0'
  };
  function start() {
    if (!window.Lampa) return;
    addSettings();
    installPopularSearch();
    installPopularHomeRow();
    if (Lampa.Player && Lampa.Player.listener) {
      Lampa.Player.listener.follow('start', onStart);
      Lampa.Player.listener.follow('destroy', onDestroy);
    }
    if (Lampa.PlayerVideo && Lampa.PlayerVideo.listener) {
      Lampa.PlayerVideo.listener.follow('subs', onSubs);
      Lampa.PlayerVideo.listener.follow('loadeddata', onLoaded);
      Lampa.PlayerVideo.listener.follow('timeupdate', saveSelected);
    }
  }
  if (window.appready) start();
  else if (window.Lampa && Lampa.Listener) Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') start(); });
})();
