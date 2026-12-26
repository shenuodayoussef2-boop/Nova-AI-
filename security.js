/* فحص الأمان — أداة حقيقية جوه يوفيا (سكانر 27 بند على السيرفر) */
(function () {
  'use strict';
  var v = document.getElementById('secView');
  if (!v) return;
  var host = document.getElementById('secHost'), out = document.getElementById('secOut'), btn = document.getElementById('secGo');
  var last = null;

  async function token() {
    try { if (window.getYoviaAccessToken) { var t = await window.getYoviaAccessToken(); if (t) return t; } } catch (e) {}
    try {
      var keys = [], i;
      for (i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      for (i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!k || k.indexOf('sb-') !== 0 || k.indexOf('-auth-token') === -1) continue;
        var raw = null; try { raw = localStorage.getItem(k) || sessionStorage.getItem(k); } catch (e) {}
        if (!raw) continue;
        var o = JSON.parse(raw), s = o && (o.currentSession || o.session || o);
        var tk = s && (s.access_token || (s.session && s.session.access_token));
        if (tk) return tk;
      }
    } catch (e) {}
    return null;
  }

  function render(d) {
    if (!d.ok) {
      out.innerHTML = '<div class="ap-note err">' + String(d.error || 'الفحص فشل') + (d.code ? ' <code>' + d.code + '</code>' : '') + '</div>';
      return;
    }
    var cls = d.score >= 85 ? 'hi' : (d.score >= 65 ? 'mid' : 'lo');
    out.innerHTML =
      '<div class="sec-score"><div class="sec-num ' + cls + '">' + (d.score == null ? '—' : d.score) + '</div>' +
      '<div><div class="sec-host">' + d.host + '</div><div class="sec-grade">' + (d.grade || '') + ' · ' + (d.lines || []).length + ' نقطة</div></div></div>' +
      '<div class="ap-card">' + (d.lines || []).map(function (l) {
        var c = /^🟢/.test(l) ? 'ok' : (/^🔴/.test(l) ? 'bad' : (/^🟠/.test(l) ? 'warn' : 'info'));
        return '<div class="sec-line ' + c + '">' + l.replace(/</g, '&lt;') + '</div>';
      }).join('') + '</div>' +
      '<p class="ap-foot">الفحص قراءة بس (GET) على مسارات معروفة: الرئيسية، الهيدرز، robots.txt، security.txt، وملفات مكشوفة شائعة. مش بيحاول يدخل ولا يعدّل حاجة.</p>';
  }

  async function run() {
    var h = (host.value || '').trim();
    if (!h) { host.focus(); return; }
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> بفحص…';
    out.innerHTML = '<div class="ap-note info"><span class="spin"></span> بجرب الموقع… ممكن ياخد ١٠ ثواني.</div>';
    var tk = await token();
    var r = await fetch('/api/plan?action=apps_security_scan', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ host: h }) });
    var d = null; try { d = await r.json(); } catch (e) {}
    btn.disabled = false; btn.textContent = 'افحص';
    if (!d) { out.innerHTML = '<div class="ap-note err">مفيش رد من السيرفر</div>'; return; }
    last = d; render(d);
  }

  window.openSecurity = function () {
    v.hidden = false;
    document.body.classList.add('sec-open');
    var t = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (t) t.textContent = 'فحص الأمان';
    if (s) s.textContent = 'افحص موقعك أو موقع عميلك';
    if (!host.value) { try { host.value = location.hostname; } catch (e) {} }
    if (last) render(last);
  };
  window.closeSecurity = function () {
    v.hidden = true;
    document.body.classList.remove('sec-open');
    var t = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (t) t.textContent = 'محادثة جديدة';
    if (s) s.textContent = 'جاهز للمساعدة';
  };
  var xb = document.getElementById('secClose');
  if (xb) xb.addEventListener('click', function () { window.closeSecurity(); });
  if (btn) btn.addEventListener('click', run);
  if (host) host.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
})();
