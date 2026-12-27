/* المساحات — مساحة مشتركة للعيلة أو الفريق (كل الحساب على الجهاز جوه الحساب) */
(function () {
  'use strict';
  var v = document.getElementById('spacesView');
  if (!v) return;
  var tabsEl = document.getElementById('spTabs'), bodyEl = document.getElementById('spBody');
  var tab = 'meet';
  var S = null; // المساحة

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function n(x, d) { var v = Number(x || 0); try { return v.toLocaleString('ar-EG', { maximumFractionDigits: d == null ? 0 : d }); } catch (e) { return String(v); } }
  function egp(x) { return n(x, 0) + ' جنيه'; }
  function key() { try { if (typeof dataStorageKey === 'function') return dataStorageKey() + '.space'; } catch (e) {} return 'Yovia.space.v1'; }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function newCode() { var s = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', o = ''; for (var i = 0; i < 6; i++) o += s[Math.floor(Math.random() * s.length)]; return 'SP-' + o; }

  function blank() {
    return { name: 'مساحتي', code: newCode(), members: ['أنا'], meet: {}, polls: [], lists: [], expenses: [], settled: [] };
  }
  function load() {
    try { var raw = localStorage.getItem(key()); S = raw ? JSON.parse(raw) : null; } catch (e) { S = null; }
    if (!S || !S.members) S = blank();
    ['meet', 'polls', 'lists', 'expenses', 'settled'].forEach(function (k) { if (!S[k]) S[k] = (k === 'meet' ? {} : []); });
    if (!S.members.length) S.members = ['أنا'];
  }
  function save() { try { localStorage.setItem(key(), JSON.stringify(S)); } catch (e) {} }

  /* ---------- أيام الأسبوع الجاي ---------- */
  function nextDays(count) {
    var out = [], d = new Date();
    for (var i = 0; i < count; i++) {
      var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      out.push({ k: x.getFullYear() + '-' + (x.getMonth() + 1) + '-' + x.getDate(), d: x });
    }
    return out;
  }
  function dayLabel(d) {
    try { return d.toLocaleDateString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short' }); } catch (e) { return ''; }
  }

  /* ---------- الحسابات ---------- */
  function bestDays() {
    var days = nextDays(7), out = [];
    days.forEach(function (x) {
      var free = 0;
      S.members.forEach(function (m) {
        var st = (S.meet[x.k] || {})[m];
        if (st === 'free') free++;
      });
      out.push({ day: x, free: free, all: free === S.members.length && S.members.length > 1 });
    });
    return out;
  }
  function balances() {
    // لكل عضو: دفع كام، وعليه كام
    var paid = {}, owed = {};
    S.members.forEach(function (m) { paid[m] = 0; owed[m] = 0; });
    S.expenses.forEach(function (e) {
      var amount = Number(e.amount) || 0;
      var split = (e.split && e.split.length) ? e.split : S.members.slice();
      paid[e.who] = (paid[e.who] || 0) + amount;
      var share = amount / split.length;
      split.forEach(function (m) { owed[m] = (owed[m] || 0) + share; });
    });
    (S.settled || []).forEach(function (t) {
      paid[t.from] = (paid[t.from] || 0) + Number(t.amount || 0);
      owed[t.to] = (owed[t.to] || 0) + Number(t.amount || 0);
    });
    return S.members.map(function (m) { return { m: m, paid: Math.round(paid[m] || 0), owed: Math.round(owed[m] || 0), net: Math.round((paid[m] || 0) - (owed[m] || 0)) }; });
  }
  function transfers() {
    var b = balances().map(function (x) { return { m: x.m, net: x.net }; });
    var creditors = b.filter(function (x) { return x.net > 1; }).sort(function (a, c) { return c.net - a.net; });
    var debtors = b.filter(function (x) { return x.net < -1; }).sort(function (a, c) { return a.net - c.net; });
    var out = [], i = 0, j = 0;
    while (i < debtors.length && j < creditors.length) {
      var pay = Math.min(-debtors[i].net, creditors[j].net);
      if (pay > 0) out.push({ from: debtors[i].m, to: creditors[j].m, amount: Math.round(pay) });
      debtors[i].net += pay; creditors[j].net -= pay;
      if (debtors[i].net > -1) i++;
      if (creditors[j].net < 1) j++;
    }
    return out;
  }

  /* ---------- التبويبات ---------- */
  function card(t, inner) { return '<div class="sp-card"><h3>' + t + '</h3>' + inner + '</div>'; }
  function note(t) { return '<p class="sp-note">' + t + '</p>'; }
  var SERVER_NOTE = 'التصويت والإدخال هنا على الجهاز ده بس. إن حد تاني يفتح المساحة بكود الدعوة أو يصوّت من موبايله — ده <b>يحتاج سيرفر</b>، ولسه مش موجود.';

  function renderMeet() {
    var days = bestDays();
    var best = days.filter(function (d) { return d.all; });
    var html = '<div class="sp-grid">';
    html += '<div class="sp-kpi"><b>' + n(S.members.length) + '</b><span>أعضاء</span></div>';
    html += '<div class="sp-kpi ' + (best.length ? 'ok' : '') + '"><b>' + n(best.length) + '</b><span>أيام الكل فاضي فيها</span></div>';
    html += '</div>';
    if (best.length) html += '<div class="ap-note info">أنسب ميعاد للكل: ' + best.map(function (b) { return esc(dayLabel(b.day.d)); }).join(' · ') + '</div>';
    html += card('مين فاضي إمتى',
      '<div class="sp-tbl"><table><thead><tr><th>اليوم</th>' + S.members.map(function (m) { return '<th>' + esc(m) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      days.map(function (x) {
        return '<tr><td>' + esc(dayLabel(x.day.d)) + '</td>' + S.members.map(function (m) {
          var st = (S.meet[x.k] || {})[m] || '';
          return '<td><button class="sp-cell ' + (st === 'free' ? 'free' : (st === 'busy' ? 'busy' : '')) + '" type="button" data-sp-meet="' + x.k + '" data-sp-m="' + esc(m) + '">' + (st === 'free' ? 'فاضي' : (st === 'busy' ? 'مشغول' : '—')) + '</button></td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' + note('دوس على الخانة تبدّل بين فاضي ومشغول. ' + SERVER_NOTE));
    return html;
  }

  function renderPolls() {
    var html = '<div class="sp-inrow"><input id="spPollQ" placeholder="السؤال — مثال: نتعشى فين؟"><button class="ap-btn gold" id="spPollAdd" type="button">اعمل تصويت</button></div>';
    if (!S.polls.length) return html + '<div class="ap-note info">مفيش تصويتات لسه.</div>';
    html += S.polls.map(function (p) {
      var max = Math.max.apply(null, p.options.map(function (o) { return (o.votes || []).length; }).concat([1]));
      return card(esc(p.q),
        '<div class="sp-poll">' + p.options.map(function (o) {
          var c = (o.votes || []).length;
          return '<div class="sp-opt"><div class="sp-opt-bar"><i style="width:' + Math.round(c / max * 100) + '%"></i></div>' +
            '<span class="sp-opt-t">' + esc(o.t) + '</span><b>' + n(c) + '</b>' +
            '<button class="sp-mini" type="button" data-sp-vote="' + esc(p.id) + '" data-sp-opt="' + esc(o.t) + '">+ صوت</button></div>';
        }).join('') + '</div>' +
        '<div class="sp-inrow"><input class="sp-opt-new" data-sp-newopt="' + esc(p.id) + '" placeholder="خيار جديد"><button class="sp-mini" type="button" data-sp-addopt="' + esc(p.id) + '">أضف خيار</button>' +
        '<button class="sp-mini del" type="button" data-sp-delpoll="' + esc(p.id) + '">مسح التصويت</button></div>' + note(SERVER_NOTE));
    }).join('');
    return html;
  }

  function renderLists() {
    var html = '<div class="sp-inrow"><input id="spListT" placeholder="اسم القايمة — مثال: مشتريات الأسبوع"><button class="ap-btn gold" id="spListAdd" type="button">أضف قايمة</button></div>';
    if (!S.lists.length) return html + '<div class="ap-note info">مفيش قوايم لسه.</div>';
    html += S.lists.map(function (l) {
      var done = l.items.filter(function (i) { return i.done; }).length;
      return card(esc(l.title) + ' <small class="sp-dim">' + n(done) + '/' + n(l.items.length) + '</small>',
        '<div class="sp-items">' + l.items.map(function (i, idx) {
          return '<label class="sp-item' + (i.done ? ' done' : '') + '"><input type="checkbox" data-sp-tick="' + esc(l.id) + '" data-sp-i="' + idx + '"' + (i.done ? ' checked' : '') + '><span>' + esc(i.t) + '</span>' + (i.who ? '<em>' + esc(i.who) + '</em>' : '') + '</label>';
        }).join('') + '</div>' +
        '<div class="sp-inrow"><input class="sp-newitem" data-sp-newitem="' + esc(l.id) + '" placeholder="أضف بند"><button class="sp-mini" type="button" data-sp-additem="' + esc(l.id) + '">أضف</button><button class="sp-mini del" type="button" data-sp-dellist="' + esc(l.id) + '">مسح القايمة</button></div>');
    }).join('');
    return html;
  }

  function renderMoney() {
    var b = balances(), t = transfers();
    var total = S.expenses.reduce(function (a, e) { return a + (Number(e.amount) || 0); }, 0);
    var html = '<div class="sp-grid">';
    html += '<div class="sp-kpi"><b>' + egp(total) + '</b><span>إجمالي المصاريف</span></div>';
    html += '<div class="sp-kpi ' + (t.length ? '' : 'ok') + '"><b>' + n(t.length) + '</b><span>تحويلات مطلوبة للتسوية</span></div>';
    html += '</div>';
    html += '<div class="sp-inrow sp-exp-in"><input id="spExpWhat" placeholder="مصروف — مثال: عشاء"><input id="spExpAmt" type="number" placeholder="المبلغ" inputmode="numeric">' +
      '<select id="spExpWho">' + S.members.map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('') + '</select>' +
      '<button class="ap-btn gold" id="spExpAdd" type="button">أضف مصروف</button></div>' +
      '<p class="sp-note">اللي بيدفع هو اللي في القايمة، والمبلغ بيتقسم على كل الأعضاء بالتساوي.</p>';
    if (S.expenses.length) {
      html += card('المصاريف', '<div class="sp-tbl"><table><thead><tr><th>المصروف</th><th>دفعه</th><th>المبلغ</th><th></th></tr></thead><tbody>' +
        S.expenses.map(function (e, i) {
          return '<tr><td>' + esc(e.what) + '</td><td>' + esc(e.who) + '</td><td>' + egp(e.amount) + '</td><td><button class="sp-mini del" type="button" data-sp-delexp="' + i + '">مسح</button></td></tr>';
        }).join('') + '</tbody></table></div>');
    }
    html += card('مين عليه إيه', '<div class="sp-tbl"><table><thead><tr><th>العضو</th><th>دفع</th><th>عليه</th><th>الصافي</th></tr></thead><tbody>' +
      b.map(function (x) {
        return '<tr><td>' + esc(x.m) + '</td><td>' + egp(x.paid) + '</td><td>' + egp(x.owed) + '</td><td class="' + (x.net > 0 ? 'pos' : (x.net < 0 ? 'neg' : '')) + '"><b>' + (x.net > 0 ? '+' : '') + egp(x.net) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>');
    if (t.length) {
      html += card('التسوية', '<div class="sp-settle">' + t.map(function (x, i) {
        return '<div class="sp-settle-row"><span><b>' + esc(x.from) + '</b> يدفع لـ <b>' + esc(x.to) + '</b> — ' + egp(x.amount) + '</span>' +
          '<button class="sp-mini" type="button" data-sp-paid="' + i + '">دفع برا التطبيق</button></div>';
      }).join('') + '</div><p class="sp-note">لما تدوس «دفع برا التطبيق» بنسجّل إن الفلوس اتدفعت كاش أو تحويل، والحساب بيتسوّى. يوفيا مش بتنقل فلوس.</p>');
    } else if (S.expenses.length) {
      html += '<div class="ap-note info">الحساب متساوي — محدش عليه حاجة.</div>';
    }
    return html;
  }

  function renderAdmin() {
    return card('بيانات المساحة',
      '<div class="sp-inrow"><input id="spName" value="' + esc(S.name) + '" placeholder="اسم المساحة"><button class="ap-btn gold" id="spNameSave" type="button">حفظ الاسم</button></div>') +
      card('كود الدعوة',
        '<div class="sp-code"><b>' + esc(S.code) + '</b><button class="sp-mini" type="button" id="spCopy">انسخ</button><button class="sp-mini" type="button" id="spNewCode">غيّر الكود</button></div>' +
        note('الكود ده بتديه لحد عشان يدخل المساحة. <b>الانضمام بكود من جهاز تاني محتاج سيرفر</b> — دلوقتي الكود محفوظ عندك وبس، والأعضاء بتضيفهم بإيدك.')) +
      card('الأعضاء',
        '<div class="sp-items">' + S.members.map(function (m, i) {
          return '<div class="sp-item"><span>' + esc(m) + '</span>' + (S.members.length > 1 ? '<button class="sp-mini del" type="button" data-sp-delmem="' + i + '">شيل</button>' : '') + '</div>';
        }).join('') + '</div>' +
        '<div class="sp-inrow"><input id="spMem" placeholder="اسم عضو جديد"><button class="sp-mini" type="button" id="spMemAdd">أضف عضو</button></div>') +
      card('مسح كل حاجة', '<button class="sp-mini del" type="button" id="spReset">امسح المساحة وابدأ من جديد</button>' + note('ده بيمسح المساحة من الجهاز ده بس.'));
  }

  function render() {
    Array.prototype.forEach.call(tabsEl.querySelectorAll('[data-sp-tab]'), function (b) { b.classList.toggle('on', b.dataset.spTab === tab); });
    var map = { meet: renderMeet, polls: renderPolls, lists: renderLists, money: renderMoney, admin: renderAdmin };
    bodyEl.innerHTML = (map[tab] || renderMeet)();
    wire();
  }

  function wire() {
    var q = document.getElementById('spPollAdd');
    if (q) q.addEventListener('click', function () {
      var inp = document.getElementById('spPollQ'); var text = (inp.value || '').trim();
      if (!text) return;
      S.polls.unshift({ id: uid(), q: text, options: [{ t: 'أيوه', votes: [] }, { t: 'لأ', votes: [] }] });
      save(); render();
    });
    var la = document.getElementById('spListAdd');
    if (la) la.addEventListener('click', function () {
      var inp = document.getElementById('spListT'); var text = (inp.value || '').trim();
      if (!text) return;
      S.lists.unshift({ id: uid(), title: text, items: [] });
      save(); render();
    });
    var ea = document.getElementById('spExpAdd');
    if (ea) ea.addEventListener('click', function () {
      var what = (document.getElementById('spExpWhat').value || '').trim();
      var amt = Number(document.getElementById('spExpAmt').value || 0);
      var who = document.getElementById('spExpWho').value;
      if (!what || !(amt > 0)) return;
      S.expenses.push({ what: what, amount: amt, who: who, split: S.members.slice(), at: Date.now() });
      save(); render();
    });
    var ns = document.getElementById('spNameSave');
    if (ns) ns.addEventListener('click', function () { var x = (document.getElementById('spName').value || '').trim(); if (x) { S.name = x; save(); render(); } });
    var cc = document.getElementById('spCopy');
    if (cc) cc.addEventListener('click', function () { try { navigator.clipboard.writeText(S.code); cc.textContent = 'اتنسخ ✓'; } catch (e) {} });
    var nc = document.getElementById('spNewCode');
    if (nc) nc.addEventListener('click', function () { S.code = newCode(); save(); render(); });
    var ma = document.getElementById('spMemAdd');
    if (ma) ma.addEventListener('click', function () {
      var x = (document.getElementById('spMem').value || '').trim();
      if (!x || S.members.indexOf(x) !== -1) return;
      S.members.push(x); save(); render();
    });
    var rs = document.getElementById('spReset');
    if (rs) rs.addEventListener('click', function () { if (confirm('تمسح كل حاجة في المساحة؟')) { S = blank(); save(); render(); } });
  }

  bodyEl.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return;
    if (t.dataset.spMeet) {
      var k = t.dataset.spMeet, m = t.dataset.spM;
      S.meet[k] = S.meet[k] || {};
      var cur = S.meet[k][m] || '';
      S.meet[k][m] = cur === '' ? 'free' : (cur === 'free' ? 'busy' : '');
      if (!S.meet[k][m]) delete S.meet[k][m];
      save(); render(); return;
    }
    if (t.dataset.spVote) {
      var p = S.polls.filter(function (x) { return x.id === t.dataset.spVote; })[0];
      if (!p) return;
      var o = p.options.filter(function (x) { return x.t === t.dataset.spOpt; })[0];
      if (!o) return;
      o.votes = o.votes || [];
      o.votes.push('صوت'); save(); render(); return;
    }
    if (t.dataset.spAddopt) {
      var inp = bodyEl.querySelector('[data-sp-newopt="' + t.dataset.spAddopt + '"]');
      var txt = (inp && inp.value || '').trim(); if (!txt) return;
      var pp = S.polls.filter(function (x) { return x.id === t.dataset.spAddopt; })[0];
      if (pp) { pp.options.push({ t: txt, votes: [] }); save(); render(); }
      return;
    }
    if (t.dataset.spDelpoll) { S.polls = S.polls.filter(function (x) { return x.id !== t.dataset.spDelpoll; }); save(); render(); return; }
    if (t.dataset.spAdditem) {
      var i2 = bodyEl.querySelector('[data-sp-newitem="' + t.dataset.spAdditem + '"]');
      var tx = (i2 && i2.value || '').trim(); if (!tx) return;
      var l = S.lists.filter(function (x) { return x.id === t.dataset.spAdditem; })[0];
      if (l) { l.items.push({ t: tx, done: false }); save(); render(); }
      return;
    }
    if (t.dataset.spDellist) { S.lists = S.lists.filter(function (x) { return x.id !== t.dataset.spDellist; }); save(); render(); return; }
    if (t.dataset.spDelexp) { S.expenses.splice(Number(t.dataset.spDelexp), 1); save(); render(); return; }
    if (t.dataset.spDelmem) { var i3 = Number(t.dataset.spDelmem); if (S.members.length > 1) { S.members.splice(i3, 1); save(); render(); } return; }
    if (t.dataset.spPaid) {
      var tr = transfers()[Number(t.dataset.spPaid)];
      if (!tr) return;
      S.settled.push({ from: tr.from, to: tr.to, amount: tr.amount, at: Date.now() });
      save(); render(); return;
    }
  });
  bodyEl.addEventListener('change', function (e) {
    var c = e.target.closest('input[type=checkbox][data-sp-tick]'); if (!c) return;
    var l = S.lists.filter(function (x) { return x.id === c.dataset.spTick; })[0];
    if (!l) return;
    var it = l.items[Number(c.dataset.spI)];
    if (it) { it.done = c.checked; save(); render(); }
  });

  tabsEl.addEventListener('click', function (e) {
    var b = e.target.closest('[data-sp-tab]'); if (!b) return;
    tab = b.dataset.spTab; render();
  });

  window.openSpaces = function () {
    load();
    v.hidden = false;
    document.body.classList.add('sp-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'المساحات';
    if (s) s.textContent = 'مساحة مشتركة للعيلة أو الفريق';
    render();
  };
  window.closeSpaces = function () {
    v.hidden = true;
    document.body.classList.remove('sp-open');
    var h = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (h) h.textContent = 'محادثة جديدة';
    if (s) s.textContent = 'جاهز للمساعدة';
  };
  var x = document.getElementById('spClose'); if (x) x.addEventListener('click', function () { window.closeSpaces(); });
})();
