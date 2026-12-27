/* التقويم — شهر وأسبوع، والمهام والتذكيرات عليه، وإضافة وتعديل من الشاشة */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var YV = window.YV;
  var jobs = [];
  var view = 'month';
  var cursor = null;         // أول يوم في الشهر/الأسبوع المعروض (كائن تاريخ)
  var editing = null;        // المهمة اللي بتتعدّل، أو null للإضافة

  var DOW = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function msg(html, bad) { $('#msg').innerHTML = html ? '<div class="' + (bad ? 'err' : 'okmsg') + '">' + html + '</div>' : ''; }

  /* ---------- وقت القاهرة ---------- */
  function cairoParts(d) {
    var f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    var o = {}; f.formatToParts(d || new Date()).forEach(function (p) { o[p.type] = p.value; });
    return { y: Number(o.year), m: Number(o.month), d: Number(o.day), h: Number(o.hour === '24' ? '0' : o.hour), mi: Number(o.minute) };
  }
  function cairoToday() { var p = cairoParts(new Date()); return { y: p.y, m: p.m, d: p.d }; }
  // من ساعة القاهرة لوقت UTC الحقيقي (مصر فيها توقيت صيفي، فبنجرّب الإزاحتين)
  function cairoToIso(y, m, d, h, mi) {
    for (var off = 2; off <= 3; off++) {
      var t = Date.UTC(y, m - 1, d, h - off, mi, 0);
      var p = cairoParts(new Date(t));
      if (p.y === y && p.m === m && p.d === d && p.h === h && p.mi === mi) return new Date(t).toISOString();
    }
    return new Date(Date.UTC(y, m - 1, d, h - 2, mi, 0)).toISOString();
  }
  function ymd(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function keyOf(y, m, d) { return ymd(y, m, d); }

  /* ---------- المهام على الأيام ---------- */
  // بيرجّع كل حاجة بتحصل في يوم معيّن (y,m,d) من مهمة واحدة
  function occOnDay(job, y, m, d) {
    var c = job.cadence || {};
    var out = [];
    var hh = (c.hour == null ? 8 : c.hour), mm = (c.minute == null ? 0 : c.minute);
    if (c.type === 'once') {
      var p = cairoParts(new Date(c.at));
      if (p.y === y && p.m === m && p.d === d) out.push({ h: p.h, mi: p.mi });
      return out;
    }
    var dt = new Date(y, m - 1, d);
    if (c.type === 'daily') { out.push({ h: hh, mi: mm }); return out; }
    if (c.type === 'weekly') { if (dt.getDay() === Number(c.weekday)) out.push({ h: hh, mi: mm }); return out; }
    if (c.type === 'monthly') { if (d === Number(c.monthday)) out.push({ h: hh, mi: mm }); return out; }
    return out;
  }
  function itemsForDay(y, m, d) {
    var list = [];
    jobs.forEach(function (j) {
      occOnDay(j, y, m, d).forEach(function (t) {
        list.push({ job: j, h: t.h, mi: t.mi });
      });
    });
    list.sort(function (a, b) { return (a.h * 60 + a.mi) - (b.h * 60 + b.mi); });
    return list;
  }

  /* ---------- الرسم ---------- */
  function startOfMonth(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function startOfWeek(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - x.getDay()); return x; }

  function render() {
    var body = $('#calBody');
    var today = cairoToday();
    if (!cursor) { var n = new Date(); cursor = view === 'month' ? startOfMonth(n) : startOfWeek(n); }
    if (view === 'month') {
      var y = cursor.getFullYear(), m = cursor.getMonth() + 1;
      $('#calTitle').textContent = MONTHS[m - 1] + ' ' + y;
      var first = new Date(y, m - 1, 1);
      var startPad = first.getDay();
      var daysInMonth = new Date(y, m, 0).getDate();
      var html = '';
      DOW.forEach(function (n) { html += '<div class="cal-dow">' + n + '</div>'; });
      var cells = [];
      for (var i = 0; i < startPad; i++) {
        var pd = new Date(y, m - 1, 1 - (startPad - i));
        cells.push({ y: pd.getFullYear(), m: pd.getMonth() + 1, d: pd.getDate(), out: true });
      }
      for (var dd = 1; dd <= daysInMonth; dd++) cells.push({ y: y, m: m, d: dd, out: false });
      while (cells.length % 7 !== 0) {
        var nd = new Date(y, m - 1, daysInMonth + (cells.length - startPad - daysInMonth) + 1);
        cells.push({ y: nd.getFullYear(), m: nd.getMonth() + 1, d: nd.getDate(), out: true });
      }
      cells.forEach(function (c) {
        var isToday = (c.y === today.y && c.m === today.m && c.d === today.d);
        var its = itemsForDay(c.y, c.m, c.d);
        var evs = its.slice(0, 3).map(function (it) {
          var cls = 'cal-ev' + (it.job.kind === 'reminder' ? ' rem' : '') + (it.job.status === 'paused' ? ' paused' : '');
          return '<div class="' + cls + '" data-id="' + YV.esc(it.job.id) + '" title="' + YV.esc(it.job.text) + '"><b>' + pad(it.h) + ':' + pad(it.mi) + '</b> ' + YV.esc(String(it.job.title || it.job.text || '').slice(0, 26)) + '</div>';
        }).join('');
        if (its.length > 3) evs += '<div class="cal-ev" style="background:none;opacity:.6">+' + (its.length - 3) + ' كمان</div>';
        html += '<div class="cal-day' + (c.out ? ' out' : '') + (isToday ? ' today' : '') + '" data-day="' + keyOf(c.y, c.m, c.d) + '"><div class="dn">' + c.d + '</div>' + evs + '</div>';
      });
      body.innerHTML = '<div class="cal-grid">' + html + '</div>';
    } else {
      var s = cursor;
      var e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
      $('#calTitle').textContent = s.getDate() + ' ' + MONTHS[s.getMonth()] + ' — ' + e.getDate() + ' ' + MONTHS[e.getMonth()] + ' ' + e.getFullYear();
      var h2 = '';
      for (var k = 0; k < 7; k++) {
        var day = new Date(s.getFullYear(), s.getMonth(), s.getDate() + k);
        var yy = day.getFullYear(), mm2 = day.getMonth() + 1, ddd = day.getDate();
        var isT = (yy === today.y && mm2 === today.m && ddd === today.d);
        var its2 = itemsForDay(yy, mm2, ddd);
        var evs2 = its2.map(function (it) {
          var cls2 = 'cal-ev' + (it.job.kind === 'reminder' ? ' rem' : '') + (it.job.status === 'paused' ? ' paused' : '');
          return '<div class="' + cls2 + '" data-id="' + YV.esc(it.job.id) + '" style="white-space:normal" title="' + YV.esc(it.job.text) + '"><b>' + pad(it.h) + ':' + pad(it.mi) + '</b><br>' + YV.esc(String(it.job.title || it.job.text || '').slice(0, 40)) + '</div>';
        }).join('') || '<div class="cal-wempty">—</div>';
        h2 += '<div class="cal-wcol' + (isT ? ' today' : '') + '" data-day="' + keyOf(yy, mm2, ddd) + '"><div class="wh">' + DOW[day.getDay()] + ' ' + ddd + '</div>' + evs2 + '</div>';
      }
      body.innerHTML = '<div class="cal-week">' + h2 + '</div>';
    }
    renderUpcoming();
  }

  function renderUpcoming() {
    var box = $('#upcoming');
    var now = Date.now();
    var list = [];
    jobs.forEach(function (j) {
      if (!j.next_run) return;
      var t = new Date(j.next_run).getTime();
      if (!isFinite(t)) return;
      list.push({ job: j, t: t });
    });
    list.sort(function (a, b) { return a.t - b.t; });
    list = list.filter(function (x) { return x.t >= now - 60000; }).slice(0, 8);
    if (!list.length) { box.innerHTML = '<div class="cal-empty">مفيش حاجة جاية. دوس «＋ إضافة» أو قول ليوفيا في الشات «فكرني بكرة الساعة ٥».</div>'; return; }
    box.innerHTML = list.map(function (x) {
      var j = x.job;
      var p = cairoParts(new Date(x.t));
      return '<div class="item" data-id="' + YV.esc(j.id) + '"><div class="ic">' + (j.kind === 'reminder' ? '🔔' : '⏰') + '</div>'
        + '<div class="main"><div class="nm">' + YV.esc(j.title || j.text) + '</div>'
        + '<div class="meta"><span>' + pad(p.d) + ' ' + MONTHS[p.m - 1] + ' · ' + pad(p.h) + ':' + pad(p.mi) + '</span>'
        + '<span>' + YV.esc(cadenceText(j.cadence)) + '</span>'
        + (j.status === 'paused' ? '<span class="tag">موقوفة</span>' : '') + '</div></div></div>';
    }).join('');
  }

  function cadenceText(c) {
    c = c || {};
    if (c.type === 'once') return 'مرة واحدة';
    if (c.type === 'daily') return 'كل يوم ' + pad(c.hour) + ':' + pad(c.minute);
    if (c.type === 'weekly') return 'كل ' + DOW[Number(c.weekday)] + ' ' + pad(c.hour) + ':' + pad(c.minute);
    if (c.type === 'monthly') return 'كل شهر يوم ' + c.monthday;
    return '';
  }

  /* ---------- المودال ---------- */
  function fillSelects() {
    var h = '', mi = '';
    for (var i = 0; i < 24; i++) h += '<option value="' + i + '">' + pad(i) + '</option>';
    for (var k = 0; k < 60; k += 5) mi += '<option value="' + k + '">' + pad(k) + '</option>';
    $('#eHour').innerHTML = h; $('#eMinute').innerHTML = mi;
  }
  function setKind(k) {
    Array.prototype.forEach.call($('#eKind').querySelectorAll('[data-kind]'), function (b) { b.classList.toggle('on', b.dataset.kind === k); });
  }
  function kindNow() { var b = $('#eKind').querySelector('[data-kind].on'); return b ? b.dataset.kind : 'once'; }

  function openEditor(job, dayKey) {
    editing = job || null;
    $('#mTitle').textContent = job ? 'تعديل' : 'مهمة جديدة';
    $('#eDel').hidden = !job;
    $('#eText').value = job ? String(job.text || '') : '';
    var c = (job && job.cadence) || {};
    var kind = job ? (c.type || 'once') : 'once';
    setKind(kind);
    var dk = dayKey || (function () { var t = cairoToday(); return ymd(t.y, t.m, t.d); })();
    if (job && c.type === 'once') { var p = cairoParts(new Date(c.at)); dk = ymd(p.y, p.m, p.d); }
    $('#eDate').value = dk;
    $('#eHour').value = String(c.hour == null ? 9 : c.hour);
    $('#eMinute').value = String(c.minute == null ? 0 : (c.minute - (c.minute % 5)));
    $('#mEdit').classList.add('show');
    setTimeout(function () { try { $('#eText').focus(); } catch (e) { } }, 60);
  }
  function closeEditor() { $('#mEdit').classList.remove('show'); editing = null; }

  async function save() {
    var text = ($('#eText').value || '').trim();
    if (text.length < 3) { msg('اكتب المهمة الأول.', true); return; }
    var dv = $('#eDate').value || '';
    var parts = dv.split('-');
    if (parts.length !== 3) { msg('اختار التاريخ.', true); return; }
    var y = Number(parts[0]), m = Number(parts[1]), d = Number(parts[2]);
    var hour = Number($('#eHour').value), minute = Number($('#eMinute').value);
    var kind = kindNow();
    var btn = $('#eSave'); btn.disabled = true;
    try {
      if (editing) {
        var body = { op: 'edit', id: editing.id, text: text, kind: kind, hour: hour, minute: minute };
        if (kind === 'once') body.once_at = cairoToIso(y, m, d, hour, minute);
        if (kind === 'weekly') body.weekday = new Date(y, m - 1, d).getDay();
        if (kind === 'monthly') body.monthday = d;
        await YV.api('t5_jobs_set', body);
      } else {
        var b2 = { text: text, kind: kind, hour: hour, minute: minute };
        if (kind === 'once') b2.once_at = cairoToIso(y, m, d, hour, minute);
        if (kind === 'weekly') b2.weekday = new Date(y, m - 1, d).getDay();
        if (kind === 'monthly') b2.monthday = d;
        await YV.api('t5_jobs_add', b2);
      }
      var wasEdit = !!editing;
      closeEditor();
      msg(wasEdit ? 'اتحفظ التعديل.' : 'اتضافت.');
      await load();
    } catch (e) {
      msg(YV.esc(e.message || 'مقدرتش أحفظ.'), true);
    } finally { btn.disabled = false; }
  }

  async function del() {
    if (!editing) return;
    if (!confirm('تمسح «' + String(editing.title || editing.text || '').slice(0, 40) + '»؟')) return;
    try { await YV.api('t5_jobs_set', { op: 'delete', id: editing.id }); closeEditor(); msg('اتمسحت.'); await load(); }
    catch (e) { msg(YV.esc(e.message || 'مقدرتش أمسح.'), true); }
  }

  /* ---------- تحميل ---------- */
  async function load() {
    try {
      var j = await YV.api('t5_jobs_list');
      jobs = (j && j.jobs) || [];
      render();
    } catch (e) {
      if (e.needLogin) return YV.gate('التقويم مربوط بحسابك عشان تشوف مهامك وتذكيراتك.');
      msg(YV.esc(e.message || 'مش قادر أجيب المهام.'), true);
    }
  }

  async function boot() {
    try { YV.header('التقويم'); } catch (e) { }
    fillSelects();
    var t = await YV.token();
    if (!t) { YV.gate('التقويم مربوط بحسابك عشان تشوف مهامك وتذكيراتك.'); return; }
    $('#addBtn').addEventListener('click', function () { openEditor(null); });
    $('#prevBtn').addEventListener('click', function () {
      if (view === 'month') cursor = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
      else cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 7);
      render();
    });
    $('#nextBtn').addEventListener('click', function () {
      if (view === 'month') cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      else cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7);
      render();
    });
    $('#todayBtn').addEventListener('click', function () {
      var n = new Date(); cursor = view === 'month' ? startOfMonth(n) : startOfWeek(n); render();
    });
    $('#viewTabs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-view]'); if (!b) return;
      view = b.dataset.view;
      Array.prototype.forEach.call($('#viewTabs').querySelectorAll('[data-view]'), function (x) { x.classList.toggle('on', x === b); });
      var n = new Date(); cursor = view === 'month' ? startOfMonth(n) : startOfWeek(n);
      render();
    });
    $('#reloadBtn').addEventListener('click', load);
    $('#eKind').addEventListener('click', function (e) {
      var b = e.target.closest('[data-kind]'); if (!b) return; setKind(b.dataset.kind);
    });
    $('#eSave').addEventListener('click', save);
    $('#eDel').addEventListener('click', del);
    $('#mEdit').addEventListener('click', function (e) { if (e.target.id === 'mEdit' || e.target.hasAttribute('data-close')) closeEditor(); });
    document.addEventListener('click', function (e) {
      var ev = e.target.closest('.cal-ev[data-id]');
      if (ev) {
        var j = jobs.filter(function (x) { return x.id === ev.getAttribute('data-id'); })[0];
        if (j) { e.stopPropagation(); openEditor(j); }
        return;
      }
      var cell = e.target.closest('[data-day]');
      if (cell) { openEditor(null, cell.getAttribute('data-day')); return; }
      var up = e.target.closest('#upcoming .item[data-id]');
      if (up) {
        var j2 = jobs.filter(function (x) { return x.id === up.getAttribute('data-id'); })[0];
        if (j2) openEditor(j2);
      }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeEditor(); });
    await load();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
