/* Bot — شاشة إعدادات البوت الموجود (حالة الويب هوك من تليجرام نفسه، تشغيل/إيقاف، نص الترحيب) */
(function () {
  'use strict';
  var v = document.getElementById('botView');
  if (!v) return;
  var box = document.getElementById('botOut');

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  async function token() {
    try { if (typeof window.getYoviaAccessToken === 'function') { var t = await window.getYoviaAccessToken(); if (t) return t; } } catch (e) {}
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
  async function api(action, body) {
    var tk = await token();
    var h = { 'Content-Type': 'application/json' };
    if (tk) h.Authorization = 'Bearer ' + tk;
    var r = await fetch('/api/plan?action=' + action, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
    var d = null; try { d = await r.json(); } catch (e) {}
    if (!d) d = { ok: false, error: 'مفيش رد من السيرفر (' + r.status + ')' };
    return d;
  }

  function card(title, inner) { return '<div class="bt-card"><h3>' + title + '</h3>' + inner + '</div>'; }

  function render(d) {
    if (!d.ok) { box.innerHTML = '<div class="ap-note err">' + esc(d.error || 'مقدرتش أجيب حالة البوت') + '</div>'; return; }
    var on = !!(d.webhook && d.webhook.url);
    var handle = d.bot && d.bot.username ? d.bot.username : null;
    var html = '';

    html += '<div class="bt-hero ' + (on ? 'on' : 'off') + '">' +
      '<span class="bt-dot"></span>' +
      '<div><b>' + (handle ? '@' + esc(handle) : 'البوت مش متظبط') + '</b>' +
      '<small>' + (on ? 'شغال — بيستقبل الرسايل' : 'موقوف — مش بيستقبل حاجة') +
      (d.webhook && d.webhook.pending ? ' · ' + d.webhook.pending + ' رسالة في الطابور' : '') + '</small></div></div>';

    if (d.webhook && d.webhook.last_error) {
      html += '<div class="ap-note err">آخر خطأ من تليجرام: <code>' + esc(d.webhook.last_error) + '</code></div>';
    }

    html += card('إزاي تستخدمه',
      '<ol class="bt-steps">' +
      '<li>افتح البوت' + (handle ? ' <b>@' + esc(handle) + '</b>' : '') + ' في تليجرام واضغط Start.</li>' +
      '<li>من صفحة «التطبيقات» اعمل كود ربط لتليجرام.</li>' +
      '<li>ابعت الكود للبوت، وهتلاقي تليجرام «متصل» في الصفحة.</li>' +
      '</ol>' +
      '<div class="bt-row">' +
      (handle ? '<a class="ap-btn gold" href="https://t.me/' + encodeURIComponent(handle) + '" target="_blank" rel="noopener">افتح @' + esc(handle) + ' في تليجرام</a>' : '') +
      '<button class="ap-btn" type="button" id="btApps">صفحة التطبيقات</button></div>');

    if (d.admin) {
      html += card('نص رسالة الترحيب',
        '<p class="bt-hint">ده اللي البوت بيبعته لما حد يبعت /start. محفوظ في نفس تخزين الموصّلات — مفيش جدول جديد.</p>' +
        '<textarea id="btWelcome" class="bt-ta" maxlength="600">' + esc(d.welcome || '') + '</textarea>' +
        '<div class="bt-row"><button class="ap-btn gold" type="button" id="btSave">حفظ النص</button>' +
        '<button class="ap-btn" type="button" id="btReset">رجّع الافتراضي</button></div>' +
        '<div id="btMsg"></div>');

      html += card('تشغيل وإيقاف',
        '<p class="bt-hint">الإيقاف بيوقف استقبال الرسايل على البوت لكل المستخدمين، مش لحسابك بس. التشغيل بيرجّعه على نفس الويبهوك.</p>' +
        '<div class="bt-row"><button class="ap-btn ' + (on ? '' : 'gold') + '" type="button" id="btToggle">' + (on ? 'إيقاف البوت' : 'تشغيل البوت') + '</button></div>' +
        '<div id="btMsg2"></div>');
    } else {
      html += card('نص رسالة الترحيب', '<p class="bt-quote">' + esc(d.welcome || '') + '</p><p class="bt-hint">النص ده وصاحب الحساب بس اللي بيغيّره.</p>');
    }

    box.innerHTML = html;

    var ap = document.getElementById('btApps');
    if (ap) ap.addEventListener('click', function () { window.closeBot(); setTimeout(function () { if (window.openAppsView) window.openAppsView(); }, 200); });
    var sv = document.getElementById('btSave');
    if (sv) sv.addEventListener('click', async function () {
      var msg = document.getElementById('btMsg'), ta = document.getElementById('btWelcome');
      var text = (ta.value || '').trim();
      if (!text) { msg.innerHTML = '<div class="ap-note err">اكتب النص الأول.</div>'; return; }
      sv.disabled = true; sv.textContent = 'بيتحفظ…';
      var r = await api('bot_welcome_save', { text: text });
      sv.disabled = false; sv.textContent = 'حفظ النص';
      msg.innerHTML = r.ok ? '<div class="ap-note info">اتحفظ. جرّبه بإنك تبعت /start للبوت.</div>'
        : '<div class="ap-note err">' + esc(r.error || 'مقدرتش أحفظ') + (r.code ? ' <code>' + esc(r.code) + '</code>' : '') + '</div>';
    });
    var rs = document.getElementById('btReset');
    if (rs) rs.addEventListener('click', function () { var ta = document.getElementById('btWelcome'); if (ta) ta.value = d.default_welcome || ''; });
    var tg = document.getElementById('btToggle');
    if (tg) tg.addEventListener('click', async function () {
      var msg = document.getElementById('btMsg2');
      var turnOn = !on;
      if (!turnOn && !confirm('إيقاف البوت هيوقف استقبال الرسايل لكل المستخدمين. تكمل؟')) return;
      tg.disabled = true; tg.innerHTML = '<span class="spin"></span> بشتغل…';
      var r = await api('bot_toggle', { on: turnOn });
      tg.disabled = false;
      if (r.ok) { load(); return; }
      tg.textContent = turnOn ? 'تشغيل البوت' : 'إيقاف البوت';
      msg.innerHTML = '<div class="ap-note err">' + esc(r.error || 'تليجرام رفض') + '</div>';
    });
  }

  async function load() {
    box.innerHTML = '<div class="ap-note info"><span class="spin"></span> بجيب حالة البوت من تليجرام…</div>';
    var d = await api('bot_status', {});
    render(d);
  }

  window.openBot = function () {
    v.hidden = false;
    document.body.classList.add('bt-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'Bot';
    if (s) s.textContent = 'إعدادات بوت تليجرام';
    load();
  };
  window.closeBot = function () {
    v.hidden = true;
    document.body.classList.remove('bt-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'محادثة جديدة';
    if (s) s.textContent = 'جاهز للمساعدة';
  };
  var x = document.getElementById('btClose'); if (x) x.addEventListener('click', function () { window.closeBot(); });
  var rf = document.getElementById('btRefresh'); if (rf) rf.addEventListener('click', load);
})();
