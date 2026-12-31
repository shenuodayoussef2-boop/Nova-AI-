/* التطبيقات — لوحة جوه التطبيق (مش صفحة لوحدها) */
(function () {
  'use strict';
  var view = document.getElementById('appsView');
  if (!view) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var sections = $('#apSections'), modal = $('#apModal'), sheet = $('#apSheet'), q = $('#apSearch');
  var state = { apps: [], poll: null, loaded: false };

  var ICONS = {
    telegram: '<svg viewBox="0 0 24 24" fill="#2AABEE"><path d="M21.9 4.3 19 19.4c-.2 1-.8 1.2-1.6.8l-4.4-3.3-2.1 2c-.2.2-.4.4-.9.4l.3-4.5 8.2-7.4c.4-.3-.1-.5-.6-.2L6.8 12.6l-4.3-1.4c-.9-.3-.9-.9.2-1.4l17-6.5c.8-.3 1.4.2 1.2 1z"/></svg>',
    gmail: '<svg viewBox="0 0 24 24"><path fill="#EA4335" d="M3 6.5v11a1.5 1.5 0 0 0 1.5 1.5H7V11l5 3.8L17 11v8h2.5A1.5 1.5 0 0 0 21 17.5v-11A2.5 2.5 0 0 0 17 4.7l-5 3.8-5-3.8A2.5 2.5 0 0 0 3 6.5z"/></svg>',
    gsheets: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2.5" fill="#0F9D58"/><path d="M8 9h8M8 12.5h8M8 16h8M12 9v7" stroke="#fff" stroke-width="1.3"/></svg>',
    outlook: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2.5" fill="#0F6CBD"/><path d="m3.8 7 8.2 6 8.2-6" stroke="#fff" stroke-width="1.4" fill="none"/></svg>',
    postgres: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="3" fill="#336791"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" fill="none" stroke="#336791" stroke-width="2"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" fill="none" stroke="#336791" stroke-width="2"/></svg>',
    mysql: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="3" fill="#00758F"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" fill="none" stroke="#00758F" stroke-width="2"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" fill="none" stroke="#00758F" stroke-width="2"/></svg>',
    stripe: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="#635BFF"/><path d="M11.6 9.6c0-.6.5-.8 1.2-.8 1 0 2.3.3 3.3.9V7.2a8 8 0 0 0-3.3-.7c-2.4 0-4 1.3-4 3.4 0 3.3 4.4 2.7 4.4 4.1 0 .7-.6.9-1.4.9-1 0-2.4-.4-3.5-1v2.6c1.2.5 2.4.7 3.5.7 2.5 0 4.1-1.2 4.1-3.4 0-3.5-4.3-2.9-4.3-4.2z" fill="#fff"/></svg>',
    shopify: '<svg viewBox="0 0 24 24"><path d="M15.5 5.6c-.2-.1-.6 0-.8 0-.1-.5-.4-1.2-.9-1.6-.5-.4-1.1-.3-1.5-.2-.1-.2-.4-.4-.7-.4-1.5 0-2.2 1.9-2.4 2.8l-1.4.4c-.4.1-.4.2-.5.6L6 20l9.5 1.8L20 4.4l-4.5 1.2z" fill="#95BF47"/></svg>',
    woocommerce: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="3" fill="#7F54B3"/><path d="M5.5 9.4h1.7l.8 4 .9-3.2h1.4l.9 3.2.8-4h1.6l-1.6 6h-1.5l-.8-3-.9 3H7.1z" fill="#fff"/></svg>',
    wordpress: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#21759B"/><path d="M6 12c0 2.4 1.4 4.5 3.4 5.5L6.6 9.6A6 6 0 0 0 6 12zm10.2-.5c0-.9-.3-1.5-.6-2-.4-.5-.7-.9-.7-1.4 0-.5.4-1 1-1 0 0-.8-.1-1.6.4-.6.4-1 .9-1 1.5 0 .5.3.9.6 1.4.3.5.5 1.1.5 1.9 0 1-.5 2.2-1 3.3l-1.4-3.9c0-.2-.1-.4-.1-.5 0-.2.1-.4.1-.5.2-.4.4-.9.4-1.3 0-.3-.1-.6-.2-.9 0 0 1 .1 1.5.6.2.2.3.5.3.9 0 .5-.2 1.1-.4 1.7z" fill="#fff"/></svg>',
    hostinger: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="#673DE6"/><path d="M8 7v10M16 7v10M8 12h8" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>',
    hubspot: '<svg viewBox="0 0 24 24"><circle cx="16" cy="7" r="2.6" fill="#FF7A59"/><circle cx="7" cy="17" r="2.6" fill="#FF7A59"/><circle cx="16.5" cy="16.5" r="2.2" fill="#FF7A59"/><path d="M16 9.6v4.6M14.3 16.2 9.2 17" stroke="#FF7A59" stroke-width="1.7" stroke-linecap="round"/></svg>',
    odoo: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="#714B67"/><ellipse cx="8.5" cy="12" rx="2.6" ry="2.2" fill="#fff"/><ellipse cx="15.5" cy="12" rx="2.6" ry="2.2" fill="#fff"/></svg>',
    stripe: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="#635BFF"/><path d="M11.5 10.2c0-.5.4-.7 1-.7.9 0 2 .3 2.9.8V7.6a7.4 7.4 0 0 0-2.9-.6c-2.4 0-4 1.3-4 3.4 0 3.3 4.5 2.8 4.5 4.2 0 .5-.5.7-1.1.7-1 0-2.3-.4-3.3-1v2.8c1.1.5 2.2.7 3.3.7 2.4 0 4.1-1.2 4.1-3.4 0-3.5-4.5-3-4.5-4.2z" fill="#fff"/></svg>',
    mcp: '<svg viewBox="0 0 24 24" fill="none" stroke="#e0b25a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3v6M15 3v6"/><path d="M6 9h12v3a6 6 0 0 1-12 0z"/><path d="M12 18v3"/></svg>',
    github: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>',
    vercel: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M24 22.525H0l12-21.05 12 21.05z"/></svg>'
  };
  function icon(id) { return ICONS[id] || '<svg viewBox="0 0 24 24" fill="none" stroke="#e0b25a" stroke-width="1.8"><circle cx="12" cy="12" r="8"/></svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function toast(msg) {
    if (window.toast) { try { window.toast(msg); return; } catch (e) {} }
    var el = document.createElement('div');
    el.className = 'ap-toast'; el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2200);
    setTimeout(function () { el.remove(); }, 2700);
  }


  // التوكن بتاع الجلسة: من دالة التطبيق، وإلا من التخزين مباشرة (الصفحة بتخزن الجلسة في localStorage أو sessionStorage)
  async function authToken() {
    try { if (window.getYoviaAccessToken) { var t = await window.getYoviaAccessToken(); if (t) return t; } } catch (e) {}
    try {
      if (window.novaGetAuthHeaders) { var a = await window.novaGetAuthHeaders(); if (a && a.Authorization) return String(a.Authorization).replace(/^Bearer\s+/i, ''); }
    } catch (e) {}
    try {
      var keys = [], i;
      for (i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      for (i = 0; i < sessionStorage.length; i++) keys.push(sessionStorage.key(i));
      for (i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!k || k.indexOf('sb-') !== 0 || k.indexOf('-auth-token') === -1) continue;
        var raw = null;
        try { raw = localStorage.getItem(k) || sessionStorage.getItem(k); } catch (e) {}
        if (!raw) continue;
        var o = JSON.parse(raw);
        var s = o && (o.currentSession || o.session || o);
        var tk = s && (s.access_token || (s.session && s.session.access_token));
        if (tk) return tk;
      }
    } catch (e) {}
    return null;
  }

  async function api(action, body) {
    var h = { 'Content-Type': 'application/json' };
    var tk = await authToken();
    if (tk) h.Authorization = 'Bearer ' + tk;
    var r = await fetch('/api/plan?action=' + action, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
    var d = null; try { d = await r.json(); } catch (e) {}
    if (!d) d = { ok: false, error: 'مفيش رد من السيرفر (' + r.status + ')', code: 'http_' + r.status };
    return d;
  }

  function row(a) {
    var right = '';
    if (a.state === 'connected') {
      right = '<span class="ap-chip on">متصل ✓</span>' +
        '<button class="ap-dots" data-ap-menu="' + a.id + '" aria-label="خيارات">' +
        '<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button>';
    } else if (a.state === 'ready') {
      right = '<button class="ap-btn gold" data-ap-connect="' + a.id + '">وصل</button>';
    } else if (a.state === 'blocked') {
      right = '<button class="ap-chip soon" data-ap-why="' + a.id + '" title="' + esc(a.reason || '') + '">' + esc(a.note || 'مش متاح') + '</button>';
    } else {
      right = '<span class="ap-chip soon">' + esc(a.note || 'مش متاح') + '</span>';
    }
    var sub = a.desc;
    if (a.state === 'connected' && a.info && (a.info.detail || a.info.user)) sub = [a.info.detail, a.info.user].filter(Boolean).join(' · ');
    return '<div class="ap-row" data-id="' + a.id + '">' +
      '<div class="ap-ico">' + (a.logo ? '<img src="' + esc(a.logo) + '" alt="">' : icon(a.id)) + '</div>' +
      '<div class="ap-meta"><div class="ap-name">' + esc(a.name) + '</div>' +
      (sub ? '<div class="ap-desc" title="' + esc(sub) + '">' + esc(sub) + '</div>' : '') + '</div>' +
      '<div class="ap-act">' + right + '</div></div>';
  }

  function render() {
    var term = (q && q.value || '').trim().toLowerCase();
    var list = state.apps.filter(function (a) {
      if (!term) return true;
      return (a.name + ' ' + a.desc + ' ' + a.id).toLowerCase().indexOf(term) !== -1;
    });
    var html = '';
    [{ k: 'connected', t: 'مربوط' }, { k: 'ready', t: 'متاح للربط' }, { k: 'soon', t: 'قريب' }].forEach(function (g) {
      var items = list.filter(function (a) { return a.state === g.k; });
      if (!items.length) return;
      html += '<div class="ap-sec">' + g.t + '</div><div class="ap-card">' + items.map(row).join('') + '</div>';
    });
    sections.innerHTML = html || '<div class="ap-sec">مفيش تطبيق بالاسم ده</div>';
    closeMenu();
  }

  async function load(silent) {
    try {
      var d = await api('apps_list');
      if (!d.ok) {
        sections.innerHTML = d.code === 'auth'
          ? '<div class="ap-note info">سجّل دخولك الأول عشان تربط تطبيقاتك بحسابك. <a href="/login.html" style="color:inherit;text-decoration:underline">تسجيل الدخول</a></div>'
          : '<div class="ap-note err">' + esc(d.error || 'مقدرتش أجيب التطبيقات') + '</div>';
        return d;
      }
      state.apps = d.apps || [];
      state.loaded = true;
      render();
      try { renderSrcs(); } catch (e) {}
      return d;
    } catch (e) { if (!silent) toast('مقدرتش أحمّل التطبيقات'); }
  }

  /* ---------- قائمة الخيارات ---------- */
  function closeMenu() { var m = $('.ap-menu'); if (m) m.remove(); }
  function openMenu(id, anchor) {
    closeMenu();
    var m = document.createElement('div');
    m.className = 'ap-menu';
    m.innerHTML = '<button data-ap-test="' + id + '">اختبار الاتصال</button><button class="danger" data-ap-del="' + id + '">فصل التطبيق</button>';
    document.body.appendChild(m);
    var r = anchor.getBoundingClientRect();
    m.style.top = (r.bottom + 6) + 'px';
    m.style.left = Math.max(8, r.left - 130) + 'px';
    setTimeout(function () { document.addEventListener('click', closeMenu, { once: true }); }, 0);
  }

  /* ---------- تليجرام ---------- */
  function openTelegram(d) {
    sheet.innerHTML =
      '<h3>ربط تليجرام</h3>' +
      '<p class="lead">١. افتح البوت <b>' + esc(d.bot || '') + '</b> في تليجرام<br>٢. ابعتله الكود ده زي ما هو<br>٣. الشاشة هتلاقيها «متصل» لوحدها</p>' +
      '<div class="ap-code"><b id="apCode">' + esc(d.code) + '</b><button class="ap-btn sm" id="apCopy">نسخ</button></div>' +
      '<ol class="steps"><li>الكود صالح ' + (d.minutes || 15) + ' دقيقة وبيتستخدم مرة واحدة.</li><li>البوت بيبعتلك رسالة تأكيد على تليجرام أول ما يتم الربط.</li><li>تقدر تفصله في أي وقت من نفس الشاشة.</li></ol>' +
      '<div class="ap-note info" id="apWait"><span class="spin"></span> مستني أتأكد من تليجرام…</div>' +
      '<div class="ap-foot-row">' +
      (d.bot ? '<a class="ap-btn gold" href="https://t.me/' + esc(String(d.bot).replace('@', '')) + '" target="_blank" rel="noopener">افتح البوت</a>' : '') +
      '<button class="ap-btn" id="apClose">إغلاق</button></div>';
    modal.hidden = false;
    $('#apCopy').onclick = async function () {
      try { await navigator.clipboard.writeText(d.code); toast('الكود اتنسخ'); }
      catch (e) { var el = $('#apCode'), r = document.createRange(); r.selectNode(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('حدد الكود وانسخه'); }
    };
    $('#apClose').onclick = closeModal;
    if (state.poll) clearInterval(state.poll);
    var tries = 0;
    state.poll = setInterval(async function () {
      tries++;
      var out = await load(true);
      var tg = out && out.apps && out.apps.filter(function (a) { return a.id === 'telegram'; })[0];
      if (tg && tg.state === 'connected') { clearInterval(state.poll); state.poll = null; closeModal(); toast('تم ربط تليجرام ✓'); }
      else if (tries > 90) { clearInterval(state.poll); state.poll = null; }
    }, 4000);
  }

  /* ---------- قواعد البيانات ---------- */
  function openDb(a) {
    var isMysql = a.id === 'mysql';
    var port = a.defPort || (isMysql ? 3306 : 5432);
    sheet.innerHTML =
      '<h3>ربط ' + esc(a.name) + '</h3>' +
      '<p class="lead">بيانات القاعدة بتتشفر على السيرفر ومش بترجع تاني. هنجرب اتصال حقيقي قبل ما نحفظ.</p>' +
      '<label class="f">السيرفر (host)</label><input class="f" id="apHost" dir="ltr" placeholder="db.example.com" autocomplete="off">' +
      '<div class="ap-two"><div><label class="f">البورت</label><input class="f" id="apPort" dir="ltr" value="' + port + '"></div>' +
      '<div><label class="f">قاعدة البيانات</label><input class="f" id="apDb" dir="ltr" placeholder="' + (isMysql ? 'mydb' : 'postgres') + '"></div></div>' +
      '<label class="f">المستخدم</label><input class="f" id="apUser" dir="ltr" autocomplete="off">' +
      '<label class="f">الباسورد</label><input class="f" id="apPass" type="password" dir="ltr" autocomplete="new-password">' +
      '<label class="f ap-check"><input type="checkbox" id="apSsl"' + (a.ssl ? ' checked' : '') + '> اتصال مشفر (SSL)</label>' +
      '<div id="apDbMsg"></div>' +
      '<div class="ap-foot-row"><button class="ap-btn gold" id="apDbTest">جرّب الاتصال واحفظ</button><button class="ap-btn" id="apClose">إلغاء</button></div>';
    modal.hidden = false;
    $('#apClose').onclick = closeModal;
    $('#apDbTest').onclick = async function () {
      var btn = $('#apDbTest'), msg = $('#apDbMsg');
      var body = { provider: a.id, host: $('#apHost').value.trim(), port: Number($('#apPort').value) || port,
        database: $('#apDb').value.trim(), user: $('#apUser').value.trim(), password: $('#apPass').value,
        ssl: $('#apSsl').checked, save: true };
      if (!body.host || !body.user || !body.password) { msg.innerHTML = '<div class="ap-note err">اكمل السيرفر والمستخدم والباسورد.</div>'; return; }
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> بجرب…';
      msg.innerHTML = '';
      var d = await api('apps_db_test', body);
      btn.disabled = false; btn.textContent = 'جرّب الاتصال واحفظ';
      if (d.ok) {
        msg.innerHTML = '<div class="ap-note ok">تم الاتصال ✓ نسخة السيرفر: <code>' + esc(d.version || '') + '</code></div>';
        toast('تم ربط ' + a.name + ' ✓');
        setTimeout(function () { closeModal(); load(true); }, 1200);
      } else {
        msg.innerHTML = '<div class="ap-note err"><b>' + esc(d.error || 'فشل الاتصال') + '</b>' +
          (d.code ? ' <code>' + esc(d.code) + '</code>' : '') + (d.message ? '<br><code>' + esc(d.message) + '</code>' : '') + '</div>';
      }
    };
  }


  /* ---------- موصّلات بمفتاح/توكن ---------- */
  var CONN = {
    wordpress: { hint: 'من المستخدمين ← تعديل ← «كلمات سر التطبيقات»، واعمل واحدة جديدة.',
      fields: [ { k: 'site', label: 'رابط الموقع', ph: 'https://mysite.com', ltr: 1 }, { k: 'user', label: 'اسم المستخدم', ltr: 1 }, { k: 'app_password', label: 'كلمة سر التطبيقات', type: 'password', ltr: 1 } ] },
    woocommerce: { hint: 'WooCommerce ← الإعدادات ← متقدم ← REST API، واعمل مفتاح بصلاحية قراءة.',
      fields: [ { k: 'site', label: 'رابط الموقع', ph: 'https://myshop.com', ltr: 1 }, { k: 'ck', label: 'Consumer key', ltr: 1 }, { k: 'cs', label: 'Consumer secret', type: 'password', ltr: 1 } ] },
    shopify: { hint: 'من إعدادات المتجر ← Apps ← Develop apps ← Admin API access token.',
      fields: [ { k: 'domain', label: 'دومين المتجر', ph: 'mystore.myshopify.com', ltr: 1 }, { k: 'token', label: 'Admin API token', type: 'password', ltr: 1 } ] },
    github: { hint: 'من GitHub ← Settings ← Developer settings ← Personal access tokens، واعمل توكن بصلاحية repo (قراءة وكتابة) أو fine-grained على الريبو المطلوب.',
      fields: [ { k: 'token', label: 'GitHub token', type: 'password', ltr: 1 } ] },
    vercel: { hint: 'من Vercel ← Account Settings ← Tokens، واعمل توكن بصلاحية قراءة المشاريع وتشغيل Deployment.',
      fields: [ { k: 'token', label: 'Vercel token', type: 'password', ltr: 1 } ] },
    hostinger: { hint: 'من hPanel ← API، واعمل توكن جديد.',
      fields: [ { k: 'token', label: 'API token', type: 'password', ltr: 1 } ] },
    hubspot: { hint: 'Settings ← Integrations ← Private apps، واعمل تطبيق بصلاحية CRM.',
      fields: [ { k: 'token', label: 'Private app token', type: 'password', ltr: 1 } ] },
    odoo: { hint: 'رابط النسخة + اسم القاعدة + يوزر وباسورد (بيتأكد من تسجيل الدخول فعليًا).',
      fields: [ { k: 'url', label: 'رابط أودو', ph: 'https://mycompany.odoo.com', ltr: 1 }, { k: 'db', label: 'اسم قاعدة البيانات', ltr: 1 }, { k: 'login', label: 'المستخدم', ltr: 1 }, { k: 'password', label: 'الباسورد', type: 'password', ltr: 1 } ] },
    stripe: { hint: 'من لوحة Stripe ← Developers ← API keys، وخد الـ Secret key (يبدأ بـ sk_live أو sk_test). بيقرا رصيد الحساب الحقيقي — قراءة بس.',
      fields: [ { k: 'secret', label: 'Secret key', ph: 'sk_live_...', type: 'password', ltr: 1 } ] },
    mcp: { hint: 'رابط سيرفر MCP (https) + أي هيدرز مطلوبة. هنجرب تهيئة MCP حقيقية.',
      fields: [ { k: 'name', label: 'اسم للسيرفر' }, { k: 'url', label: 'رابط السيرفر', ph: 'https://mcp.example.com/mcp', ltr: 1 }, { k: 'headers', label: 'هيدرز إضافية (JSON) — اختياري', ph: '{"X-API-Key":"..."}', ltr: 1 }, { k: 'token', label: 'توكن Bearer — اختياري', type: 'password', ltr: 1 } ] }
  };

  function openConn(a) {
    var def = CONN[a.id];
    if (!def) { toast('الموصّل ده لسه مش جاهز'); return; }
    var inputs = def.fields.map(function (f) {
      return '<label class="f">' + esc(f.label) + '</label><input class="f" id="cn_' + f.k + '" ' +
        (f.type === 'password' ? 'type="password" ' : '') + (f.ltr ? 'dir="ltr" ' : '') +
        'placeholder="' + esc(f.ph || '') + '" autocomplete="off">';
    }).join('');
    sheet.innerHTML = '<h3>ربط ' + esc(a.name) + '</h3>' +
      '<p class="lead">' + esc(def.hint) + '</p>' + inputs +
      '<div id="cnMsg"></div>' +
      '<div class="ap-foot-row"><button class="ap-btn gold" id="cnGo">جرّب الاتصال واحفظ</button><button class="ap-btn" id="cnClose">إلغاء</button></div>';
    modal.hidden = false;
    $('#cnClose').onclick = closeModal;
    $('#cnGo').onclick = async function () {
      var btn = $('#cnGo'), msg = $('#cnMsg');
      var fields = {};
      def.fields.forEach(function (f) { fields[f.k] = ($('#cn_' + f.k) || {}).value || ''; });
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> بجرب…'; msg.innerHTML = '';
      var d = await api('apps_conn_test', { provider: a.id, fields: fields });
      btn.disabled = false; btn.textContent = 'جرّب الاتصال واحفظ';
      if (d.ok) {
        msg.innerHTML = '<div class="ap-note ok">تم الاتصال ✓ ' + esc(d.detail || '') + '</div>';
        toast('تم ربط ' + a.name + ' ✓');
        setTimeout(function () { closeModal(); load(true); }, 1100);
      } else {
        msg.innerHTML = '<div class="ap-note err"><b>' + esc(d.error || 'فشل الاتصال') + '</b>' +
          (d.code ? ' <code>' + esc(d.code) + '</code>' : '') + (d.message ? '<br><code>' + esc(d.message) + '</code>' : '') + '</div>';
      }
    };
  }

  function closeModal() {
    modal.hidden = true; sheet.innerHTML = '';
    if (state.poll) { clearInterval(state.poll); state.poll = null; }
  }


  /* ---------- عقل البيانات ---------- */
  var brain = { files: [], db: {}, busy: false };
  var $srcs = document.getElementById('apSrcs'), $opps = document.getElementById('apOpps'), $msg = document.getElementById('apBrainMsg');

  function brainSourcesCount() { return brain.files.length + Object.keys(brain.db).filter(function (k) { return brain.db[k]; }).length; }

  function renderSrcs() {
    if (!$srcs) return;
    var dbApps = state.apps.filter(function (a) { return a.kind === 'db' && a.state === 'connected'; });
    var html = '';
    dbApps.forEach(function (a) {
      html += '<button class="ap-src' + (brain.db[a.id] ? ' on' : '') + '" data-ap-db="' + a.id + '" type="button">' +
        (brain.db[a.id] ? '✓ ' : '+ ') + esc(a.name) + '</button>';
    });
    brain.files.forEach(function (f, i) {
      html += '<span class="ap-src on">' + esc(f.name) + ' <b class="x" data-ap-rmfile="' + i + '">×</b></span>';
    });
    if (!dbApps.length && !brain.files.length) html = '<span class="ap-hint">لسه مفيش مصادر. اربط قاعدة بيانات من تحت، أو ضيف ملفين من جهازك.</span>';
    $srcs.innerHTML = html;
    var run = document.getElementById('apRun');
    if (run) {
      var n = brainSourcesCount();
      run.disabled = n < 1 || brain.busy;
      run.textContent = n < 1 ? 'طلّع فرص (محتاج مصدر)' : 'طلّع فرص من ' + n + (n === 1 ? ' مصدر' : ' مصادر');
    }
  }

  function profileTable(name, rows) {
    var head = (rows[0] || []).map(function (h, i) { return String(h == null || h === '' ? 'عمود' + (i + 1) : h).slice(0, 40); });
    var body = rows.slice(1, 20001);
    var tb = { name: String(name).slice(0, 40), rows: body.length, cols: [], num: {}, top: {} };
    var cols = Math.min(head.length, 40);
    for (var c = 0; c < cols; c++) {
      var vals = [], nums = 0, dates = 0, nonEmpty = 0;
      for (var r = 0; r < body.length; r++) {
        var v = body[r][c];
        if (v === null || v === undefined || v === '') continue;
        nonEmpty++;
        var x = typeof v === 'number' ? v : Number(String(v).replace(/[,\s%]/g, ''));
        if (isFinite(x) && String(v).trim() !== '') { nums++; vals.push(x); }
        else if (/^\d{4}-\d{2}-\d{2}/.test(String(v)) || /^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(String(v))) dates++;
      }
      var type = 'text';
      if (nonEmpty && nums / nonEmpty > 0.8) type = 'number';
      else if (nonEmpty && dates / nonEmpty > 0.8) type = 'date';
      tb.cols.push({ n: head[c], t: type });
      if (type === 'number' && vals.length) {
        var sum = 0, mn = Infinity, mx = -Infinity;
        for (var i = 0; i < vals.length; i++) { sum += vals[i]; if (vals[i] < mn) mn = vals[i]; if (vals[i] > mx) mx = vals[i]; }
        tb.num[head[c]] = { sum: Math.round(sum * 100) / 100, avg: Math.round((sum / vals.length) * 100) / 100, min: mn, max: mx };
      } else if (type === 'text') {
        var counts = {}, order = [];
        for (var j = 0; j < body.length && j < 5000; j++) {
          var t = body[j][c];
          if (t === null || t === undefined || t === '') continue;
          t = String(t).slice(0, 40);
          if (!counts[t]) { counts[t] = 0; order.push(t); }
          counts[t]++;
        }
        order.sort(function (a, b) { return counts[b] - counts[a]; });
        tb.top[head[c]] = order.slice(0, 5).map(function (v) { return { v: v, c: counts[v] }; });
      }
    }
    // مجموع الفلوس لكل فئة (مش عدد السجلات): أول عمود رقمي × أول عمودين نصيين
    var numCol = (tb.cols.filter(function (x) { return x.t === 'number'; })[0] || {}).n;
    var txtCols = tb.cols.filter(function (x) { return x.t === 'text'; }).slice(0, 2).map(function (x) { return x.n; });
    if (numCol && txtCols.length) {
      tb.catSum = {};
      txtCols.forEach(function (tc) {
        var idxT = head.indexOf(tc), idxN = head.indexOf(numCol);
        if (idxT < 0 || idxN < 0) return;
        var agg = {};
        for (var r2 = 0; r2 < body.length && r2 < 20000; r2++) {
          var key = body[r2][idxT];
          if (key === null || key === undefined || key === '') continue;
          key = String(key).slice(0, 40);
          var nv = Number(String(body[r2][idxN] == null ? '' : body[r2][idxN]).replace(/[,\s%]/g, ''));
          if (!isFinite(nv)) continue;
          if (!agg[key]) agg[key] = { v: key, c: 0, s: 0 };
          agg[key].c++; agg[key].s += nv;
        }
        var arr = Object.keys(agg).map(function (k) { return agg[k]; });
        arr.sort(function (a, b) { return b.s - a.s; });
        tb.catSum[tc] = { by: numCol, rows: arr.slice(0, 5).map(function (x) { return { v: x.v, c: x.c, s: Math.round(x.s * 100) / 100 }; }) };
      });
    }
    // تجميع شهري: أول عمود تاريخ/نص شكله تاريخ × أول عمود رقمي (ده اللي بيطلع «الشهر الفلاني أقل من اللي قبله»)
    var mCol = (tb.cols.filter(function (x) { return x.t === 'date'; })[0] || {}).n || (tb.cols.filter(function (x) { return /month|شهر|date|تاريخ/i.test(x.n); })[0] || {}).n;
    if (mCol && numCol) {
      var mi = head.indexOf(mCol), ni = head.indexOf(numCol), agg2 = {};
      for (var r3 = 0; r3 < body.length && r3 < 20000; r3++) {
        var raw = String(body[r3][mi] == null ? '' : body[r3][mi]).trim();
        var mm = raw.match(/^(\d{4})-(\d{2})/) || raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        var key = null;
        if (mm) key = mm[1].length === 4 ? (mm[1] + '-' + mm[2]) : (mm[3] + '-' + ('0' + mm[2]).slice(-2));
        if (!key) continue;
        var nv2 = Number(String(body[r3][ni] == null ? '' : body[r3][ni]).replace(/[,\s%]/g, ''));
        if (!isFinite(nv2)) continue;
        agg2[key] = (agg2[key] || 0) + nv2;
      }
      var months = Object.keys(agg2).sort().map(function (k) { return { m: k, s: Math.round(agg2[k] * 100) / 100 }; });
      if (months.length >= 2) tb.months = { col: numCol, by: mCol, rows: months.slice(-12) };
    }
    return tb;
  }

  function parseCsv(text) {
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
      else if (ch !== '\r') cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.length > 1 || (r.length === 1 && String(r[0]).trim() !== ''); });
  }
  function loadXlsx() {
    return new Promise(function (res, rej) {
      if (window.XLSX) return res();
      var sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      sc.onload = function () { res(); };
      sc.onerror = function () { rej(new Error('مكتبة الإكسل مش اتحملت')); };
      document.head.appendChild(sc);
    });
  }
  function loadPdfJs() {
    return new Promise(function (res, rej) {
      if (window.pdfjsLib) return res(window.pdfjsLib);
      var sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
      sc.onload = function () {
        try {
          if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
          res(window.pdfjsLib);
        } catch (e) { rej(e); }
      };
      sc.onerror = function () { rej(new Error('مكتبة قراءة PDF مش اتحملت')); };
      document.head.appendChild(sc);
    });
  }
  async function readPdfText(file) {
    var lib = await loadPdfJs();
    var buf = await new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsArrayBuffer(file); });
    var doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
    var parts = [];
    var pages = Math.min(doc.numPages, 12);
    for (var i = 1; i <= pages; i++) {
      var pg = await doc.getPage(i);
      var tc = await pg.getTextContent();
      parts.push((tc.items || []).map(function (it) { return it.str || ''; }).join(' '));
    }
    return parts.join('\n').replace(/[ \t]{2,}/g, ' ').trim();
  }

  async function addFile(file) {
    if (!file) return;
    try {
      var rows, sheet;
      if (/\.csv$/i.test(file.name)) {
        var text = await file.text();
        rows = parseCsv(text); sheet = file.name;
      } else if (/\.pdf$/i.test(file.name)) {
        var pdfText = await readPdfText(file);
        if (!pdfText || pdfText.replace(/\s/g, '').length < 40) { toast('الـPDF مفيهوش نص مقروء (ممكن يكون صورة)'); return; }
        brain.files.push({ name: file.name, kind: 'doc', text: pdfText.slice(0, 12000) });
        if (brain.files.length > 3) brain.files = brain.files.slice(-3);
        renderSrcs();
        toast('تمت قراءة ' + file.name + ' (' + pdfText.split(/\s+/).filter(Boolean).length + ' كلمة)');
        return;
      } else if (/\.(txt|md)$/i.test(file.name)) {
        var tx = await file.text();
        if (!tx || tx.replace(/\s/g, '').length < 40) { toast('الملف فاضي'); return; }
        brain.files.push({ name: file.name, kind: 'doc', text: tx.slice(0, 12000) });
        if (brain.files.length > 3) brain.files = brain.files.slice(-3);
        renderSrcs();
        toast('تمت قراءة ' + file.name);
        return;
      } else {
        await loadXlsx();
        var buf = await new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsArrayBuffer(file); });
        var wb = window.XLSX.read(new Uint8Array(buf), { type: 'array' });
        sheet = wb.SheetNames[0];
        rows = window.XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, blankrows: false });
      }
      if (!rows || rows.length < 3) { toast('الملف فاضي أو مفيهوش صفوف كفاية'); return; }
      var tb = profileTable(sheet || file.name, rows);
      brain.files.push({ name: file.name, tables: [tb] });
      if (brain.files.length > 3) brain.files = brain.files.slice(-3);
      renderSrcs();
      toast('تمت قراءة ' + file.name + ' (' + tb.rows + ' صف)');
    } catch (e) { toast('مقدرتش أقرا الملف: ' + String((e && e.message) || e).slice(0, 60)); }
  }

  async function runBrain() {
    if (brainSourcesCount() < 1 || brain.busy) return;
    brain.busy = true; renderSrcs();
    var providers = Object.keys(brain.db).filter(function (k) { return brain.db[k]; });
    $opps.innerHTML = '';
    $msg.innerHTML = '<div class="ap-note info"><span class="spin"></span> بقرا الأرقام وبطلّع فرص… ممكن ياخد نص دقيقة.</div>';
    var d = await api('apps_brain', { files: brain.files, providers: providers });
    brain.busy = false; renderSrcs();
    if (!d.ok) { $msg.innerHTML = '<div class="ap-note err">' + esc(d.error || 'مقدرتش أطلّع فرص') + '</div>'; return; }
    var _nsrc = (d.sources || []).length;
    $msg.innerHTML = '<div class="ap-note ok">تم ✓ اشتغلت على ' + (_nsrc === 1 ? 'مصدر واحد' : _nsrc + ' مصادر') + (d.db_errors && d.db_errors.length ? ' — ملاحظات: ' + esc(d.db_errors.join(' · ')) : '') + '</div>';
    $opps.innerHTML = (d.opportunities || []).map(function (o, i) {
      var cls = /عالية/.test(o.confidence) ? 'hi' : (/منخفضة/.test(o.confidence) ? 'lo' : 'mid');
      return '<div class="ap-opp"><div class="ap-opp-top"><span class="ap-opp-n">' + (i + 1) + '</span><div class="ap-opp-t">' + esc(o.title) + '</div>' +
        '<span class="ap-conf ' + cls + '">' + esc(o.confidence || '') + '</span></div>' +
        (o.number ? '<div class="ap-opp-num">' + esc(o.number) + '</div>' : '') +
        '<div class="ap-opp-why">' + esc(o.why) + '</div>' +
        (o.action ? '<div class="ap-opp-act">الخطوة: ' + esc(o.action) + '</div>' : '') + '</div>';
    }).join('');
  }

  /* ---------- الفتح والقفل ---------- */
  var savedTitle = null;
  var connectMsgShown = false;
  function showConnectResult() {
    if (connectMsgShown) return;
    var cp = null;
    try { cp = new URLSearchParams(location.search).get('connect'); } catch (e) {}
    if (!cp) return;
    connectMsgShown = true;
    var okMsg = { gsheets: 'تم ربط Google Sheets ✓', gmail: 'تم ربط Gmail ✓' };
    var msg = okMsg[cp] || ('مقدرناش نكمل الربط (' + cp + '). جرّب تاني.');
    try { toast(msg); } catch (e) {}
    try { if (history.replaceState) history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  }

  function openView() {
    showConnectResult();
    view.hidden = false;
    document.body.classList.add('apps-open');
    var btn = document.getElementById('appsTopBtn') || document.getElementById('appsBtn');
    if (btn) btn.classList.add('active');
    var t = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (t && savedTitle === null) { savedTitle = { t: t.textContent, s: s ? s.textContent : '' }; }
    if (t) t.textContent = 'التطبيقات';
    if (s) s.textContent = 'اربط يوفيا بأدواتك';
    if (!state.loaded) load(); else load(true);
  }
  function closeView() {
    if (view.hidden) return;
    view.hidden = true; closeModal(); closeMenu();
    document.body.classList.remove('apps-open');
    var btn = document.getElementById('appsTopBtn') || document.getElementById('appsBtn');
    if (btn) btn.classList.remove('active');
    var t = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (savedTitle && t) { t.textContent = savedTitle.t; if (s) s.textContent = savedTitle.s; savedTitle = null; }
  }
  window.openAppsView = openView;
  window.closeAppsView = closeView;

  /* ---------- الأحداث ---------- */
  document.addEventListener('click', async function (e) {
    var t = e.target.closest ? e.target.closest('[data-ap-connect],[data-ap-menu],[data-ap-test],[data-ap-del]') : null;
    if (e.target === modal) return closeModal();
    if (!t) return;
    if (t.dataset.apConnect) {
      var a = state.apps.filter(function (x) { return x.id === t.dataset.apConnect; })[0];
      t.disabled = true; t.innerHTML = '<span class="spin"></span>';
      var d = await api('apps_connect_start', { provider: t.dataset.apConnect });
      t.disabled = false; t.textContent = 'وصل';
      if (!d.ok) {
        // مفيش زرار ميت: بنحوّله لوسم بيقول السبب الحقيقي، والضغط عليه تاني بيشرح أكتر
        if (a) {
          var label = '';
          if (d.code === 'not_configured') {
            label = /microsoft|outlook/i.test(String(d.error || '')) ? 'يحتاج موافقة مايكروسوفت' : 'يحتاج موافقة جوجل';
          } else if (a.id === 'outlook') {
            label = 'يحتاج موافقة مايكروسوفت';
          } else if (a.id === 'gsheets' || a.id === 'gmail') {
            label = 'يحتاج إعداد جوجل';
          } else label = 'مش متاح دلوقتي';
          a.state = 'blocked'; a.note = label; a.reason = d.error || d.code || '';
          render();
        }
        toast(d.error || 'حصل خطأ');
        return;
      }
      if (d.mode === 'myapp') {
        var mc = await api('apps_myapp_connect', { provider: t.dataset.apConnect });
        if (mc.ok) { toast('تم ربط ' + (mc.name || 'المنتج') + ' ✓'); load(true); }
        else toast(mc.error || 'مقدرتش أربط المنتج');
        return;
      }
      if (d.mode === 'telegram_code') openTelegram(d);
      else if (d.mode === 'oauth') { window.location.href = d.url; return; }
      else if (d.mode === 'db_form') openDb(a);
      else if (d.mode === 'conn_form') openConn(a);
      return;
    }
    if (t.dataset.apWhy) {
      var wa = state.apps.filter(function (x) { return x.id === t.dataset.apWhy; })[0];
      toast((wa && (wa.reason || wa.note)) || 'مش متاح دلوقتي');
      return;
    }
    if (t.dataset.apMenu) {
      if ($('.ap-menu')) { closeMenu(); return; }
      openMenu(t.dataset.apMenu, t); return;
    }
    if (t.dataset.apTest) {
      closeMenu();
      var name = t.dataset.apTest;
      toast('بختبر الاتصال…');
      var r = await api('apps_test', { provider: name });
      if (r.ok) toast('الاتصال شغال ✓ ' + (r.version || (r.chat && r.chat.title) || ''));
      else toast('فشل: ' + (r.message || r.error || r.code || 'خطأ'));
      return;
    }
    if (t.dataset.apDel) {
      closeMenu();
      var dd = await api('apps_delete', { provider: t.dataset.apDel });
      if (dd.ok) { toast('تم الفصل'); load(true); } else toast(dd.error || 'مقدرتش أفصله');
      return;
    }
  });
  if (q) q.addEventListener('input', render);
  var addBtn = document.getElementById('apAddFile'), fileInput = document.getElementById('apFile'), runBtn = document.getElementById('apRun');
  if (addBtn && fileInput) addBtn.addEventListener('click', function () { fileInput.click(); });
  if (fileInput) fileInput.addEventListener('change', async function () { var fl = Array.prototype.slice.call(fileInput.files || []); fileInput.value = ''; for (var i = 0; i < fl.length; i++) await addFile(fl[i]); });
  if (runBtn) runBtn.addEventListener('click', runBrain);
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-ap-db],[data-ap-rmfile]') : null;
    if (!t) return;
    if (t.dataset.apDb) { brain.db[t.dataset.apDb] = !brain.db[t.dataset.apDb]; renderSrcs(); return; }
    if (t.dataset.apRmfile !== undefined) { brain.files.splice(Number(t.dataset.apRmfile), 1); renderSrcs(); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (!modal.hidden) closeModal(); } });
  window.addEventListener('resize', closeMenu);

  function wire() {
    var btn = document.getElementById('appsBtn');
    if (btn) btn.addEventListener('click', function () { openView(); try { window.closeMobileSidebar && window.closeMobileSidebar(); } catch (e) {} });
    var nc = document.getElementById('newChatBtn');
    if (nc) nc.addEventListener('click', closeView);
    var hist = document.getElementById('history');
    if (hist) hist.addEventListener('click', closeView, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
