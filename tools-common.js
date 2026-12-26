/* أدوات يوفيا — عميل مشترك: الجلسة، النداء للسيرفر، الشكل */
(function () {
  'use strict';
  var SB_URL = 'https://zywftdjsqvaarzmcsuxj.supabase.co';
  var SB_KEY = 'sb_publishable_7iBzDFRA21wVb3R29C_K5w_jxVhVkHO';
  var yvAuthStorage = {
    getItem: function (k) { try { var v = sessionStorage.getItem(k); if (v !== null) return v; return localStorage.getItem(k); } catch (e) { return null; } },
    setItem: function (k, v) { try { var r = true; try { r = localStorage.getItem('yovia_remember_me') !== '0'; } catch (e2) { } if (r) { localStorage.setItem(k, v); sessionStorage.removeItem(k); } else { sessionStorage.setItem(k, v); localStorage.removeItem(k); } } catch (e) { } },
    removeItem: function (k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { } }
  };

  var sb = null;
  function client() {
    if (sb) return sb;
    if (!window.supabase || !window.supabase.createClient) throw new Error('تعذّر تحميل مكتبة الاتصال.');
    sb = window.supabase.createClient(SB_URL, SB_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: yvAuthStorage }
    });
    return sb;
  }

  async function session() {
    try {
      var d = await client().auth.getSession();
      return (d && d.data && d.data.session) || null;
    } catch (e) { return null; }
  }
  async function token() {
    var s = await session();
    if (!s || !s.user || s.user.is_anonymous) return null;
    return s.access_token || null;
  }

  async function api(action, body) {
    var t = await token();
    if (!t) { var e0 = new Error('سجّل دخولك الأول عشان تستخدم الأداة دي.'); e0.needLogin = true; throw e0; }
    var r = await fetch('/api/agent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
      body: JSON.stringify(Object.assign({ mode: 'agent', action: action }, body || {}))
    });
    var j = null; try { j = await r.json(); } catch (e) { }
    if (!r.ok) throw new Error((j && j.error) || 'الطلب ماحصلش. جرّب تاني.');
    return j || {};
  }

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function fmtSize(b) {
    b = Number(b || 0);
    if (b < 1024) return b + ' بايت';
    if (b < 1048576) return (b / 1024).toFixed(0) + ' كيلو';
    return (b / 1048576).toFixed(1) + ' ميجا';
  }
  var AR_MONTH = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function fmtDate(iso, withTime) {
    if (!iso) return '';
    var d = new Date(iso);
    if (!isFinite(d.getTime())) return '';
    var s = d.getDate() + ' ' + AR_MONTH[d.getMonth()] + ' ' + d.getFullYear();
    if (withTime) {
      var h = d.getHours(), m = d.getMinutes();
      var p = h < 12 ? 'ص' : 'م';
      var hh = h % 12; if (hh === 0) hh = 12;
      s += ' · ' + hh + ':' + (m < 10 ? '0' + m : m) + ' ' + p;
    }
    return s;
  }
  function rel(iso) {
    if (!iso) return '';
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return '';
    var diff = Date.now() - t;
    var min = Math.round(diff / 60000);
    if (min < 1) return 'دلوقتي';
    if (min < 60) return 'قبل ' + min + ' دقيقة';
    var hr = Math.round(min / 60);
    if (hr < 24) return 'قبل ' + hr + ' ساعة';
    var dy = Math.round(hr / 24);
    if (dy < 30) return 'قبل ' + dy + ' يوم';
    return fmtDate(iso);
  }
  function until(iso) {
    if (!iso) return '';
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return '';
    var diff = t - Date.now();
    if (diff <= 0) return 'مستحقة دلوقتي';
    var min = Math.round(diff / 60000);
    if (min < 60) return 'بعد ' + min + ' دقيقة';
    var hr = Math.round(min / 60);
    if (hr < 24) return 'بعد ' + hr + ' ساعة';
    return fmtDate(iso, true);
  }

  var toastEl = null, toastTimer = null;
  function toast(msg, bad) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; document.body.appendChild(toastEl); }
    toastEl.textContent = msg;
    toastEl.className = 'toast show' + (bad ? ' bad' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.className = 'toast'; }, 3200);
  }

  function header(active) {
    var el = document.getElementById('top');
    if (!el) return;
    el.innerHTML = '<a class="back" href="/">→ رجوع ليوفيا</a>'
      + '<div class="brand"><span class="dot"></span> يوفيا · ' + esc(active || '') + '</div>';
  }

  function gate(msg) {
    document.body.innerHTML = '<div class="wrap"><div class="top"><a class="back" href="/">→ رجوع ليوفيا</a>'
      + '<div class="brand"><span class="dot"></span> يوفيا</div></div>'
      + '<div class="card gate"><h2>سجّل دخولك الأول</h2><p>' + esc(msg || 'الأداة دي مربوطة بحسابك، فمحتاجة تسجيل دخول.')
      + '</p><a class="btn primary" href="/login.html">تسجيل الدخول</a> <a class="btn" href="/">افتح يوفيا</a></div></div>';
  }

  function qs(name) {
    try { return new URLSearchParams(location.search).get(name) || ''; } catch (e) { return ''; }
  }

  window.YV = {
    client: client, session: session, token: token, api: api, esc: esc,
    fmtSize: fmtSize, fmtDate: fmtDate, rel: rel, until: until, toast: toast, header: header, gate: gate, qs: qs
  };
})();
