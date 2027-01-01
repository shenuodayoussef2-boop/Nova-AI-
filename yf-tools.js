/* أدوات يوفيا: بنك الغلط / خط الزمن / ساعة المذاكرة */
(function () {
  'use strict';
  var GOLD = '#e0b25a';
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function $(s, r) { return (r || document).querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function mins(n) {
    n = Math.max(0, Math.round(Number(n) || 0));
    if (n === 0) return 'أقل من دقيقة';
    if (n === 1) return 'دقيقة واحدة';
    if (n === 2) return 'دقيقتين';
    if (n <= 10) return n + ' دقايق';
    return n + ' دقيقة';
  }
  function el(id) { return document.getElementById(id); }

  function modal() { return el('yfModal'); }
  function body() { return el('yfBody'); }
  function head(t) { var h = el('yfTitle'); if (h) h.textContent = t; }
  function open() { var m = modal(); if (m) { m.classList.add('show'); m.setAttribute('aria-hidden', 'false'); } }
  function close() { var m = modal(); if (m) { m.classList.remove('show'); m.setAttribute('aria-hidden', 'true'); } }
  function loading(txt) { body().innerHTML = '<div class="yf-empty">' + esc(txt || 'لحظة…') + '</div>'; }
  function fail(e) { body().innerHTML = '<div class="yf-empty yf-err">' + esc((e && e.message) || 'حصلت مشكلة. جرّب تاني.') + '</div>'; }
  function api(p) {
    return Promise.resolve().then(function () {
      return window.getYoviaAccessToken ? window.getYoviaAccessToken() : null;
    }).then(function (tok) {
      if (!tok) {
        try { if (window.showAuth) window.showAuth(); else location.href = '/login.html'; } catch (e) {}
        throw new Error('سجّل الدخول الأول عشان تستخدم الأدوات دي.');
      }
      return fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok },
        body: JSON.stringify(Object.assign({ mode: 'agent' }, p))
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error((j && j.error) || 'مقدرتش أنفّذ الطلب دلوقتي.');
          return j || {};
        });
      });
    });
  }
  function toastM(msg, isErr) { try { if (window.toast) window.toast(msg, isErr); } catch (e) {} }

  /* ================= بنك الغلط ================= */
  var MIS = null;
  function openMistakes() {
    head('بنك الغلط');
    open();
    loading('بيحمّل بنك الغلط…');
    api({ action: 'yf_mis_list' }).then(renderMis).catch(fail);
  }
  function streakDots(it) {
    var s = Number(it.streak || 0), h = '';
    for (var i = 0; i < 3; i++) h += '<i class="yf-dot' + (i < s ? ' on' : '') + '"></i>';
    return '<span class="yf-streak" title="محتاج ٣ إجابات صح على التوالي">' + h + '</span>';
  }
  function renderMis(d) {
    MIS = d || { items: [], stats: {} };
    var st = MIS.stats || {};
    var html = '<div class="yf-chips">'
      + '<span class="yf-chip">مفتوح <b>' + (st.open || 0) + '</b></span>'
      + '<span class="yf-chip">اتقفل <b>' + (st.closed || 0) + '</b></span>'
      + '<span class="yf-chip yf-chip-note">يوفيا بتعيد تسألك لحد ما تجاوب صح ٣ مرات</span>'
      + '</div>'
      + '<div class="yf-form">'
      + '<div class="yf-row"><input id="yfMisTopic" class="yf-in" type="text" maxlength="40" placeholder="المادة (مثال: فيزياء)"></div>'
      + '<textarea id="yfMisQ" class="yf-in" rows="2" maxlength="600" placeholder="الغلطة: اكتب السؤال اللي غلطت فيه"></textarea>'
      + '<textarea id="yfMisA" class="yf-in" rows="2" maxlength="600" placeholder="الإجابة الصح"></textarea>'
      + '<button class="yf-btn" id="yfMisAdd" type="button">ضيف للبنك</button>'
      + '</div>';
    var items = MIS.items || [];
    if (!items.length) {
      html += '<div class="yf-empty">لسه مفيش غلطات. أول ما تضيف غلطة، يوفيا مش هتسيبها — هتسألك فيها تاني وتالت لحد ما تثبت إنك فهمتها.</div>';
    } else {
      html += '<div class="yf-list">' + items.map(function (it) {
        return '<div class="yf-card' + (it.closed ? ' done' : '') + '" data-id="' + esc(it.id) + '">'
          + '<div class="yf-card-top"><span class="yf-tag">' + esc(it.topic || 'عام') + '</span>'
          + (it.closed ? '<span class="yf-ok">اتقفل ✓</span>' : streakDots(it)) + '</div>'
          + '<div class="yf-q">' + esc(it.q) + '</div>'
          + '<div class="yf-card-bot"><span class="yf-meta">صح ' + (it.right || 0) + ' · غلط ' + (it.wrong || 0) + '</span>'
          + (it.closed ? '' : '<button class="yf-btn sm" data-test="' + esc(it.id) + '" type="button">اختبرني</button>')
          + '<button class="yf-x" data-del="' + esc(it.id) + '" type="button" title="مسح">✕</button></div>'
          + '</div>';
      }).join('') + '</div>';
    }
    body().innerHTML = html;
    el('yfMisAdd').onclick = function () {
      var q = el('yfMisQ').value.trim(), a = el('yfMisA').value.trim(), tp = el('yfMisTopic').value.trim();
      if (!q || !a) { toastM('اكتب السؤال والإجابة الصح', true); return; }
      var b = el('yfMisAdd'); b.disabled = true; b.textContent = 'بيحفظ…';
      api({ action: 'yf_mis_add', q: q, a: a, topic: tp }).then(function (r) { toastM('الغلطة اتسجلت'); renderMis({ items: r.items, stats: countMis(r.items) }); })
        .catch(function (e) { b.disabled = false; b.textContent = 'ضيف للبنك'; toastM((e && e.message) || 'مقدرتش أحفظ', true); });
    };
    Array.prototype.forEach.call(body().querySelectorAll('[data-test]'), function (btn) {
      btn.onclick = function () { startTest(btn.getAttribute('data-test')); };
    });
    Array.prototype.forEach.call(body().querySelectorAll('[data-del]'), function (btn) {
      btn.onclick = function () {
        api({ action: 'yf_mis_del', id: btn.getAttribute('data-del') }).then(function (r) { renderMis({ items: r.items, stats: countMis(r.items) }); }).catch(function () { toastM('مقدرتش أمسح', true); });
      };
    });
  }
  function countMis(items) {
    items = items || [];
    return { total: items.length, open: items.filter(function (i) { return !i.closed; }).length, closed: items.filter(function (i) { return i.closed; }).length };
  }
  function startTest(id) {
    var it = (MIS.items || []).filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    body().innerHTML = '<div class="yf-test">'
      + '<div class="yf-card-top"><span class="yf-tag">' + esc(it.topic || 'عام') + '</span>' + streakDots(it) + '</div>'
      + '<div class="yf-q big">' + esc(it.q) + '</div>'
      + '<textarea id="yfAns" class="yf-in" rows="3" placeholder="اكتب إجابتك…"></textarea>'
      + '<div class="yf-actions"><button class="yf-btn" id="yfAnsGo" type="button">تأكيد الإجابة</button><button class="yf-btn ghost" id="yfAnsBack" type="button">رجوع</button></div>'
      + '<div id="yfAnsOut" class="yf-out"></div></div>';
    el('yfAnsBack').onclick = openMistakes;
    el('yfAnsGo').onclick = function () {
      var ans = el('yfAns').value.trim();
      if (!ans) { toastM('اكتب إجابتك الأول', true); return; }
      var b = el('yfAnsGo'); b.disabled = true; b.textContent = 'بيصحح…';
      api({ action: 'yf_mis_check', id: id, answer: ans }).then(function (r) {
        var it2 = r.item || {};
        var out = el('yfAnsOut');
        out.className = 'yf-out ' + (r.ok ? 'good' : 'bad');
        out.innerHTML = '<div class="yf-res">' + (r.ok ? 'صح ✓' : 'لسه غلط ✕') + '</div>'
          + (r.note ? '<div class="yf-note">' + esc(r.note) + '</div>' : '')
          + (it2.closed ? '<div class="yf-note">الغلطة دي اتقفلت — جاوبت صح ٣ مرات.</div>' : '<div class="yf-note">محتاج ' + (3 - Number(it2.streak || 0)) + ' إجابة صح كمان عشان تتقفل.</div>');
        b.disabled = false; b.textContent = 'تأكيد الإجابة';
        if (r.stats) MIS.stats = r.stats;
        setTimeout(function () { openMistakes(); }, 1800);
      }).catch(function (e) { b.disabled = false; b.textContent = 'تأكيد الإجابة'; toastM((e && e.message) || 'مقدرتش أصحح', true); });
    };
  }

  /* ================= خط الزمن ================= */
  var TIME = [];
  function openTimeline() {
    head('خط الزمن');
    open();
    loading('بجمع الأيام اللي فاتت…');
    api({ action: 'yf_time_list' }).then(function (d) { TIME = (d && d.events) || []; renderTime(); }).catch(fail);
  }
  function monthKey(ts) { var d = new Date(ts); return d.getFullYear() + '-' + d.getMonth(); }
  function dayStr(ts) { var d = new Date(ts); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function renderTime() {
    var q = (el('yfTSearch') && el('yfTSearch').value || '').trim().toLowerCase();
    var mk = (el('yfTMonth') && el('yfTMonth').value || '');
    var list = TIME.filter(function (e) {
      if (mk && monthKey(e.at) !== mk) return false;
      if (!q) return true;
      return (String(e.title || '') + ' ' + String(e.detail || '') + ' ' + String(e.kind || '')).toLowerCase().indexOf(q) > -1;
    });
    var months = {};
    TIME.forEach(function (e) { months[monthKey(e.at)] = true; });
    var opts = '<option value="">كل الشهور</option>' + Object.keys(months).sort().reverse().map(function (k) {
      var p = k.split('-');
      return '<option value="' + k + '"' + (mk === k ? ' selected' : '') + '>' + MONTHS[Number(p[1])] + ' ' + p[0] + '</option>';
    }).join('');
    var html = '<div class="yf-form">'
      + '<input id="yfTTitle" class="yf-in" type="text" maxlength="120" placeholder="ضيف حاجة حصلت (مثال: خلّصت مشروع الفيزياء)">'
      + '<button class="yf-btn" id="yfTAdd" type="button">سجّلها</button>'
      + '</div>'
      + '<div class="yf-row yf-filters"><input id="yfTSearch" class="yf-in" type="text" placeholder="دوّر… (مثال: كنت بعمل إيه في نوفمبر؟)" value="' + esc(q) + '"><select id="yfTMonth" class="yf-in">' + opts + '</select></div>';
    if (!list.length) {
      html += '<div class="yf-empty">' + (TIME.length ? 'مفيش حاجة بالفلتر ده. جرّب كلمة تانية.' : 'خط الزمن فاضي لسه. كل حاجة بتعملها في يوفيا بتتسجل هنا لوحدها — وأي حاجة تحب تضيفها بإيدك، ضيفها.') + '</div>';
    } else {
      var cur = null, openWrap = false;
      html += '<div class="yf-timeline">';
      list.forEach(function (e) {
        var k = monthKey(e.at);
        if (k !== cur) {
          if (openWrap) html += '</div>';
          html += '<div class="yf-month"><span>' + MONTHS[Number(k.split('-')[1])] + ' ' + k.split('-')[0] + '</span></div><div class="yf-month-items">';
          cur = k; openWrap = true;
        }
        html += '<div class="yf-ev"><i class="yf-ev-dot"></i><div class="yf-ev-main">'
          + '<div class="yf-ev-title">' + esc(e.title) + '</div>'
          + (e.detail ? '<div class="yf-ev-detail">' + esc(e.detail) + '</div>' : '')
          + '<div class="yf-ev-meta">' + esc(e.kind || '') + ' · ' + dayStr(e.at) + '</div></div>'
          + '<button class="yf-x" data-tdel="' + esc(e.id) + '" type="button" title="مسح">✕</button></div>';
      });
      if (openWrap) html += '</div>';
      html += '</div>';
    }
    body().innerHTML = html;
    el('yfTAdd').onclick = function () {
      var t = el('yfTTitle').value.trim();
      if (!t) { toastM('اكتب اللي حصل', true); return; }
      api({ action: 'yf_time_add', title: t }).then(function (r) { TIME = r.events || TIME; renderTime(); toastM('اتسجلت في خط الزمن'); }).catch(function (e) { toastM((e && e.message) || 'مقدرتش أسجل', true); });
    };
    el('yfTSearch').oninput = function () { var v = el('yfTSearch').value; renderTime(); var s = el('yfTSearch'); s.value = v; s.focus(); };
    el('yfTMonth').onchange = renderTime;
    Array.prototype.forEach.call(body().querySelectorAll('[data-tdel]'), function (b) {
      b.onclick = function () { api({ action: 'yf_time_del', id: b.getAttribute('data-tdel') }).then(function (r) { TIME = r.events || []; renderTime(); }).catch(function () {}); };
    });
  }
  function logEvent(title, detail, kind) {
    try { api({ action: 'yf_time_log', title: title, detail: detail, kind: kind }).catch(function () {}); } catch (e) {}
  }
  window.yfLogEvent = logEvent;

  /* ================= ساعة المذاكرة ================= */
  var ST = { active: null, minutes: 0, tickId: null, nextAskAt: 0, asking: false, sessions: [] };
  var ASK_EVERY_SEC = 360; // سؤال كل ٦ دقايق مذاكرة
  var ANSWER_SEC = 90;

  function secs() { return ST.active ? Math.floor((Date.now() - Number(ST.active.startedAt || Date.now())) / 1000) : 0; }
  function remaining() { return ST.active ? Math.max(0, Number(ST.active.minutes || 0) * 60 - secs()) : 0; }
  function clockStr(s) { return pad(Math.floor(s / 60)) + ':' + pad(s % 60); }

  function openStudy() {
    head('ساعة المذاكرة');
    open();
    loading('لحظة…');
    api({ action: 'yf_study_get' }).then(function (d) {
      ST.active = d.active || null; ST.minutes = Number(d.minutes || 0); ST.sessions = d.sessions || [];
      renderStudy();
      if (ST.active) startTicker();
    }).catch(fail);
  }

  function renderStudy() {
    if (!ST.active) {
      body().innerHTML = '<div class="yf-form">'
        + '<div class="yf-hint">قبل ما تبدأ: اكتب المادة (أو الصق جزء منها) وحدد المدة. الساعة بتبدأ، ويوفيا بتسألك سؤال من المادة كل شوية — لو مردتش، الساعة بتقف وتقولك ترجع.</div>'
        + '<textarea id="yfStTopic" class="yf-in" rows="3" maxlength="2500" placeholder="المادة… (مثال: فصل الكهربية الساكنة — قانون كولوم والمجال الكهربي)"></textarea>'
        + '<div class="yf-row"><select id="yfStMin" class="yf-in"><option value="25">٢٥ دقيقة</option><option value="50">٥٠ دقيقة</option><option value="90">٩٠ دقيقة</option><option value="15">١٥ دقيقة</option></select>'
        + '<button class="yf-btn" id="yfStStart" type="button">ابدأ المذاكرة</button></div>'
        + '<div class="yf-meta" style="margin-top:6px">إجمالي مذاكرتك: ' + (ST.minutes ? mins(ST.minutes) : 'لسه مفيش مذاكرة') + '</div>'
        + '</div>';
      el('yfStStart').onclick = function () {
        var tp = el('yfStTopic').value.trim();
        if (!tp) { toastM('اكتب المادة الأول', true); return; }
        var b = el('yfStStart'); b.disabled = true; b.textContent = 'بجهّز الأسئلة…';
        api({ action: 'yf_study_start', topic: tp, minutes: Number(el('yfStMin').value) }).then(function (r) {
          ST.active = r.active; ST.nextAskAt = ASK_EVERY_SEC; renderStudy(); startTicker();
          toastM('يلا بينا — الساعة بتمشي');
        }).catch(function (e) { b.disabled = false; b.textContent = 'ابدأ المذاكرة'; toastM((e && e.message) || 'مقدرتش أبدأ', true); });
      };
      return;
    }
    var a = ST.active;
    body().innerHTML = '<div class="yf-clock-wrap">'
      + '<div class="yf-clock" id="yfClock">' + clockStr(remaining()) + '</div>'
      + '<div class="yf-clock-sub">' + esc(a.topic || '') + '</div>'
      + '<div class="yf-bar"><i id="yfBar" style="width:' + Math.min(100, Math.round(100 * (1 - remaining() / (Number(a.minutes || 1) * 60)))) + '%"></i></div>'
      + '<div class="yf-chips"><span class="yf-chip">صح <b id="yfRight">' + (a.right || 0) + '</b></span>'
      + '<span class="yf-chip">غلط <b id="yfWrong">' + (a.wrong || 0) + '</b></span>'
      + '<span class="yf-chip yf-chip-note">سؤال كل ٦ دقايق · باقي ' + Math.max(0, (a.qs || []).length - Number(a.idx || 0)) + ' سؤال</span></div>'
      + '<div class="yf-actions"><button class="yf-btn" id="yfAskNow" type="button">اسألني دلوقتي</button><button class="yf-btn ghost" id="yfStop" type="button">وقّف الساعة</button></div>'
      + '<div id="yfQBox"></div></div>';
    el('yfAskNow').onclick = function () { askNow(false); };
    el('yfStop').onclick = function () { stopStudy('وقفتها بنفسك'); };
    startTicker();
  }

  function startTicker() {
    if (ST.tickId) return;
    ST.tickId = setInterval(function () {
      if (!ST.active) { clearInterval(ST.tickId); ST.tickId = null; return; }
      var c = el('yfClock');
      var r = remaining();
      if (c) { c.textContent = clockStr(r); var bar = el('yfBar'); if (bar) bar.style.width = Math.min(100, Math.round(100 * (1 - r / (Number(ST.active.minutes || 1) * 60)))) + '%'; }
      updatePill();
      if (r <= 0) { stopStudy('خلصت المدة'); return; }
      if (!ST.asking && secs() >= ST.nextAskAt) askNow(true);
    }, 1000);
    updatePill();
  }

  function askNow(auto) {
    if (!ST.active || ST.asking) return;
    ST.asking = true;
    api({ action: 'yf_study_ask' }).then(function (r) {
      var box = el('yfQBox');
      if (!box) { ST.asking = false; return; }
      var left = ANSWER_SEC;
      box.innerHTML = '<div class="yf-qcard"><div class="yf-qcard-top"><span class="yf-tag">سؤال ' + (Number(r.idx || 0) + 1) + ' من ' + r.total + '</span><span class="yf-askleft" id="yfAskLeft">' + left + ' ثانية</span></div>'
        + '<div class="yf-q">' + esc(r.q) + '</div>'
        + '<textarea id="yfStAns" class="yf-in" rows="2" placeholder="إجابتك…"></textarea>'
        + '<div class="yf-actions"><button class="yf-btn" id="yfStGo" type="button">تأكيد</button><button class="yf-btn ghost" id="yfStSkip" type="button">مش عارف</button></div>'
        + '<div id="yfStOut" class="yf-out"></div></div>';
      var t = setInterval(function () {
        left--;
        var l = el('yfAskLeft');
        if (l) l.textContent = left + ' ثانية';
        if (left <= 0) {
          clearInterval(t);
          if (ST.asking) { ST.asking = false; stopStudy('مردتش على السؤال'); }
        }
      }, 1000);
      function done(ans) {
        clearInterval(t);
        var b = el('yfStGo'); if (b) { b.disabled = true; b.textContent = 'بيصحح…'; }
        api({ action: 'yf_study_answer', answer: ans || 'مش عارف' }).then(function (res) {
          ST.asking = false;
          var out = el('yfStOut');
          if (out) {
            out.className = 'yf-out ' + (res.ok ? 'good' : 'bad');
            out.innerHTML = '<div class="yf-res">' + (res.ok ? 'صح ✓' : 'غلط ✕') + '</div>' + (res.note ? '<div class="yf-note">' + esc(res.note) + '</div>' : '');
          }
          if (ST.active) { ST.active.right = res.right; ST.active.wrong = res.wrong; ST.active.idx = (Number(r.idx || 0) + 1); }
          var rr = el('yfRight'), ww = el('yfWrong');
          if (rr) rr.textContent = res.right; if (ww) ww.textContent = res.wrong;
          ST.nextAskAt = secs() + ASK_EVERY_SEC;
          if (!res.ok) {
            // غلط: الساعة بتقف لحد ما ترجع
            setTimeout(function () { stopStudy('غلطت في سؤال'); }, 1600);
          } else {
            setTimeout(function () { var b2 = el('yfQBox'); if (b2) b2.innerHTML = ''; }, 1800);
          }
        }).catch(function (e) { ST.asking = false; toastM((e && e.message) || 'مقدرتش أصحح', true); });
      }
      el('yfStGo').onclick = function () { var v = el('yfStAns').value.trim(); if (!v) { toastM('اكتب إجابتك', true); return; } done(v); };
      el('yfStSkip').onclick = function () { done('مش عارف'); };
    }).catch(function (e) { ST.asking = false; toastM((e && e.message) || 'مقدرتش أسأل', true); });
  }

  function stopStudy(reason) {
    if (!ST.active) return;
    var mins = Math.max(1, Math.round(secs() / 60));
    var a = ST.active;
    ST.active = null; ST.asking = false;
    if (ST.tickId) { clearInterval(ST.tickId); ST.tickId = null; }
    hidePill();
    api({ action: 'yf_study_stop', minutes: mins }).then(function (r) { ST.minutes = Number(r.minutes || 0); ST.sessions = r.sessions || []; }).catch(function () {});
    body().innerHTML = '<div class="yf-stopcard"><div class="yf-stop-title">الساعة وقفت</div>'
      + '<div class="yf-stop-why">' + esc(reason || '') + '</div>'
      + '<div class="yf-meta">مذاكرة ' + mins(mins) + ' · صح ' + (a.right || 0) + ' · غلط ' + (a.wrong || 0) + '</div>'
      + '<div class="yf-hint">ارجع كمّل لما تكون جاهز — المادة والأسئلة محفوظة.</div>'
      + '<button class="yf-btn" id="yfAgain" type="button">ابدأ من جديد</button></div>';
    el('yfAgain').onclick = function () { ST.active = null; renderStudy(); };
    toastM('الساعة وقفت — ' + reason);
  }

  /* شريط صغير بيبان بره المودال لما الساعة شغالة */
  function pill() { var p = el('yfPill'); return p; }
  function updatePill() {
    var p = pill(); if (!p) return;
    var m = modal();
    if (!ST.active || (m && m.classList.contains('show'))) { p.hidden = true; return; }
    p.hidden = false;
    p.innerHTML = '<span class="yf-pill-ic">⏱</span><span id="yfPillT">' + clockStr(remaining()) + '</span>';
  }
  function hidePill() { var p = pill(); if (p) p.hidden = true; }

  /* ربط */
  window.openYfMistakes = openMistakes;
  window.openYfTimeline = openTimeline;
  window.openYfStudy = openStudy;

  document.addEventListener('DOMContentLoaded', function () {
    var m = modal();
    if (m) {
      m.addEventListener('click', function (e) { if (e.target === m) close(); });
      var x = el('yfClose'); if (x) x.onclick = close;
    }
    var p = pill();
    if (p) p.onclick = function () { openStudy(); };
    // استكمال ساعة شغالة بعد تحديث الصفحة
    try {
      api({ action: 'yf_study_get' }).then(function (d) {
        if (d && d.active) { ST.active = d.active; ST.minutes = Number(d.minutes || 0); ST.nextAskAt = secs() + ASK_EVERY_SEC; startTicker(); }
      }).catch(function () {});
    } catch (e) {}
  });
})();
