/* اللوحة — نظرة سريعة على شغل المستخدم جوه يوفيا (أرقام حقيقية من حسابه) */
(function () {
  'use strict';
  var v = document.getElementById('boardView');
  if (!v) return;
  var grid = document.getElementById('bdGrid');
  var lists = document.getElementById('bdLists');
  var when = document.getElementById('bdWhen');

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function num(n) { try { return Number(n || 0).toLocaleString('ar-EG'); } catch (e) { return String(n || 0); } }
  function t(ms) { try { return new Date(ms).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }

  function tile(icon, label, value, sub, cls) {
    return '<div class="bd-tile' + (cls ? ' ' + cls : '') + '"><span class="bd-ic">' + icon + '</span>' +
      '<div class="bd-tv"><b>' + value + '</b><span>' + label + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div></div>';
  }

  async function token() {
    try { if (typeof window.getYoviaAccessToken === 'function') { var tk = await window.getYoviaAccessToken(); if (tk) return tk; } } catch (e) {}
    try {
      var keys = [], i;
      for (i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      for (i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!k || k.indexOf('sb-') !== 0 || k.indexOf('-auth-token') === -1) continue;
        var raw = null; try { raw = localStorage.getItem(k) || sessionStorage.getItem(k); } catch (e) {}
        if (!raw) continue;
        var o = JSON.parse(raw), ss = o && (o.currentSession || o.session || o);
        var t2 = ss && (ss.access_token || (ss.session && ss.session.access_token));
        if (t2) return t2;
      }
    } catch (e) {}
    return null;
  }
  async function setApi(p) {
    var tk = await token();
    if (!tk) throw new Error('سجّل الدخول الأول');
    var r = await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify(Object.assign({ mode: 'agent' }, p)) });
    var j = null; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((j && j.error) || ('HTTP ' + r.status));
    return j || {};
  }
  async function planApi(action, body) {
    var tk = await token();
    var h = { 'Content-Type': 'application/json' };
    if (tk) h.Authorization = 'Bearer ' + tk;
    var r = await fetch('/api/plan?action=' + action, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
    var d = null; try { d = await r.json(); } catch (e) {}
    if (!d) throw new Error('مفيش رد (' + r.status + ')');
    return d;
  }

  function localStats() {
    var chats = [], msgs = 0, today = 0;
    try { if (typeof state !== 'undefined' && state && Array.isArray(state.chats) && state.chats.length) chats = state.chats; } catch (e) {}
    if (!chats.length) {
      var keys = ['Yovia.v3'];
      try { if (typeof dataStorageKey === 'function') keys.unshift(dataStorageKey()); } catch (e) {}
      for (var ki = 0; ki < keys.length; ki++) {
        try {
          var raw = localStorage.getItem(keys[ki]); if (!raw) continue;
          var o = JSON.parse(raw);
          if (o && Array.isArray(o.chats) && o.chats.length) { chats = o.chats; break; }
        } catch (e) {}
      }
    }
    var start = new Date(); start.setHours(0, 0, 0, 0);
    chats.forEach(function (c) {
      (c.messages || []).forEach(function (m) {
        if (!m) return;
        msgs++;
        if (m.time && m.time >= start.getTime()) today++;
      });
    });
    var recent = chats.slice().sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); }).slice(0, 5);
    return { chats: chats.length, msgs: msgs, today: today, recent: recent };
  }

  async function load() {
    grid.innerHTML = '<div class="bd-skel"></div><div class="bd-skel"></div><div class="bd-skel"></div><div class="bd-skel"></div>';
    lists.innerHTML = '';
    when.textContent = 'بيتحدّث ' + t(Date.now());
    var L = localStats();

    var conn = null, jobs = null, quota = null, errs = [];
    await Promise.all([
      planApi('apps_list').then(function (d) { conn = d; }).catch(function (e) { errs.push('الموصّلات: ' + e.message); }),
      setApi({ action: 'jobs', op: 'list' }).then(function (d) { jobs = d; }).catch(function (e) { errs.push('المهام: ' + e.message); }),
      setApi({ action: 'quota' }).then(function (d) { quota = d; }).catch(function (e) { errs.push('الباقة: ' + e.message); })
    ]);

    var tiles = '';
    tiles += tile('💬', 'محادثة', num(L.chats), num(L.msgs) + ' رسالة');
    tiles += tile('⚡', 'رسالة النهاردة', num(L.today), 'من أول اليوم');

    if (conn && Array.isArray(conn.apps)) {
      var on = conn.apps.filter(function (a) { return a.state === 'connected'; });
      tiles += tile('🔌', 'مصدر مربوط', num(on.length), 'من ' + num(conn.apps.length) + ' متاح', on.length ? 'ok' : '');
    } else {
      tiles += tile('🔌', 'مصدر مربوط', '—', 'مش قادر أجيبه');
    }

    if (jobs && Array.isArray(jobs.jobs)) {
      var act = jobs.jobs.filter(function (j) { return j.status === 'active'; });
      var nx = act.slice().sort(function (a, b) { return String(a.next_run || '').localeCompare(String(b.next_run || '')); })[0];
      tiles += tile('🗓️', 'مهمة مجدولة', num(act.length), nx ? 'الجاي: ' + String(nx.next_run || '').slice(0, 16).replace('T', ' ') : 'مفيش حاجة مجدولة');
    } else {
      tiles += tile('🗓️', 'مهمة مجدولة', '—', 'مش قادر أجيبه');
    }

    if (quota && quota.quota) {
      var q = quota.quota;
      var rem = (q.remaining == null) ? 'مفتوح' : num(q.remaining) + ' متبقي';
      tiles += tile('📦', 'باقة ' + esc(String(q.plan || 'FREE')), rem, q.lim ? ('من ' + num(q.lim) + ' رسالة') : 'من غير حد يومي');
    } else if (quota && quota.plan) {
      tiles += tile('📦', 'باقة ' + esc(String(quota.plan)), '—', '');
    } else {
      tiles += tile('📦', 'الباقة', '—', 'مش قادر أجيبها');
    }

    grid.innerHTML = tiles;

    var html = '';
    if (L.recent.length) {
      html += '<div class="bd-card"><h3>آخر محادثاتك</h3>' + L.recent.map(function (c) {
        var n = (c.messages || []).length;
        return '<div class="bd-row"><span class="bd-row-t">' + esc(String(c.title || 'محادثة').slice(0, 70)) + '</span><span class="bd-row-s">' + num(n) + ' رسالة · ' + t(c.updatedAt || c.createdAt) + '</span></div>';
      }).join('') + '</div>';
    } else {
      html += '<div class="bd-card"><h3>آخر محادثاتك</h3><p class="bd-empty">لسه مفيش محادثات على الجهاز ده.</p></div>';
    }

    if (jobs && Array.isArray(jobs.jobs) && jobs.jobs.length) {
      var up = jobs.jobs.slice().sort(function (a, b) { return String(a.next_run || '').localeCompare(String(b.next_run || '')); }).slice(0, 3);
      html += '<div class="bd-card"><h3>المهام الجاية</h3>' + up.map(function (j) {
        return '<div class="bd-row"><span class="bd-row-t">' + esc(String(j.text || '').slice(0, 70)) + '</span><span class="bd-row-s">' + esc(String(j.next_run || '').slice(0, 16).replace('T', ' ')) + (j.status === 'paused' ? ' · موقوفة' : '') + '</span></div>';
      }).join('') + '</div>';
    }

    if (errs.length) html += '<div class="ap-note err">' + errs.map(esc).join('<br>') + '</div>';
    lists.innerHTML = html;
  }

  window.openBoard = function () {
    v.hidden = false;
    document.body.classList.add('bd-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'اللوحة';
    if (s) s.textContent = 'شغلك في يوفيا في نظرة';
    load();
  };
  window.closeBoard = function () {
    v.hidden = true;
    document.body.classList.remove('bd-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'محادثة جديدة';
    if (s) s.textContent = 'جاهز للمساعدة';
  };
  var x = document.getElementById('bdClose'); if (x) x.addEventListener('click', function () { window.closeBoard(); });
  var rf = document.getElementById('bdRefresh'); if (rf) rf.addEventListener('click', load);
})();
