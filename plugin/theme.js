// Lampa theme: redesign CSS + faster background, missing backdrops for history cards, fullscreen description. Settings → «Тема оформления».
(function () {
  'use strict';

  // The Russian text -> [English, Ukrainian, Belarusian]; any other interface language reads English
  var SAY = {
    'Тени': ['Shadows', 'Тіні', 'Цені'],
    'Тени карточек, панелей, кнопок и текста': ['Shadows of cards, panels, buttons and text', 'Тіні карток, панелей, кнопок і тексту', 'Цені картак, панэляў, кнопак і тэксту'],
    'Размытие': ['Blur', 'Розмиття', 'Размыццё'],
    'Размытие фона за панелью меню, описанием и полноэкранным описанием': ['Background blur behind the menu, the description and the full-screen description', 'Розмиття фону за панеллю меню, описом і повноекранним описом', 'Размыццё фону за панэллю меню, апісаннем і поўнаэкранным апісаннем'],
    'Эффекты фона': ['Background effects', 'Ефекти фону', 'Эфекты фону'],
    'Яркость фона и затемняющие градиенты поверх него (в том числе запекание)': ['Background brightness and the darkening gradients over it (baking included)', 'Яскравість фону та затемнювальні градієнти поверх нього (зокрема запікання)', 'Яркасць фону і зацямняльныя градыенты паверх яго (у тым ліку запяканне)'],
    'Скругления': ['Rounded corners', 'Заокруглення', 'Закругленні'],
    'Скруглённые углы карточек, кнопок, плашек и рамки фокуса': ['Rounded corners of cards, buttons, badges and the focus frame', 'Заокруглені кути карток, кнопок, плашок і рамки фокуса', 'Закругленыя вуглы картак, кнопак, плашак і рамкі фокусу'],
    'Маски': ['Masks', 'Маски', 'Маскі'],
    'Плавное растворение края афиши и фона страницы карточки': ['The soft fade of the billboard edge and of the title page background', 'Плавне розчинення краю афіші та фону сторінки картки', 'Плаўнае растварэнне краю афішы і фону старонкі карткі'],
    'Тема оформления': ['Theme', 'Тема оформлення', 'Тэма афармлення'],
    'Включить тему': ['Use the theme', 'Увімкнути тему', 'Уключыць тэму'],
    'Редизайн интерфейса, быстрая смена фона, полноэкранное описание': ['Redesigned interface, quick background change, full-screen description', 'Редизайн інтерфейсу, швидка зміна фону, повноекранний опис', 'Рэдызайн інтэрфейсу, хуткая змена фону, поўнаэкраннае апісанне'],
    'Ультра': ['Ultra', 'Ультра', 'Ультра'],
    'Фулл': ['Full', 'Фул', 'Фул'],
    'Медиум': ['Medium', 'Медіум', 'Медыум'],
    'Лайт': ['Light', 'Лайт', 'Лайт'],
    'Пресет оформления': ['Theme preset', 'Пресет оформлення', 'Прэсет афармлення'],
    'Ультра — всё на максимум. Фулл — всё включено. Медиум — без афиши, снег есть. Лайт — без эффектов, снег без оседания': ['Ultra: everything at maximum. Full: everything on. Medium: no billboard, with snow. Light: no effects, snow does not settle', 'Ультра — усе на максимум. Фул — усе увімкнено. Медіум — без афіші, сніг є. Лайт — без ефектів, сніг без осідання', 'Ультра — усё на максімум. Фул — усё ўключана. Медыум — без афішы, снег ёсць. Лайт — без эфектаў, снег без асядання'],
    'Постер на карточке': ['Poster on the title page', 'Постер на картці', 'Постар на картцы'],
    'Маленький постер рядом с названием': ['A small poster by the title', 'Маленький постер поруч із назвою', 'Маленькі постар побач з назвай'],
    'Афиша на главной': ['Billboard on the main screen', 'Афіша на головній', 'Афіша на галоўнай'],
    'Описание и рейтинги выбранной карточки над рядами': ['Description and ratings of the selected card above the rows', 'Опис і рейтинги вибраної картки над рядами', 'Апісанне і рэйтынгі выбранай карткі над радамі'],
    'Авто': ['Auto', 'Авто', 'Аўта'],
    'Карточек в ряду': ['Cards in a row', 'Карток у ряду', 'Картак у радзе'],
    'Сколько постеров умещается в ряд. Авто: по размеру афиши. Меньше 9 — карточки крупнее афиши, и она скрывается. Телефон: свой вид сеткой': ['How many posters fit in a row. Auto: by the billboard size. Below 9 the cards are too big for the billboard and it hides. A phone has its own grid', 'Скільки постерів уміщається в ряд. Авто: за розміром афіші. Менше 9 — картки більші за афішу, і вона ховається. Телефон: свій вигляд сіткою', 'Колькі постараў змяшчаецца ў рад. Аўта: па памеры афішы. Менш за 9 — карткі буйнейшыя за афішу, і яна хаваецца. Тэлефон: свой выгляд сеткай'],
    'Цвет фона': ['Background color', 'Колір фону', 'Колер фону'],
    'Тёмный градиент там, где нет картинки фильма.': ['The dark gradient where there is no film picture.', 'Темний градієнт там, де немає зображення фільму.', 'Цёмны градыент там, дзе няма выявы фільма.'],
    'Качество': ['Quality', 'Якість', 'Якасць'],
    'Оптимизированное': ['Optimized', 'Оптимізована', 'Аптымізаваная'],
    'Максимум': ['Maximum', 'Максимум', 'Максімум'],
    'Качество фона': ['Background quality', 'Якість фону', 'Якасць фону'],
    'Максимум: яркость и затемнение считаются вживую, картинка в оригинальном разрешении': ['Maximum: brightness and darkening are computed live, the picture in its original resolution', 'Максимум: яскравість і затемнення рахуються наживо, зображення в оригінальній роздільності', 'Максімум: яркасць і зацямненне лічацца ўжывую, выява ў арыгінальнай раздзяляльнасці'],
    'Качество теней': ['Shadow quality', 'Якість тіней', 'Якасць ценяў'],
    'Максимум: настоящие тени с плавным ростом при фокусе': ['Maximum: real shadows that grow smoothly on focus', 'Максимум: справжні тіні з плавним зростанням під час фокуса', 'Максімум: сапраўдныя цені з плаўным ростам пры фокусе'],
    'Качество снега': ['Snow quality', 'Якість снігу', 'Якасць снегу'],
    'Максимум: 60 кадров, полное разрешение и густой снег даже на ТВ': ['Maximum: 60 frames, full resolution and thick snow even on a TV', 'Максимум: 60 кадрів, повна роздільність і густий сніг навіть на ТБ', 'Максімум: 60 кадраў, поўная раздзяляльнасць і густы снег нават на ТБ'],
    'Низкое': ['Low', 'Низька', 'Нізкая'],
    'Среднее': ['Medium', 'Середня', 'Сярэдняя'],
    'Высокое': ['High', 'Висока', 'Высокая'],
    'Качество гирлянды': ['Garland quality', 'Якість гірлянди', 'Якасць гірлянды'],
    'Сила свечения лампочек': ['How strongly the bulbs glow', 'Сила світіння лампочок', 'Сіла свячэння лямпачак'],
    'Снег и гирлянда': ['Snow and garland', 'Сніг і гірлянда', 'Снег і гірлянда'],
    'Снег': ['Snow', 'Сніг', 'Снег'],
    'Идёт на главной и в карточке, стряхивается на телефоне': ['Falls on the main screen and the title page; shake a phone to drop it', 'Іде на головній і в картці, струшується на телефоні', 'Ідзе на галоўнай і ў картцы, страсаецца на тэлефоне'],
    'Снег оседает': ['Snow settles', 'Сніг осідає', 'Снег асядае'],
    'Снежинки копятся на шапке карточек: на слабом ТВ лучше выключить': ['Flakes pile up on top of the cards: better off on a weak TV', 'Сніжинки накопичуються зверху карток: на слабкому ТБ краще вимкнути', 'Сняжынкі назапашваюцца зверху картак: на слабым ТБ лепш выключыць'],
    'Гирлянда': ['Garland', 'Гірлянда', 'Гірлянда'],
    'Полоса лампочек в шапке': ['A string of bulbs in the header', 'Смуга лампочок у шапці', 'Паласа лямпачак у шапцы'],
    'Эффекты оформления': ['Theme effects', 'Ефекти оформлення', 'Эфекты афармлення'],
    'КП': ['KP', 'КП', 'КП']
  };
  function T(ru) {
    var lang = Lampa.Storage.get('language', 'ru'), said = SAY[ru];
    return lang === 'ru' || !said ? ru : said[lang === 'uk' ? 1 : lang === 'be' ? 2 : 0];
  }

  if (window.__lampa_theme_loaded__) return;
  window.__lampa_theme_loaded__ = true;

  var KEY = 'lampa_theme_enabled';

  // @module theme-bake
  // Baking of the main background. Why: on the weak TV box (Mali-G31, WebView 158, 1080p) the GPU blends every full-screen layer on every frame.
  // Measured share of janky frames while scrolling a row: whole theme 69-71%; without the background CSS filter 53%; without the gradient layers 43-47%; no theme 18%.
  // So the filter and the .background:after gradients are painted once into the background canvases (after Lampa has drawn them) and the CSS layers are turned off.
  // shortcut: .lampa-bb-shade (billboard) is not baked: it sits outside .background (body child, z-index 0), so it is not dimmed by body.menu--open .background{opacity:.5} and it is hidden under search/settings/selectbox; baked in, it would change the picture. Revisit if the billboard moves into .background.
  // shortcut: only the TV/desktop path of Background.draw is hooked (last multiply fillRect, then fadeTo); the mobile path (destination-out, no fade) keeps the CSS layers.
  // shortcut: the hook trusts the Lampa core of tv-perf/C2-loader (canvases .background__one/__two, final multiply fillRect); another core layout needs a new hook point.
  var BAKE_KEY = 'lampa_theme_fast';
  var BG_FILTER = 'brightness(1.5) saturate(1.3)'; // the only copy: the CSS rule below and the canvas filter both use it
  // Must match the standard-syntax `.background:after` rule in CSS below (tools/theme-bake.test.mjs compares them). Layers top first, as CSS lists them; stops = [percent, alpha].
  var BG_GRAD = { rgb: '5,6,10', layers: [
    { deg: 90, stops: [[0, 0.85], [18, 0.5], [50, 0]] },
    { deg: 0, stops: [[0, 0.75], [25, 0.55], [45, 0.3], [62, 0]] },
    { deg: 180, stops: [[0, 0.5], [14, 0]] }
  ] };
  // not applied until the first bake: an empty canvas must keep the CSS gradients over the plain background colour
  var TV_CSS = '\nbody.lampa-theme--tv .scroll--horizontal{padding-bottom:.4em}' +
    '\nbody.lampa-theme--tv .items-line{padding-bottom:.4em}' +
    '\nbody.lampa-theme--tv .card__title{margin-top:.35em}';
  var BAKE_CSS = '\nbody.lampa-theme--fast .background__one,body.lampa-theme--fast .background__two,body.lampa-theme--fast .background__fade{-webkit-filter:none;filter:none}' +
    '\nbody.lampa-theme--fast.lampa-theme--baked .background:after{display:none}' +
    // виньетка афиши уже в запечённом фоне: её собственный слой над прокруткой больше не нужен
    '\nbody.lampa-theme--baked.lampa-theme--billboard .lampa-bb-shade{background:none!important}\n';
  var bake = { on: false, hooked: false, broken: false, busy: false, tmp: null };

  // CSS gradient line (start and end points) of a w x h box for an angle in degrees, clockwise from up
  function gradLine(deg, w, h) {
    var r = deg * Math.PI / 180, dx = Math.sin(r), dy = -Math.cos(r), len = Math.abs(w * dx) + Math.abs(h * dy);
    return { x0: w / 2 - dx * len / 2, y0: h / 2 - dy * len / 2, x1: w / 2 + dx * len / 2, y1: h / 2 + dy * len / 2 };
  }

  // The gradients go in screen coordinates (vw x vh); the transform maps them onto a canvas of cw x ch that CSS stretches over the screen
  function bakeGrad(ctx, cw, ch, vw, vh) {
    var L = BG_GRAD.layers, i, j, p, g;
    ctx.save();
    ctx.setTransform(cw / vw, 0, 0, ch / vh, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    for (i = L.length - 1; i >= 0; i--) {
      p = gradLine(L[i].deg, vw, vh);
      g = ctx.createLinearGradient(p.x0, p.y0, p.x1, p.y1);
      for (j = 0; j < L[i].stops.length; j++) g.addColorStop(L[i].stops[j][0] / 100, 'rgba(' + BG_GRAD.rgb + ',' + L[i].stops[j][1] + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, vw, vh);
    }
    ctx.restore();
  }

  // filter through a temporary canvas: drawImage canvas to canvas reads no pixels, so a CORS-tainted canvas is fine
  function bakeFilter(ctx, cw, ch) {
    var t = bake.tmp || (bake.tmp = document.createElement('canvas')), tc;
    t.width = cw;
    t.height = ch;
    tc = t.getContext('2d');
    tc.drawImage(ctx.canvas, 0, 0);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, cw, ch);
    ctx.filter = BG_FILTER;
    ctx.drawImage(t, 0, 0);
    ctx.restore();
    t.width = t.height = 0;
  }

  function bakeCanvas(ctx) {
    var c = ctx.canvas, vw = window.innerWidth, vh = window.innerHeight;
    if (!c.width || !c.height || !vw || !vh) return;
    bake.busy = true;
    try {
      bakeFilter(ctx, c.width, c.height);
      bakeGrad(ctx, c.width, c.height, vw, vh);
      document.body.classList.add('lampa-theme--baked');
    } catch (e) {
      bake.broken = true;
      setTimeout(bakeSync, 0);
    }
    bake.busy = false;
  }

  // Background.draw ends with exactly one fillRect in 'multiply' mode on the target canvas and then calls fadeTo, which starts reading the canvases
  // 2 frames + 80 ms later: baking inside that fillRect is once per draw (draw starts with clearRect) and before the canvas can be shown.
  function bakeHook() {
    if (bake.hooked) return true;
    var ctxs = [], names = ['one', 'two'], i, el;
    for (i = 0; i < names.length; i++) {
      el = document.querySelector('.background__' + names[i]);
      if (!el || !el.getContext) return false;
      ctxs.push(el.getContext('2d'));
    }
    ctxs.forEach(function (ctx) {
      var orig = ctx.fillRect;
      ctx.fillRect = function () {
        var last = this.globalCompositeOperation === 'multiply';
        // Афиша, как в LampaX: кадр как есть под одной её виньеткой; затемнение Lampa (multiply до 30% яркости) не рисуем и не запекаем
        if (last && document.body.classList.contains('lampa-theme--billboard')) {
          document.body.classList.remove('lampa-theme--baked');
          return;
        }
        orig.apply(this, arguments);
        if (bake.on && !bake.busy && last) bakeCanvas(this);
      };
    });
    bake.hooked = true;
    return true;
  }

  function bakeWant() {
    var v = true, c, ok = false;
    try { v = String(Lampa.Storage.get(BAKE_KEY, 'true')) !== 'false'; } catch (e) {}
    if (!v || !isOn() || bake.broken) return false;
    if (fxOff('bg')) return false; // the group is off: the CSS layers are cancelled, there is nothing to bake
    try { if (Lampa.Platform.screen('mobile') || Lampa.Storage.field('light_version')) return false; } catch (e) {}
    // without ctx.filter the CSS path stays
    try {
      c = document.createElement('canvas').getContext('2d');
      if (c && 'filter' in c) { c.filter = BG_FILTER; ok = c.filter !== 'none'; }
    } catch (e) {}
    return ok;
  }

  // On a change the current background is drawn again from the cached image (Background.update): the canvases get the new look, never baked twice
  function bakeSync() {
    if (!document.body) return;
    var hooked = bakeHook(); // always: the billboard drops Lampa's darkening in either mode
    var on = bakeWant() && hooked;
    if (on === bake.on) return;
    bake.on = on;
    document.body.classList.toggle('lampa-theme--fast', on);
    if (!on) document.body.classList.remove('lampa-theme--baked');
    try { Lampa.Background.update(); } catch (e) {}
  }
  // @end theme-bake
  // @module theme-shadow
  // Why: measured on the TV, card shadows (blurred box-shadow, animated on focus) cost about 20 points of janky frames. In fast mode the blur is painted once into a sprite
  // and laid under the card as a 9-slice border-image on .card__view::before (no layout change: absolute, border-image-outset; not clipped: .card__view has no overflow).
  // Same stacking as box-shadow: after the focus ring (.card__view::after, z-index -1), before the poster. Sprite pixels per em = the card font size, all CSS lengths are in em.
  // shortcut: .card__view::before is the only free pseudo, so the focus shadow replaces the rest one at once with a 0.2 s opacity fade-in instead of the old box-shadow growth.
  // Numbers in em: copies of the box-shadow values of .card__view and .card.focus .card__view in CSS below (tools/theme-shadow.test.mjs compares them).
  var SHADOW = { r: 1.1, inset: 0.01, rest: { dy: 0.6, blur: 1.6, a: 0.55 }, focus: { dy: 1.4, blur: 3, a: 0.8 } };
  var shadow = { em: 0, sq: false };

  // sprite of a shadow: a rounded rect with the shadow drawn and the rect itself cut out (box-shadow paints nothing under the box); corner slices hold the whole arc, the stretched middle is wider than 6 sigma so the blur there is the full one
  function shadowSprite(s, em, sq) {
    var pad = Math.ceil((s.dy + 1.5 * s.blur) * em - 1e-6), r = sq ? 0 : SHADOW.r * em, t = pad + Math.ceil(r - 1e-6), n = 2 * t + Math.ceil(3 * s.blur * em), c = document.createElement('canvas'), x = c.getContext('2d'), a = pad, b = n - pad;
    c.width = c.height = n;
    function path(k) {
      var l = a + k, h = b - k, q = Math.max(0, r - k);
      x.beginPath();
      x.moveTo(l + q, l);
      x.arcTo(h, l, h, h, q);
      x.arcTo(h, h, l, h, q);
      x.arcTo(l, h, l, l, q);
      x.arcTo(l, l, h, l, q);
      x.closePath();
    }
    x.shadowColor = 'rgba(0,0,0,' + s.a + ')'; // canvas sigma = shadowBlur / 2, the same as CSS blur radius / 2
    x.shadowBlur = s.blur * em;
    x.shadowOffsetY = s.dy * em;
    x.fillStyle = '#000';
    path(0);
    x.fill();
    x.shadowColor = 'transparent';
    x.globalCompositeOperation = 'destination-out';
    path(SHADOW.inset * em); // cut slightly inside the poster edge (concentric); measured: 0 gives a bright rim, 1 px or more a dark one (the original box-shadow has a faint light AA rim), about 0.15 px matches best
    x.fill();
    return 'url(' + c.toDataURL() + ') ' + t + ' fill/' + t / em + 'em/' + pad / em + 'em';
  }

  function shadowCss(em, sq) {
    var P = 'body.lampa-theme--shadow .card';
    return P + ' .card__view,' + P + '.focus .card__view{box-shadow:none;-webkit-transition:none;transition:none}' +
      P + ' .card__view:before{content:"";position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;border:0 solid transparent;border-image:' + shadowSprite(SHADOW.rest, em, sq) + '}' +
      P + '.focus .card__view:before{border-image:' + shadowSprite(SHADOW.focus, em, sq) + ';-webkit-animation:lampa-shadow-in .2s;animation:lampa-shadow-in .2s}' +
      '@-webkit-keyframes lampa-shadow-in{from{opacity:.5}}@keyframes lampa-shadow-in{from{opacity:.5}}';
  }

  function shadowSync() {
    var body = document.body, on = !!body && body.classList.contains('lampa-theme--fast') && !fxOff('shadow') && qGet('lampa_theme_q_shadow', 'fast') !== 'full', sq = fxOff('radius'), c, em, st;
    if (on) {
      c = document.querySelector('.card') || body;
      em = parseFloat(window.getComputedStyle(c).fontSize) || 16;
      if (Math.abs(em - shadow.em) > shadow.em * 0.05 || sq !== shadow.sq) {
        try {
          st = document.getElementById('lampa-theme-shadow');
          if (!st) {
            st = document.createElement('style');
            st.id = 'lampa-theme-shadow';
            document.head.appendChild(st);
          }
          st.textContent = shadowCss(em, sq);
          shadow.em = em;
          shadow.sq = sq;
        } catch (e) { on = false; }
      }
    }
    if (body) body.classList.toggle('lampa-theme--shadow', on && shadow.em > 0);
  }
  // @end theme-shadow
  // @module theme-fx
  // User switches of the theme effects (Settings, triggers, default ON). While a switch is OFF body has the class lampa-theme-off--<id>, and the CSS built here cancels the theme rules of the group:
  // the selectors repeat the originals under that class, with !important. '@' in a selector is the group class on body, otherwise 'body@ ' is put in front. Rule = [selector list, declarations].
  // Effects made by code follow the same switch: the shadow sprite (fxOff('shadow'), fxOff('radius') in shadowSync) and the baking (fxOff('bg') in bakeWant).
  // tools/theme-fx.test.mjs checks that every shadow, blur, mask, radius and filter of the theme CSS is listed here or named as an exception there.
  var FX_PREFIX = 'lampa_theme_fx_', FX_CLASS = 'lampa-theme-off--';
  var FX = [
    { id: 'shadow', name: 'Тени', descr: 'Тени карточек, панелей, кнопок и текста', rules: [
      ['.wrap__left:before,.menu__item.focus,.menu__item.hover,.items-line__title:before,.card__view,.card.focus .card__view,.full-start__button.focus,.simple-button.focus,.full-person__photo,.full-person.focus,.full-episode,.selectbox__content,.online-mod-variants__still,.full-start-new__poster,.full-start-new__left .full-start-new__poster', 'box-shadow:none;-webkit-box-shadow:none'],
      ['.head__title,.items-line__title,.card__title,.card__age,.full-start-new__title,.lampa-bb__title,.full-start-new__head,.full-start-new__tagline,.full-start-new__details,.full-start-new__rate-line,.full-descr__info-name,.full-descr__info-body', 'text-shadow:none']
    ] },
    { id: 'blur', name: 'Размытие', descr: 'Размытие фона за панелью меню, описанием и полноэкранным описанием', rules: [
      ['.wrap__left:before,.full-descr__text,.modal.lampa-descr-modal', 'backdrop-filter:none;-webkit-backdrop-filter:none'],
      // the panels were nearly see-through because the blur hid what is behind them; without it they get a denser fill
      ['.wrap__left:before', 'background:rgba(14,16,22,.92)'],
      ['.full-descr__text', 'background:rgba(10,12,18,.82)'],
      ['.full-descr__text.focus', 'background:rgba(10,12,18,.9)'],
      ['.modal.lampa-descr-modal', 'background:rgba(5,6,10,.97)']
    ] },
    { id: 'bg', name: 'Эффекты фона', descr: 'Яркость фона и затемняющие градиенты поверх него (в том числе запекание)', rules: [
      ['.background__one,.background__two,.background__fade,.full-start__background.loaded,.full-start__background', 'filter:none;-webkit-filter:none'],
      ['.background:after,.lampa-bb-shade', 'display:none'],
      ['.full-start-new', 'background:none']
    ] },
    { id: 'radius', name: 'Скругления', descr: 'Скруглённые углы карточек, кнопок, плашек и рамки фокуса', rules: [
      ['.head__time,.menu__item,.items-line__title:before,.items-line__more,.card__view,.card__img,.card.focus .card__view:after,.card__vote,.card__quality,.full-start__button,.simple-button,.full-start-new__poster,.full-start__rate,.full-start__pg,.full-start__status,.full-descr__text,.full-person,.full-episode,.full-episode__img,.full-episode__num,.full-episode.focus:after,.selectbox-item,.online-mod-variants__still,.online-mod-variant,.online-mod-variants__voice,.full-start-new__rate-line .full-start__pg,.full-start-new__rate-line .full-start__status,.full-start-new__left .full-start-new__poster,.full-start-new__left .full-start-new__img,.lampa-bb__chip', 'border-radius:0']
    ] },
    { id: 'mask', name: 'Маски', descr: 'Плавное растворение края афиши и фона страницы карточки', rules: [
      ['.full-start__background.loaded,.full-start__background', 'mask-image:none;-webkit-mask-image:none'],
      ['body@.lampa-theme--billboard .activity--active .activity__body>div>.scroll', 'mask-image:none;-webkit-mask-image:none']
    ] }
  ];

  // Quality selects of the theme settings: a plain storage string, default = the optimized look
  function qGet(key, def) {
    var v = def;
    try { v = String(Lampa.Storage.get(key, def)) || def; } catch (e) {}
    return v;
  }
  // background at «Максимум» (lampa_theme_fast = 'false'): live CSS instead of baking, TMDB picture in original size
  function bgMax() { return qGet(BAKE_KEY, 'true') === 'false'; }

  function fxOff(id) {
    var v = 'true';
    try { v = String(Lampa.Storage.get(FX_PREFIX + id, 'true')); } catch (e) {}
    return v === 'false';
  }

  function fxCss() {
    return FX.map(function (g) {
      return g.rules.map(function (r) {
        var c = '.' + FX_CLASS + g.id;
        return r[0].split(',').map(function (s) { return s.indexOf('@') < 0 ? 'body' + c + ' ' + s : s.replace('@', c); }).join(',') + '{' + r[1].split(';').map(function (d) { return d + '!important'; }).join(';') + '}';
      }).join('\n');
    }).join('\n');
  }

  function fxApply() {
    if (!document.body) return;
    FX.forEach(function (g) { document.body.classList.toggle(FX_CLASS + g.id, fxOff(g.id)); });
  }
  // @end theme-fx
  // @module theme-ground
  // LampaX Grounds (53c4c7f) and Main.Ground (2a2d699): where no backdrop is, a dark gradient instead of flat #07080c (Theme.bg()). glow: the main one, right of the middle; second: from the bottom right (alpha in it); null: none.
  var GROUNDS = [
    { key: 'graphite', ru: 'Графит', en: 'Graphite', uk: 'Графіт', be: 'Графіт', glow: [30, 32, 38, 1], second: [40, 42, 50, 80 / 255] },
    { key: 'black', ru: 'Чёрный', en: 'Black', uk: 'Чорний', be: 'Чорны', glow: null, second: null },
    { key: 'coal', ru: 'Уголь', en: 'Coal', uk: 'Вугілля', be: 'Вугаль', glow: [36, 30, 26, 1], second: [46, 38, 32, 80 / 255] },
    { key: 'midnight', ru: 'Полночь', en: 'Midnight', uk: 'Північ', be: 'Поўнач', glow: [25, 32, 58, 1], second: [36, 28, 58, 96 / 255] },
    { key: 'indigo', ru: 'Индиго', en: 'Indigo', uk: 'Індиго', be: 'Індыга', glow: [33, 43, 85, 1], second: [52, 31, 79, 144 / 255] },
    { key: 'violet', ru: 'Фиолетовый', en: 'Violet', uk: 'Фіолетовий', be: 'Фіялетавы', glow: [40, 28, 64, 1], second: [60, 28, 60, 112 / 255] },
    { key: 'wine', ru: 'Бордо', en: 'Wine', uk: 'Бордо', be: 'Бардо', glow: [51, 24, 32, 1], second: [60, 26, 40, 96 / 255] },
    { key: 'forest', ru: 'Лес', en: 'Forest', uk: 'Ліс', be: 'Лес', glow: [21, 41, 28, 1], second: [18, 42, 36, 80 / 255] },
    { key: 'teal', ru: 'Бирюза', en: 'Teal', uk: 'Бірюза', be: 'Біруза', glow: [17, 42, 50, 1], second: [20, 36, 54, 80 / 255] },
    { key: 'amber', ru: 'Янтарь', en: 'Amber', uk: 'Бурштин', be: 'Бурштын', glow: [48, 36, 15, 1], second: [52, 26, 14, 80 / 255] }
  ];
  // Grounds.of: graphite for none or a key no longer known
  function groundOf(key) {
    for (var i = 0; i < GROUNDS.length; i++) if (GROUNDS[i].key === key) return GROUNDS[i];
    return GROUNDS[0];
  }
  // Main.Ground.onBoundsChange, layers top first as CSS lists them: bg() at the bottom up to 45% (where the backdrops fade to), the second glow (radius .45 of the width at 100%/85%), the main one (.7 at 75%/38%), bg() under all. A glow's far end is bg() clear, the second's its own colour clear.
  function groundCss(key) {
    var g = groundOf(key), bg = '7,8,12', c = function (a, al) { return 'rgba(' + a[0] + ',' + a[1] + ',' + a[2] + ',' + +al.toFixed(3) + ')'; };
    var l = ['linear-gradient(0deg,rgb(' + bg + ') 0,rgba(' + bg + ',0) 45%)'];
    if (g.second) l.push('radial-gradient(circle 45vw at 100% 85%,' + c(g.second, g.second[3]) + ',' + c(g.second, 0) + ')');
    if (g.glow) l.push('radial-gradient(circle 70vw at 75% 38%,' + c(g.glow, 1) + ',rgba(' + bg + ',0))');
    return l.join(',') + ',rgb(' + bg + ')';
  }
  // @end theme-ground
  var CSS = "\n/* body + .background: глубокий фон, бэкдроп виднее, сильная виньетка слева и снизу */\nbody{background:#07080c;font-family:\"SegoeUI\",\"Segoe UI\",Roboto,\"Helvetica Neue\",Arial,sans-serif;-webkit-font-smoothing:antialiased}\n.background{background:#07080c}\n.background__one,.background__two,.background__fade{-webkit-filter:" + BG_FILTER + ";filter:" + BG_FILTER + "}\n.background:after{content:\"\";position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;background:-webkit-linear-gradient(left,rgba(5,6,10,.85) 0,rgba(5,6,10,.5) 18%,rgba(5,6,10,0) 50%),-webkit-linear-gradient(bottom,rgba(5,6,10,.75) 0,rgba(5,6,10,.55) 25%,rgba(5,6,10,.3) 45%,rgba(5,6,10,0) 62%),-webkit-linear-gradient(top,rgba(5,6,10,.5) 0,rgba(5,6,10,0) 14%);background:linear-gradient(90deg,rgba(5,6,10,.85) 0,rgba(5,6,10,.5) 18%,rgba(5,6,10,0) 50%),linear-gradient(0deg,rgba(5,6,10,.75) 0,rgba(5,6,10,.55) 25%,rgba(5,6,10,.3) 45%,rgba(5,6,10,0) 62%),linear-gradient(180deg,rgba(5,6,10,.5) 0,rgba(5,6,10,0) 14%)}\n/* LampaX FilmPage Ui.shade (7fd1b75): тень под текстами страницы фильма (год, слоган, детали, рейтинги, факты), чтобы читались на светлом бэкдропе */\n.full-start-new__head,.full-start-new__tagline,.full-start-new__details,.full-start-new__rate-line,.full-descr__info-name,.full-descr__info-body{text-shadow:0 1px 4px rgba(0,0,0,.8)}\n\n/* .head: прозрачная, верхний градиент */\n.head{background:-webkit-linear-gradient(top,rgba(5,6,10,.85),rgba(5,6,10,.7));background:linear-gradient(180deg,rgba(5,6,10,.85),rgba(5,6,10,.7))}\n.head:after{content:\"\";position:absolute;left:0;right:0;top:100%;height:3.2em;pointer-events:none;background:-webkit-linear-gradient(top,rgba(5,6,10,.7),rgba(5,6,10,0));background:linear-gradient(180deg,rgba(5,6,10,.7),rgba(5,6,10,0))}\n.head__title{font-size:1.5em;font-weight:700;letter-spacing:.01em;text-shadow:0 .1em .5em rgba(0,0,0,.6)}\n.head__time{padding:.45em 1em;border-radius:2em;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.08)}\n.head__time-now{font-size:1.25em;font-weight:700}\n.head__time-date{display:none}\n\n/* .wrap__left: стеклянная панель (ширину и сдвиг задаёт Lampa), фокус = белая пилюля */\n.wrap__left:before{content:\"\";position:absolute;z-index:-1;left:0;top:4em;bottom:0;width:100%;background:rgba(14,16,22,.82);border-right:1px solid rgba(255,255,255,.1);box-shadow:.3em 0 2em rgba(0,0,0,.5);-webkit-backdrop-filter:blur(1.2em);backdrop-filter:blur(1.2em)}\nbody.menu--open .wrap__left:before{width:15em}\n.menu__list{padding-left:.7em;padding-right:.7em}\n.menu__item{padding:.95em 1em;margin-bottom:.25em;border-radius:3em;color:rgba(255,255,255,.72);-webkit-transition:background-color .2s,color .2s;transition:background-color .2s,color .2s}\n.menu__item + li{margin-top:0}\n.menu__text{font-weight:500}\n.menu__item.focus,.menu__item.hover{background-color:#fff;color:#000;box-shadow:0 .5em 1.4em rgba(0,0,0,.5)}\n\n/* .items-line: крупные жирные заголовки с акцентной меткой, больше воздуха */\n.items-line{padding-bottom:1em}\n.items-line__head{margin-bottom:-.3em}\n.scroll--horizontal{padding-top:1.9em;padding-bottom:1em}\n.items-line__title{font-size:1.9em;font-weight:700;letter-spacing:.005em;text-shadow:0 .1em .5em rgba(0,0,0,.6)}\n.items-line__title:before{content:\"\";display:inline-block;width:.24em;height:.85em;margin-right:.5em;border-radius:.2em;background:#ffb020;vertical-align:-.08em;box-shadow:0 0 .8em rgba(255,176,32,.55)}\n.items-line__more{padding:.45em 1.2em;border-radius:2em;font-weight:600;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.08)}\n\n/* .card: радиус, тень, фокус = белое кольцо + scale + глубокая тень */\n.card{-webkit-transition:-webkit-transform .2s;transition:transform .2s}\n.card__view,.card__img{border-radius:1.1em}\n.card__view{box-shadow:0 .6em 1.6em rgba(0,0,0,.55);-webkit-transition:box-shadow .2s;transition:box-shadow .2s}\n.card__vote{right:.6em;bottom:.6em;font-size:1.1em;font-weight:700;padding:.2em .6em;border-radius:2em;background:rgba(5,6,10,.82);color:#fff;border:1px solid rgba(255,255,255,.16);text-shadow:none}\n.card__vote:before{content:\"\\2605\";margin-right:.3em;font-size:.9em;color:#ffb020}\n.card__quality{left:.6em;top:.6em;bottom:auto;font-size:.8em;font-weight:800;padding:.3em .7em;border-radius:2em;background:#ffb020;color:#000;letter-spacing:.03em}\n.card__icons-inner{background:rgba(5,6,10,.75)}\n.card__title{font-size:1.2em;font-weight:500;margin-top:.6em;color:rgba(255,255,255,.85);text-shadow:0 .1em .4em rgba(0,0,0,.8);-webkit-transition:opacity .2s;transition:opacity .2s}\n.card__age{font-size:1.1em;color:rgba(255,255,255,.72);text-shadow:0 .1em .4em rgba(0,0,0,.8)}\n.items-line .card .card__type{display:none}\n.card.focus{-webkit-transform:scale(1.08);transform:scale(1.08)}\n.card.focus .card__view{box-shadow:0 1.4em 3em rgba(0,0,0,.8)}\n.card.focus .card__view:after{top:-.45em;left:-.45em;right:-.45em;bottom:-.45em;border-width:.28em;border-radius:1.55em}\n.card.focus .card__title{color:#fff;font-weight:700}\n.card.focus .card__age{color:rgba(255,255,255,.9)}\n\n/* .full-start__button + .simple-button: пилюли, фокус = белая заливка */\n.full-start__button,.simple-button{border-radius:3em;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.08);-webkit-transition:background-color .2s,color .2s;transition:background-color .2s,color .2s}\n.full-start__button{font-size:1.2em;height:2.6em;padding:.3em 1.4em;margin-right:.6em}\n.simple-button{font-size:1.2em;height:2.6em;padding:.3em 1.4em}\n.full-start__button.focus,.simple-button.focus{background-color:#fff;color:#000;box-shadow:0 .6em 1.6em rgba(0,0,0,.4)}\n\n/* .full-start-new + img.full-start__background: большой бэкдроп, диагональная маска */\n.full-start__background.loaded{opacity:1;-webkit-filter:brightness(1.1) saturate(1.2);filter:brightness(1.1) saturate(1.2);-webkit-mask-image:-webkit-linear-gradient(top right,#000 25%,rgba(0,0,0,0) 80%);-webkit-mask-image:linear-gradient(to bottom left,#000 25%,rgba(0,0,0,0) 80%);mask-image:linear-gradient(to bottom left,#000 25%,rgba(0,0,0,0) 80%)}\n.full-start-new__poster{border-radius:1.2em;box-shadow:0 1.5em 3.5em rgba(0,0,0,.6),0 0 0 1px rgba(255,255,255,.08)}\n.full-start-new__head{font-size:1em;letter-spacing:.08em;text-transform:uppercase;opacity:.55}\n.full-start-new__title{font-size:3.6em;font-weight:800;line-height:1.05;letter-spacing:-.015em;-webkit-line-clamp:2;line-clamp:2;text-shadow:0 .1em .6em rgba(0,0,0,.6)}\n.full-start-new__tagline{font-style:italic;opacity:.65}\n.full-start__rate{padding:.4em 1em;border-radius:1.1em;background:rgba(5,6,10,.55);border:1px solid rgba(255,255,255,.12);font-size:1.1em}\n.full-start__rate>div:first-child{font-weight:800;font-size:1.1em}\n.full-start-new__reactions .reaction{background:rgba(5,6,10,.6);border:1px solid rgba(255,255,255,.1)}\n.rate--tmdb>div:first-child{color:#3ecbf5}\n.rate--kp>div:first-child{color:#ff9a3c}\n.rate--imdb>div:first-child{color:#f5c518}\n.source--name{text-transform:uppercase;letter-spacing:.06em;font-size:.7em}\n.full-start__pg,.full-start__status{border:1px solid rgba(255,255,255,.4);border-radius:.4em;font-size:1em}\n.full-start-new__details{opacity:.78}\n.full-start-new__buttons{margin-top:1.8em}\n\n/* .full-descr: стеклянная панель, фокус = белое кольцо */\n.full-descr__text{padding:1.2em 1.5em;border-radius:1.2em;background:rgba(10,12,18,.62);-webkit-backdrop-filter:blur(.8em);backdrop-filter:blur(.8em);border:1px solid rgba(255,255,255,.06);font-weight:400;color:rgba(255,255,255,.92);opacity:1;-webkit-transition:background-color .2s,box-shadow .2s;transition:background-color .2s,box-shadow .2s}\n.full-descr__text.focus{background:rgba(10,12,18,.78);box-shadow:inset 0 0 0 .28em #fff;-webkit-mask-image:none;mask-image:none}\n.full-descr__details{opacity:.5}\n\n/* .full-person: режиссёры и актёры, круглое фото, фокус = белая заливка как у кнопок */\n.full-person{padding:.6em 1.6em .6em .6em;margin-right:1em;border-radius:1.6em;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.06);-webkit-transition:-webkit-transform .2s,background-color .2s,box-shadow .2s;transition:transform .2s,background-color .2s,box-shadow .2s}\n.full-person__photo{width:6em;height:6em;border-radius:50%;box-shadow:0 .4em 1em rgba(0,0,0,.5)}\n.full-person__photo>img{height:100%;object-fit:cover}\n.full-person__photo>span{color:#333}\n.full-person__body{max-width:11em}\n.full-person__name,.full-person__role{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.full-person__name{font-size:1.25em;font-weight:600}\n.full-person__role{font-size:1em;margin-top:.5em;opacity:.55}\n.full-person.focus{-webkit-transform:scale(1.04);transform:scale(1.04);background-color:#fff;color:#000;box-shadow:0 1em 2.2em rgba(0,0,0,.55)}\n\n/* .items-line__title с иконкой (Lampa рисует его через .full-person--small): выглядит как обычный заголовок */\n.items-line__title{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center}\n.items-line__title .full-person,.items-line__title .full-person.focus{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;width:auto;font-size:1em;margin:0;padding:0;background:none;color:inherit;border:0;border-radius:0;box-shadow:none;-webkit-transform:none;transform:none;opacity:1}\n.items-line__title .full-person__photo{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center;-webkit-box-pack:center;-webkit-justify-content:center;justify-content:center;width:1.15em;height:1.15em;min-width:0;margin:0 .45em 0 0;border-radius:50%;box-shadow:none;-webkit-flex-shrink:0;flex-shrink:0}\n.items-line__title .full-person--svg .full-person__photo{padding:0!important}.items-line__title .full-person--svg .full-person__photo svg{width:.68em!important;height:.68em!important}\n.items-line__title .full-person__body{font-size:1em;padding:0;margin:0;max-width:none}\n.items-line__title .full-person__name{font-size:1em;font-weight:inherit;line-height:inherit;letter-spacing:inherit;margin:0;white-space:nowrap;overflow:visible}\n.items-line__title .full-person__role{display:none}\n\n/* .full-episode + .time-line: стеклянные строки, акцентный прогресс */\n.full-episode{border-radius:1.2em;background:rgba(255,255,255,.06);box-shadow:0 .5em 1.4em rgba(0,0,0,.35);-webkit-transition:-webkit-transform .2s,background-color .2s;transition:transform .2s,background-color .2s}\n.full-episode__img{border-radius:1.2em 0 0 1.2em}\n.full-episode__num{display:inline-block;padding:.2em .6em;border-radius:2em;background:rgba(255,176,32,.2);color:#ffd27a;font-weight:700;opacity:1;font-size:.8em;letter-spacing:.04em;text-transform:uppercase}\n.full-episode__name{font-size:1.25em;font-weight:600}\n.full-episode__date{opacity:.45}\n.time-line{height:.3em;background:rgba(255,255,255,.18)}\n.time-line>div{background:#ffb020}\n.full-episode.focus{-webkit-transform:scale(1.025);transform:scale(1.025);background:rgba(255,255,255,.12)}\n.full-episode.focus:after{border-width:.25em;border-radius:1.5em}\n.torrent-filter{padding-bottom:1.5em}\n\n/* .selectbox: только цвета и фокус, позицию и анимацию выезда задаёт Lampa */\n.selectbox__layer{background:rgba(0,0,0,.55)}\n.selectbox__content{background:rgba(16,18,24,.94);box-shadow:-2em 0 4em rgba(0,0,0,.5);border-left:1px solid rgba(255,255,255,.08)}\n.selectbox__title{font-weight:700}\n.selectbox-item{margin:0 1em .3em;border-radius:1em;-webkit-transition:background-color .2s,color .2s;transition:background-color .2s,color .2s}\n.selectbox-item.focus{background-color:#fff;color:#000}\n.selectbox-item.focus.selected:after{border-color:#000}\n\n/* .online-mod-variants: только отступы и цвета, структура и белый фокус пользователя сохранены */\n.online-mod-variants__still{border-radius:1.3em;box-shadow:0 1.5em 3.5em rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08)}\n.online-mod-variants__still-bar{height:.3em}\n.online-mod-variants__still-bar i{background:#ffb020}\n.online-mod-variants__title{letter-spacing:-.01em}\n.online-mod-variants__stats>div{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.06)}\n.online-mod-variants__colhead{padding-bottom:1em}\n.online-mod-variants__resume{background:rgba(255,176,32,.16);border:1px solid rgba(255,176,32,.3)}\n.online-mod-variant{margin-bottom:.6em;border-radius:1em;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(255,255,255,.05)}\n.online-mod-variants__voice{border-radius:.8em;background:rgba(255,255,255,.05);border-color:rgba(255,255,255,.09)}\n.online-mod-variants__util{background:rgba(255,255,255,.08)}\n\n/* описание на весь экран: модалка с классом lampa-descr-modal (ставит JS ниже) */\n.modal.lampa-descr-modal{padding:0;background:rgba(5,6,10,.72);-webkit-backdrop-filter:blur(1.4em);backdrop-filter:blur(1.4em)}\n.modal.lampa-descr-modal .modal__content{max-width:60em;width:100%;background:transparent;padding:0 2em;border-radius:0}\n.lampa-descr-full{font-size:1.3em;line-height:1.6;font-weight:300;padding:3em 0}\n\n\n/* .full-start-new: hero внизу-слева, фон открыт; постер маленький (вкл/выкл в настройках) */\nbody:not(.true--mobile) .full-start-new{position:relative;min-height:calc(100vh - 6.5em);box-sizing:border-box;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:end;-webkit-align-items:flex-end;align-items:flex-end;padding-bottom:2.5em;\nbackground:-webkit-radial-gradient(0% 100%,ellipse farthest-side,rgba(5,6,10,.92) 0%,rgba(5,6,10,.6) 45%,rgba(5,6,10,0) 100%);\nbackground:radial-gradient(ellipse 75% 85% at 0% 100%,rgba(5,6,10,.92) 0%,rgba(5,6,10,.6) 45%,rgba(5,6,10,0) 100%)}\nbody:not(.true--mobile) .full-start-new__body{-webkit-box-flex:1;-webkit-flex:1 1 auto;flex:1 1 auto;-webkit-box-align:end;-webkit-align-items:flex-end;align-items:flex-end}\nbody:not(.true--mobile) .full-start-new__right{max-width:46em;width:100%}\nbody:not(.true--mobile) .full-start__background.loaded,body:not(.true--mobile) .full-start__background{-webkit-mask-image:-webkit-linear-gradient(top,#000 62%,rgba(0,0,0,0) 100%);mask-image:linear-gradient(to bottom,#000 62%,rgba(0,0,0,0) 100%);filter:none}\nbody:not(.true--mobile) .full-start-new__rate-line{margin:0 0 .9em;-webkit-flex-wrap:wrap;flex-wrap:wrap;-webkit-box-align:center;-webkit-align-items:center;align-items:center}\nbody:not(.true--mobile) .full-start-new__rate-line .full-start__rate{display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-orient:horizontal;-webkit-box-direction:reverse;-webkit-flex-direction:row-reverse;flex-direction:row-reverse;-webkit-box-align:center;-webkit-align-items:center;align-items:center;background:none!important;border:0!important;box-shadow:none!important;padding:0!important;margin:0 1.1em 0 0!important;font-size:1.05em;font-weight:600}\nbody:not(.true--mobile) .full-start-new__rate-line .full-start__rate>div{margin:0!important;padding:0!important;background:none!important}\nbody:not(.true--mobile) .full-start-new__rate-line .full-start__rate .rate--icon{width:1em;height:1em;margin:0 .35em 0 0!important;display:-webkit-box;display:-webkit-flex;display:flex;-webkit-box-align:center;-webkit-align-items:center;align-items:center}\nbody:not(.true--mobile) .full-start-new__rate-line .full-start__rate .rate--icon svg,body:not(.true--mobile) .full-start-new__rate-line .full-start__rate .rate--icon img{width:1em!important;height:1em!important;max-width:1em;max-height:1em}\nbody:not(.true--mobile) .full-start-new__rate-line .full-start__pg,body:not(.true--mobile) .full-start-new__rate-line .full-start__status{font-size:.75em;padding:.15em .6em;margin:0 .8em 0 0;border-radius:.4em;opacity:.8}\nbody:not(.true--mobile) .full-start-new__details{margin-bottom:.8em}\nbody:not(.true--mobile) .full-start-new__reactions{display:none}\nbody:not(.true--mobile) .full-start-new__buttons{margin-top:1.2em}\nbody:not(.true--mobile) .full-start-new__buttons .full-start__button{padding-left:.6em;padding-right:.6em;margin-right:0}\nbody:not(.true--mobile) .full-start-new__buttons .full-start__button:first-child{padding-left:1.2em;padding-right:1.2em}\nbody:not(.true--mobile) .full-start-new__title{font-size:4.2em}\nbody:not(.true--mobile) .full-start__background{left:0!important;width:100%;-webkit-transition:opacity .4s;transition:opacity .4s}\nbody.lampa-theme--card-down .full-start__background.loaded{opacity:.28!important}\n@media (min-width:900px){\nbody:not(.true--mobile) .full-start-new__left{display:block;-webkit-box-flex:0;-webkit-flex:0 0 auto;flex:0 0 auto;width:12em;margin:0 2em 0 0;-webkit-align-self:flex-end;align-self:flex-end}\nbody:not(.true--mobile) .full-start-new__left .full-start-new__poster{width:100%;margin:0;border-radius:1em;overflow:visible;-webkit-box-shadow:0 .6em 2em rgba(0,0,0,.55);box-shadow:0 .6em 2em rgba(0,0,0,.55)}\nbody:not(.true--mobile) .full-start-new__left .full-start-new__img{display:block;width:100%;height:auto;border-radius:1em}\n}\n/* телефон: у Lampa своя раскладка карточки (кадр сверху, текст под ним); hero выше её ломает, а скруглённый постер даёт ступеньку на стыке */\nbody.true--mobile .full-start-new__poster{border-radius:0;box-shadow:none}\n";

  function isOn() {
    var v = true;
    try { if (window.Lampa && Lampa.Storage) v = String(Lampa.Storage.get(KEY, 'true')) !== 'false'; } catch (e) {}
    return v;
  }

  // The picked ground on body and .background (their flat #07080c where the theme CSS says so); flat for the light version and the background effects off (LampaX: light and software drawing keep the flat ground)
  function groundSync() {
    var st = document.getElementById('lampa-theme-ground'), flat = true;
    try { flat = !isOn() || fxOff('bg') || !!Lampa.Storage.field('light_version'); } catch (e) {}
    if (!st) {
      st = document.createElement('style');
      st.id = 'lampa-theme-ground';
      document.head.appendChild(st); // after the theme CSS: wins on equal specificity
    }
    st.textContent = flat ? '' : 'body,.background{background:' + groundCss(qGet('lampa_theme_ground', 'graphite')) + '}';
  }

  function apply() {
    var el = document.getElementById('lampa-theme-css');
    if (!el) {
      el = document.createElement('style');
      el.id = 'lampa-theme-css';
      el.appendChild(document.createTextNode(CSS + BAKE_CSS + TV_CSS + fxCss()));
      document.head.appendChild(el);
    }
    el.disabled = !isOn();

    var np = document.getElementById('lampa-theme-noposter');
    if (!np) {
      np = document.createElement('style');
      np.id = 'lampa-theme-noposter';
      np.appendChild(document.createTextNode('@media (min-width:900px){body:not(.true--mobile) .full-start-new__left{display:none!important}}'));
      document.head.appendChild(np);
    }
    var poster = true;
    try { if (window.Lampa && Lampa.Storage) poster = String(Lampa.Storage.get('lampa_theme_poster', 'true')) !== 'false'; } catch (e) {}
    np.disabled = !(isOn() && !poster);
    if (!isOn() && document.body) document.body.classList.remove('lampa-theme--card-down');
    fxApply();
    tvClass();
    perSync();
    bbSync();
    bakeSync();
    shadowSync();
    groundSync();
  }

  // Пресеты: один выбор вместо десятка переключателей. Любой ключ потом можно донастроить вручную —
  // пресет только выставляет значения, отдельных сущностей в коде нет.
  var PRESETS = {
    full: {
      name: 'Фулл',
      descr: 'Всё включено: афиша, тени, размытие, маски, снег и гирлянда',
      keys: {
        'lampa_theme_billboard': 'true',
        'lampa_theme_fx_shadow': 'true', 'lampa_theme_fx_blur': 'true', 'lampa_theme_fx_bg': 'true',
        'lampa_theme_fx_radius': 'true', 'lampa_theme_fx_mask': 'true',
        'snowfx_enabled': 'true', 'snowfx_settle': 'true', 'garlandfx_enabled': 'true'
      }
    },
    medium: {
      name: 'Медиум',
      descr: 'Без афиши — ряды как на экране истории. Снег есть и стряхивается, тени и размытие остаются',
      keys: {
        'lampa_theme_billboard': 'false',
        'lampa_theme_fx_shadow': 'true', 'lampa_theme_fx_blur': 'true', 'lampa_theme_fx_bg': 'true',
        'lampa_theme_fx_radius': 'true', 'lampa_theme_fx_mask': 'true',
        'snowfx_enabled': 'true', 'snowfx_settle': 'true', 'garlandfx_enabled': 'true'
      }
    },
    ultra: {
      name: 'Ультра',
      descr: 'Всё на максимум: живые тени и фон без оптимизаций, фон в оригинальном разрешении, густой снег на 60 кадрах, гирлянда со свечением',
      keys: {
        'lampa_theme_billboard': 'true',
        'lampa_theme_fx_shadow': 'true', 'lampa_theme_fx_blur': 'true', 'lampa_theme_fx_bg': 'true',
        'lampa_theme_fx_radius': 'true', 'lampa_theme_fx_mask': 'true',
        'snowfx_enabled': 'true', 'snowfx_settle': 'true', 'garlandfx_enabled': 'true',
        'lampa_theme_q_shadow': 'full', 'lampa_theme_fast': 'false', 'snowfx_quality': 'max',
        'garlandfx_quality': '3', 'garlandfx_mode': '2'
      }
    },
    light: {
      name: 'Лайт',
      descr: 'Без афиши и эффектов: ни теней, ни размытия, ни скруглений, ни масок. Снег без оседания, гирлянда выключена',
      keys: {
        'lampa_theme_billboard': 'false',
        'lampa_theme_fx_shadow': 'false', 'lampa_theme_fx_blur': 'false', 'lampa_theme_fx_bg': 'false',
        'lampa_theme_fx_radius': 'false', 'lampa_theme_fx_mask': 'false',
        'snowfx_enabled': 'true', 'snowfx_settle': 'false', 'garlandfx_enabled': 'false'
      }
    }
  };

  // качество, которое ставят все пресеты, кроме Ультра (Ультра перекрывает своими ключами)
  var Q_DEFAULT = { 'lampa_theme_q_shadow': 'fast', 'lampa_theme_fast': 'true', 'snowfx_quality': 'auto', 'garlandfx_quality': '0', 'garlandfx_mode': '0' };

  function applyPreset(id) {
    var preset = PRESETS[id];
    if (!preset) return;
    try {
      for (var q in Q_DEFAULT) if (Q_DEFAULT.hasOwnProperty(q)) Lampa.Storage.set(q, Q_DEFAULT[q]);
      for (var k in preset.keys) if (preset.keys.hasOwnProperty(k)) Lampa.Storage.set(k, preset.keys[k]);
    } catch (e) {}
    // снег и гирлянда читают настройки при запуске, поэтому нужен перезапуск страницы
    try { location.reload(); } catch (e) {}
  }

  // LampaX keeps these under Settings → Interface (Background color, Snow, Garland): here too, under its own title,
  // not a section of their own
  var themeSettingsAdded = false;
  function addSetting() {
    if (!window.Lampa || !Lampa.SettingsApi || themeSettingsAdded) return;
    themeSettingsAdded = true;
    Lampa.SettingsApi.addParam({ component: 'interface', param: { name: 'lampa_theme_title', type: 'title' }, field: { name: T('Тема оформления') } });
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: KEY, type: 'trigger', default: true },
      field: { name: T('Включить тему'), description: T('Редизайн интерфейса, быстрая смена фона, полноэкранное описание') },
      onChange: apply
    });
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: 'lampa_theme_preset', type: 'select', default: 'full', values: { ultra: T('Ультра'), full: T('Фулл'), medium: T('Медиум'), light: T('Лайт') } },
      field: { name: T('Пресет оформления'), description: T('Ультра — всё на максимум. Фулл — всё включено. Медиум — без афиши, снег есть. Лайт — без эффектов, снег без оседания') },
      onChange: applyPreset
    });
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: 'lampa_theme_poster', type: 'trigger', default: true },
      field: { name: T('Постер на карточке'), description: T('Маленький постер рядом с названием') },
      onChange: apply
    });
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: 'lampa_theme_billboard', type: 'trigger', default: true },
      field: { name: T('Афиша на главной'), description: T('Описание и рейтинги выбранной карточки над рядами') },
      onChange: apply
    });
    // LampaX Settings → Cards in a row (7fd1b75): Auto, or 5..10 posters across the screen
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: PER, type: 'select', default: '0', values: { 0: T('Авто'), 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10' } },
      field: { name: T('Карточек в ряду'), description: T('Сколько постеров умещается в ряд. Авто: по размеру афиши. Меньше 9 — карточки крупнее афиши, и она скрывается. Телефон: свой вид сеткой') },
      onChange: perApply
    });
    // LampaX Settings → Background color (53c4c7f): ten dark grounds where no film picture is, graphite by default. Lampa's own «Фон» (background) already switches the picture off, as LampaX's Background does
    var lang = Lampa.Storage.get('language', 'ru'), gv = {};
    GROUNDS.forEach(function (g) { gv[g.key] = g[lang] || g.en; });
    Lampa.SettingsApi.addParam({
      component: 'interface',
      param: { name: 'lampa_theme_ground', type: 'select', default: 'graphite', values: gv },
      field: { name: T('Цвет фона'), description: T('Тёмный градиент там, где нет картинки фильма.') },
      onChange: apply
    });
    // Качество: «Оптимизированное» — то, что было (быстро на ТВ), «Максимум» — без оптимизаций
    function reload() { try { location.reload(); } catch (e) {} }
    Lampa.SettingsApi.addParam({ component: 'interface', param: { name: 'lampa_theme_q_title', type: 'title' }, field: { name: T('Качество') } });
    [
      // BAKE_KEY был переключателем «Оптимизация отрисовки»: 'true'/'false' совпадают со старыми значениями
      [BAKE_KEY, 'true', { 'true': T('Оптимизированное'), 'false': T('Максимум') }, T('Качество фона'), T('Максимум: яркость и затемнение считаются вживую, картинка в оригинальном разрешении'), apply],
      ['lampa_theme_q_shadow', 'fast', { fast: T('Оптимизированное'), full: T('Максимум') }, T('Качество теней'), T('Максимум: настоящие тени с плавным ростом при фокусе'), apply],
      ['snowfx_quality', 'auto', { auto: T('Авто'), max: T('Максимум') }, T('Качество снега'), T('Максимум: 60 кадров, полное разрешение и густой снег даже на ТВ'), reload],
      ['garlandfx_quality', '0', { 0: T('Авто'), 1: T('Низкое'), 2: T('Среднее'), 3: T('Высокое') }, T('Качество гирлянды'), T('Сила свечения лампочек'), null]
    ].forEach(function (q) {
      Lampa.SettingsApi.addParam({ component: 'interface', param: { name: q[0], type: 'select', default: q[1], values: q[2] }, field: { name: q[3], description: q[4] }, onChange: q[5] || undefined });
    });
    // Снег и гирлянда живут в своих плагинах, здесь только их ключи: если плагина нет, запись в storage
    // ничего не ломает, ошибки не будет
    Lampa.SettingsApi.addParam({ component: 'interface', param: { name: 'lampa_theme_extra_title', type: 'title' }, field: { name: T('Снег и гирлянда') } });
    [
      ['snowfx_enabled', T('Снег'), T('Идёт на главной и в карточке, стряхивается на телефоне')],
      ['snowfx_settle', T('Снег оседает'), T('Снежинки копятся на шапке карточек: на слабом ТВ лучше выключить')],
      ['garlandfx_enabled', T('Гирлянда'), T('Полоса лампочек в шапке')]
    ].forEach(function (item) {
      try {
        Lampa.SettingsApi.addParam({
          component: 'interface',
          param: { name: item[0], type: 'trigger', default: true },
          field: { name: item[1], description: item[2] },
          onChange: function () { try { location.reload(); } catch (e) {} }
        });
      } catch (e) {}
    });
    Lampa.SettingsApi.addParam({ component: 'interface', param: { name: 'lampa_theme_fx_title', type: 'title' }, field: { name: T('Эффекты оформления') } });
    FX.forEach(function (g) {
      Lampa.SettingsApi.addParam({ component: 'interface', param: { name: FX_PREFIX + g.id, type: 'trigger', default: true }, field: { name: T(g.name), description: T(g.descr) }, onChange: apply });
    });
  }

  // Background canvases load with crossOrigin; a TMDB URL cached earlier by a plain <img> (card page) then fails CORS.
  // A fixed query param gives the canvas its own cache entry.
  function bgUrl(url, orig) {
    if (typeof url !== 'string' || !/image\.tmdb\.org|imagetmdb/.test(url)) return url;
    if (orig) url = url.replace(/\/t\/p\/w\d+\//, '/t/p/original/');
    return url.indexOf('lampa_bg') < 0 ? url + (url.indexOf('?') < 0 ? '?' : '&') + 'lampa_bg=1' : url;
  }

  // shortcut: Background.change() debounces with a hardcoded setTimeout(…, 1000); we debounce ourselves, preload, then let it run with 0. Revisit if Lampa changes change().
  // Lampa draws every image that finishes loading, even stale ones; preloading and passing only the latest URL stops the flashes after fast scrolling.
  // Fast scroll: a focus less than FAST_MS after the previous one. Then the backdrop and the billboard wait STOP_WAIT ms for the user
  // to stop on a card, so the cards passed on the way load and draw nothing. A calm step keeps the short delays.
  var FAST_MS = 350, STOP_WAIT = 400, lastFocusAt = 0, fastNow = false;
  function focusWait(calm) { return fastNow ? STOP_WAIT : calm; }
  // registered before the other focus listeners, so they already see the answer for this focus
  function watchFocusPace() {
    document.addEventListener('hover:focus', function () {
      var at = Date.now();
      fastNow = at - lastFocusAt < FAST_MS;
      lastFocusAt = at;
    }, true);
  }
  function patchBackground() {
    var B = window.Lampa && Lampa.Background;
    if (!B || !B.change || B.__themePatched) return;
    B.__themePatched = true;
    var origChange = B.change, origImm = B.immediately, timer, latest = '';
    function fast(url) {
      var st = window.setTimeout;
      window.setTimeout = function (fn, ms) { return st.call(window, fn, ms === 1000 ? 0 : ms); };
      try { return origChange.call(B, url); } finally { window.setTimeout = st; }
    }
    B.change = function (url) {
      url = bgUrl(url, isOn() && bgMax());
      if (!isOn() || !url || !Lampa.Storage.field('background') || Lampa.Storage.field('light_version')) {
        latest = '';
        clearTimeout(timer);
        return origChange.call(B, url);
      }
      latest = url;
      clearTimeout(timer);
      timer = setTimeout(function () {
        var img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = img.onerror = function () { if (latest === url) fast(url); };
        img.src = url;
      }, focusWait(150));
    };
    if (origImm) B.immediately = function (url) { latest = ''; clearTimeout(timer); return origImm.call(B, bgUrl(url, isOn() && bgMax())); };
  }

  function openDescr() {
    if (!isOn() || !window.Lampa || !Lampa.Modal) return;
    var prev = Lampa.Controller.enabled().name;
    Lampa.Modal.open({
      title: '',
      size: 'full',
      html: $('<div class="lampa-descr-full"></div>').html($(this).html()),
      onBack: function () {
        Lampa.Modal.close();
        Lampa.Controller.toggle(prev);
      }
    });
    $('.modal').last().addClass('lampa-descr-modal');
  }

  // Copies into card only the fields it lacks; r is a TMDB details response.
  function fillCard(card, r) {
    ['backdrop_path', 'overview', 'vote_average', 'release_date', 'first_air_date', 'number_of_seasons', 'number_of_episodes', 'runtime'].forEach(function (k) {
      if (!card[k] && r[k]) card[k] = r[k];
    });
    if (!card.runtime && r.episode_run_time && r.episode_run_time[0]) card.runtime = r.episode_run_time[0];
    if (!(card.genres && card.genres.length) && r.genres && r.genres.length) card.genres = r.genres;
    return card;
  }

  // TMDB details of history cards, keyed media+id. They live here, not in Lampa's card objects: those get saved back to storage.
  var details = {};

  // a copy of the card with the cached details filled in
  function bbMerge(card) {
    var d = {}, k;
    for (k in card) if (Object.prototype.hasOwnProperty.call(card, k)) d[k] = card[k];
    return fillCard(d, details[(card.name ? 'tv' : 'movie') + card.id] || {});
  }

  // Lampa stores history cards trimmed (no backdrop, overview, genres, sometimes no rating): fetch the details from TMDB on focus.
  // Only backdrop_path is written into the card (Lampa reads it for the background); the rest is merged at billboard render time.
  function fixBackdrops() {
    var pending = {};
    document.addEventListener('hover:focus', function (e) {
      var el = e.target, card = el && el.classList && el.classList.contains('card') && el.card_data;
      if (!card || !isOn() || (card.backdrop_path && (card.overview || !bbEnabled())) || !/^\d+$/.test(String(card.id))) return;
      if (card.source !== 'tmdb' && card.source !== 'cub') return;
      if (!window.Lampa || !Lampa.Reguest || !Lampa.TMDB || !Lampa.Utils) return;
      var media = card.name ? 'tv' : 'movie', key = media + card.id;
      if (key in details) {
        if (!card.backdrop_path && details[key].backdrop_path) card.backdrop_path = details[key].backdrop_path;
        return;
      }
      if (pending[key]) return;
      pending[key] = true;
      new Lampa.Reguest().silent(Lampa.TMDB.api(media + '/' + card.id + '?language=' + Lampa.Storage.get('language', 'ru') + '&api_key=' + Lampa.TMDB.key()), function (r) {
        delete pending[key];
        details[key] = fillCard({}, r || {});
        var noBg = !card.backdrop_path;
        if (noBg && details[key].backdrop_path) card.backdrop_path = details[key].backdrop_path;
        if (!el.classList.contains('focus')) return;
        if (noBg && card.backdrop_path && Lampa.Background) Lampa.Background.change(Lampa.Utils.cardImgBackgroundBlur(card));
        bbRefresh(card);
      }, function () {
        delete pending[key];
        details[key] = {};
      });
    }, true);
  }

  // Billboard: title, meta, ratings and overview of the focused card above the rows of home/catalog screens.
  var BB_IDS = [28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 10770, 53, 10752, 37, 10759, 10762, 10763, 10764, 10765, 10766, 10767, 10768];
  // shortcut: genre names only ru/en; other languages get English, add maps if asked
  var BB_NAMES = {
    ru: 'Боевик|Приключения|Мультфильм|Комедия|Криминал|Документальный|Драма|Семейный|Фэнтези|История|Ужасы|Музыка|Детектив|Мелодрама|Фантастика|ТВ фильм|Триллер|Военный|Вестерн|Боевик и приключения|Детский|Новости|Реалити|НФ и фэнтези|Мыльная опера|Ток-шоу|Война и политика',
    en: 'Action|Adventure|Animation|Comedy|Crime|Documentary|Drama|Family|Fantasy|History|Horror|Music|Mystery|Romance|Sci-Fi|TV Movie|Thriller|War|Western|Action & Adventure|Kids|News|Reality|Sci-Fi & Fantasy|Soap|Talk|War & Politics'
  };
  var bb = { lines: [], root: null, shade: null, style: null, timer: 0, last: null, on: false, genres: {}, kp: {}, sh: {}, cacheAt: 0, rt1: 0, rt2: 0 };

  function bbQ(s, c) { return (c || document).querySelector(s); }

  // closest() is needed to find the focused card; without it the rows must not shrink
  // phone: a touch screen never focuses a card, so the billboard would stay an empty half-screen above the rows
  function bbEnabled() {
    var v = true;
    try { v = String(Lampa.Storage.get('lampa_theme_billboard', 'true')) !== 'false' && !Lampa.Platform.screen('mobile'); } catch (e) {}
    return isOn() && v && !!document.documentElement.closest;
  }

  // the card em asked for in Settings → «Карточек в ряду» (0: Auto; a phone has its own grid)
  var PER = 'lx_cards_per_row';
  function perCk(fs) {
    try {
      if (Lampa.Platform.screen('mobile')) return 0;
      return perEm(window.innerWidth, fs || parseFloat(window.getComputedStyle(document.body).fontSize) || 17, parseInt(qGet(PER, '0'), 10));
    } catch (e) { return 0; }
  }
  // the rows' card size outside the billboard (its own rule is more specific and takes the same size)
  function perSync() {
    var ck = perCk(), st = document.getElementById('lampa-theme-perrow');
    if (!st) {
      st = document.createElement('style');
      st.id = 'lampa-theme-perrow';
      document.head.appendChild(st);
    }
    st.textContent = ck ? 'body:not(.true--mobile) .items-line .card,body:not(.true--mobile) .items-line .card-episode{font-size:' + ck + 'em}' : ''; // episode cards (Недавние выходы эпизодов) are card-episode, not card
  }
  function perApply() {
    perSync();
    bbSync();
    bbRebuild();
    shadowSync();
    try { Lampa.Activity.active().activity.resize(); } catch (e) {}
  }

  // @module theme-bbsize
  // Sizes follow the window: Lampa sets body font-size (fs) from the window width, so offsets are in fs and only the rows' top and bottom use the height H.
  // Reference is a 1440x900 window (fs 17.1): a row is 5.5 fs of title + 26.4 card-em of card + 1.35 fs of padding, the cards are .68 em of fs.
  // The old fixed .6 em for H <= 700 (a 1080p TV reports 540 css px at DPR 2) made TV cards 12% smaller than on a Mac.
  // Приставки на Android пишут в UA «Mobile», но экранного ввода у них нет: телефоны всегда дают maxTouchPoints > 0
  function isTv() {
    var ua = navigator.userAgent || '';
    if (/AndroidTV|Android TV|BRAVIA|AFT[0-9A-Z]|SMART-TV|NetCast|HbbTV|TV\b/i.test(ua)) return true;
    return navigator.maxTouchPoints === 0 && /Android/i.test(ua);
  }

  function tvClass() {
    try { document.body.classList.toggle('lampa-theme--tv', isTv()); } catch (e) {}
  }

  function bbSize(H, fs, want) {
    // ck shrinks below .68 only when the row would not fit above .96 H counted from the old .46 H line (short or wide windows).
    var sizeRows = Math.round(H * 0.46 - 2 * fs);
    var ck = Math.max(0.45, Math.min(0.68, ((H * 0.96 - sizeRows) / fs - 6.85) / 26.4));
    ck = Math.round(ck * 100) / 100;
    if (want > 0) ck = want; // Settings → «Карточек в ряду»: the cards' size is the user's, the rows area follows it
    // Ряд стоит вплотную к низу окна на любом экране: на высоких (16:10 и выше) под ним больше не остаётся пустой полосы,
    // всё лишнее место уходит фону-афише. На ТВ 960x540 это прежний предел 51%.
    var rows = Math.max(sizeRows, Math.round(H - fs * (6.85 + 26.4 * ck))), bottom = Math.round(rows + 2 * fs);
    return { bottom: bottom, rows: rows, ck: ck, tail: Math.round(2.4 * fs), lift: Math.round(0.7 * fs), fade: [Math.round(2.1 * fs), Math.round(3.3 * fs), Math.round(1 * fs)] };
  }
  // cards to have in a row: the window width over the card width (13.8 card-em, measured), rounded up (the one peeking in at the edge is already counted)
  // Settings → «Карточек в ряду» (LampaX 7fd1b75: Auto or 5..10): the card em (a factor of the body font size) that puts n cards across
  // the window, after the row's own indent of 1.5 fs; 0: Auto. Big cards keep the billboard (Billboard.java:116-126): only its chip and meta go.
  function perEm(W, fs, n) { return n >= 5 && n <= 10 && W > 0 && fs > 0 ? Math.round((W - 1.5 * fs) / (13.8 * n) / fs * 100) / 100 : 0; }
  function bbCount(W, em) { return em > 0 && W > 0 ? Math.min(20, Math.ceil(W / (13.8 * em))) : 0; }
  // @end theme-bbsize

  // horizontal translate of an element's computed transform: matrix(a,b,c,d,tx,ty) or matrix3d(..., tx at 13th)
  function bbShiftX(el) {
    var s = el ? window.getComputedStyle(el) : null, m = s ? s.transform || s.webkitTransform || '' : '';
    var p = m.indexOf('(') < 0 ? [] : m.slice(m.indexOf('(') + 1).split(',');
    return parseFloat(p[p.length === 16 ? 12 : 4]) || 0;
  }

  function bbBuild(line) {
    var H = window.innerHeight, head = (bbQ('.head') || {}).offsetHeight || 66;
    var fs = parseFloat(window.getComputedStyle(document.body).fontSize) || 17, z = bbSize(H, fs, perCk(fs)), rows = z.rows;
    var act = bbQ('.activity--active');
    var actTop = act ? act.getBoundingClientRect().top : head;
    var t = bbQ('.activity--active .items-line__title');
    // the hero text starts at the left edge of the row title (the orange mark), the row's own indent from Lampa
    // the row's own indent is 1.5 em (Lampa's $offset): the fallback when there is no title. The open side menu moves .wrap__content by a transform that .lampa-bb gets from the CSS below, so it is not counted twice
    // the shift is read from the live transform, not from the menu class: on the way back from history the menu is still sliding shut, so the class and the measured position disagree
    var left = t && t.offsetWidth ? Math.round(t.getBoundingClientRect().left - bbShiftX(bbQ('.wrap__content'))) : Math.round(1.5 * fs);
    if (left < 0 || left > 300) left = Math.round(1.5 * fs);
    // the rows area ends right after one (shrunk) row, so the next row's title never peeks in at any window height;
    // it runs to the window's bottom edge: a gap there cut the year and a title's second line off the cards
    // rows differ by a few px (caption lines): take the shortest, so a taller row loses only its last blank pixels to the fade
    // the focused row decides: rows of other card kinds differ by a hundred px (387 against 484 on a TV), and the shortest
    // one put the taller rows' titles into the fade; bbOnFocus builds again when the focus reaches a row of another height
    var lines = bb.on ? document.querySelectorAll('.activity--active .items-line') : [], m = 0, h = H - rows;
    var fl = line || (bb.on ? bbQ('.activity--active .items-line .card.focus') : null);
    fl = fl && fl.closest('.items-line');
    if (fl && fl.offsetHeight) m = fl.offsetHeight;
    else for (var i = 0; i < lines.length && i < 8; i++) if (lines[i].offsetHeight && (!m || lines[i].offsetHeight < m)) m = lines[i].offsetHeight;
    bb.lineH = m;
    if (m) h = Math.min(h, m + z.tail);
    h = Math.max(80, h);
    var B = 'body.lampa-theme--billboard ';
    bb.style.textContent =
      '.lampa-bb,.lampa-bb-shade{display:none}' +
      // the backdrop as is under the shade only: no page vignette, no brightness boost (it made up for Lampa's darkening)
      B + '.background:after{display:none}' + B + '.background__one,' + B + '.background__two,' + B + '.background__fade{-webkit-filter:none;filter:none}' +
      B + '.lampa-bb-shade{display:block}' +
      '.lampa-bb-shade{position:fixed;left:0;top:0;right:0;bottom:0;z-index:0;pointer-events:none;' +
      'background:-webkit-linear-gradient(left,rgba(8,10,16,.92) 0%,rgba(8,10,16,.7) 38%,rgba(8,10,16,0) 78%),' +
      '-webkit-linear-gradient(top,rgba(8,10,16,.55) 0%,rgba(8,10,16,0) 25%,rgba(8,10,16,0) 38%,rgba(8,10,16,.88) 62%,rgba(8,10,16,.95) 100%);' +
      'background:linear-gradient(to right,rgba(8,10,16,.92) 0%,rgba(8,10,16,.7) 38%,rgba(8,10,16,0) 78%),' +
      'linear-gradient(to bottom,rgba(8,10,16,.55) 0%,rgba(8,10,16,0) 25%,rgba(8,10,16,0) 38%,rgba(8,10,16,.88) 62%,rgba(8,10,16,.95) 100%)}' +
      '.lampa-bb{position:fixed;z-index:3;pointer-events:none;left:' + left + 'px;top:' + head + 'px;height:' + (rows + z.lift - head) + 'px;width:36em;max-width:45%;' +
      '-webkit-flex-direction:column;flex-direction:column;-webkit-justify-content:flex-end;justify-content:flex-end}' +
      B + '.lampa-bb{display:-webkit-flex;display:flex}' +
      // the open side menu pushes .wrap__content right by 15em (10em with menu--always); the hero follows it
      '.lampa-bb{-webkit-transition:-webkit-transform .2s;transition:transform .2s}' +
      'body.menu--open:not(.light--version) .lampa-bb{-webkit-transform:translate3d(15em,0,0);transform:translate3d(15em,0,0)}' +
      'body.menu--always.menu--open:not(.light--version) .lampa-bb{-webkit-transform:translate3d(10em,0,0);transform:translate3d(10em,0,0)}' +
      // portrait phone: 45% would squeeze the hero to ~180px, so let it run to the right edge
      '@media (orientation:portrait){.lampa-bb{width:auto;max-width:none;right:1em}}' +
      '.lampa-bb__in{padding-bottom:.4em;-webkit-transition:opacity .22s ease,-webkit-transform .22s ease;transition:opacity .22s ease,transform .22s ease}' +
      '.lampa-bb--out .lampa-bb__in{opacity:0;-webkit-transform:translateY(10px);transform:translateY(10px)}' +
      // Billboard.java:116-126: with big cards the billboard stays, only the chip and meta go (bare: rows top - head - 42 < 120), and the overview when even the title is tight
      (rows - head - 42 < 120 ? '.lampa-bb__chip,.lampa-bb__meta{display:none}' + (rows + z.lift - head < 130 ? '.lampa-bb__text{display:none}' : '') : '') +
      '.lampa-bb__chip{display:inline-block;font-size:.72em;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#fff;background:rgba(255,255,255,.16);border-radius:.4em;padding:.35em .8em;margin-bottom:.9em}' +
      '.lampa-bb__title{font-size:2.2em;font-weight:800;line-height:1.08;color:#fff;text-shadow:0 2px 16px rgba(0,0,0,.55);margin-bottom:.28em;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}' +
      '.lampa-bb__meta{font-size:.95em;color:rgba(255,255,255,.62);margin-bottom:.35em;font-weight:500}' +
      '.lampa-bb__rate{font-size:.9em;font-weight:600;color:rgba(255,255,255,.9);margin-bottom:.8em;min-height:1.3em}' +
      '.lampa-bb__r{margin-right:1.3em}.lampa-bb__r i{font-style:normal;font-weight:800;margin-right:.15em}' +
      '.lampa-bb__text{font-size:1.05em;line-height:1.5;color:rgba(255,255,255,.85);overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}' +
      B + '.activity--active .activity__body>div>.scroll{margin-top:' + Math.max(0, Math.round(rows - actTop)) + 'px !important;height:' + h + 'px !important;' +
      '-webkit-mask-image:-webkit-linear-gradient(top,rgba(0,0,0,0) 0,rgba(0,0,0,0) ' + z.fade[0] + 'px,#000 ' + z.fade[1] + 'px,#000 ' + (h - z.fade[2]) + 'px,rgba(0,0,0,0) ' + h + 'px) !important}' +
      'body.search--open .lampa-bb,body.search--open .lampa-bb-shade,body.settings--open .lampa-bb,body.settings--open .lampa-bb-shade,body.selectbox--open .lampa-bb,body.selectbox--open .lampa-bb-shade{display:none !important}' +
      B + '.activity--active .items-line .card,' + B + '.activity--active .items-line .card-episode{font-size:' + z.ck + 'em' + '}' +
      B + '.activity--active .items-line .card .card__title{-webkit-line-clamp:2 !important;overflow:hidden !important}';
  }

  // The rows area is shrunk only on screens made of .items-line rows; the class is set by every focus event and by apply()
  function bbSync() {
    if (!bb.root) return false;
    var a = bbQ('.activity--active');
    var comp = '';
    try { comp = (Lampa.Activity.active() || {}).component; } catch (e) {}
    // only the home and the section pages are made of rows; category_full, actor, bookmarks etc. are grids or lists
    var on = bbEnabled() && (comp === 'main' || comp === 'category') && !!(a && bbQ('.items-line', a));
    if (on !== bb.on) {
      bb.on = on;
      bb.last = null;
      if (on) bbCaches(true);
      document.body.classList.toggle('lampa-theme--billboard', on);
      // на афише фон рисуется без затемнения Lampa, вне её с ним: перерисовываем
      try { Lampa.Background.update(); } catch (e) {}
      if (on) bbBuild();
      shadowSync(); // card em changes with the class
      if (on) bbFillAll();
      // the rows change height with the class, but Lampa has already scrolled for the old height (stale offset, e.g. back from a card page): make it realign the focused row
      try { Lampa.Activity.active().activity.resize(); } catch (e) {}
      var c = on && bbQ('.activity--active .items-line .card.focus');
      if (c) bbOnFocus({ target: c });
    }
    return on;
  }

  // shortcut: ratings appear only for titles whose card page was opened before (plugins fill the caches there); prefetch would need the plugins' APIs
  function bbCache(k) {
    try {
      var o = Lampa.Storage.get(k, '{}');
      if (typeof o === 'string') o = JSON.parse(o);
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }

  // the caches can be large; re-read them at most every 30 s
  function bbCaches(force) {
    var now = Date.now();
    if (!force && now - bb.cacheAt < 30000) return;
    bb.kp = bbCache('kp_rating');
    bb.sh = bbCache('shikimori_rating');
    bb.cacheAt = now;
  }

  function bbRatings(d, tv) {
    bbCaches();
    var kp = bb.kp[d.id] || {}, sh = bb.sh['tmdb_' + (tv ? 'tv' : 'movie') + '_' + d.id] || {};
    var list = [
      ['★', '#ffc83d', d.vote_average],
      [T('КП'), '#ff7a1a', kp.kp || d.kp_rating],
      ['IMDb', '#f5c518', kp.imdb || d.imdb_rating],
      ['Shiki', '#7fa8ff', sh.s]
    ], out = [];
    list.forEach(function (r) {
      var v = parseFloat(r[2]);
      if (v > 0) out.push('<span class="lampa-bb__r"><i style="color:' + r[1] + '">' + r[0] + '</i> ' + v.toFixed(1) + '</span>');
    });
    return out.join('');
  }

  // TMDB/Lampa texts can arrive HTML-escaped; they go in via textContent, so decode the common entities (&amp; last, no double decoding)
  function bbText(s) {
    return String(s == null ? '' : s).replace(/&nbsp;/g, '\u00a0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&');
  }

  function bbArr(v) { return Object.prototype.toString.call(v) === '[object Array]' ? v : []; }

  function bbMeta(d) {
    var meta = [], date = String(d.release_date || d.first_air_date || '');
    if (date) meta.push(date.slice(0, 4));
    var g = (bbArr(d.genres).length ? bbArr(d.genres).map(function (x) { return x && x.name; }) : bbArr(d.genre_ids).map(function (i) { return bb.genres[i]; })).filter(Boolean).slice(0, 3);
    if (g.length) meta.push(g.join(', '));
    return meta.join(' \u00a0·\u00a0 ');
  }

  function bbRender(card) {
    var d = bbMerge(card);
    var tv = !!(d.name || d.first_air_date || d.number_of_seasons || d.media_type === 'tv');
    bbQ('.lampa-bb__chip', bb.root).textContent = Lampa.Lang.translate(tv ? 'menu_tv' : 'menu_movies');
    bbQ('.lampa-bb__title', bb.root).textContent = bbText(d.title || d.name);
    bbQ('.lampa-bb__meta', bb.root).textContent = bbText(bbMeta(d));
    // innerHTML is safe here: bbRatings builds the markup only from constants and toFixed() numbers
    bbQ('.lampa-bb__rate', bb.root).innerHTML = bbRatings(d, tv);
    bbQ('.lampa-bb__text', bb.root).textContent = bbText(d.overview || ''); // Billboard.java:310-311: no overview, no text (nothing is made up)
  }

  // fixBackdrops cached the details after the billboard drew the card
  function bbRefresh(d) {
    if (bb.root && bb.on && bb.last === d) bbRender(d);
  }

  // Lampa marks its overlays with these body classes; the CSS hides the billboard under them
  function bbOverlay() {
    var c = document.body.classList;
    return c.contains('search--open') || c.contains('settings--open') || c.contains('selectbox--open');
  }

  function bbOnFocus(e) {
    var el = e.target;
    if (!el || !el.closest || !bbSync() || el.closest('.search') || bbOverlay()) return;
    var card = el.closest('.items-line .card'), d = card && card.card_data;
    if (!d || d === bb.last) return;
    bb.last = d;
    var ln = card.closest('.items-line');
    if (ln && ln.offsetHeight && ln.offsetHeight !== bb.lineH) bbBuild(ln); // the card has no .focus class yet here
    clearTimeout(bb.timer);
    bb.timer = setTimeout(function () {
      bb.root.classList.add('lampa-bb--out');
      setTimeout(function () { bbRender(d); bb.root.classList.remove('lampa-bb--out'); }, 160);
    }, focusWait(120));
  }

  // Lampa creates only params.items.view (7) cards in a row and adds more on scroll; the smaller billboard cards need more to fill the width.
  // The core's own 'scroll' handler (TV platform only: elsewhere it loads the whole row) adds cards up to view + 1, so view is raised for that one call.
  function bbFill(line) {
    var v = line.view, a = line.active;
    try {
      // cheap exits first (no layout reads): off, not the TV branch, or all the cards are already there
      if (!(bb.on || perCk()) || !line.tv || line.data.results.length <= line.items.length || !line.render(true).closest('.activity--active')) return;
      // the size comes from the formula, not from offsetWidth: the cards may still be in their font-size transition
      var fs = parseFloat(window.getComputedStyle(document.body).fontSize) || 17;
      var n = bbCount(window.innerWidth, (bb.on ? bbSize(window.innerHeight, fs, perCk(fs)).ck : perCk(fs)) * fs);
      if (n > line.items.length) {
        line.view = n - 1; // the core loads up to view + 1 ...
        line.active = 0; // ... when active is 0: for a focused card further along it would load a whole extra page
        line.emit('scroll');
      }
    } catch (e) {} finally {
      line.view = v;
      line.active = a;
    }
  }

  function bbFillAll() {
    for (var i = 0; i < bb.lines.length; i++) bbFill(bb.lines[i]);
  }

  function bbOnLine(e) {
    var l = e.line, i = bb.lines.indexOf(l);
    if (e.type === 'create' && i < 0) bb.lines.push(l);
    else if (e.type === 'destroy' && i >= 0) bb.lines.splice(i, 1);
    else if (e.type === 'visible') bbFill(l); // fires once per row (the core marks it called_visible)
  }

  function bbRebuild() {
    if (!bb.on) return;
    bbBuild();
    shadowSync();
    bbFillAll();
    try { Lampa.Activity.active().activity.resize(); } catch (e) {}
  }

  function bbResize() {
    clearTimeout(bb.rt1);
    clearTimeout(bb.rt2);
    bb.rt1 = setTimeout(bbRebuild, 100);
    bb.rt2 = setTimeout(bbRebuild, 600);
  }

  function bbInit() {
    if (!isOn() || !document.body) return;
    if (bb.root) return;
    var n = BB_NAMES[Lampa.Storage.get('language', 'ru') === 'ru' ? 'ru' : 'en'].split('|');
    for (var i = 0; i < BB_IDS.length; i++) bb.genres[BB_IDS[i]] = n[i];
    bb.style = document.createElement('style');
    bb.style.id = 'lampa-theme-billboard-css';
    bb.shade = document.createElement('div');
    bb.shade.className = 'lampa-bb-shade';
    bb.root = document.createElement('div');
    bb.root.className = 'lampa-bb lampa-bb--out';
    bb.root.innerHTML = '<div class="lampa-bb__in"><div class="lampa-bb__chip"></div><div class="lampa-bb__title"></div><div class="lampa-bb__meta"></div><div class="lampa-bb__rate"></div><div class="lampa-bb__text"></div></div>';
    document.head.appendChild(bb.style);
    document.body.appendChild(bb.shade);
    document.body.appendChild(bb.root);
    document.addEventListener('hover:focus', bbOnFocus, true);
    // resize_end comes after Lampa has rescaled the font; the window event is a fallback. One timer pair serves both, and a second
    // rebuild follows because the rows keep settling after the rescale.
    if (Lampa.Listener) Lampa.Listener.follow('resize_end', bbResize);
    if (Lampa.Listener) Lampa.Listener.follow('resize_end', perSync);
    window.addEventListener('resize', bbResize);
    if (Lampa.Listener) Lampa.Listener.follow('line', bbOnLine);
    if (Lampa.Listener) Lampa.Listener.follow('resize_end', shadowSync);
  }

  // Папка в настройках не должна зависеть от события готовности Lampa: при поздней вставке скрипта
  // (приложение вставляет тему после загрузки страницы) ready() может не выполниться ни разу,
  // и тогда тему не включить обратно. Поэтому addSetting() добивается своим опросом.
  var settingN = 0, settingT;
  function addSettingSoon() {
    if (window.Lampa && Lampa.SettingsApi) { addSetting(); return; }
    if (settingT || ++settingN > 240) return;
    settingT = setInterval(function () {
      if (window.Lampa && Lampa.SettingsApi) {
        clearInterval(settingT); settingT = null;
        addSetting();
      } else if (++settingN > 240) { clearInterval(settingT); settingT = null; }
    }, 250);
  }

  function ready() {
    watchFocusPace();
    patchBackground();
    fixBackdrops();
    bbInit();
    document.addEventListener('hover:enter', function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains('full-descr__text')) openDescr.call(t);
    }, true);
    // the card's backdrop stays bright on its first screen and dims once the focus moves down to the description, episodes, actors
    document.addEventListener('hover:focus', function (e) {
      var t = e.target, act = t && t.closest ? t.closest('.activity') : null;
      var down = isOn() && !!act && !!act.querySelector('.full-start-new') && !t.closest('.full-start-new');
      document.body.classList.toggle('lampa-theme--card-down', down);
    }, true);
    addSetting();
    apply();
  }

  apply();
  addSettingSoon();
  // the film's own backdrop at 1280 px behind the billboard, as the TV app shows it (lampa-defaults.js does the same in the
  // Docker image): Lampa's default «simple» is a 200 px blur, next to nothing on a TV app without that file; a choice stays
  try { if (localStorage.getItem('background_type') === null && window.Lampa && Lampa.Storage) Lampa.Storage.set('background_type', 'poster'); } catch (e) {}

  if (window.Lampa) {
    if (window.appready) ready();
    else if (Lampa.Listener) {
      Lampa.Listener.follow('app', function (e) {
        if (e.type === 'ready') ready();
      });
    }
  }
})();
