/* الذاكرة — كل اللي يوفيا فاكره، بمصدره، قابل للتعديل والمسح */
(function () {
  'use strict';
  var YV = window.YV;
  var $ = function (s) { return document.querySelector(s); };
  var fields = [], off = false, editingKey = '';
  var LABELS = {
    work_company: 'الشركة / النشاط', work_clients: 'العملاء', work_style: 'أسلوب الكتابة',
    work_offer: 'اللي بتبيعه', work_contact: 'بيانات التواصل', social_tone: 'أسلوب السوشيال',
    company: 'الشركة / النشاط', job: 'الشغل', interests: 'الاهتمامات', city: 'المدينة',
    name: 'الاسم', nickname: 'الاسم اللي بتحبه', phone: 'رقم الموبايل', email: 'الإيميل',
    goals: 'الأهداف', projects: 'المشاريع', tools: 'الأدوات اللي بتستخدمها',
    language: 'اللغة', tone: 'أسلوب الكلام', preferences: 'التفضيلات', notes: 'ملاحظات'
  };
  var SRC = { chat: 'من محادثة', user: 'كتبتها بنفسك', sys: 'إعداد داخلي' };

  YV.header('الذاكرة');

  function msg(html, bad) { $('#msg').innerHTML = html ? '<div class="' + (bad ? 'err' : 'okmsg') + '">' + html + '</div>' : ''; }

  async function boot() {
    var t = await YV.token();
    if (!t) { YV.gate('الذاكرة مربوطة بحسابك — عشان تقدر تشوفها وتمسحها.'); return; }
    load();
  }

  async function load() {
    $('#list').innerHTML = '<div class="skel"></div><div class="skel"></div>';
    try {
      var j = await YV.api('t5_mem_list');
      fields = (j && j.fields) || [];
      off = !!(j && j.off);
      render();
    } catch (e) {
      if (e.needLogin) return YV.gate();
      $('#list').innerHTML = '<div class="err">' + YV.esc(e.message) + '</div>';
    }
  }

  function render() {
    var sw = $('#memSwitch'), knob = $('#swKnob');
    if (sw) {
      sw.setAttribute('aria-checked', String(!off));
      sw.style.borderColor = off ? 'var(--line)' : 'rgba(224,178,90,.5)';
      sw.style.background = off ? '#1b1b23' : 'rgba(224,178,90,.22)';
      knob.style.background = off ? '#6f6d68' : 'var(--gold)';
      knob.style.right = off ? '3px' : '27px';
    }
    $('#switchDesc').textContent = off
      ? 'مقفولة — مش هيتسجّل أي حاجة جديدة، واللي متحفظ لسه زي ما هو.'
      : 'يوفيا بيسجّل الحاجات المهمة عنك عشان يساعدك أحسن.';
    $('#count').textContent = fields.length ? (fields.length + ' حاجة محفوظة') : '';
    var box = $('#list');
    if (!fields.length) {
      box.innerHTML = '<div class="empty"><b>مفيش حاجة محفوظة</b>لما تتكلم مع يوفيا، الحاجات المهمة بتتسجل هنا — وتقدر تمسحها في أي وقت.</div>';
      return;
    }
    box.innerHTML = fields.map(function (f) {
      return '<div class="item" data-k="' + YV.esc(f.key) + '">'
        + '<div class="ic">🧠</div>'
        + '<div class="main"><div class="nm">' + YV.esc(LABELS[f.key] || f.key) + '</div>'
        + '<div style="font-size:13.5px;line-height:1.8;margin-top:3px;white-space:pre-wrap">' + YV.esc(f.value) + '</div>'
        + '<div class="meta"><span class="tag">' + YV.esc(SRC[f.source] || 'من محادثة') + '</span><span>' + YV.rel(f.updated_at) + '</span></div></div>'
        + '<div class="acts"><button class="btn sm" data-act="edit">تعديل</button>'
        + '<button class="btn sm danger" data-act="del">امسح</button></div></div>';
    }).join('');
  }

  document.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var item = b.closest('.item'); if (!item) return;
    var key = item.getAttribute('data-k');
    var row = fields.filter(function (f) { return f.key === key; })[0] || {};
    var act = b.getAttribute('data-act');
    if (act === 'edit') {
      editingKey = key;
      $('#mTitle').textContent = 'تعديل: ' + (LABELS[key] || key);
      $('#eVal').value = row.value || '';
      $('#mEdit').classList.add('show'); $('#eVal').focus();
      return;
    }
    if (act === 'del') {
      if (!confirm('تمسح «' + (LABELS[key] || key) + '» من ذاكرة يوفيا؟')) return;
      b.disabled = true;
      try {
        await YV.api('t5_mem_del', { key: key });
        fields = fields.filter(function (f) { return f.key !== key; });
        render(); YV.toast('اتمسح');
      } catch (err) { b.disabled = false; YV.toast(err.message, true); }
    }
  });

  $('#eSave').addEventListener('click', async function () {
    var v = $('#eVal').value.trim();
    if (!v) { YV.toast('اكتب القيمة', true); return; }
    this.disabled = true;
    try {
      await YV.api('t5_mem_set', { key: editingKey, value: v });
      $('#mEdit').classList.remove('show');
      await load(); YV.toast('اتحفظ');
    } catch (e) { YV.toast(e.message, true); }
    this.disabled = false;
  });

  $('#addBtn').addEventListener('click', function () {
    $('#aKey').value = ''; $('#aVal').value = '';
    $('#mAdd').classList.add('show'); $('#aKey').focus();
  });
  $('#aSave').addEventListener('click', async function () {
    var k = $('#aKey').value.trim(), v = $('#aVal').value.trim();
    if (!/^[a-zA-Z0-9_-]{1,40}$/.test(k)) { YV.toast('المفتاح بالإنجليزي من غير مسافات', true); return; }
    if (!v) { YV.toast('اكتب القيمة', true); return; }
    this.disabled = true;
    try {
      await YV.api('t5_mem_set', { key: k, value: v });
      $('#mAdd').classList.remove('show');
      await load(); YV.toast('اتضافت للذاكرة');
    } catch (e) { YV.toast(e.message, true); }
    this.disabled = false;
  });

  $('#wipeBtn').addEventListener('click', async function () {
    if (!confirm('هتمسح كل الذاكرة — كل حاجة يوفيا فاكرها عنك هتتشال خالص. متأكد؟')) return;
    if (!confirm('آخر تأكيد: مسح كل الذاكرة نهائي، مفيش رجوع.')) return;
    this.disabled = true;
    try {
      await YV.api('t5_mem_wipe');
      await load(); YV.toast('الذاكرة اتمسحت');
    } catch (e) { YV.toast(e.message, true); }
    this.disabled = false;
  });

  $('#memSwitch').addEventListener('click', async function () {
    var next = !off;
    try {
      await YV.api('t5_mem_off', { off: next });
      off = next; render();
      YV.toast(next ? 'الذاكرة اتقفلت' : 'الذاكرة اتفتحت');
    } catch (e) { YV.toast(e.message, true); }
  });

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) e.target.closest('.modal').classList.remove('show');
    if (e.target.classList && e.target.classList.contains('modal')) e.target.classList.remove('show');
  });

  boot();
})();
