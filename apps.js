/* صفحة التطبيقات — يوفيا */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var sections = $('#sections'), modal = $('#modal'), sheet = $('#sheet'), q = $('#q');
  var state = { apps: [], poll: null, open: null };

  var ICONS = {
    telegram: '<svg viewBox="0 0 24 24" fill="#2AABEE"><path d="M21.9 4.3 19 19.4c-.2 1-.8 1.2-1.6.8l-4.4-3.3-2.1 2c-.2.2-.4.4-.9.4l.3-4.5 8.2-7.4c.4-.3-.1-.5-.6-.2L6.8 12.6l-4.3-1.4c-.9-.3-.9-.9.2-1.4l17-6.5c.8-.3 1.4.2 1.2 1z"/></svg>',
    gmail: '<svg viewBox="0 0 24 24"><path fill="#EA4335" d="M3 6.5v11a1.5 1.5 0 0 0 1.5 1.5H7V11l5 3.8L17 11v8h2.5A1.5 1.5 0 0 0 21 17.5v-11A2.5 2.5 0 0 0 17 4.7l-5 3.8-5-3.8A2.5 2.5 0 0 0 3 6.5z"/></svg>',
    gsheets: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2.5" fill="#0F9D58"/><path d="M8 9h8M8 12.5h8M8 16h8M12 9v7" stroke="#fff" stroke-width="1.3"/></svg>',
    outlook: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2.5" fill="#0F6CBD"/><path d="m3.8 7 8.2 6 8.2-6" stroke="#fff" stroke-width="1.4" fill="none"/></svg>',
    postgres: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="3" fill="#336791"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" fill="none" stroke="#336791" stroke-width="2"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" fill="none" stroke="#336791" stroke-width="2"/></svg>',
    mysql: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="6" rx="7" ry="3" fill="#00758F"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6" fill="none" stroke="#00758F" stroke-width="2"/><path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" fill="none" stroke="#00758F" stroke-width="2"/></svg>',
    stripe: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="#635BFF"/><path d="M11.6 9.6c0-.6.5-.8 1.2-.8 1 0 2.3.3 3.3.9V7.2a8 8 0 0 0-3.3-.7c-2.4 0-4 1.3-4 3.4 0 3.3 4.4 2.7 4.4 4.1 0 .7-.6.9-1.4.9-1 0-2.4-.4-3.5-1v2.6c1.2.5 2.4.7 3.5.7 2.5 0 4.1-1.2 4.1-3.4 0-3.5-4.3-2.9-4.3-4.2z" fill="#fff"/></svg>',
    shopify: '<svg viewBox="0 0 24 24"><path d="M15.5 5.6c-.2-.1-.6 0-.8 0-.1-.5-.4-1.2-.9-1.6-.5-.4-1.1-.3-1.5-.2-.1-.2-.4-.4-.7-.4-1.5 0-2.2 1.9-2.4 2.8l-1.4.4c-.4.1-.4.2-.5.6L6 20l9.5 1.8L20 4.4l-4.5 1.2z" fill="#95BF47"/><path d="M12.4 6.2c-.1.3-.2.7-.2 1.1l1.4-.4c0-.6-.1-1-.3-1.3-.2.1-.6.3-.9.6z" fill="#fff"/></svg>',
    woocommerce: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="14" rx="3" fill="#7F54B3"/><path d="M5.5 9.4h1.7l.8 4 .9-3.2h1.4l.9 3.2.8-4h1.6l-1.6 6h-1.5l-.8-3-.9 3H7.1z" fill="#fff"/></svg>',
    wordpress: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#21759B"/><path d="M6 12c0 2.4 1.4 4.5 3.4 5.5L6.6 9.6A6 6 0 0 0 6 12zm10.2-.5c0-.9-.3-1.5-.6-2-.4-.5-.7-.9-.7-1.4 0-.5.4-1 1-1 0 0-.8-.1-1.6.4-.6.4-1 .9-1 1.5 0 .5.3.9.6 1.4.3.5.5 1.1.5 1.9 0 1-.5 2.2-1 3.3l-1.4-3.9c0-.2-.1-.4-.1-.5 0-.2.1-.4.1-.5.2-.4.4-.9.4-1.3 0-.3-.1-.6-.2-.9 0 0 1 .1 1.5.6.2.2.3.5.3.9 0 .5-.2 1.1-.4 1.7z" fill="#fff"/></svg>',
    hostinger: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="#673DE6"/><path d="M8 7v10M16 7v10M8 12h8" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/></svg>',
    hubspot: '<svg viewBox="0 0 24 24"><circle cx="16" cy="7" r="2.6" fill="#FF7A59"/><circle cx="7" cy="17" r="2.6" fill="#FF7A59"/><circle cx="16.5" cy="16.5" r="2.2" fill="#FF7A59"/><path d="M16 9.6v4.6M14.3 16.2 9.2 17" stroke="#FF7A59" stroke-width="1.7" stroke-linecap="round"/></svg>',
    odoo: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4" fill="#714B67"/><ellipse cx="8.5" cy="12" rx="2.6" ry="2.2" fill="#fff"/><ellipse cx="15.5" cy="12" rx="2.6" ry="2.2" fill="#fff"/></svg>',
    mcp: '<svg viewBox="0 0 24 24" fill="none" stroke="#e0b25a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3v6M15 3v6"/><path d="M6 9h12v3a6 6 0 0 1-12 0z"/><path d="M12 18v3"/></svg>'
  };
  function icon(id) { return ICONS[id] || '<svg viewBox="0 0 24 24" fill="none" stroke="#e0b25a" stroke-width="1.8"><circle cx="12" cy="12" r="8"/></svg>'; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function toast(msg) {
    var w = $('#toast'); w.innerHTML = '<div>' + esc(msg) + '</div>';
    var d = w.firstChild; requestAnimationFrame(function () { d.classList.add('show'); });
    setTimeout(function () { d.classList.remove('show'); }, 2600);
  }
  async function api(action, body) {
    var h = { 'Content-Type': 'application/json' };
    try { var a = await window.novaGetAuthHeaders(); if (a && a.Authorization) h.Authorization = a.Authorization; } catch (e) {}
    var r = await fetch('/api/plan?action=' + action, { method: 'POST', headers: h, body: JSON.stringify(body || {}) });
    var d = null; try { d = await r.json(); } catch (e) {}
    if (!d) d = { ok: false, error: 'مفيش رد من السيرفر (' + r.status + ')', code: 'http_' + r.status };
    if (r.status === 401) { window.location.href = '/login.html'; throw new Error('auth'); }
    return d;
  }

  function row(a) {
    var right = '';
    if (a.state === 'connected') {
      right = '<span class="chip on">متصل ✓</span>' +
        '<button class="dots" data-menu="' + a.id + '" aria-label="خيارات">' +
        '<svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button>';
    } else if (a.state === 'ready' || a.kind === 'oauth') {
      // موصلات OAuth (جوجل/مايكروسوفت) ليها زرار «وصل» حتى وهي متعلمة «قريب»،
      // واللافتة بتتشال من السيرفر بعد نجاح الربط.
      right = '<button class="btn gold" data-connect="' + a.id + '">وصل</button>'
        + ((a.state !== 'ready' && a.note) ? ' <span class="chip soon">' + esc(a.note) + '</span>' : '');
    } else {
      right = '<span class="chip soon">' + esc(a.note || 'قريب') + '</span>';
    }
    var sub = a.desc;
    if (a.state === 'connected' && a.info && (a.info.detail || a.info.user)) {
      sub = [a.info.detail, a.info.user].filter(Boolean).join(' · ');
    }
    return '<div class="row" data-id="' + a.id + '">' +
      '<div class="ico">' + icon(a.id) + '</div>' +
      '<div class="meta"><div class="name">' + esc(a.name) + '</div><div class="desc" title="' + esc(a.desc) + '">' + esc(sub) + '</div></div>' +
      '<div class="act">' + right + '</div></div>';
  }

  function render() {
    var term = (q.value || '').trim().toLowerCase();
    var list = state.apps.filter(function (a) {
      if (!term) return true;
      return (a.name + ' ' + a.desc + ' ' + a.id).toLowerCase().indexOf(term) !== -1;
    });
    var groups = [
      { key: 'connected', title: 'مربوط' },
      { key: 'ready', title: 'متاح للربط' },
      { key: 'soon', title: 'قريب' }
    ];
    var html = '';
    groups.forEach(function (g) {
      var items = list.filter(function (a) { return (a.kind === 'oauth' && a.state === 'soon' ? 'ready' : a.state) === g.key; });
      if (!items.length) return;
      html += '<div class="sec-title">' + g.title + '</div><div class="card">' + items.map(row).join('') + '</div>';
    });
    sections.innerHTML = html || '<div class="sec-title">مفيش تطبيق بالاسم ده</div>';
    closeMenu();
  }

  async function load(silent) {
    try {
      var d = await api('apps_list');
      if (!d.ok) { sections.innerHTML = '<div class="note err">' + esc(d.error || 'مقدرتش أجيب التطبيقات') + '</div>'; return d; }
      state.apps = d.apps || [];
      render();
      return d;
    } catch (e) { if (!silent) toast('مقدرتش أحمّل التطبيقات'); }
  }

  /* ---------- القائمة المنسدلة ---------- */
  function closeMenu() { var m = $('.menu'); if (m) m.remove(); }
  function openMenu(id, anchor) {
    closeMenu();
    var m = document.createElement('div');
    m.className = 'menu';
    m.innerHTML = '<button data-test="' + id + '">اختبار الاتصال</button><button class="danger" data-del="' + id + '">فصل التطبيق</button>';
    document.body.appendChild(m);
    var r = anchor.getBoundingClientRect();
    m.style.top = (r.bottom + window.scrollY + 6) + 'px';
    m.style.left = (r.left + window.scrollX - 130) + 'px';
    setTimeout(function () { document.addEventListener('click', closeMenu, { once: true }); }, 0);
  }

  /* ---------- تليجرام ---------- */
  function openTelegram(d) {
    sheet.innerHTML =
      '<h2>ربط تليجرام</h2>' +
      '<p class="lead">١. افتح البوت <b>' + esc(d.bot || '') + '</b> في تليجرام<br>٢. ابعتله الكود ده زي ما هو<br>٣. الصفحة هتلاقيها «متصل» لوحدها</p>' +
      '<div class="code"><b id="tgCode">' + esc(d.code) + '</b><button class="btn sm" id="copyCode">نسخ</button></div>' +
      '<ol class="steps"><li>الكود صالح ' + (d.minutes || 15) + ' دقيقة وبيتستخدم مرة واحدة.</li>' +
      '<li>البوت بيبعتلك رسالة تأكيد على تليجرام أول ما يتم الربط.</li>' +
      '<li>تقدر تفصله في أي وقت من نفس الصفحة.</li></ol>' +
      '<div class="note info" id="tgWait"><span class="spin"></span> مستني أتأكد من تليجرام…</div>' +
      '<div class="foot-row">' +
      (d.bot ? '<a class="btn gold" href="https://t.me/' + esc(String(d.bot).replace('@', '')) + '" target="_blank" rel="noopener" style="text-align:center;line-height:1.6">افتح البوت</a>' : '') +
      '<button class="btn" id="closeModal">إغلاق</button></div>';
    modal.hidden = false;
    $('#copyCode').onclick = async function () {
      try { await navigator.clipboard.writeText(d.code); toast('الكود اتنسخ'); }
      catch (e) { var el = $('#tgCode'); var r = document.createRange(); r.selectNode(el); var s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('حدد الكود وانسخه'); }
    };
    $('#closeModal').onclick = close;
    if (state.poll) clearInterval(state.poll);
    var tries = 0;
    state.poll = setInterval(async function () {
      tries++;
      var out = await load(true);
      var tg = out && out.apps && out.apps.filter(function (a) { return a.id === 'telegram'; })[0];
      if (tg && tg.state === 'connected') {
        clearInterval(state.poll); state.poll = null;
        close(); toast('تم ربط تليجرام ✓');
      } else if (tries > 90) { clearInterval(state.poll); state.poll = null; }
    }, 4000);
  }

  /* ---------- قواعد البيانات ---------- */
  function openDb(a) {
    var isMysql = a.id === 'mysql';
    var port = a.defPort || (isMysql ? 3306 : 5432);
    sheet.innerHTML =
      '<h2>ربط ' + esc(a.name) + '</h2>' +
      '<p class="lead">بيانات القاعدة بتتشفر على السيرفر ومش بترجع تاني. هنجرب اتصال حقيقي قبل ما نحفظ.</p>' +
      '<label class="f">السيرفر (host)</label><input class="f" id="fHost" dir="ltr" placeholder="' + (isMysql ? 'db.example.com' : 'db.example.com') + '" autocomplete="off">' +
      '<div class="two"><div><label class="f">البورت</label><input class="f" id="fPort" dir="ltr" value="' + port + '"></div>' +
      '<div><label class="f">قاعدة البيانات</label><input class="f" id="fDb" dir="ltr" placeholder="' + (isMysql ? 'mydb' : 'postgres') + '"></div></div>' +
      '<label class="f">المستخدم</label><input class="f" id="fUser" dir="ltr" autocomplete="off">' +
      '<label class="f">الباسورد</label><input class="f" id="fPass" type="password" dir="ltr" autocomplete="new-password">' +
      '<label class="f" style="display:flex;align-items:center;gap:8px;margin-top:12px"><input type="checkbox" id="fSsl"' + (a.ssl ? ' checked' : '') + ' style="width:16px;height:16px"> اتصال مشفر (SSL)</label>' +
      '<div id="dbMsg"></div>' +
      '<div class="foot-row"><button class="btn gold" id="dbTest">جرّب الاتصال واحفظ</button><button class="btn" id="closeModal">إلغاء</button></div>';
    modal.hidden = false;
    $('#closeModal').onclick = close;
    $('#dbTest').onclick = async function () {
      var btn = $('#dbTest'), msg = $('#dbMsg');
      var body = {
        provider: a.id,
        host: $('#fHost').value.trim(),
        port: Number($('#fPort').value) || port,
        database: $('#fDb').value.trim(),
        user: $('#fUser').value.trim(),
        password: $('#fPass').value,
        ssl: $('#fSsl').checked,
        save: true
      };
      if (!body.host || !body.user || !body.password) { msg.innerHTML = '<div class="note err">اكمل السيرفر والمستخدم والباسورد.</div>'; return; }
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> بجرب…';
      msg.innerHTML = '';
      var d = await api('apps_db_test', body);
      btn.disabled = false; btn.textContent = 'جرّب الاتصال واحفظ';
      if (d.ok) {
        msg.innerHTML = '<div class="note ok">تم الاتصال ✓ نسخة السيرفر: <code>' + esc(d.version || '') + '</code></div>';
        toast('تم ربط ' + a.name + ' ✓');
        setTimeout(function () { close(); load(true); }, 1200);
      } else {
        msg.innerHTML = '<div class="note err"><b>' + esc(d.error || 'فشل الاتصال') + '</b>' +
          (d.code ? ' <code>' + esc(d.code) + '</code>' : '') +
          (d.message ? '<br><code>' + esc(d.message) + '</code>' : '') + '</div>';
      }
    };
  }

  function close() {
    modal.hidden = true; sheet.innerHTML = '';
    if (state.poll) { clearInterval(state.poll); state.poll = null; }
  }

  /* ---------- الأحداث ---------- */
  document.addEventListener('click', async function (e) {
    var t = e.target.closest('[data-connect],[data-menu],[data-test],[data-del],[data-close]');
    if (e.target === modal || e.target.hasAttribute('data-close')) return close();
    if (!t) return;
    if (t.dataset.connect) {
      var a = state.apps.filter(function (x) { return x.id === t.dataset.connect; })[0];
      t.disabled = true; t.innerHTML = '<span class="spin"></span>';
      var d = await api('apps_connect_start', { provider: t.dataset.connect });
      t.disabled = false; t.textContent = 'وصل';
      if (!d.ok) { toast(d.error || 'حصل خطأ'); return; }
      if (d.mode === 'telegram_code') openTelegram(d);
      else if (d.mode === 'oauth') { window.location.href = d.url; return; }
      else if (d.mode === 'db_form') openDb(a);
      else if (d.mode === 'conn_form') toast('الربط ده من جوه التطبيق — أيقونة المربعات في التوب بار');
      return;
    }
    if (t.dataset.menu) {
      var id = t.dataset.menu;
      if ($('.menu')) { closeMenu(); return; }
      openMenu(id, t);
      return;
    }
    if (t.dataset.test) {
      closeMenu();
      var name = t.dataset.test;
      toast('بختبر الاتصال…');
      var r = await api('apps_test', { provider: name });
      if (r.ok) toast('الاتصال شغال ✓ ' + (r.version || (r.chat && r.chat.title) || ''));
      else toast('فشل: ' + (r.message || r.error || r.code || 'خطأ'));
      return;
    }
    if (t.dataset.del) {
      closeMenu();
      var pid = t.dataset.del;
      var dd = await api('apps_delete', { provider: pid });
      if (dd.ok) { toast('تم الفصل'); load(true); } else toast(dd.error || 'مقدرتش أفصله');
      return;
    }
  });
  q.addEventListener('input', render);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.addEventListener('resize', closeMenu);

  /* ---------- بدء ---------- */
  (async function boot() {
    if (!window.novaSupabase) { window.location.replace('/login.html'); return; }
    var s = await window.novaSupabase.auth.getSession();
    if (!s || !s.data || !s.data.session) { window.location.replace('/login.html'); return; }
    await load();
    // رجوع من موافقة جوجل: ?connect=gsheets|gmail|denied|bad_state|...
    try {
      var cp = new URLSearchParams(location.search).get('connect');
      if (cp) {
        var okMsg = { gsheets: 'تم ربط Google Sheets ✓', gmail: 'تم ربط Gmail ✓' };
        var msg = okMsg[cp] || 'مقدرناش نكمل الربط (' + cp + '). جرّب تاني.';
        toast(msg);
        if (history.replaceState) history.replaceState(null, '', location.pathname);
      }
    } catch (e) {}
  })();
})();
