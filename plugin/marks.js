// Lampa's marks («Смотрю», «Просмотрено», «Запланировано», «Продолжение следует», «Брошено») without CUB Premium, as LampaX has them:
// - without CUB's sync they are Lampa's own lists on this device: only the lock in the menus goes;
// - synced with CUB but without Premium they are not CUB's: kept on this device (lx_marks_<profile>), shown over CUB's bookmarks, and carried to the
//   other devices by gdrive.js. Nothing of them is sent to CUB;
// - with Premium nothing changes.
// And a title stands once in Lampa's lists, as in LampaX: several «add» in a row, sent before CUB's answer, leave it there several times.
(function () {
  'use strict';

  if (window.lx_marks_plugin) return;
  window.lx_marks_plugin = true;

  var MARKS = ['look', 'viewed', 'scheduled', 'continued', 'thrown'];

  // @module marks-core
  // The pure half (tools/marks.test.mjs). kept: {"tv_1": [mark, card or null]}, '' a mark of CUB's taken off here
  function keyOf(card) { // as gdrive.js has the file's keys
    return (card.original_name || card.name ? 'tv' : 'movie') + '_' + card.id;
  }
  function toggled(kept, card, where, status) {
    var out = {}, k = keyOf(card);
    for (var x in kept) if (x !== k) out[x] = kept[x];
    out[k] = [status[where] ? '' : where, card]; // the newest last
    return out;
  }
  function over(status, mark, marks) { // a title's status with this device's mark over CUB's
    var out = {};
    for (var x in status) out[x] = status[x];
    marks.forEach(function (m) { out[m] = m === mark; });
    out.any = Object.keys(out).some(function (x) { return x !== 'any' && out[x]; });
    return out;
  }
  function listed(kept, type, cub) { // the cards with a mark, the newest first, then CUB's own that nothing here covers
    var mine = Object.keys(kept).reverse().filter(function (k) { return kept[k][0] === type && kept[k][1]; }).map(function (k) { return kept[k][1]; });
    return mine.concat(cub.filter(function (c) { return !kept[keyOf(c)]; }));
  }
  function once(cards) { // the first of each title; another source's ids are its own
    var seen = {};
    return cards.filter(function (c) {
      if (!c) return false;
      var k = (c.source && c.source !== 'cub' ? c.source : 'tmdb') + '_' + keyOf(c);
      return seen[k] ? false : seen[k] = true;
    });
  }
  function tidy(fav) { // Lampa's own lists in place: it makes a card of every id and of every card with that id
    for (var k in fav) if (Array.isArray(fav[k])) {
      fav[k] = k === 'card' ? once(fav[k]) : fav[k].filter(function (id, i, all) { return all.map(String).indexOf(String(id)) === i; });
    }
  }
  // @end marks-core

  function own() {
    var A = Lampa.Account;
    return !!(A && A.Permit && A.Permit.sync && !A.hasPremium());
  }
  // CUB's profiles have marks of their own. gdrive.js asks too: {name, kept}, null: they are not kept here
  function name() {
    return 'lx_marks_' + Lampa.Account.Permit.profile.id;
  }
  function kept() {
    var o = Lampa.Storage.get(name(), '{}');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  }
  window.lx_marks = function () { return own() ? { name: name(), kept: kept() } : null; };

  function start() {
    if (Lampa.Favorite.full) {
      tidy(Lampa.Favorite.full());
      Lampa.Listener.follow('state:changed', function (e) { if (e.target === 'favorite') tidy(Lampa.Favorite.full()); });
    }
    if (!Lampa.Account || !Lampa.Account.Permit || !Lampa.Account.Bookmarks) return; // an older Lampa
    var F = Lampa.Favorite, check = F.check, toggle = F.toggle, B = Lampa.Account.Bookmarks, get = B.get, last = null;

    F.check = function (card) {
      last = card;
      var status = check.apply(this, arguments), k = card && own() && kept()[keyOf(card)];
      return k ? over(status, k[0], MARKS) : status;
    };
    B.get = function (p) { // Lampa's lists, «Продолжить просмотр» among them, are made of these
      var got = once(get.apply(this, arguments) || []);
      return p && MARKS.indexOf(p.type) >= 0 && own() ? listed(kept(), p.type, got) : got;
    };
    F.toggle = function (where, card) {
      if (MARKS.indexOf(where) < 0 || !own()) return toggle.apply(this, arguments);
      var status = F.check(card), on = !status[where];
      Lampa.Storage.set(name(), toggled(kept(), Lampa.Utils.clearCard(Lampa.Arrays.clone(card)), where, status));
      Lampa.Listener.send('state:changed', { target: 'favorite', reason: 'update', method: on ? 'add' : 'remove', type: where, card: card });
      return on;
    };

    // The lock: Lampa's card menu and «Избранное» build their list, then Select shows it
    if (Lampa.Select.listener) Lampa.Select.listener.follow('preshow', function (e) {
      var locked = (e.active.items || []).filter(function (a) { return a.collect && a.noenter && MARKS.indexOf(a.where || a.type) >= 0; });
      if (!locked.length || Lampa.Account.hasPremium()) return;
      var status = last ? F.check(last) : {}, draw = e.active.onDraw; // the menu was built for the card asked about last
      locked.forEach(function (a) {
        a.noenter = a.ghost = false;
        a.picked = !!status[a.where || a.type];
        delete a.onDraw; // the lock
      });
      if (draw) e.active.onDraw = function (item, a) { if (locked.indexOf(a) < 0) draw.apply(this, arguments); };
    });
  }

  if (window.Lampa && Lampa.Favorite) start();
})();
