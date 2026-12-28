/* الشبكة — أصحاب وشركات وطلبات عروض سعر ودعوات، متزامنة على Supabase بين الأجهزة والحسابات */
(function () {
  'use strict';
  var v = document.getElementById('netView');
  if (!v) return;
  var tabsEl = document.getElementById('netTabs'), bodyEl = document.getElementById('netBody');
  var tab = 'people';
  var N = { me: { name: '', bio: '', email: '' }, people: [], companies: [], rfqs: [], invites: [] };
  var busy = false, err = '';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function n(x) { var vv = Number(x || 0); try { return vv.toLocaleString('ar-EG'); } catch (e) { return String(vv); } }
  function card(t, inner) { return '<div class="nw-card"><h3>' + t + '</h3>' + inner + '</div>'; }
  function note(t) { return '<p class="nw-note">' + t + '</p>'; }
  function pill(txt, cls) { return '<span class="nw-pill ' + (cls || '') + '">' + esc(txt) + '</span>'; }
  function when(iso) { try { return new Date(iso).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } }

  function tokenFromStorage() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('-auth-token') === -1) continue;
        var raw = localStorage.getItem(k) || '';
        var o = null;
        try { o = JSON.parse(raw); } catch (e) { o = null; }
        var cand = [];
        if (Array.isArray(o)) cand = o;
        if (o && o.access_token) cand.push(o.access_token);
        if (o && o.currentSession && o.currentSession.access_token) cand.push(o.currentSession.access_token);
        if (o && o.session && o.session.access_token) cand.push(o.session.access_token);
        for (var j = 0; j < cand.length; j++) if (typeof cand[j] === 'string' && cand[j].length > 40) return cand[j];
      }
    } catch (e) { }
    return '';
  }
  async function token() {
    try { if (typeof getYoviaAccessToken === 'function') { var t = await getYoviaAccessToken(); if (t) return t; } } catch (e) { }
    var s2 = tokenFromStorage();
    return s2 || null;
  }
  async function api(action, body) {
    var t = await token();
    if (!t) throw new Error('سجّل دخول الأول');
    var r = await fetch('/api/plan?action=net_' + action, {
      method: body ? 'POST' : 'GET',
      headers: Object.assign({ 'Content-Type': 'application/json' }, { Authorization: 'Bearer ' + t }),
      body: body ? JSON.stringify(body) : undefined
    });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }
  async function reload() {
    try {
      var j = await api('state');
      if (j && j.ok) { N = j; err = ''; }
      else err = (j && j.error) || 'تعذّر التحميل';
    } catch (e) { err = String(e && e.message || e); }
  }
  async function run(op, data) {
    if (busy) return;
    busy = true;
    try {
      var j = await api('op', { op: op, data: data || {} });
      if (!j || !j.ok) { if (j && j.error) alert(j.error); }
    } catch (e) { alert(String(e && e.message || e)); }
    busy = false;
    await reload();
    render();
  }

  /* ---------- أصحاب ---------- */
  function renderPeople() {
    var html = '<div class="nw-grid">';
    html += '<div class="nw-kpi"><b>' + n(N.people.filter(function (p) { return !p.blocked; }).length) + '</b><span>صاحب</span></div>';
    html += '<div class="nw-kpi"><b>' + n(N.people.filter(function (p) { return p.blocked; }).length) + '</b><span>محظور</span></div>';
    html += '<div class="nw-kpi"><b>' + n(N.invites.filter(function (i) { return i.status === 'pending' && i.dir === 'in'; }).length) + '</b><span>دعوة جاتلك</span></div>';
    html += '</div>';
    html += '<div class="nw-inrow"><input id="nwPName" placeholder="اسم الصاحب"><input id="nwPComp" placeholder="شركة (اختياري)"><input id="nwPHandle" placeholder="إيميل أو موبايل (اختياري)" dir="ltr"><button class="ap-btn gold" id="nwPAdd" type="button">أضف صاحب</button></div>';
    if (!N.people.length) return html + '<div class="ap-note info">مفيش أصحاب لسه. ضيف أول واحد.</div>';
    html += card('أصحابي', N.people.map(function (p, i) {
      return '<div class="nw-row' + (p.blocked ? ' blocked' : '') + '"><div class="nw-main"><b>' + esc(p.name) + '</b>' +
        '<small>' + esc([p.company, p.handle].filter(Boolean).join(' · ') || '—') + '</small></div>' +
        '<div class="nw-acts">' + (p.blocked ? pill('محظور', 'bad') : '') +
        '<button class="nw-mini" type="button" data-nw-invite="' + esc(p.id) + '">ابعت دعوة</button>' +
        '<button class="nw-mini" type="button" data-nw-block="' + esc(p.id) + '">' + (p.blocked ? 'فك الحظر' : 'حظر') + '</button>' +
        '<button class="nw-mini del" type="button" data-nw-delp="' + esc(p.id) + '">مسح</button></div></div>';
    }).join('') + note('الدعوة بتتحفظ على السيرفر مربوطة بإيميل أو موبايل الشخص، وأول ما يدخل يوفيا بالحساب ده بتظهرله ويقدر يقبلها.')) ;
    return html;
  }

  /* ---------- شركات B2B ---------- */
  function renderCompanies() {
    var html = '<div class="nw-inrow"><input id="nwCName" placeholder="اسم الشركة"><input id="nwCDom" placeholder="الدومين — example.com" dir="ltr"><input id="nwCSector" placeholder="المجال (اختياري)"><button class="ap-btn gold" id="nwCAdd" type="button">أضف شركة</button></div>';
    if (!N.companies.length) return html + '<div class="ap-note info">مفيش شركات لسه. الدليل بيتوثّق بالدومين: نفس الدومين = نفس الشركة.</div>';
    html += card('دليل الشركات', N.companies.map(function (c, i) {
      var reqs = N.rfqs.filter(function (r) { return r.company === c.name; }).length;
      return '<div class="nw-row"><div class="nw-main"><b>' + esc(c.name) + '</b><small>' + esc(c.domain) + (c.sector ? ' · ' + esc(c.sector) : '') + '</small></div>' +
        '<div class="nw-acts">' + pill(reqs ? reqs + ' طلب' : 'موثّقة بالدومين', reqs ? '' : 'ok') +
        '<button class="nw-mini" type="button" data-nw-rfq="' + i + '">طلب عرض سعر</button>' +
        '<button class="nw-mini del" type="button" data-nw-delc="' + esc(c.id) + '">مسح</button></div></div>';
    }).join('') + note('التوثيق هنا إن الشركة ليها دومين مسجّل عندك — مفيش تحقق من برّه.'));
    return html;
  }

  /* ---------- طلبات عروض السعر ---------- */
  function renderRfq() {
    var html = '<div class="nw-grid">';
    html += '<div class="nw-kpi"><b>' + n(N.rfqs.length) + '</b><span>طلب</span></div>';
    html += '<div class="nw-kpi"><b>' + n(N.rfqs.filter(function (r) { return r.status === 'accepted'; }).length) + '</b><span>مقبول</span></div>';
    html += '<div class="nw-kpi"><b>' + n(N.rfqs.filter(function (r) { return r.status === 'declined'; }).length) + '</b><span>معتذر عنه</span></div>';
    html += '</div>';
    if (!N.rfqs.length) return html + '<div class="ap-note info">مفيش طلبات. اعمل طلب من تبويب «شركات».</div>';
    html += card('الطلبات', N.rfqs.map(function (r, i) {
      var st = { draft: ['مسودة', ''], sent: ['متبعت', 'warn'], accepted: ['مقبول', 'ok'], declined: ['معتذر', 'bad'] }[r.status] || ['—', ''];
      var incoming = r.dir === 'in';
      return '<div class="nw-rfq"><div class="nw-row"><div class="nw-main"><b>' + esc(r.company) + '</b><small>' + esc(r.what || 'طلب عرض سعر') + (r.amount ? ' · ' + n(r.amount) + ' جنيه' : '') + (incoming ? ' · من ' + esc(r.ownerEmail || 'حساب تاني') : '') + '</small></div>' +
        '<div class="nw-acts">' + pill(st[0], st[1]) + (incoming ? pill('وارد', 'ok') : '') +
        (!incoming && r.status === 'draft' ? '<button class="nw-mini" type="button" data-nw-send="' + i + '">علّم كمتبعت</button>' : '') +
        (r.status !== 'accepted' ? '<button class="nw-mini" type="button" data-nw-acc="' + i + '">قبول</button>' : '') +
        (r.status !== 'declined' ? '<button class="nw-mini" type="button" data-nw-dec="' + i + '">اعتذار</button>' : '') +
        (!incoming ? '<button class="nw-mini del" type="button" data-nw-delr="' + i + '">مسح</button>' : '') + '</div></div>' +
        (r.log && r.log.length ? '<div class="nw-log">' + r.log.map(function (l) { return '<div>· ' + esc(l) + '</div>'; }).join('') + '</div>' : '') +
        '<div class="nw-inrow"><input class="nw-note-in" data-nw-notein="' + i + '" placeholder="سجّل رد أو ملاحظة على الطلب"><button class="nw-mini" type="button" data-nw-noteadd="' + i + '">سجّل</button></div></div>';
    }).join('') + note('القبول والاعتذار بيتحفظوا على السيرفر، فصاحب الحساب التاني بيشوف الرد على جهازه.'));
    return html;
  }

  /* ---------- الدعوات ---------- */
  function renderInvites() {
    if (!N.invites.length) return '<div class="ap-note info">مفيش دعوات. ابعت دعوة من تبويب «أصحاب».</div>';
    var focus = String(window.__nwFocusInvite || '');
    var focusRow = N.invites.filter(function (x) { return String(x.id) === focus; })[0] || null;
    var top = focusRow ? '<div class="nw-hl-banner">📩 وصلتك دعوة' + (focusRow.fromEmail ? ' من ' + esc(focusRow.fromEmail) : '') +
      (focusRow.status === 'pending' ? ' — اضغط «قبول» تحت وهيتبقى متصل بيك في الشبكة.' : ' (اترد عليها قبل كده).') + '</div>' : '';
    return top + card('الدعوات', N.invites.map(function (iv, i) {
      var st = { pending: ['معلّقة', 'warn'], accepted: ['اتقبلت', 'ok'], declined: ['اترفضت', 'bad'] }[iv.status] || ['—', ''];
      var incoming = iv.dir === 'in';
      var isFocus = String(iv.id) === focus;
      return '<div class="nw-row' + (isFocus ? ' nw-hl' : '') + '" data-invite-id="' + esc(iv.id) + '"><div class="nw-main"><b>' + esc(iv.who || iv.toEmail) + '</b><small>' +
        esc(incoming ? ('دعوة جاتلك من ' + (iv.fromEmail || iv.fromName || 'حساب')) : ('دعوة بعتّها' + (iv.toEmail ? ' لـ ' + iv.toEmail : ''))) +
        (iv.at ? ' · ' + when(iv.at) : '') + '</small></div>' +
        '<div class="nw-acts">' + pill(st[0], st[1]) +
        (incoming && iv.status === 'pending' ? '<button class="nw-mini" type="button" data-nw-ivacc="' + i + '">قبول</button><button class="nw-mini del" type="button" data-nw-ivdec="' + i + '">رفض</button>' : '') +
        '</div></div>';
    }).join('') + note('الدعوة سجل واحد على السيرفر: تبعتها من حسابك، وتظهر للشخص في حسابه، وردّه بيرجع لك.'));
  }

  /* ---------- هويتي ---------- */
  function renderMe() {
    return card('هويتي في الشبكة',
      '<div class="nw-inrow"><input id="nwMeName" value="' + esc(N.me.name) + '" placeholder="اسم الوكيل — مثال: وكيل مصنع القهوة"></div>' +
      '<div class="nw-inrow"><textarea id="nwMeBio" class="nw-ta" placeholder="نبذة قصيرة: بتعمل إيه، وبتدور على إيه">' + esc(N.me.bio) + '</textarea></div>' +
      '<button class="ap-btn gold" id="nwMeSave" type="button">حفظ الهوية</button>' +
      note('الهوية محفوظة على السيرفر ومربوطة بحسابك' + (N.me.email ? ' (' + esc(N.me.email) + ')' : '') + '.'));
  }

  function focusScroll() {
    try {
      var el = bodyEl.querySelector('.nw-row.nw-hl');
      if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch (e) { }
  }
  function render() {
    Array.prototype.forEach.call(tabsEl.querySelectorAll('[data-nw-tab]'), function (b) { b.classList.toggle('on', b.dataset.nwTab === tab); });
    var map = { people: renderPeople, companies: renderCompanies, rfq: renderRfq, invites: renderInvites, me: renderMe };
    var banner = err ? '<div class="ap-note warn">' + esc(err) + '</div>' : '';
    bodyEl.innerHTML = banner + (map[tab] || renderPeople)();
    wire();
    if (window.__nwFocusInvite) setTimeout(focusScroll, 120);
  }

  function wire() {
    var pa = document.getElementById('nwPAdd');
    if (pa) pa.addEventListener('click', function () {
      var nm = (document.getElementById('nwPName').value || '').trim(); if (!nm) return;
      run('person_add', { name: nm, company: (document.getElementById('nwPComp').value || '').trim(), handle: (document.getElementById('nwPHandle').value || '').trim() });
    });
    var ca = document.getElementById('nwCAdd');
    if (ca) ca.addEventListener('click', function () {
      var nm = (document.getElementById('nwCName').value || '').trim(); if (!nm) return;
      var dom = (document.getElementById('nwCDom').value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      run('company_add', { name: nm, domain: dom, sector: (document.getElementById('nwCSector').value || '').trim() });
    });
    var ms = document.getElementById('nwMeSave');
    if (ms) ms.addEventListener('click', function () {
      run('me', { name: (document.getElementById('nwMeName').value || '').trim(), bio: (document.getElementById('nwMeBio').value || '').trim() });
    });
  }

  bodyEl.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    var d = t.dataset;
    if (d.nwInvite) {
      var p = N.people.filter(function (x) { return x.id === d.nwInvite; })[0];
      if (!p) return;
      var target = window.prompt('إيميل أو موبايل الشخص اللي هتبعتهوله:', p.handle || '');
      if (target == null) return;
      target = String(target).trim();
      if (!target) return;
      var isPhone = /^[+\d][\d\s-]{6,}$/.test(target);
      run('invite_send', { who: p.name, fromName: N.me.name || '', toEmail: isPhone ? '' : target, toPhone: isPhone ? target.replace(/[^\d+]/g, '') : '' });
      return;
    }
    if (d.nwBlock) { run('person_block', { id: d.nwBlock }); return; }
    if (d.nwDelp) { if (confirm('تمسح الصاحب ده؟')) run('person_del', { id: d.nwDelp }); return; }
    if (d.nwRfq) {
      var c = N.companies[Number(d.nwRfq)]; if (!c) return;
      var to = window.prompt('تبعته لمين؟ إيميل الحساب التاني (سيبه فاضي لو الطلب ليك):', '');
      if (to == null) return;
      run('rfq_create', { company: c.name, what: 'عرض سعر', toEmail: String(to).trim() }).then(function () { tab = 'rfq'; render(); });
      return;
    }
    if (d.nwDelc) { if (confirm('تمسح الشركة؟')) run('company_del', { id: d.nwDelc }); return; }
    if (d.nwSend) { var r = N.rfqs[Number(d.nwSend)]; if (r) run('rfq_status', { id: r.id, ownerId: r.ownerId, status: 'sent' }); return; }
    if (d.nwAcc) { var r2 = N.rfqs[Number(d.nwAcc)]; if (r2) run('rfq_status', { id: r2.id, ownerId: r2.ownerId, status: 'accepted' }); return; }
    if (d.nwDec) { var r3 = N.rfqs[Number(d.nwDec)]; if (r3) run('rfq_status', { id: r3.id, ownerId: r3.ownerId, status: 'declined' }); return; }
    if (d.nwDelr) { var r4 = N.rfqs[Number(d.nwDelr)]; if (r4 && confirm('تمسح الطلب؟')) run('rfq_del', { id: r4.id }); return; }
    if (d.nwNoteadd) {
      var i4 = Number(d.nwNoteadd);
      var inp = bodyEl.querySelector('[data-nw-notein="' + i4 + '"]');
      var txt = (inp && inp.value || '').trim(); if (!txt) return;
      var r5 = N.rfqs[i4]; if (r5) run('rfq_note', { id: r5.id, ownerId: r5.ownerId, note: txt });
      return;
    }
    if (d.nwIvacc) { var i6 = N.invites[Number(d.nwIvacc)]; if (i6) run('invite_answer', { id: i6.id, ownerId: i6.ownerId, status: 'accepted' }); return; }
    if (d.nwIvdec) { var i7 = N.invites[Number(d.nwIvdec)]; if (i7) run('invite_answer', { id: i7.id, ownerId: i7.ownerId, status: 'declined' }); return; }
  });

  tabsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-nw-tab]'); if (!b) return;
    tab = b.dataset.nwTab; render();
  });

  window.openNet = function () {
    v.hidden = false;
    document.body.classList.add('nw-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'الشبكة';
    if (s) s.textContent = 'أصحاب وشركات وطلبات — متزامنة بين الأجهزة';
    bodyEl.innerHTML = '<div class="ap-note info">بنجيب بياناتك…</div>';
    reload().then(render);
  };
  window.closeNet = function () {
    v.hidden = true;
    document.body.classList.remove('nw-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'محادثة جديدة';
    if (s) s.textContent = 'جاهز للمساعدة';
  };
  var x = document.getElementById('nwClose'); if (x) x.addEventListener('click', function () { window.closeNet(); });
  // لينك الدعوة في الإيميل (?invite=<id>) بيفتح يوفيا على تبويب الدعوات ويميّز الدعوة
  function inviteIdFromUrl() {
    try { return String(new URLSearchParams(location.search).get('invite') || ''); } catch (e) { return ''; }
  }
  async function hasSession() { return !!(await token()); }
  (async function openInviteFromUrl() {
    var id = inviteIdFromUrl();
    if (!id || typeof window.openNet !== 'function') return;
    window.__nwFocusInvite = id;
    tab = 'invites';
    // بنستنى الجلسة تجهز (المستخدم ممكن يكون لسه بيسجل دخول)
    for (var i = 0; i < 40; i++) {
      if (await hasSession()) break;
      await new Promise(function (r) { setTimeout(r, 500); });
    }
    window.openNet();
  })();
})();
