// The rows of Home, Movies, Series, Shows, Cartoons and Anime: the user shows, hides and moves them (the owner's ask, 2027-01-02).
// Lampa has this for Home alone, deep in its settings (Settings → Channels): Home's choice is kept where Lampa keeps it, so both
// editors agree; a section's in lx_rows. «Продолжить просмотр» comes first until the user moves it.
// Lampa shuffles the genre, topic and actor rows at every opening: these are shown or hidden together.
// Goes after the plugins that wrap ContentRows.call (plugin/ultra.json): the rows get their names here before those see them.
(function () {
  'use strict';

  if (window.lx_rows_plugin) return;
  window.lx_rows_plugin = true;

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Настроить ряды': ['Edit rows', 'Налаштувати ряди', 'Наладзіць рады'],
    'Какие ряды показывать на главной и в разделах и в каком порядке': ['Which rows Home and the sections show, and in what order', 'Які ряди показувати на головній та в розділах і в якому порядку', 'Якія рады паказваць на галоўнай і ў раздзелах і ў якім парадку'],
    'Жанры и годы': ['Genres and years', 'Жанри та роки', 'Жанры і гады'],
    'Темы и актёры': ['Topics and actors', 'Теми та актори', 'Тэмы і акцёры'],
    'Сначала откройте главную или раздел': ['Open Home or a section first', 'Спочатку відкрийте головну або розділ', 'Спачатку адкрыйце галоўную або раздзел'],
    'Ряды сохранены': ['Rows saved', 'Ряди збережено', 'Рады захаваны'],
    'Главная': ['Home', 'Головна', 'Галоўная'],
    'Фильмы': ['Movies', 'Фільми', 'Фільмы'],
    'Сериалы': ['Series', 'Серіали', 'Серыялы'],
    'Шоу': ['TV shows', 'Шоу', 'Шоу'],
    'Мультфильмы': ['Cartoons', 'Мультфільми', 'Мультфільмы'],
    'Аниме': ['Anime', 'Аніме', 'Анімэ']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  // @module rows-core
  var FIRST = 'continue_watch', AFTER = 'tmdb_trend_week', GROUPS = ['~genres', '~topics'];

  // The screen whose rows can be edited, '' for another
  function screenOf(screen, p) {
    if (screen === 'main') return 'main';
    if (screen !== 'category' || !p) return '';
    if (p.lx_shows) return 'shows';
    if (p.lx_cartoons) return 'cartoons';
    if (p.genres || p.keywords) return '';
    return { movie: 'movie', tv: 'tv', anime: 'anime' }[p.url] || '';
  }

  // Lampa's own rows of a section by their places: [name, its title in Lampa.Lang], null for one that shows nothing there.
  // Another number of them: another Lampa, whose places are not known
  function named(p, count) {
    var tv = p.url === 'tv', movie = p.url === 'movie', anime = p.url === 'anime';
    var christmas = ['christmas', 'filter_keyword_christmas'], rest = [['last_year', 'title_last_year'], ['rewatch', 'title_worth_rewatch'], ['rated', 'title_hight_voite']];
    var out;
    if (p.source === 'cub') {
      out = [['now', 'title_now_watch'], anime ? ['top', 'title_in_top'] : ['quality', 'title_in_high_quality'], tv || anime ? ['ongoing', 'title_ongoing'] : null,
        ['popular', 'title_popular'], ['new', 'title_new_this_year'], anime ? null : ['fire', 'title_fire'], anime ? null : ['hundred', 'title_top_100'], null].concat(rest);
      if (!anime) out.splice(1, 0, christmas);
    } else {
      out = [movie ? ['now', 'title_now_watch'] : null, christmas, ['popular', 'title_popular']].concat(rest,
        [p.genres ? null : tv ? ['this_week', 'title_this_week'] : ['upcoming', 'title_upcoming']]);
    }
    return out.length === count ? out : [];
  }

  // Every name of reference that result lacks goes after the nearest one before it there (Lampa's own rule)
  function place(result, reference) {
    result = result.slice();
    reference.forEach(function (name, i) {
      if (result.indexOf(name) >= 0) return;
      var at = 0;
      for (var j = i - 1; j >= 0 && !at; j--) at = result.indexOf(reference[j]) + 1;
      result.splice(at, 0, name);
    });
    return result;
  }
  function untouched(names) { // the order until the user has one
    return [FIRST].concat(names.filter(function (n) { return n !== FIRST; }));
  }
  function ordered(names, order) {
    return place((order || untouched(names)).filter(function (n) { return names.indexOf(n) >= 0; }), names);
  }
  function rowsOf(calls) {
    var seen = {}, out = [];
    calls.forEach(function (c) {
      if (!c || !c.row_name || seen[c.row_name]) return;
      seen[c.row_name] = true;
      out.push({ name: c.row_name, title: String(c.row_title || c.row_name) });
    });
    return out;
  }
  // The named rows in the user's order, in place, without the hidden ones; an unnamed one stays where it is
  function arrange(calls, set) {
    var names = ordered(rowsOf(calls).map(function (r) { return r.name; }), set.order), queue = [];
    names.forEach(function (n) {
      if ((set.hidden || []).indexOf(n) < 0) queue = queue.concat(calls.filter(function (c) { return c && c.row_name === n; }));
    });
    var out = [];
    calls.forEach(function (c) {
      if (!c || !c.row_name) out.push(c);
      else if (queue.length) out.push(queue.shift());
    });
    calls.splice.apply(calls, [0, calls.length].concat(out));
  }
  // Lampa adds the genre rows before it loads the first ones, the topics and the actors while it loads
  function groupOf(calls) {
    return calls.some(function (c) { return c && (c.part_taken || c.part_loaded); }) ? '~topics' : '~genres';
  }
  // Home's settings with the rows Lampa has (names) and the extra ones, each decided once: an extra one not in the order yet is new
  // and hidden unless on; «Продолжить просмотр» is first where it has no place yet
  function settled(was, names, extra, on) {
    was = was || {};
    var order = (was.order || []).slice(), isExtra = function (n) { return extra.indexOf(n) >= 0; };
    var fresh = extra.filter(function (n) { return order.indexOf(n) < 0; }), put = fresh;
    if (!order.some(function (n) { return n !== FIRST && !isExtra(n); })) { // Lampa's own rows were not known yet
      put = order.filter(isExtra).concat(fresh);
      order = untouched(names.filter(function (n) { return !isExtra(n); }));
    } else if (order.indexOf(FIRST) < 0) order.unshift(FIRST);
    var at = on && order.indexOf(AFTER) + 1 || order.length; // where they were; the hidden ones last
    return { order: order.slice(0, at).concat(put, order.slice(at)), hidden: (was.hidden || []).concat(on ? [] : fresh) };
  }
  // What the editor leaves: the rows it did not show keep their place and their mark
  function edited(was, names, off) {
    return {
      order: place(names, was.order || []),
      hidden: off.concat((was.hidden || []).filter(function (n) { return names.indexOf(n) < 0 && GROUPS.indexOf(n) < 0 && off.indexOf(n) < 0; }))
    };
  }
  // @end rows-core

  var STORE = 'lx_rows', KNOWN = 'lx_rows_known', HOME = 'content_rows_main_order', HOME_KNOWN = 'content_rows_main_known'; // the last two are Lampa's
  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="11" height="6" rx="2"/><rect x="3" y="14" width="11" height="6" rx="2"/><path d="M19 20V5M16.5 7.5L19 5l2.5 2.5"/></svg>';
  var TITLES = { main: 'Главная', movie: 'Фильмы', tv: 'Сериалы', shows: 'Шоу', cartoons: 'Мультфильмы', anime: 'Аниме' };

  function stored(name) {
    var o = Lampa.Storage.get(name, '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  }
  function put(name, key, value) {
    var all = stored(name);
    all[key] = value;
    Lampa.Storage.set(name, all);
  }
  function profile() { // as Lampa's ContentRows has it
    var p = Lampa.Account && Lampa.Account.Permit, id = p && p.access && p.profile && p.profile.id;
    return id ? 'profile_' + id : 'default';
  }
  function settings(key) {
    return (key === 'main' ? stored(HOME)[profile()] : stored(STORE)[key]) || {};
  }
  function groupsOff(key) {
    return ((stored(STORE)[key] || {}).hidden || []).filter(function (n) { return GROUPS.indexOf(n) >= 0; });
  }
  function known(key) {
    var a = key === 'main' ? Lampa.Storage.get(HOME_KNOWN, '[]') : stored(KNOWN)[key];
    return Array.isArray(a) ? a : [];
  }

  // Home's Russian rows (rus.js): always in the editor, shown when ticked there
  var RUS = { on: false, rows: [] }, main = [];
  function settle() {
    var was = stored(HOME)[profile()], now = settled(was, known('main').map(function (r) { return r.name; }), RUS.rows.map(function (r) { return r.name; }), RUS.on);
    if (JSON.stringify(now) !== JSON.stringify(was)) put(HOME, profile(), now);
  }
  function addRus() {
    if (!window.lx_rus_rows || !Lampa.ContentRows.add) return;
    RUS = window.lx_rus_rows;
    settle(); // before they are added: Home may be on the screen already, and takes them at once
    RUS.rows.forEach(function (row, n) {
      Object.defineProperty(row, 'index', { // asked while Lampa puts the rows in
        get: function () {
          for (var i = 0; i < main.length; i++) if (main[i] && main[i].row_name === AFTER) return i + 1 + n;
          return 1000;
        }
      });
      Lampa.ContentRows.add(row);
    });
  }

  function wrap() {
    var own = Lampa.ContentRows.call;
    Lampa.ContentRows.call = function (screen, params, calls) {
      var key = Array.isArray(calls) ? screenOf(screen, params) : '';
      if (key === 'main') main = calls;
      if (key && key !== 'main') named(params, calls.length).forEach(function (n, i) {
        if (!n || typeof calls[i] !== 'function') return;
        calls[i].row_name = n[0];
        calls[i].row_title = Lampa.Lang.translate(n[1]);
      });
      var r = own.apply(this, arguments);
      if (!key) return r;
      try {
        if (key === 'main') {
          // Lampa's own editor and its rows that come late go by this order too
          settle();
        } else {
          var rows = rowsOf(calls);
          if (JSON.stringify(rows) !== JSON.stringify(known(key))) put(KNOWN, key, rows);
        }
        arrange(calls, settings(key));
        var off = groupsOff(key);
        if (off.length) Object.defineProperty(calls, 'push', {
          value: function () { return off.indexOf(groupOf(this)) >= 0 ? this.length : Array.prototype.push.apply(this, arguments); }
        });
      } catch (e) { console.error('LampaX rows', e); }
      return r;
    };
  }

  // ---- the editor, drawn as Lampa's own ----

  function arrow(d) { return '<svg width="22" height="14" viewBox="0 0 22 14" fill="none"><path d="' + d + '" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>'; }
  var UP = arrow('M2 12L11 3L20 12'), DOWN = arrow('M2 2L11 11L20 2');
  var CHECK = '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><rect x="1.9" y="1.8" width="21.8" height="21.8" rx="3.5" stroke="currentColor" stroke-width="3"/><path d="M7.4 13l3.4 3.3L18.1 9" stroke="currentColor" stroke-width="3" class="dot" stroke-linecap="round"/></svg>';

  function editor(key, back) {
    var was = settings(key), off = (was.hidden || []).filter(function (n) { return GROUPS.indexOf(n) < 0; }).concat(groupsOff(key));
    var titles = { '~genres': T('Жанры и годы'), '~topics': T('Темы и актёры') };
    known(key).forEach(function (r) { titles[r.name] = r.title; });
    var list = $('<div class="menu-edit-list"></div>');
    var add = function (name, moves) {
      var item = $('<div class="menu-edit-list__item"><div class="menu-edit-list__title" style="padding-left:.5em"></div>' +
        (moves ? '<div class="menu-edit-list__move move-up selector">' + UP + '</div><div class="menu-edit-list__move move-down selector">' + DOWN + '</div>' : '') +
        '<div class="menu-edit-list__toggle toggle selector">' + CHECK + '</div></div>');
      var paint = function () {
        var hide = off.indexOf(name) >= 0;
        item.css('opacity', hide ? 0.5 : 1).find('.dot').attr('opacity', hide ? 0 : 1);
      };
      item.attr(moves ? 'data-row' : 'data-group', name).find('.menu-edit-list__title').text(titles[name] || name);
      item.find('.move-up').on('hover:enter', function () { item.prev('[data-row]').before(item); });
      item.find('.move-down').on('hover:enter', function () { item.next('[data-row]').after(item); });
      item.find('.toggle').on('hover:enter', function () {
        var i = off.indexOf(name);
        if (i >= 0) off.splice(i, 1); else off.push(name);
        paint();
      });
      paint();
      list.append(item);
    };
    var names = known(key).map(function (r) { return r.name; });
    ordered(names, was.order).forEach(function (n) { add(n, true); });
    GROUPS.forEach(function (n) { add(n, false); });
    Lampa.Modal.open({
      title: T('Настроить ряды') + ' · ' + T(TITLES[key]),
      html: list,
      size: 'small',
      scroll_to_center: true,
      onBack: function () {
        var now = [].map.call(list.find('[data-row]'), function (e) { return e.getAttribute('data-row'); });
        var next = edited(was, now, off.filter(function (n) { return GROUPS.indexOf(n) < 0; })), groups = off.filter(function (n) { return GROUPS.indexOf(n) >= 0; });
        Lampa.Modal.close();
        Lampa.Controller.toggle(back);
        if (JSON.stringify([ordered(names, was.order), (was.hidden || []).slice().sort(), groupsOff(key).sort()]) ===
          JSON.stringify([now, next.hidden.concat(key === 'main' ? [] : groups).sort(), groups.slice().sort()])) return;
        if (key === 'main') {
          put(HOME, profile(), next);
          put(STORE, key, { hidden: groups });
        } else put(STORE, key, { order: next.order, hidden: next.hidden.concat(groups) });
        Lampa.Noty.show(T('Ряды сохранены'));
        var act = Lampa.Activity.active();
        if (act && screenOf(act.component, act) === key) Lampa.Activity.refresh();
      }
    });
  }

  function choose(back) {
    var items = Object.keys(TITLES).filter(function (k) { return known(k).length; }).map(function (k) { return { title: T(TITLES[k]), key: k }; });
    if (!items.length) return Lampa.Noty.show(T('Сначала откройте главную или раздел'));
    Lampa.Select.show({
      title: T('Настроить ряды'), items: items,
      onSelect: function (a) { editor(a.key, back); },
      onBack: function () { Lampa.Controller.toggle(back); }
    });
  }

  function start() {
    if (!Lampa.ContentRows || !Lampa.ContentRows.call) return; // an older Lampa
    wrap();
    addRus();
    Lampa.Menu.addButton(ICON, T('Настроить ряды'), function () {
      var act = Lampa.Activity.active(), key = act ? screenOf(act.component, act) : '';
      if (key && known(key).length) editor(key, 'content'); // the screen open now
      else choose('content');
    }).attr('data-action', 'lx_rows');
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: 'lx_rows_edit', type: 'button' },
      field: { name: T('Настроить ряды'), description: T('Какие ряды показывать на главной и в разделах и в каком порядке') },
      onChange: function () { choose('settings_component'); }
    });
  }

  if (window.appready) start();
  else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') start();
    });
  }
})();
