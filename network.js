/* الشبكة — أصحاب وشركات وطلبات عروض سعر وهويتي (كل الحساب على الجهاز جوه الحساب) */
(function () {
  'use strict';
  var v = document.getElementById('netView');
  if (!v) return;
  var tabsEl = document.getElementById('netTabs'), bodyEl = document.getElementById('netBody');
  var tab = 'people';
  var N = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function n(x) { var v = Number(x || 0); try { return v.toLocaleString('ar-EG'); } catch (e) { return String(v); } }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function key() { try { if (typeof dataStorageKey === 'function') return dataStorageKey() + '.net'; } catch (e) {} return 'Yovia.net.v1'; }
  function blank() { return { me: { name: '', bio: '' }, people: [], companies: [], rfqs: [], invites: [] }; }
  function load() {
    try { var raw = localStorage.getItem(key()); N = raw ? JSON.parse(raw) : null; } catch (e) { N = null; }
    if (!N) N = blank();
    ['people', 'companies', 'rfqs', 'invites'].forEach(function (k) { if (!Array.isArray(N[k])) N[k] = []; });
    if (!N.me) N.me = { name: '', bio: '' };
  }
  function save() { try { localStorage.setItem(key(), JSON.stringify(N)); } catch (e) {} }

  var SERVER = 'ده محفوظ على جهازك جوه حسابك. إن حد تاني يستقبل دعوة أو يرد على طلب عرض سعر من جهازه — <b>يحتاج سيرفر</b>، ولسه مش موجود.';

  function card(t, inner) { return '<div class="nw-card"><h3>' + t + '</h3>' + inner + '</div>'; }
  function note(t) { return '<p class="nw-note">' + t + '</p>'; }
  function pill(txt, cls) { return '<span class="nw-pill ' + (cls || '') + '">' + esc(txt) + '</span>'; }

  /* ---------- أصحاب ---------- */
  function renderPeople() {
    var html = '<div class="nw-grid">';
    html += '<div class="nw-kpi"><b>' + n(N.people.filter(function (p) { return !p.blocked; }).length) + '</b><span>صاحب</span></div>';
    html += '<div class="nw-kpi"><b>' + n(N.people.filter(function (p) { return p.blocked; }).length) + '</b><span>محظور</span></div>';
    html += '<div class="nw-kpi"><b>' + n(N.invites.filter(function (i) { return i.status === 'pending'; }).length) + '</b><span>دعوة معلّقة</span></div>';
    html += '</div>';
    html += '<div class="nw-inrow"><input id="nwPName" placeholder="اسم الصاحب"><input id="nwPComp" placeholder="شركة (اختياري)"><input id="nwPHandle" placeholder="إيميل أو موبايل (اختياري)" dir="ltr"><button class="ap-btn gold" id="nwPAdd" type="button">أضف صاحب</button></div>';
    if (!N.people.length) return html + '<div class="ap-note info">مفيش أصحاب لسه. ضيف أول واحد.</div>';
    html += card('أصحابي', N.people.map(function (p, i) {
      return '<div class="nw-row' + (p.blocked ? ' blocked' : '') + '"><div class="nw-main"><b>' + esc(p.name) + '</b>' +
        '<small>' + esc([p.company, p.handle].filter(Boolean).join(' · ') || '—') + '</small></div>' +
        '<div class="nw-acts">' + (p.blocked ? pill('محظور', 'bad') : '') +
        '<button class="nw-mini" type="button" data-nw-invite="' + i + '">ابعت دعوة</button>' +
        '<button class="nw-mini" type="button" data-nw-block="' + i + '">' + (p.blocked ? 'فك الحظر' : 'حظر') + '</button>' +
        '<button class="nw-mini del" type="button" data-nw-delp="' + i + '">مسح</button></div></div>';
    }).join('') + note('«ابعت دعوة» بتسجّل الدعوة عندك بحالة «معلّقة». ' + SERVER));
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
        '<button class="nw-mini del" type="button" data-nw-delc="' + i + '">مسح</button></div></div>';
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
      return '<div class="nw-rfq"><div class="nw-row"><div class="nw-main"><b>' + esc(r.company) + '</b><small>' + esc(r.what || 'طلب عرض سعر') + (r.amount ? ' · ' + n(r.amount) + ' جنيه' : '') + '</small></div>' +
        '<div class="nw-acts">' + pill(st[0], st[1]) +
        (r.status === 'draft' ? '<button class="nw-mini" type="button" data-nw-send="' + i + '">علّم كمتبعت</button>' : '') +
        (r.status !== 'accepted' ? '<button class="nw-mini" type="button" data-nw-acc="' + i + '">قبول</button>' : '') +
        (r.status !== 'declined' ? '<button class="nw-mini" type="button" data-nw-dec="' + i + '">اعتذار</button>' : '') +
        '<button class="nw-mini del" type="button" data-nw-delr="' + i + '">مسح</button></div></div>' +
        (r.log && r.log.length ? '<div class="nw-log">' + r.log.map(function (l) { return '<div>· ' + esc(l) + '</div>'; }).join('') + '</div>' : '') +
        '<div class="nw-inrow"><input class="nw-note-in" data-nw-notein="' + i + '" placeholder="سجّل رد أو ملاحظة على الطلب"><button class="nw-mini" type="button" data-nw-noteadd="' + i + '">سجّل</button></div></div>';
    }).join('') + note('القبول والاعتذار هنا تسجيل لقرارك إنت، مش رد جاي من الشركة. ' + SERVER));
    return html;
  }

  /* ---------- الدعوات ---------- */
  function renderInvites() {
    if (!N.invites.length) return '<div class="ap-note info">مفيش دعوات. ابعت دعوة من تبويب «أصحاب».</div>';
    return card('الدعوات', N.invites.map(function (iv, i) {
      var st = { pending: ['معلّقة', 'warn'], accepted: ['اتقبلت', 'ok'], declined: ['اترفضت', 'bad'] }[iv.status] || ['—', ''];
      return '<div class="nw-row"><div class="nw-main"><b>' + esc(iv.who) + '</b><small>' + esc(iv.kind === 'out' ? 'دعوة بعتّها' : 'دعوة جاتلك') + '</small></div>' +
        '<div class="nw-acts">' + pill(st[0], st[1]) +
        (iv.status === 'pending' ? '<button class="nw-mini" type="button" data-nw-ivacc="' + i + '">اتقبلت</button><button class="nw-mini del" type="button" data-nw-ivdec="' + i + '">اترفضت</button>' : '') +
        '</div></div>';
    }).join('') + note('كل الدعوات مسجّلة عندك بس — مفيش دعوة بتوصل لحد تاني من غير سيرفر.'));
  }

  /* ---------- هويتي ---------- */
  function renderMe() {
    return card('هويتي في الشبكة',
      '<div class="nw-inrow"><input id="nwMeName" value="' + esc(N.me.name) + '" placeholder="اسم الوكيل — مثال: وكيل مصنع القهوة"></div>' +
      '<div class="nw-inrow"><textarea id="nwMeBio" class="nw-ta" placeholder="نبذة قصيرة: بتعمل إيه، وبتدور على إيه">' + esc(N.me.bio) + '</textarea></div>' +
      '<button class="ap-btn gold" id="nwMeSave" type="button">حفظ الهوية</button>' +
      note('الهوية دي بتتعرض في الشبكة لما يبقى فيه سيرفر. دلوقتي محفوظة عندك.'));
  }

  function render() {
    Array.prototype.forEach.call(tabsEl.querySelectorAll('[data-nw-tab]'), function (b) { b.classList.toggle('on', b.dataset.nwTab === tab); });
    var map = { people: renderPeople, companies: renderCompanies, rfq: renderRfq, invites: renderInvites, me: renderMe };
    bodyEl.innerHTML = (map[tab] || renderPeople)();
    wire();
  }

  function wire() {
    var pa = document.getElementById('nwPAdd');
    if (pa) pa.addEventListener('click', function () {
      var nm = (document.getElementById('nwPName').value || '').trim(); if (!nm) return;
      N.people.push({ id: uid(), name: nm, company: (document.getElementById('nwPComp').value || '').trim(), handle: (document.getElementById('nwPHandle').value || '').trim(), blocked: false });
      save(); render();
    });
    var ca = document.getElementById('nwCAdd');
    if (ca) ca.addEventListener('click', function () {
      var nm = (document.getElementById('nwCName').value || '').trim(); if (!nm) return;
      var dom = (document.getElementById('nwCDom').value || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      N.companies.push({ id: uid(), name: nm, domain: dom, sector: (document.getElementById('nwCSector').value || '').trim() });
      save(); render();
    });
    var ms = document.getElementById('nwMeSave');
    if (ms) ms.addEventListener('click', function () {
      N.me.name = (document.getElementById('nwMeName').value || '').trim();
      N.me.bio = (document.getElementById('nwMeBio').value || '').trim();
      save(); render();
    });
  }

  bodyEl.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    var d = t.dataset;
    if (d.nwInvite) {
      var p = N.people[Number(d.nwInvite)];
      N.invites.unshift({ id: uid(), who: p.name, kind: 'out', status: 'pending', at: Date.now() });
      save(); render(); return;
    }
    if (d.nwBlock) { var p2 = N.people[Number(d.nwBlock)]; p2.blocked = !p2.blocked; save(); render(); return; }
    if (d.nwDelp) { N.people.splice(Number(d.nwDelp), 1); save(); render(); return; }
    if (d.nwRfq) {
      var c = N.companies[Number(d.nwRfq)];
      N.rfqs.unshift({ id: uid(), company: c.name, what: 'عرض سعر', status: 'draft', log: [], at: Date.now() });
      tab = 'rfq'; save(); render(); return;
    }
    if (d.nwDelc) { N.companies.splice(Number(d.nwDelc), 1); save(); render(); return; }
    if (d.nwSend) { var r = N.rfqs[Number(d.nwSend)]; r.status = 'sent'; r.log = (r.log || []).concat(['علّمت الطلب كمتبعت ' + new Date().toLocaleDateString('ar-EG')]); save(); render(); return; }
    if (d.nwAcc) { var r2 = N.rfqs[Number(d.nwAcc)]; r2.status = 'accepted'; r2.log = (r2.log || []).concat(['سجّلت إن الطلب اتقبل']); save(); render(); return; }
    if (d.nwDec) { var r3 = N.rfqs[Number(d.nwDec)]; r3.status = 'declined'; r3.log = (r3.log || []).concat(['سجّلت اعتذار']); save(); render(); return; }
    if (d.nwDelr) { N.rfqs.splice(Number(d.nwDelr), 1); save(); render(); return; }
    if (d.nwNoteadd) {
      var i4 = Number(d.nwNoteadd);
      var inp = bodyEl.querySelector('[data-nw-notein="' + i4 + '"]');
      var txt = (inp && inp.value || '').trim(); if (!txt) return;
      N.rfqs[i4].log = (N.rfqs[i4].log || []).concat([txt]);
      save(); render(); return;
    }
    if (d.nwIvacc) { N.invites[Number(d.nwIvacc)].status = 'accepted'; save(); render(); return; }
    if (d.nwIvdec) { N.invites[Number(d.nwIvdec)].status = 'declined'; save(); render(); return; }
  });

  tabsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-nw-tab]'); if (!b) return;
    tab = b.dataset.nwTab; render();
  });

  window.openNet = function () {
    load();
    v.hidden = false;
    document.body.classList.add('nw-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'الشبكة';
    if (s) s.textContent = 'أصحاب وشركات وطلبات';
    render();
  };
  window.closeNet = function () {
    v.hidden = true;
    document.body.classList.remove('nw-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'محادثة جديدة';
    if (s) s.textContent = 'جاهز للمساعدة';
  };
  var x = document.getElementById('nwClose'); if (x) x.addEventListener('click', function () { window.closeNet(); });
})();
