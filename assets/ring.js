/* Tarn House — бесконечный наезд по кольцу вложенных фото.
   Механика по промпту MotionSites «Infinity Zoom» (references/prompts/infinity-zoom.md):
   середина каждого кадра — ровно следующий кадр в половину размера; позиция — одно число T. */
(function () {
  'use strict';
  var RING = [
    // id, название, строка, довод покупки [значение, единица, подпись], глава
    ['a', 'The\u00a0Approach', 'A\u00a0limestone path through the\u00a0meadow', ['412', 'm²', '4\u00a0bedrooms · €4.2m guide\u00a0price'], 0],
    ['b', 'Lakeside Garden', 'Birch, granite and\u00a0grasses', ['6,200', 'm²', 'plot with 48\u00a0m of\u00a0private shore'], 0],
    ['c', 'Tarn House', '412\u00a0m² on\u00a0two\u00a0floors', ['6', 'm', 'above the\u00a0lake, clear of\u00a0spring floods'], 1],
    ['d', 'Pivot Door', 'Bronze, 140\u00a0kg, opens with one\u00a0finger', ['140', 'kg', 'bronze door, opens with one\u00a0finger'], 1],
    ['e', 'Entrance Hall', 'Board-formed concrete and\u00a0larch', ['340', 'mm', 'board-formed concrete walls'], 1],
    ['f', 'Living Room', 'A\u00a0glass wall to\u00a0the\u00a0lake', ['5.8', 'm', 'ceiling height in\u00a0the\u00a082\u00a0m² living room'], 2],
    ['g', 'Glass Doors', 'They slide fully open', ['96', 'm²', 'terrace with a\u00a022\u00a0m heated pool'], 2],
    ['h', 'The\u00a0Lawn', 'Wild grass down to\u00a0the\u00a0water', ['28', '°C', 'pool, heated May to\u00a0October'], 3],
    ['i', 'Open Water', '1.4\u00a0km\u00a0to\u00a0the\u00a0far\u00a0shore', ['1.4', 'km', 'across the\u00a0water to\u00a0the\u00a0far\u00a0shore'], 3],
    ['j', 'Far\u00a0Shore', 'The\u00a0sauna on\u00a0its\u00a0jetty', ['6', 'min', 'by boat to\u00a0the\u00a0shore sauna'], 3],
    ['k', 'Shore Sauna', 'Charred larch on\u00a0a\u00a0jetty', ['30', 'yr', 'finish guarantee on\u00a0charred larch'], 3],
    ['l', 'Sauna Window', 'Looking back at\u00a0the\u00a0house', ['€4.2m', '', 'guide price. Request a\u00a0private viewing'], 3]
  ];
  var CHAPTERS = [
    ['01 · The Lake', 'Arrive', 'by the Water'],
    ['02 · The House', 'Walk the House.', 'Then Decide.'],
    ['03 · Inside', 'All Glass', 'to the Lake'],
    ['04 · The Shore', 'A Sauna on', 'the Far Shore']
  ];
  var N = RING.length;
  var q = new URLSearchParams(location.search);
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || q.has('static');
  if (reduce) document.documentElement.classList.add('static');
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('dive'), ctx = canvas.getContext('2d');
  var imgs = new Array(N), soft = new Array(N);
  var T = 0.0, v = 0, DRIFT = 0.085, dir = 1, paused = false, glide = null;
  if (q.has('t')) T = +q.get('t');
  var fixedT = q.has('t') && q.has('hold');

  /* ---- загрузка ---- */
  var loaded = 0;
  function softCopy(im) {           // мягкий край 3 % (плавное затухание) для кадров, лежащих сверху
    var s = Math.min(im.naturalWidth, 1536), o = document.createElement('canvas'); o.width = o.height = s;
    var g = o.getContext('2d'); g.drawImage(im, 0, 0, s, s);
    var e = s * 0.03, m = document.createElement('canvas'); m.width = m.height = s;
    var mg = m.getContext('2d');
    // маска: линейные градиенты с четырёх сторон (smooth ease)
    mg.fillStyle = '#000'; mg.fillRect(0, 0, s, s);
    mg.globalCompositeOperation = 'destination-in';
    [[0, 0, e, 0], [s, 0, s - e, 0], [0, 0, 0, e], [0, s, 0, s - e]].forEach(function (a) {
      var gr = mg.createLinearGradient(a[0], a[1], a[2], a[3]);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.5)'); gr.addColorStop(1, '#000');
      mg.fillStyle = gr; mg.fillRect(0, 0, s, s);
    });
    g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0);
    return o;
  }
  // сначала три кадра вокруг стартовой точки, остальные — следом; телефонам кадры 640 px
  var small = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 2) < 1300;
  var started = false, k0 = ((Math.floor(T) % N) + N) % N;
  function need(i) { return imgs[i] && imgs[(i + 1) % N] && imgs[(i + 2) % N]; }
  function loadOne(i) {
    var im = new Image(); im.decoding = 'async';
    im.onload = function () {
      imgs[i] = im; loaded++;
      $('lBar').style.width = (100 * Math.min(loaded, 3) / 3) + '%';
      if (!started && need(k0)) { started = true; start(); }
    };
    im.src = 'assets/ring/' + RING[i][0] + (small ? '-m' : '') + '.webp';
  }
  [0, 1, 2].forEach(function (j) { loadOne((k0 + j) % N); });
  addEventListener('load', function () { for (var i = 0; i < N; i++) { var j = (k0 + i) % N; if (i > 2) loadOne(j); } });
  /* ---- размер холста ---- */
  function size() {
    var d = Math.min(window.devicePixelRatio || 1, 2);
    while (innerWidth * innerHeight * d * d > 9.5e6 && d > 1) d -= 0.25;
    canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(innerHeight * d);
  }
  addEventListener('resize', size); size();

  /* ---- ввод ---- */
  var hintGone = false;
  setTimeout(function () { if (!hintGone) { hintGone = true; var h = $('hint'); if (h) h.classList.add('gone'); } }, 7000);
  function touched() { if (!hintGone) { hintGone = true; $('hint').classList.add('gone'); } glide = null; }
  function push(a) { v += a; if (a) dir = a > 0 ? 1 : -1; touched(); }
  addEventListener('wheel', function (e) {
    if (openPanel || touring || (lb && !lb.hidden) || (e.target.closest && e.target.closest('.panel,.mmenu,.lb'))) return;
    e.preventDefault();
    var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
    push(Math.max(-240, Math.min(240, dy)) * 0.0022);
  }, { passive: false });
  var dragY = null;
  canvas.addEventListener('pointerdown', function () { if (typeof setMenu === 'function') setMenu(false); });
  canvas.addEventListener('pointerdown', function (e) { dragY = e.clientY; canvas.classList.add('grabbing'); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', function (e) { if (dragY === null) return; push((dragY - e.clientY) * 0.008); dragY = e.clientY; });
  function up() { dragY = null; canvas.classList.remove('grabbing'); }
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  addEventListener('keydown', function (e) {
    if (openPanel || touring || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { push(0.9); e.preventDefault(); }
    else if (e.key === 'ArrowUp' || e.key === 'PageUp') { push(-0.9); e.preventDefault(); }
    else if (e.key === ' ' && e.target === document.body) { togglePause(); e.preventDefault(); }
  });
  $('nextCard').addEventListener('click', function () { push(1.5); });
  // ссылки шапки: плавно доехать вперёд до нужного места кольца
  Array.prototype.forEach.call(document.querySelectorAll('[data-jump]'), function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault(); touched(); closeAll();
      var idx = +a.getAttribute('data-jump'), cur = T, d = ((idx - cur) % N + N) % N;
      if (d < 0.05) d += N;
      glide = cur + d; dir = 1;
    });
  });

  var pBtn = $('pauseBtn');
  function togglePause() { paused = !paused; touched(); if (paused) v = 0; if (pBtn) { pBtn.classList.toggle('on', paused); pBtn.setAttribute('aria-pressed', paused ? 'true' : 'false'); pBtn.setAttribute('aria-label', paused ? 'Play the dive' : 'Pause the dive'); } }
  if (pBtn) pBtn.addEventListener('click', togglePause);
  /* ---- интерфейс ---- */
  var curChapter = 0, curNext = -1, ticksBuilt = false;
  function buildTicks() {            // 12 делений по числу кадров кольца; длинные — на границах глав
    var box = $('ticks'), h = '';
    for (var m = 0; m < N; m++) {
      var long = m % 3 === 0, y = 100 - (m / (N - 1)) * 100;
      h += '<span class="tick' + (long ? ' long' : '') + '" style="top:' + y + '%"></span>';
    }
    box.innerHTML = h; ticksBuilt = true;
  }
  function setChapter(c) {
    if (c === curChapter) return; curChapter = c;
    var l1 = $('l1'), l2 = $('l2'), lab = $('chLabel').parentNode;
    lab.classList.add('out'); l1.classList.add('up'); l2.classList.add('up');
    setTimeout(function () {
      var ch = CHAPTERS[curChapter];
      $('chLabel').textContent = ch[0]; l1.textContent = ch[1]; l2.textContent = ch[2];
      l1.classList.remove('up'); l2.classList.remove('up'); l1.classList.add('down'); l2.classList.add('down');
      void l1.offsetWidth;
      l1.classList.remove('down'); l2.classList.remove('down'); lab.classList.remove('out');
    }, reduce ? 0 : 820);
  }
  function setNext(i) {
    if (i === curNext) return; curNext = i;
    var r = RING[i], txt = document.querySelector('.next-txt');
    txt.classList.add('fade');
    setTimeout(function () {
      $('nextTitle').textContent = r[1]; $('nextLine').textContent = r[2];
      $('nextImg').src = 'assets/ring/' + r[0] + '-s.webp';
      txt.classList.remove('fade');
    }, 180);
  }
  var smooth = function (x) { return x * x * (3 - 2 * x); };
  var curFig = -1;
  function setFig(i) {
    if (i === curFig) return; curFig = i;
    var card = $('figCard'), r = RING[i][3];
    card.classList.add('fade');
    setTimeout(function () {
      $('figVal').textContent = r[0]; $('figUnit').textContent = r[1]; $('figLbl').textContent = r[2];
      $('figUnit').style.display = r[1] ? '' : 'none';
      card.classList.remove('fade');
    }, reduce ? 0 : 220);
  }
  function ui() {
    var k = Math.floor(T), f = T - k, i0 = ((k % N) + N) % N, i1 = (i0 + 1) % N;
    var here = f < 0.5 ? i0 : i1;
    setNext((here + 1) % N);
    setChapter(RING[here][4]);
    setFig(here);
    if (ticksBuilt) $('dot').style.top = (100 - ((i0 + f) / (N - 1)) * 100) + '%';
  }

  /* ---- кадр ---- */
  function draw() {
    var W = canvas.width, H = canvas.height, cx = W / 2, cy = H / 2;
    var k = Math.floor(T), f = T - k, side = Math.max(W, H) * Math.pow(2, f);
    ctx.fillStyle = '#0d1420'; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    for (var j = 0; j < 3; j++) {
      var i = (((k + j) % N) + N) % N, s = side / Math.pow(2, j);
      if (s < 2 || !imgs[i]) break;
      if (j && !soft[i]) soft[i] = softCopy(imgs[i]);   // мягкий край готовим, когда кадр впервые нужен
      ctx.drawImage(j === 0 ? imgs[i] : soft[i], cx - s / 2, cy - s / 2, s, s);
    }
  }
  var last = 0;
  function frame(now) {
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
    if (!fixedT) {
      if (glide !== null) {
        var d = glide - T, cap = touring ? 7 : 3.2, gain = touring ? 4.5 : 2.2; v = Math.max(-cap, Math.min(cap, d * gain));
        if (Math.abs(d) < 0.002) { T = glide; glide = null; v = 0; }
      } else {
        var drift = (reduce || paused) ? 0 : DRIFT * dir;
        v = Math.max(-3.2, Math.min(3.2, v));
        var rate = Math.abs(v) > Math.abs(drift) ? 1.6 : 0.8;
        v += (drift - v) * (1 - Math.exp(-rate * dt));
      }
      T += v * dt;
    }
    draw(); ui();
    requestAnimationFrame(frame);
  }
  function start() {
    buildTicks(); ui(); draw();
    $('loader').classList.add('done');
    setTimeout(function () { document.body.classList.add('ready'); }, 300);
    requestAnimationFrame(frame);
  }

  /* ---- панели: дом, место, запись ---- */
  var openPanel = null, lastFocus = null, scrim = $('scrim'), menuBtn = document.querySelector('.menu-btn'), mmenu = $('mmenu');
  function focusables(el) { return Array.prototype.filter.call(el.querySelectorAll('a[href],button,input,textarea,select,summary,[tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent !== null; }); }
  function markNav(name, tab) {
    var want = name === 'house' ? (tab === 'plans' ? 'plans' : 'house') : '';
    Array.prototype.forEach.call(document.querySelectorAll('.nav [data-panel]'), function (a) {
      var on = a.getAttribute('data-panel') === name && (name !== 'house' || (a.getAttribute('data-tab') || 'house') === want);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  var pTab = 'house';
  function setTab(t, scroll) {
    pTab = t;
    Array.prototype.forEach.call(document.querySelectorAll('[data-ptab]'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-ptab') === t ? 'true' : 'false'); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-pt]'), function (d) { d.hidden = d.getAttribute('data-pt') !== t; });
    var ph = $('p-house'); if (ph && scroll !== false) ph.scrollTop = 0;
    if (openPanel && openPanel.id === 'p-house') markNav('house', t);
  }
  function setHash(h) { try { history.replaceState(history.state, '', h ? '#' + h : location.pathname + location.search); } catch (e) {} }
  /* «Назад»: каждая открытая панель, тур и просмотр фото занимают одну запись истории; «Назад» закрывает верхнюю и остаётся на сайте */
  var owns = { p: false, t: false, l: false }, popSkip = 0;
  function histPush(k, h) { if (owns[k]) return; try { history.pushState({ ui: k }, '', h ? '#' + h : location.pathname + location.search); owns[k] = true; } catch (e) {} }
  function histPop(k) { if (!owns[k]) return; owns[k] = false; popSkip++; try { history.back(); } catch (e) { popSkip--; } }
  addEventListener('popstate', function () {
    if (popSkip > 0) { popSkip--; return; }
    if (lb && !lb.hidden) { owns.l = false; lbClose(); }
    else if (openPanel) { owns.p = false; closeAll(); }
    else if (touring) { owns.t = false; leaveTour(); }
    else if (mmenu && !mmenu.hidden) setMenu(false);
  });
  function setMenu(on) { if (!menuBtn) return; menuBtn.setAttribute('aria-expanded', on ? 'true' : 'false'); mmenu.hidden = !on; }
  function show(name, tab) {
    setMenu(false);
    var el = $('p-' + name); if (!el) return;
    if (openPanel && openPanel !== el) hide(openPanel, true);
    if (!openPanel) lastFocus = document.activeElement;
    var first = !openPanel; openPanel = el; el.hidden = false; scrim.hidden = false; document.body.classList.add('panel-open');
    if (name === 'house') setTab(tab || 'house');
    markNav(name, tab); if (first) histPush('p', name); else setHash(name);
    requestAnimationFrame(function () { el.classList.add('on'); scrim.classList.add('on'); });
    el.scrollTop = 0; setTimeout(function () { var f = el.querySelector('.p-close'); if (f) f.focus(); }, 50);
    touched();
  }
  function hide(el, quick) {
    el.classList.remove('on');
    setTimeout(function () { if (!el.classList.contains('on')) el.hidden = true; }, quick || reduce ? 0 : 600);
  }
  function closeAll(keepHist) {
    setMenu(false);
    if (!openPanel) return;
    hide(openPanel); openPanel = null; scrim.classList.remove('on'); document.body.classList.remove('panel-open'); markNav(null);
    if (keepHist) owns.p = false; else if (owns.p) histPop('p'); else setHash('');
    setTimeout(function () { if (!openPanel) scrim.hidden = true; }, reduce ? 0 : 400);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-panel]'), function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); show(a.getAttribute('data-panel'), a.getAttribute('data-tab')); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('.p-close'), function (b) { b.addEventListener('click', closeAll); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-ptab]'), function (b) { b.addEventListener('click', function () { setTab(b.getAttribute('data-ptab')); }); });
  scrim.addEventListener('click', closeAll);
  if (menuBtn) menuBtn.addEventListener('click', function () { setMenu(mmenu.hidden); });
  addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { var had = !!openPanel || (mmenu && !mmenu.hidden); closeAll(); if (had) e.stopImmediatePropagation(); return; }
    if (e.key === 'Tab' && openPanel) {           // фокус не уходит из открытой панели
      var f = focusables(openPanel); if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { f[f.length - 1].focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { f[0].focus(); e.preventDefault(); }
    }
  });
  // этажи
  Array.prototype.forEach.call(document.querySelectorAll('.tabs [data-floor]'), function (t) {
    t.addEventListener('click', function () {
      var fl = t.getAttribute('data-floor');
      Array.prototype.forEach.call(document.querySelectorAll('.tabs [data-floor]'), function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      Array.prototype.forEach.call(document.querySelectorAll('svg.plan'), function (sv) { if (sv.getAttribute('data-floor') !== fl) sv.setAttribute('hidden', ''); else sv.removeAttribute('hidden'); });
    });
  });

  // ближайшие четверг–воскресенье чипами
  (function () {
    var box = $('dayChips'); if (!box) return;
    var d = new Date(), n = 0, names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (var i = 1; i < 21 && n < 4; i++) {
      var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i), w = x.getDay();
      if (w === 4 || w === 5 || w === 6 || w === 0) {
        var l = document.createElement('label'); l.innerHTML = '<input type="radio" name="day" value="' + (x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2)) + '"' + (n ? '' : ' checked') + '><span>' + names[w] + ' ' + x.getDate() + ' ' + mon[x.getMonth()] + '</span>';
        box.appendChild(l); n++;
      }
    }
    var l2 = document.createElement('label'); l2.innerHTML = '<input type="radio" name="day" value="other"><span>Other date</span>'; box.appendChild(l2);
  })();
  var again = $('sendAgain'); if (again) again.addEventListener('click', function () { var f = $('viewing-form'); f.reset(); f.hidden = false; $('formSent').hidden = true; f.querySelector('input').focus(); });
  // форма (демо)
  var form = $('viewing-form');
  if (form) {
    var status = form.querySelector('.form-status');
    var check = function (inp) {
      var v = inp.value.trim(), msg = '', nm = inp.name;
      if (nm === 'name') { if (!v) msg = 'Please enter your\u00a0name.'; else if (v.length < 2) msg = 'Please enter your\u00a0full name.'; }
      else if (nm === 'email') { if (!v) msg = 'Please enter your\u00a0email so\u00a0we\u00a0can\u00a0reply.'; else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) msg = 'That email does not\u00a0look right. Check the\u00a0@ and\u00a0the\u00a0domain, for\u00a0example name@mail.com.'; }
      else if (nm === 'phone' && v) { var dg = v.replace(/\D/g, ''); if (!/^\+?[\d\s().\-]+$/.test(v) || dg.length < 7 || dg.length > 15) msg = 'Use digits, spaces and + only, 7 to 15 digits, for example +47 400 00 000.'; }
      var fl = inp.closest('.fld'); fl.classList.toggle('bad', !!msg); fl.querySelector('.err').textContent = msg;
      inp.setAttribute('aria-invalid', msg ? 'true' : 'false'); return !msg;
    };
    Array.prototype.forEach.call(form.querySelectorAll('input[required],input[name=phone]'), function (inp) {
      inp.addEventListener('blur', function () { check(inp); });
      inp.addEventListener('input', function () { if (inp.closest('.fld').classList.contains('bad')) check(inp); });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault(); var ok = true, first = null;
      Array.prototype.forEach.call(form.querySelectorAll('input[required],input[name=phone]'), function (inp) { if (!check(inp)) { ok = false; first = first || inp; } });
      if (!ok) { status.className = 'form-status bad'; status.textContent = 'Some fields need a\u00a0second look. They are\u00a0marked above.'; first.closest('.fld').scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' }); first.focus({ preventScroll: true }); return; }
      status.className = 'form-status'; status.textContent = '';
      form.hidden = true; var sent = $('formSent'); sent.hidden = false; sent.setAttribute('tabindex', '-1'); sent.focus();
    });
  }


  /* ---- просмотр фото ---- */
  var lb = $('lb'), lbI = $('lbImg'), lbC = $('lbCap'), gItems = Array.prototype.slice.call(document.querySelectorAll('.g-th')), gCur = 0, lbFrom = null;
  function lbShow(i) { if (lb.classList.contains('plan-view')) return lbPlanOff(), lbShow(i); lbI.hidden = false; gCur = (i + gItems.length) % gItems.length; var t = gItems[gCur]; lbI.src = t.getAttribute('data-src'); lbI.alt = t.getAttribute('data-cap'); lbC.textContent = (gCur + 1) + ' / ' + gItems.length + ' · ' + t.getAttribute('data-cap'); }
  function lbOpen(i) { lbFrom = document.activeElement; lbShow(i); lb.hidden = false; histPush('l', ''); lb.querySelector('.lb-x').focus(); }
  function lbPlanOff() { lb.classList.remove('plan-view'); $('lbSvg').hidden = true; $('lbSvg').innerHTML = ''; lbI.hidden = false; }
  function lbClose() { lb.hidden = true; lbPlanOff(); histPop('l'); if (lbFrom && lbFrom.focus) lbFrom.focus(); }
  gItems.forEach(function (t, i) { t.addEventListener('click', function () { lbOpen(i); }); });
  lb.querySelector('.lb-prev').addEventListener('click', function () { lbShow(gCur - 1); });
  lb.querySelector('.lb-next').addEventListener('click', function () { lbShow(gCur + 1); });
  lb.querySelector('.lb-x').addEventListener('click', lbClose);
  lb.addEventListener('click', function (e) { if (e.target === lb) lbClose(); });
  var lbX = null;
  lb.addEventListener('touchstart', function (e) { lbX = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', function (e) { if (lbX === null || lb.classList.contains('plan-view')) return; var d = e.changedTouches[0].clientX - lbX; if (Math.abs(d) > 40) lbShow(gCur + (d < 0 ? 1 : -1)); lbX = null; });
  addEventListener('keydown', function (e) {
    if (lb.hidden) return;
    if (/^(ArrowDown|ArrowUp|PageDown|PageUp|Home|End| )$/.test(e.key) && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) e.preventDefault();
    if (e.key === 'Tab') { var fb = Array.prototype.slice.call(lb.querySelectorAll('button')); var i = fb.indexOf(document.activeElement); var nx = e.shiftKey ? (i <= 0 ? fb.length - 1 : i - 1) : (i + 1) % fb.length; fb[nx].focus(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (e.key === 'Escape') { lbClose(); e.stopImmediatePropagation(); } else if (lb.classList.contains('plan-view')) return; else if (e.key === 'ArrowRight') lbShow(gCur + 1); else if (e.key === 'ArrowLeft') lbShow(gCur - 1);
  }, true);

  // план — увеличить в просмотре
  var pz = document.querySelector('.plan-zoom');
  if (pz) pz.addEventListener('click', function () {
    var sv = Array.prototype.filter.call(document.querySelectorAll('svg.plan'), function (x) { return !x.hasAttribute('hidden'); })[0]; if (!sv) return;
    var box = $('lbSvg'), c = sv.cloneNode(true); c.removeAttribute('hidden'); c.removeAttribute('class'); c.setAttribute('class', 'plan big');
    box.innerHTML = ''; box.appendChild(c); box.hidden = false; lbI.hidden = true; lbI.removeAttribute('src');
    lbFrom = document.activeElement; lbC.textContent = sv.getAttribute('data-name') + '\u00a0· lake at\u00a0the\u00a0top'; lb.hidden = false; lb.classList.add('plan-view'); histPush('l', ''); lb.querySelector('.lb-x').focus();
  });
  function planSvgString(sv) {
    var c = sv.cloneNode(true); c.removeAttribute('hidden'); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', '1800'); c.setAttribute('height', '940');
    var st = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    st.textContent = 'svg{background:#eef2f6;font-family:Poppins,Arial,sans-serif}.lake{fill:#1E2A33}.out{fill:#dfe7ee}.rm{fill:#fafbfc;stroke:#1b2330;stroke-width:1.6}.rm.hi{fill:#dbe8f0}.rm.hi2{fill:#e6edf3}.void{fill:none;stroke:#8b93a1;stroke-dasharray:6 6}text{font-size:24px;font-weight:600;fill:#121418}.area{font-size:20px;font-weight:400;fill:#6b7280}.cap{font-size:18px;font-weight:500;fill:#fff}.cap.dark{fill:#6b7280}.cap.acc{fill:#1d5873}.glass{stroke:#7fa6c7;stroke-width:5}.route{stroke:#2b6f8e;stroke-width:3;stroke-dasharray:2 7;fill:none}.rdot{fill:#2b6f8e}';
    c.insertBefore(st, c.firstChild); return new XMLSerializer().serializeToString(c);
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-photos]'), function (a) { a.addEventListener('click', function (e) { e.preventDefault(); setMenu(false); lbOpen(0); }); });
  Array.prototype.forEach.call(document.querySelectorAll('.p-toc [data-goto]'), function (b) { b.addEventListener('click', function () { var el = $(b.getAttribute('data-goto')); if (el) el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); }); });
  // ссылка «Photos» в меню: открыть панель дома сразу на фото
  Array.prototype.forEach.call(document.querySelectorAll('a[data-goto]'), function (a) {
    a.addEventListener('click', function () { var id = a.getAttribute('data-goto'); setTimeout(function () { var el = $(id); if (el) el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); }, 350); });
  });

  /* ---- тур по комнатам: наезд встаёт на гостиной, дальше фото и короткие ролики ---- */
  var HUB = 5, SPEED = 2;                                   // кадр F (гостиная) в кольце
  var ROOMS = {
    living:  { img: 'assets/tour/hub.webp', name: 'Living room', area: '82', line: 'Glass to\u00a0the\u00a0lake along the\u00a0whole lake side. 5.8\u00a0m\u00a0to\u00a0the\u00a0ceiling, triple glazing, a\u00a09\u00a0m² fireplace.', at: [445, 184, 0],
               go: ['kitchen', 'suite', 'terrace'] },
    kitchen: { img: 'assets/tour/kitchen.webp', name: 'Kitchen and\u00a0dining', area: '56', line: 'An\u00a0island for\u00a0four under bronze pendants, a\u00a0table for\u00a0eight. Pantry and\u00a0wine room for\u00a0400\u00a0bottles under the\u00a0stair.', at: [750, 204, 90], go: ['living'] },
    suite:   { img: 'assets/tour/suite.webp', name: 'Primary suite', area: '52', line: 'The\u00a0bed\u00a0faces the\u00a0lake. Linen and\u00a0blackout curtains, a\u00a012\u00a0m² dressing room, a\u00a0bath with a\u00a0lake view.', at: [145, 174, 0], go: ['living'] },
    terrace: { img: 'assets/tour/terrace.webp', name: 'Lake terrace', area: '96', line: 'A\u00a022\u00a0m\u00a0pool heated to\u00a028\u00a0°C from May\u00a0to\u00a0October, covered in\u00a0winter. The\u00a0living room doors open straight onto the\u00a0stone.', at: [330, 74, 180], go: ['living'] }
  };
  var GOTXT = { living: 'Back to\u00a0the\u00a0living room', kitchen: 'Go\u00a0to\u00a0the\u00a0kitchen', suite: 'Into the\u00a0primary suite', terrace: 'Out\u00a0to\u00a0the\u00a0terrace' };
  var ORDER = ['living', 'kitchen', 'suite', 'terrace'];
  var tour = $('tour'), tStage = $('tStage'), tA = $('tImgA'), tB = $('tImgB'), tV = $('tVid'), tCard = $('tCard');
  var touring = false, tRoom = 'living', tBusy = false, vidCache = {}, tGen = 0;
  function hubRect() { var side = Math.max(innerWidth, innerHeight), h = side * 9 / 16; return [(innerWidth - side) / 2, (innerHeight - h) / 2, side, h]; }
  function coverRect() { var W = innerWidth, H = innerHeight, w, h;
    if (W / H < 0.8) { h = Math.max(H - 250, W * 9 / 16); w = h * 16 / 9; return [(W - w) / 2, 0, w, h]; } if (W / H > 16 / 9) { w = W; h = W * 9 / 16; } else { h = H; w = H * 16 / 9; } return [(W - w) / 2, (H - h) / 2, w, h]; }
  function place(r, anim) {
    tStage.classList.toggle('anim', !!anim && !reduce);
    tStage.style.width = r[2] + 'px'; tStage.style.height = r[3] + 'px';
    tStage.style.transform = 'translate(' + r[0] + 'px,' + r[1] + 'px)';
  }
  // плавный переход по размеру: начальная рамка → обложка (scale через width/height нельзя анимировать дёшево — анимируем transform)
  function morph(from, to, ms, done) {
    if (reduce) { place(to); if (done) done(); return; }
    var t0 = performance.now();
    (function step(now) {
      var k = Math.min(1, (now - t0) / ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      place([0, 1, 2, 3].map(function (i) { return from[i] + (to[i] - from[i]) * e; }));
      if (k < 1) requestAnimationFrame(step); else if (done) done();
    })(performance.now());
  }
  function setPlan(id) {
    var r = ROOMS[id], g = $('tYou');
    g.setAttribute('transform', 'translate(' + r.at[0] + ' ' + r.at[1] + ') rotate(' + r.at[2] + ')');
    Array.prototype.forEach.call(document.querySelectorAll('#tPlan .tp'), function (x) { x.classList.toggle('cur', x.getAttribute('data-room') === id); });
  }
  function setHead(id) {                           // заголовок комнаты меняется сразу, до конца ролика
    var r = ROOMS[id];
    $('tName').textContent = r.name; $('tArea').textContent = r.area; $('tLine').textContent = r.line;
    $('tKick').textContent = 'Room tour · ' + (ORDER.indexOf(id) + 1) + ' of 4';
  }
  function setCard(id) {
    var r = ROOMS[id]; setHead(id);
    var box = $('tGo'); box.innerHTML = ''; box.className = 't-go card n' + r.go.length;
    var k = document.createElement('span'); k.className = 'kicker'; k.textContent = id === 'living' ? 'NEXT ROOM' : 'BACK'; box.appendChild(k);
    r.go.forEach(function (g) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 't-next';
      b.innerHTML = '<img src="' + ROOMS[g].img.replace('.webp', '-s.webp') + '" alt="" width="96" height="54"><span class="t-n"><b>' + ROOMS[g].name + '</b><span>' + ROOMS[g].area + ' m²</span></span><span class="arrow" aria-hidden="true"><svg viewBox="0 0 24 24" width="12" height="12"><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
      b.setAttribute('aria-label', GOTXT[g]);
      b.onclick = function () { goRoom(g); }; box.appendChild(b);
    });
    tCard.classList.add('on'); tCard.classList.remove('moving');
    if (touring && (!document.activeElement || document.activeElement === document.body || !tour.contains(document.activeElement))) { var f1 = box.querySelector('button'); if (f1) f1.focus({ preventScroll: true }); }
  }
  function loadVid(key) {                          // ролик грузим целиком (blob), иначе перемотка назад не работает
    if (vidCache[key] !== undefined) return vidCache[key];
    vidCache[key] = fetch('assets/tour/' + key + '.mp4').then(function (r) { if (!r.ok) throw 0; return r.blob(); })
      .then(function (b) { return URL.createObjectURL(b); }).catch(function () { delete vidCache[key]; return null; });   // неудачу не запоминаем: файл мог появиться позже
    return vidCache[key];
  }
  function crossTo(id, done) {                      // запасной путь без ролика: мягкая смена фото с лёгким наездом
    tB.src = ROOMS[id].img; tB.style.transform = 'scale(1.06)';
    tB.onload = function () {
      tB.classList.add('on'); tB.animate && !reduce && tB.animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'cubic-bezier(.2,0,.2,1)', fill: 'forwards' });
      setTimeout(function () { tA.src = ROOMS[id].img; tB.classList.remove('on'); tB.style.transform = ''; done(); }, reduce ? 0 : 400);
    };
  }
  function playVid(url, backward, done, gen) {
    var alive = function () { return gen === tGen; };
    tV.src = url; tV.muted = true; tV.classList.remove('slow');
    tV.onloadeddata = function () {
      tV.onloadeddata = null; if (!alive()) return;
      var dur = tV.duration || 5;
      // 1) встать на первый кадр, 2) плавно проявить видео поверх резкого фото (0,3 с), 3) только потом ехать
      var go = function () {
        if (!alive()) return;
        tV.classList.add('on');
        setTimeout(function () {
          if (!alive()) return;
          if (!backward) {
            tV.playbackRate = SPEED; var p = tV.play(); if (p && p.catch) p.catch(function () {});
            tV.onended = function () { tV.onended = null; if (alive()) done(); };
          } else {                                    // назад — шагами по кадрам
            var t0 = performance.now();
            (function step(now) { if (!alive()) return; var t = dur - SPEED * (now - t0) / 1000; if (t <= 0) { tV.currentTime = 0; done(); return; } tV.currentTime = t; requestAnimationFrame(step); })(t0);
          }
        }, reduce ? 0 : 300);
      };
      tV.addEventListener('seeked', function once() { tV.removeEventListener('seeked', once); go(); });
      tV.currentTime = backward ? Math.max(0, dur - 0.001) : 0.001;
    };
    tV.load();
  }
  var tNext = null, tLeaveAfter = false;
  function doneMove() { tour.classList.remove('busy'); if (tLeaveAfter) { tLeaveAfter = false; leaveTour(); return; } if (tNext) { var n = tNext; tNext = null; goRoom(n); } }
  function goRoom(id) {
    if (tBusy) return;                              // касание во время перехода игнорируется: комната меняется один раз
    if (id === tRoom) return;
    if (tRoom !== 'living' && id !== 'living') { tNext = id; id = 'living'; }
    var gen = ++tGen; setHead(id);
    tBusy = true; tCard.classList.add('moving'); tour.classList.add('busy');
    var from = tRoom, back = id === 'living', key = back ? 'living-' + from : 'living-' + id;
    Promise.race([reduce ? null : loadVid(key), new Promise(function (r) { setTimeout(function () { r(null); }, 3000); })]).then(function (url) {
      if (gen !== tGen) return;
      var finish = function () {                    // видео стоит на последнем кадре; под ним резкое фото, видео медленно растворяется
        tA.onload = function () { tA.onload = null; tV.classList.add('slow'); tV.classList.remove('on'); };
        tA.src = ROOMS[id].img; tRoom = id; setCard(id); tBusy = false; doneMove();
      };
      setPlan(id);
      tour.classList.remove('busy');
      if (url && !reduce) playVid(url, back, finish, gen); else crossTo(id, function () { tRoom = id; setCard(id); tBusy = false; doneMove(); });
    });
  }
  function enterTour() {
    if (touring) return;
    var hadPanel = !!openPanel; closeAll(true); touched(); touring = true; document.body.classList.add('touring');
    if (hadPanel) { owns.t = true; setHash('tour'); } else histPush('t', 'tour');
    var d = ((HUB - T) % N + N) % N; if (d > N / 2) d -= N;          // ближайший путь до гостиной, вперёд или назад
    glide = T + d; dir = d >= 0 ? 1 : -1;
    tEntering = true;
    var wait = function () {
      if (!touring) { tEntering = false; return; }
      if (glide !== null) { requestAnimationFrame(wait); return; }
      tEntering = false;
      paused = true;
      tA.src = ROOMS.living.img; tRoom = 'living'; setPlan('living');
      tA.onload = function () {
        tA.onload = null; place(hubRect()); tour.hidden = false;
        requestAnimationFrame(function () {
          morph(hubRect(), coverRect(), 450, function () { tour.classList.add('ready', 'dark'); setCard('living'); var f = tour.querySelector('.t-next'); if (f) f.focus({ preventScroll: true }); });
        });
      };
      if (!reduce) loadVid('living-kitchen');        // заранее
    };
    wait();
  }
  var tEntering = false;
  function leaveTour() {
    if (!touring) return;
    histPop('t');
    if (tBusy) {                                     // выход сразу: ролик останавливаем, не ждём конца
      tGen++; tBusy = false; tNext = null; tLeaveAfter = false; tour.classList.remove('busy', 'ready');
      try { tV.pause(); } catch (e) {} tV.onended = null; tV.classList.remove('on', 'slow');
      tA.onload = null; tB.classList.remove('on'); tA.src = ROOMS.living.img; tRoom = 'living'; setPlan('living'); setHead('living');
    }
    if (tEntering) { touring = false; glide = null; paused = false; document.body.classList.remove('touring'); return; }
    tCard.classList.remove('on', 'moving'); tour.classList.remove('ready', 'dark');
    var out = function () {
      morph(coverRect(), hubRect(), 450, function () { tour.hidden = true; touring = false; paused = false; document.body.classList.remove('touring'); var rt = document.querySelector('.nav [data-tour]'); if (rt) setTimeout(function () { rt.focus({ preventScroll: true }); }, 60); });
    };
    if (tRoom !== 'living') { tBusy = true; crossTo('living', function () { tRoom = 'living'; tBusy = false; out(); }); } else out();
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-tour]'), function (a) { a.addEventListener('click', function (e) { e.preventDefault(); setMenu(false); enterTour(); }); });
  $('tLeave').addEventListener('click', leaveTour);
  Array.prototype.forEach.call(document.querySelectorAll('#tPlan .tp'), function (x) {
    x.addEventListener('click', function () { goRoom(x.getAttribute('data-room')); });
  });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && touring && !openPanel && lb.hidden) leaveTour(); });
  addEventListener('keydown', function (e) {       // Tab ходит только внутри тура
    if (e.key !== 'Tab' || !touring || openPanel || !lb.hidden) return;
    var f = Array.prototype.filter.call(tour.querySelectorAll('button,a[href]'), function (x) { return x.offsetParent !== null || x.getClientRects().length; });
    if (!f.length) return;
    var i = f.indexOf(document.activeElement);
    if (i < 0) { f[e.shiftKey ? f.length - 1 : 0].focus(); e.preventDefault(); }
    else if (e.shiftKey && i === 0) { f[f.length - 1].focus(); e.preventDefault(); }
    else if (!e.shiftKey && i === f.length - 1) { f[0].focus(); e.preventDefault(); }
  });
  addEventListener('resize', function () { if (touring && !tBusy) place(coverRect()); });
  function route() {
    var h = (location.hash || '').slice(1); if (!h) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (/^(house|location|viewing)$/.test(h)) show(h);
    else if (h === 'plans') show('house', 'plans');
    else if (h === 'photos') lbOpen(0);
    else if (h === 'tour') { var go = function () { if (started) enterTour(); else setTimeout(go, 200); }; go(); }
  }
  route(); addEventListener('hashchange', route);
  window.__dive = { get T() { return T; }, set T(x) { T = x; } };
})();
