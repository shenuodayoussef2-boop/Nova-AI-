/* استوديو يوفيا — بيعمل ملف حقيقي (PDF / Word / Excel) من اللي المستخدم بيوصفه */
(function () {
  'use strict';
  var v = document.getElementById('studioView');
  if (!v) return;
  var $ = function (s) { return document.querySelector(s); };
  var kinds = document.getElementById('stKinds');
  var titleEl = document.getElementById('stTitle');
  var bodyEl = document.getElementById('stBody');
  var goBtn = document.getElementById('stGo');
  var out = document.getElementById('stOut');
  var kind = 'تقرير';

  var KIND_PROMPT = {
    'تقرير': 'تقرير منظم بعناوين ونقاط',
    'سيرة ذاتية': 'سيرة ذاتية (CV) منظمة: بيانات، خبرة، تعليم، مهارات',
    'خطة عمل': 'خطة عمل: الفكرة، الجمهور، الخطوات، الجدول الزمني، التكلفة التقديرية',
    'عرض أسعار': 'عرض أسعار/فاتورة: بنود وأسعار وإجمالي',
    'رسالة': 'رسالة/إيميل جاهز للإرسال',
    'ملخص': 'ملخص مركّز في نقاط قصيرة',
    'جدول بيانات': 'جدول بيانات بأعمدة واضحة وصفوف جاهزة',
    'من غير قالب': 'المحتوى المناسب لطبيعة الطلب'
  };
  var FMT_LABEL = { pdf: 'PDF', docx: 'Word', xlsx: 'Excel' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function fmt() {
    var r = document.querySelector('input[name="stFmt"]:checked');
    return (r && r.value) || 'pdf';
  }

  function note(cls, html) { out.innerHTML = '<div class="ap-note ' + cls + '">' + html + '</div>'; }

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

  // آخر رسالة كتبها المستخدم في الشات — عشان لو فتح الاستوديو ومكتبش تفاصيل، نبني من كلامه هو
  function lastUserMessage() {
    var best = '', bestTime = -1;
    try {
      var i, keys = [];
      for (i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      keys.forEach(function (k) {
        if (!k || k.indexOf('Yovia.data') !== 0) return;
        var d = null; try { d = JSON.parse(localStorage.getItem(k) || ''); } catch (e) { return; }
        ((d && d.chats) || []).forEach(function (c) {
          var ms = (c && c.messages) || [];
          for (var j = ms.length - 1; j >= 0; j--) {
            var m = ms[j];
            if (!m || m.role !== 'user') continue;
            var t = String(m.text || m.content || '').trim();
            if (!t) continue;
            var tm = Number(c.updatedAt || m.time || 0);
            if (tm >= bestTime) { bestTime = tm; best = t.slice(0, 500); }
            break;
          }
        });
      });
    } catch (e) {}
    return best;
  }

  // معلومات الحساب اللي معانا فعلًا: الإيميل والاسم من جلسة الدخول
  function accountInfo() {
    try {
      var i, keys = [], found = null;
      for (i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
      for (i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (!k || k.indexOf('sb-') !== 0 || k.indexOf('-auth-token') === -1) continue;
        var raw = localStorage.getItem(k) || sessionStorage.getItem(k);
        if (!raw) continue;
        var o = JSON.parse(raw), ss = o && (o.currentSession || o.session || o);
        var u = ss && (ss.user || (ss.session && ss.session.user));
        if (u) { found = u; break; }
      }
      if (!found) return { email: '', name: '' };
      var md = found.user_metadata || {};
      return { email: String(found.email || ''), name: String(md.full_name || md.name || md.display_name || '') };
    } catch (e) { return { email: '', name: '' }; }
  }

  function cardHtml(f) {
    var kl = FMT_LABEL[f.kind] || 'ملف';
    var payload = { kind: f.kind, title: f.title, content: f.content, sheets: f.sheets };
    return '<div class="yfile-card" data-yfile="' + esc(encodeURIComponent(JSON.stringify(payload))) + '">' +
      '<span class="yfile-ic">' + ({ pdf: '📕', docx: '📘', xlsx: '📗' }[f.kind] || '📄') + '</span>' +
      '<span class="yfile-name">' + esc(f.title || 'ملف') + '<small>' + kl + ' · جاهز للتنزيل</small></span>' +
      '<button class="yfile-btn" type="button">⬇ تنزيل ' + kl + '</button></div>';
  }

  async function ask(msgs) {
    var tk = await token();
    var r = await fetch('/api/agent', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, tk ? { Authorization: 'Bearer ' + tk } : {}),
      body: JSON.stringify({ messages: msgs, ui_lang: 'ar' })
    });
    var d = null; try { d = await r.json(); } catch (e) {}
    return { ok: r.status, data: d };
  }

  // نفس المستند بييجي من السيرفر بالتلات صيغ في مجموعة واحدة (group)،
  // فبنعرض التلاتة مع بعض زي الشات بدل ما نختار واحدة.
  var FMT_ORDER = { pdf: 0, docx: 1, xlsx: 2 };
  function pickGroup(data, want) {
    var files = ((data && data.artifacts) || []).filter(function (a) { return a.type === 'file'; });
    if (!files.length) return null;
    var groups = {};
    files.forEach(function (f) { var g = f.group || '_'; (groups[g] = groups[g] || []).push(f); });
    var keys = Object.keys(groups);
    var withWant = keys.filter(function (k) {
      return groups[k].some(function (f) { return f.kind === want; });
    });
    var key = withWant[0] || keys[0];
    var list = groups[key].slice().sort(function (a, b) {
      return (FMT_ORDER[a.kind] === undefined ? 9 : FMT_ORDER[a.kind]) - (FMT_ORDER[b.kind] === undefined ? 9 : FMT_ORDER[b.kind]);
    });
    return { all: list, main: list[0] };
  }

  async function run() {
    var title = (titleEl.value || '').trim();
    var body = (bodyEl.value || '').trim();
    // التفاصيل اختيارية: بنبني من اللي المستخدم كتبه، ولو مكتبش حاجة بنبني من آخر رسالة في الشات
    var req = [title, body].filter(Boolean).join('\n');
    if (!req) req = lastUserMessage();
    if (!req) { bodyEl.focus(); note('err', 'اكتب طلبك في سطر واحد — مثال: عاوز CV.'); return; }
    var acct = accountInfo();
    var want = fmt();
    goBtn.disabled = true;
    goBtn.innerHTML = '<span class="spin"></span> بشتغل…';
    note('info', '<span class="spin"></span> بجهّز الملف — ممكن ياخد من ١٠ لـ ٣٠ ثانية.');
    var wantTxt = want === 'xlsx' ? 'Excel (xlsx) بجداول في sheets' : (want === 'docx' ? 'Word (docx)' : 'PDF');
    var acctLine = [acct.name ? 'الاسم في الحساب: ' + acct.name : '', acct.email ? 'الإيميل في الحساب: ' + acct.email : ''].filter(Boolean).join('\n');
    var p1 = 'اعمل ' + (KIND_PROMPT[kind] || 'مستند') + ' دلوقتي، من غير أي سؤال قبل التسليم.\n' +
      'العنوان: ' + (title || '(اختار عنوان مناسب)') + '\n' +
      'طلب المستخدم: ' + req + '\n' +
      (acctLine ? 'معلومات الحساب:\n' + acctLine + '\n' : '') +
      'قواعد:\n' +
      '- ابنِ المستند من طلب المستخدم ومن معلومات الحساب اللي فوق بس.\n' +
      '- أي معلومة مش معروفة (سنين الخبرة، التليفون، العنوان، المدرسة أو الجامعة، التواريخ، الأرقام، الشركات) اكتبها بين قوسين مربعة زي [سنين الخبرة] أو [رقم التليفون] وسيب المستخدم يملأها — ممنوع تخترعها.\n' +
      '- ممنوع تسأل المستخدم أي سؤال قبل ما تسلّم الملف.\n' +
      'سلّمها كملف واحد بصيغة ' + wantTxt + ' باستخدام أداة create_file، ومحتواه كامل وجاهز للاستخدام مش مجرد عناوين. وبعد الملف اكتب سطر واحد بس، ولو محتاج تسأل سؤال واحد قصير خليه آخر سطر بعد الملف.';
    var msgs = [{ role: 'user', content: p1 }];
    var res = await ask(msgs);
    var d = res.data || {};
    if (d.locked) {
      goBtn.disabled = false; goBtn.textContent = 'اعمل الملف';
      note('err', 'وصلت لحد باقتك اليومي. اشترك أو استنى التجديد وبعدها جرّب تاني.');
      return;
    }
    if (res.ok !== 200) {
      goBtn.disabled = false; goBtn.textContent = 'اعمل الملف';
      note('err', 'السيرفر رد بـ ' + res.ok + ': ' + esc(d.error || 'مفيش تفاصيل'));
      return;
    }
    var f = pickGroup(d, want);
    if (!f) {
      // محاولة تانية صريحة: المرة الأولى رجعت نص بدل ملف
      var second = msgs.concat([{ role: 'assistant', content: String(d.reply || '').slice(0, 1200) }, { role: 'user', content: 'مش عايز نص — اعمل الملف دلوقتي بأداة create_file بصيغة ' + wantTxt + ' ونفس المحتوى، ومن غير أي سؤال قبل التسليم.' }]);
      var r2 = await ask(second);
      f = pickGroup(r2.data, want);
      if (f) d = r2.data;
    }
    goBtn.disabled = false; goBtn.textContent = 'اعمل الملف';
    if (!f) {
      var txt = String(d.reply || '').trim();
      if (/مش متاحة في باقة|بتبدأ من باقة|اشترك في باقة|باقة GO/i.test(txt)) {
        out.innerHTML = '<div class="st-gate"><span class="st-gate-ic">🔒</span><div class="st-gate-tx"><b>توليد الملفات في باقة GO أو أعلى</b><p>' + esc(txt) + '</p></div><button class="ap-btn gold" id="stPlans" type="button">شوف الباقات</button></div>' +
          '<p class="ap-foot">الشاشة نفسها شغالة والملفات بتتبني فعلًا — اللي واقف هو باقة الحساب. لو رقّيت الباقة، نفس الزرار هينزّل الملف على طول.</p>';
        var pb = document.getElementById('stPlans');
        if (pb) pb.addEventListener('click', function () { var b = document.getElementById('subscriptionsBtn'); if (b) b.click(); });
        return;
      }
      note('err', 'الملف ماجاش من السيرفر. ' + (txt ? 'ده اللي رجع بداله:<br><div class="st-txt">' + esc(txt).replace(/\n/g, '<br>') + '</div>' : 'مفيش رد.') + '<br>جرّب تقلل التفاصيل أو تضغط تاني.');
      return;
    }
    out.innerHTML = '<p class="st-fmtline">نفس المستند جاهز بالتلات صيغ — اختار اللي يناسبك:</p>'
      + f.all.map(cardHtml).join('')
      + (d.reply ? '<p class="st-said">' + esc(String(d.reply).slice(0, 400)) + '</p>' : '')
      + '<p class="ap-foot">الملفات بتتبني على جهازك من المحتوى اللي يوفيا كتبته، وكلها نفس المحتوى. لو مش عاجبك عدّل التفاصيل واعمله تاني.</p>';
  }

  window.openStudio = function () {
    v.hidden = false;
    document.body.classList.add('st-open');
    var t = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (t) t.textContent = 'استوديو';
    if (s) s.textContent = 'ملفات جاهزة من كلامك';
    if (!titleEl.value && !bodyEl.value) { try { titleEl.focus(); } catch (e) {} }
  };
  window.closeStudio = function () {
    v.hidden = true;
    document.body.classList.remove('st-open');
    var t = document.getElementById('chatTitle'), s = document.getElementById('chatSubtitle');
    if (t) t.textContent = 'محادثة جديدة';
    if (s) s.textContent = 'جاهز للمساعدة';
  };

  if (kinds) kinds.addEventListener('click', function (e) {
    var b = e.target.closest('[data-kind]'); if (!b) return;
    kind = b.dataset.kind;
    Array.prototype.forEach.call(kinds.querySelectorAll('[data-kind]'), function (x) { x.classList.toggle('on', x === b); });
    if (kind === 'جدول بيانات') { var x = document.querySelector('input[name="stFmt"][value="xlsx"]'); if (x) x.checked = true; }
  });
  if (goBtn) goBtn.addEventListener('click', run);
  var cl = document.getElementById('stClose'); if (cl) cl.addEventListener('click', function () { window.closeStudio(); });
})();
