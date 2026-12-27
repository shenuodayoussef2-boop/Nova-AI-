/* إدارة المصنع — قرار إنتاج بالفلوس من بيانات المستخدم نفسه (كل الحساب في المتصفح) */
(function () {
  'use strict';
  var v = document.getElementById('factoryView');
  if (!v || !window.YvFactory) return;
  var F = window.YvFactory;
  var tabsEl = document.getElementById('fcTabs');
  var bodyEl = document.getElementById('fcBody');
  var TYPES = { production: 'سجل إنتاج', cost: 'تكلفة منتجات', orders: 'طلبيات', inventory: 'مخزون', maintenance: 'صيانة وتوقفات', sensors: 'قراءات حساسات' };
  var state = { tab: 'overview', data: {} };
  var cur = 'production';
  var picked = false; // المستخدم اختار النوع بإيده؟ لو لأ، بنمشي على اللي اكتشفناه

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function n(x, d) {
    if (x == null || x === '') return '—';
    var v = Number(x);
    if (!isFinite(v)) return '—';
    try { return v.toLocaleString('ar-EG', { maximumFractionDigits: d == null ? 1 : d }); } catch (e) { return String(v); }
  }
  function egp(x) { return x == null ? '—' : n(x, 0) + ' جنيه'; }

  function storeKey() {
    try { if (typeof dataStorageKey === 'function') return dataStorageKey() + '.factory'; } catch (e) {}
    return 'Yovia.factory.v1';
  }
  function save() { try { localStorage.setItem(storeKey(), JSON.stringify(state.data)); } catch (e) {} }
  function load() {
    try { var raw = localStorage.getItem(storeKey()); state.data = raw ? (JSON.parse(raw) || {}) : {}; } catch (e) { state.data = {}; }
  }
  function ds(t) { return state.data[t] || null; }
  function rows(t) { var d = ds(t); return d && Array.isArray(d.rows) ? d.rows : []; }

  function addText(name, text) {
    var p = F.parseCSV(text);
    if (!p.rows.length) return { ok: false, error: 'مفيش صفوف في النص ده' };
    var type = F.detectType(p.headers);
    if (!type) return { ok: false, error: 'مش عارف نوع البيانات من الأعمدة: ' + p.headers.join(' · ') };
    state.data[type] = { name: name || (TYPES[type] || type), rows: p.rows, headers: p.headers, at: Date.now() };
    save();
    return { ok: true, type: type, rows: p.rows.length };
  }

  function kpi(label, value, sub, cls) {
    return '<div class="fc-kpi' + (cls ? ' ' + cls : '') + '"><b>' + value + '</b><span>' + label + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  }
  function card(title, inner) { return '<div class="fc-card"><h3>' + title + '</h3>' + inner + '</div>'; }
  function empty(what) {
    return '<div class="ap-note info">محتاج بيانات ' + esc(what) + ' عشان أحسب ده. روح تبويب «البيانات» والزق CSV أو ارفع ملف.</div>';
  }

  /* ---------- التبويبات ---------- */
  function renderOverview() {
    var P = rows('production').length ? F.production(rows('production')) : null;
    var O = rows('orders').length ? F.orders(rows('orders')) : null;
    var I = rows('inventory').length ? F.inventory(rows('inventory'), {}) : null;
    var C = rows('cost').length ? F.trueCost(rows('cost'), {}) : null;
    var M = rows('maintenance').length ? F.maintenance(rows('maintenance'), 7) : null;
    if (!P && !O && !I && !C) return empty('إنتاج أو طلبيات أو مخزون');
    var html = '<div class="fc-grid">';
    if (P) {
      html += kpi('إنتاج / يوم', n(P.avgPerDay, 1), 'على ' + n(P.days, 0) + ' يوم مسجّل');
      html += kpi('هدر', P.wastePct == null ? '—' : n(P.wastePct, 1) + '%', n(P.wasteQty, 0) + ' وحدة', P.wastePct > 5 ? 'bad' : 'ok');
    }
    if (O && O.totalProfit != null) html += kpi('ربح الطلبيات', egp(O.totalProfit), n(O.withProfit, 0) + ' طلبية محسوبة', O.lossMaking ? 'bad' : 'ok');
    if (I && I.totalValue != null) html += kpi('قيمة المخزون', egp(I.totalValue), n(I.low.length, 0) + ' تحت حد الطلب');
    if (C && C.lossMaking.length) html += kpi('منتج بيتباع بخسارة', n(C.lossMaking.length, 0), C.lossMaking.map(function (x) { return x.name; }).slice(0, 3).join(' · '), 'bad');
    if (M && M.high.length) html += kpi('ماكينة في خطر (٧ أيام)', n(M.high.length, 0), M.high.map(function (x) { return x.machine; }).slice(0, 2).join(' · '), 'bad');
    html += '</div>';
    html += card('الملفات المحمّلة', listData());
    return html;
  }

  function renderToday() {
    if (!rows('production').length) return empty('سجل الإنتاج');
    var P = F.production(rows('production'));
    var O = rows('orders').length ? F.orders(rows('orders')) : null;
    var I = rows('inventory').length ? F.inventory(rows('inventory'), {}) : null;
    var D = F.todayDecision(P, O, I);
    var html = '<div class="fc-grid">';
    html += kpi('بتنتج / يوم', n(D.producePerDay, 1), 'من سجل الإنتاج');
    html += kpi('بتبيع / يوم', D.sellKnown ? n(D.sellPerDay, 1) : 'مش معروف', D.sellKnown ? 'من الطلبيات' : 'محتاج بيانات طلبيات');
    html += kpi('المخزون يكفي', D.daysLeft == null ? '—' : n(D.daysLeft, 1) + ' يوم', D.daysLeft == null ? 'محتاج بيانات مخزون' : 'بمعدل البيع الحالي', D.daysLeft != null && D.daysLeft < 7 ? 'bad' : '');
    if (D.gap != null) html += kpi('الفارق', n(D.gap, 1), D.gap > 0 ? 'بتنتج أكتر مما بتبيع' : 'بتبيع أكتر مما بتنتج', D.gap > 0 ? 'warn' : 'ok');
    html += '</div>';
    if (!D.queue.length) {
      html += '<div class="ap-note info">مفيش طلبيات محسوبة. ضيف ملف «طلبيات» فيه السعر والتكلفة والساعات عشان أقولك كل طلبية تتنفذ ولا تتأجل.</div>';
      return html;
    }
    html += card('جدول الطلبيات — الأعلى ربح/ساعة الأول',
      '<div class="fc-tbl"><table><thead><tr><th>الطلبية</th><th>ربح</th><th>ربح/ساعة</th><th>غرامة تأجيل</th><th>بعد الغرامة</th><th>القرار</th></tr></thead><tbody>' +
      D.queue.map(function (o) {
        return '<tr class="' + (o.verdict === 'تتأجل' ? 'bad' : '') + '"><td>' + esc(o.id) + '</td><td>' + egp(o.profit) + '</td><td>' + egp(o.perHour) + '</td><td>' + egp(o.penalty) + '</td><td><b>' + egp(o.net) + '</b></td><td><span class="fc-pill ' + (o.verdict === 'تتأجل' ? 'bad' : 'ok') + '">' + o.verdict + '</span></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="fc-note">' + n(D.doNow, 0) + ' طلبية تتنفذ، ' + n(D.postpone, 0) + ' تتأجل (اللي ربحها بعد الغرامة سالب). الترتيب بربح الساعة، لأنها اللي بتحدد تستخدم الخط في إيه.</p>');
    return html;
  }

  function renderWaste() {
    if (!rows('production').length) return empty('سجل الإنتاج');
    var P = F.production(rows('production'));
    var html = '<div class="fc-grid">';
    html += kpi('هدر', P.wastePct == null ? '—' : n(P.wastePct, 1) + '%', n(P.wasteQty, 0) + ' وحدة من ' + n(P.totalQty, 0), P.wastePct > 5 ? 'bad' : 'ok');
    if (P.hours) html += kpi('ساعات تشغيل', n(P.hours, 1), 'وحدة/ساعة: ' + n(P.totalQty / P.hours, 1));
    if (P.energy) html += kpi('كهرباء', n(P.energy, 0), P.hours ? ('لكل ساعة: ' + n(P.energy / P.hours, 1)) : '');
    html += '</div>';
    var daily = P.daily.slice(-10);
    if (daily.length) {
      var max = Math.max.apply(null, daily.map(function (d) { return d.waste; }).concat([1]));
      html += card('الهدر يوم بيوم (آخر ' + n(daily.length, 0) + ' يوم)',
        '<div class="fc-bars">' + daily.map(function (d) {
          var h = Math.round((d.waste / max) * 100);
          return '<div class="fc-bar"><i style="height:' + Math.max(h, 2) + '%"></i><span>' + esc(d.day.slice(5)) + '</span><em>' + n(d.waste, 0) + '</em></div>';
        }).join('') + '</div>' +
        '<p class="fc-note">أعلى يوم هدر: ' + esc(daily.slice().sort(function (a, b) { return b.waste - a.waste; })[0].day) + '. لو الهدر مركّز في يوم واحد، المشكلة في الوردية أو الخط مش في الخامة.</p>');
    }
    return html;
  }

  function renderMaintenance() {
    if (!rows('maintenance').length) return empty('صيانة وتوقفات');
    var M = F.maintenance(rows('maintenance'), 7);
    var html = '<div class="fc-grid">' + kpi('ماكينة مسجّلة', n(M.list.length, 0), n(M.high.length, 0) + ' في خطر خلال ٧ أيام', M.high.length ? 'bad' : 'ok') + '</div>';
    html += card('احتمال التوقف خلال ٧ أيام',
      '<div class="fc-tbl"><table><thead><tr><th>الماكينة</th><th>مرات التوقف</th><th>إجمالي التوقف</th><th>متوسط المرة</th><th>آخر توقف قبل</th><th>الخطر</th></tr></thead><tbody>' +
      M.list.map(function (x) {
        return '<tr><td>' + esc(x.machine) + '</td><td>' + n(x.stops, 0) + '</td><td>' + n(x.downtime, 1) + '</td><td>' + n(x.avgPerStop, 1) + '</td><td>' + (x.daysSinceLast == null ? '—' : n(x.daysSinceLast, 0) + ' يوم') + '</td><td><span class="fc-pill ' + (x.risk === 'عالية' ? 'bad' : (x.risk === 'متوسطة' ? 'warn' : 'ok')) + '">' + x.risk + '</span></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="fc-note">الخطر محسوب من تكرار التوقف في السجل نفسه (ماكينة اتوقفت مرتين أو أكتر وقريب = خطر عالي). مفيش تخمين من برّه.</p>');
    return html;
  }

  function renderInventory() {
    if (!rows('inventory').length) return empty('مخزون');
    var I = F.inventory(rows('inventory'), {});
    var html = '<div class="fc-grid">';
    html += kpi('قيمة المخزون', egp(I.totalValue), n(I.list.length, 0) + ' صنف');
    html += kpi('صنف تحت حد الطلب', n(I.low.length, 0), I.low.slice(0, 2).map(function (x) { return x.name; }).join(' · '), I.low.length ? 'bad' : 'ok');
    html += '</div>';
    html += card('الأصناف',
      '<div class="fc-tbl"><table><thead><tr><th>الصنف</th><th>المخزون</th><th>حد الطلب</th><th>القيمة</th><th>كمية مقترحة</th></tr></thead><tbody>' +
      I.list.map(function (x) {
        return '<tr class="' + (x.suggested ? 'bad' : '') + '"><td>' + esc(x.name) + '</td><td>' + n(x.qty, 0) + '</td><td>' + n(x.reorder, 0) + '</td><td>' + egp(x.value) + '</td><td>' + (x.suggested ? '<b>' + n(x.suggested, 0) + '</b>' : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="fc-note">الكمية المقترحة = تكفي لحد الطلب مرتين. بتظهر بس لما المخزون ينزل تحت حد الطلب.</p>');
    return html;
  }

  function renderCost() {
    if (!rows('cost').length) return empty('تكلفة المنتجات');
    var C = F.trueCost(rows('cost'), {});
    var html = '<div class="fc-grid">';
    html += kpi('منتجات محسوبة', n(C.withMargin, 0), 'من ' + n(C.rows, 0));
    html += kpi('بتتباع بخسارة', n(C.lossMaking.length, 0), C.lossMaking.slice(0, 2).map(function (x) { return x.name; }).join(' · '), C.lossMaking.length ? 'bad' : 'ok');
    if (C.best) html += kpi('أعلى هامش', n(C.best.margin, 1) + '%', C.best.name, 'ok');
    html += '</div>';
    html += card('الهامش لكل منتج',
      '<div class="fc-tbl"><table><thead><tr><th>المنتج</th><th>التكلفة</th><th>سعر البيع</th><th>الهامش</th></tr></thead><tbody>' +
      C.list.map(function (x) {
        return '<tr class="' + (x.margin != null && x.margin < 0 ? 'bad' : '') + '"><td>' + esc(x.name) + '</td><td>' + egp(x.cost) + '</td><td>' + egp(x.price) + '</td><td>' + (x.margin == null ? '—' : '<b>' + n(x.margin, 1) + '%</b>') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="fc-note">الهامش = (السعر − التكلفة) ÷ السعر. أي منتج تحت الصفر بيخسرك فلوس مع كل قطعة بتبيعها.</p>');
    return html;
  }

  function listData() {
    var keys = Object.keys(TYPES).filter(function (t) { return ds(t); });
    if (!keys.length) return '<p class="fc-note">مفيش ملفات لسه. الزق CSV أو ارفع ملف من تبويب «البيانات».</p>';
    return '<div class="fc-files">' + keys.map(function (t) {
      var d = ds(t);
      return '<div class="fc-file"><b>' + esc(TYPES[t]) + '</b><span>' + esc(d.name || '') + ' · ' + n((d.rows || []).length, 0) + ' صف</span><button class="fc-x" type="button" data-fc-del="' + t + '">مسح</button></div>';
    }).join('') + '</div>';
  }

  function renderData() {
    var html = '<div class="fc-pick">' + Object.keys(TYPES).map(function (t) {
      return '<button class="fc-chip' + (cur === t ? ' on' : '') + '" type="button" data-fc-type="' + t + '">' + TYPES[t] + '</button>';
    }).join('') + '</div>' +
      '<p class="fc-note">النوع المختار: <b>' + TYPES[cur] + '</b>. لو الملف فيه نوع تاني، غيّر النوع من فوق قبل الإضافة — أو سيبه وأنا هحاول أعرف لوحدي.</p>' +
      '<div class="fc-in"><textarea id="fcPaste" placeholder="الزق CSV هنا — أول سطر أسماء الأعمدة (مثال: التاريخ,المنتج,الكمية,الهدر)"></textarea>' +
      '<div class="fc-inrow"><label class="fc-upload">ارفع ملف CSV<input type="file" id="fcFile" accept=".csv,.txt" multiple hidden></label>' +
      '<button class="ap-btn gold" id="fcAdd" type="button">أضف البيانات</button></div><div id="fcMsg"></div></div>' +
      card('الملفات المحمّلة', listData()) +
      '<p class="fc-note">الملفات بتتحسب وبتتحفظ على جهازك جوه حسابك — مفيش رفع للسيرفر، ومحدش بيشوفها غيرك.</p>';
    return html;
  }

  function render() {
    Array.prototype.forEach.call(tabsEl.querySelectorAll('[data-fc-tab]'), function (b) { b.classList.toggle('on', b.dataset.fcTab === state.tab); });
    var map = { overview: renderOverview, today: renderToday, waste: renderWaste, maint: renderMaintenance, inv: renderInventory, cost: renderCost, data: renderData };
    bodyEl.innerHTML = (map[state.tab] || renderOverview)();
    wire();
  }

  function wire() {
    var add = document.getElementById('fcAdd');
    if (add) add.addEventListener('click', function () {
      var msg = document.getElementById('fcMsg');
      var ta = document.getElementById('fcPaste');
      var text = (ta && ta.value || '').trim();
      if (!text) { if (msg) msg.innerHTML = '<div class="ap-note err">الزق بيانات أو ارفع ملف الأول.</div>'; return; }
      var p = F.parseCSV(text);
      var detected = F.detectType(p.headers);
      var useType = picked ? cur : (detected || cur);
      if (!detected && !useType) { msg.innerHTML = '<div class="ap-note err">مش عارف نوع البيانات — اختار النوع من فوق.</div>'; return; }
      state.data[useType] = { name: TYPES[useType] + ' — لصق', rows: p.rows, headers: p.headers, at: Date.now() };
      picked = false;
      save();
      if (ta) ta.value = '';
      render();
      if (msg) msg.innerHTML = '<div class="ap-note info">اتضاف ' + p.rows.length + ' صف كـ«' + TYPES[useType] + '»' + (detected && detected !== useType ? ' (كنت مختار ' + TYPES[useType] + ')' : '') + '.</div>';
      setTimeout(function () { var m2 = document.getElementById('fcMsg'); if (m2) m2.innerHTML = ''; }, 4000);
    });
    var file = document.getElementById('fcFile');
    if (file) file.addEventListener('change', function () {
      var files = Array.prototype.slice.call(file.files || []);
      var done = 0, report = [];
      files.forEach(function (f) {
        var rd = new FileReader();
        rd.onload = function () {
          var p = F.parseCSV(rd.result);
          var t = picked ? cur : (F.detectType(p.headers) || cur);
          if (!t) { report.push(f.name + ': نوع غير معروف'); done++; if (done === files.length) render(); return; }
          state.data[t] = { name: f.name, rows: p.rows, headers: p.headers, at: Date.now() };
          report.push(f.name + ' → ' + TYPES[t] + ' (' + p.rows.length + ' صف)');
          done++;
          if (done === files.length) { save(); render(); var m = document.getElementById('fcMsg'); if (m) m.innerHTML = '<div class="ap-note info">' + report.map(esc).join('<br>') + '</div>'; }
        };
        rd.readAsText(f);
      });
    });
    Array.prototype.forEach.call(bodyEl.querySelectorAll('[data-fc-del]'), function (b) {
      b.addEventListener('click', function () { delete state.data[b.dataset.fcDel]; save(); render(); });
    });
  }

  tabsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-fc-tab]'); if (!b) return;
    state.tab = b.dataset.fcTab; render();
  });
  bodyEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-fc-type]'); if (!b) return;
    cur = b.dataset.fcType; picked = true; render();
  });

  window.openFactory = function () {
    load();
    v.hidden = false;
    document.body.classList.add('fc-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'إدارة المصنع';
    if (s) s.textContent = 'قرار إنتاج بالفلوس';
    render();
  };
  window.closeFactory = function () {
    v.hidden = true;
    document.body.classList.remove('fc-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'محادثة جديدة';
    if (s) s.textContent = 'جاهز للمساعدة';
  };
  var x = document.getElementById('fcClose'); if (x) x.addEventListener('click', function () { window.closeFactory(); });
})();
