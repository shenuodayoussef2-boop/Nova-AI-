/* المهام المجدولة — مهمة بالعربي بتتكرر وبتوصل نتيجتها هنا */
(function () {
  'use strict';
  var YV = window.YV;
  var $ = function (s) { return document.querySelector(s); };
  var jobs = [], runs = [], kind = 'daily';
  var DOW = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];

  YV.header('المهام المجدولة');

  function msg(html, bad) { $('#msg').innerHTML = html ? '<div class="' + (bad ? 'err' : 'okmsg') + '">' + html + '</div>' : ''; }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function hour12(h) { var p = h < 12 ? 'ص' : 'م'; var x = h % 12; if (x === 0) x = 12; return x + ' ' + p; }

  function cadenceText(c) {
    c = c || {};
    if (c.type === 'once') return 'مرة واحدة · ' + YV.fmtDate(c.at, true);
    if (c.type === 'weekly') return 'كل ' + (DOW[Number(c.weekday == null ? 6 : c.weekday)] || 'سبت') + ' · ' + hour12(Number(c.hour || 0)) + ':' + pad(Number(c.minute || 0));
    if (c.type === 'monthly') return 'كل شهر يوم ' + Number(c.monthday || 1) + ' · ' + hour12(Number(c.hour || 0)) + ':' + pad(Number(c.minute || 0));
    return 'كل يوم · ' + hour12(Number(c.hour || 0)) + ':' + pad(Number(c.minute || 0));
  }

  async function boot() {
    var t = await YV.token();
    if (!t) { YV.gate('المهام المجدولة مربوطة بحسابك عشان تشتغل وانت قافل التاب.'); return; }
    fillSelects();
    await load();
    tick();
  }

  async function tick() {
    try {
      var j = await YV.api('t5_jobs_tick');
      if (j && j.ran) { YV.toast('اتنفّذت ' + j.ran + ' مهمة مستحقة'); await load(); }
      $('#runInfo').textContent = 'آخر تشييك: ' + YV.rel(new Date().toISOString()) + ' · الخلفية بتشتغل مرة كل يوم على الخطة المجانية.';
    } catch (e) { $('#runInfo').textContent = 'الخلفية بتشتغل مرة كل يوم على الخطة المجانية، وأول ما تفتح يوفيا بيتشيك على المستحق.'; }
  }

  async function load() {
    try {
      var j = await YV.api('t5_jobs_list');
      jobs = (j && j.jobs) || [];
      render();
      await loadRuns();
    } catch (e) {
      if (e.needLogin) return YV.gate();
      msg(YV.esc(e.message), true);
    }
  }

  async function loadRuns() {
    try {
      var j = await YV.api('t5_jobs_runs');
      runs = (j && j.runs) || [];
      renderRuns();
    } catch (e) { }
  }

  function render() {
    var box = $('#list');
    if (!jobs.length) {
      box.innerHTML = '<div class="empty"><b>مفيش مهام مجدولة</b>اعمل مهمة زي «كل يوم الصبح هاتلي أخبار السوق» — وهتلاقي نتيجتها هنا في ميعادها.</div>';
      return;
    }
    box.innerHTML = jobs.map(function (j) {
      var st = j.status === 'paused' ? '<span class="tag">موقوفة</span>' : (j.status === 'done' ? '<span class="tag">خلصت</span>' : '<span class="tag ok">شغالة</span>');
      return '<div class="item" data-id="' + YV.esc(j.id) + '">'
        + '<div class="ic">⏰</div>'
        + '<div class="main"><div class="nm">' + YV.esc(j.text) + '</div>'
        + '<div class="meta">' + st + '<span>' + YV.esc(cadenceText(j.cadence)) + '</span>'
        + (j.status === 'active' ? '<span>' + YV.esc(YV.until(j.next_run)) + '</span>' : '')
        + (j.last_run ? '<span>آخر تشغيل ' + YV.rel(j.last_run) + '</span>' : '') + '</div></div>'
        + '<div class="acts">'
        + '<button class="btn sm" data-act="run">شغّلها دلوقتي</button>'
        + '<button class="btn sm" data-act="' + (j.status === 'paused' ? 'resume' : 'pause') + '">' + (j.status === 'paused' ? 'تشغيل' : 'إيقاف') + '</button>'
        + '<button class="btn sm danger" data-act="del">مسح</button>'
        + '</div></div>';
    }).join('');
  }

  function renderRuns() {
    var box = $('#runs');
    if (!runs.length) { box.innerHTML = '<div class="empty" style="padding:20px">مفيش نتائج لسه. أول ما مهمة تشتغل، نتيجتها هتظهر هنا.</div>'; return; }
    box.innerHTML = runs.map(function (r) {
      return '<div class="card" style="padding:13px 15px">'
        + '<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">'
        + '<span class="tag ' + (r.status === 'error' ? 'bad' : 'ok') + '">' + (r.status === 'error' ? 'فشلت' : 'تمت') + '</span>'
        + '<span class="mini">' + YV.esc(r.job_title || '') + ' · ' + YV.fmtDate(r.ran_at, true) + '</span></div>'
        + '<div style="font-size:13.5px;line-height:1.8;white-space:pre-wrap">' + YV.esc(r.result || '') + '</div></div>';
    }).join('');
  }

  document.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var item = b.closest('.item'); if (!item) return;
    var id = item.getAttribute('data-id');
    var act = b.getAttribute('data-act');
    b.disabled = true;
    try {
      if (act === 'run') {
        YV.toast('بشغّلها…');
        var r = await YV.api('t5_jobs_run_now', { id: id });
        YV.toast(r && r.result ? 'خلصت — شوف النتيجة تحت' : 'اتنفّذت');
        await load();
      } else if (act === 'pause' || act === 'resume') {
        await YV.api('t5_jobs_set', { id: id, op: act });
        await load();
      } else if (act === 'del') {
        if (!confirm('تمسح المهمة دي؟')) { b.disabled = false; return; }
        await YV.api('t5_jobs_set', { id: id, op: 'delete' });
        await load(); YV.toast('اتمسحت');
      }
    } catch (err) { YV.toast(err.message, true); }
    b.disabled = false;
  });

  /* إنشاء مهمة */
  function fillSelects() {
    var h = '', m = '', d = '';
    for (var i = 0; i < 24; i++) h += '<option value="' + i + '">' + hour12(i) + '</option>';
    for (var i2 = 0; i2 < 60; i2 += 5) m += '<option value="' + i2 + '">' + pad(i2) + '</option>';
    for (var i3 = 1; i3 <= 28; i3++) d += '<option value="' + i3 + '">' + i3 + '</option>';
    $('#jHour').innerHTML = h; $('#jMinute').innerHTML = m; $('#jMonthday').innerHTML = d;
    $('#jHour').value = '8'; $('#jMinute').value = '0';
  }

  $('#kindChips').addEventListener('click', function (e) {
    var c = e.target.closest('[data-kind]'); if (!c) return;
    kind = c.getAttribute('data-kind');
    this.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === c); });
    $('#weeklyRow').hidden = kind !== 'weekly';
    $('#monthlyRow').hidden = kind !== 'monthly';
    $('#timeRow').hidden = kind === 'once';
    $('#onceRow').hidden = kind !== 'once';
  });

  $('#newBtn').addEventListener('click', function () {
    $('#jText').value = '';
    $('#mNew').classList.add('show'); $('#jText').focus();
  });

  $('#jSave').addEventListener('click', async function () {
    var text = $('#jText').value.trim();
    if (text.length < 4) { YV.toast('اكتب المهمة الأول', true); return; }
    var payload = { text: text, kind: kind };
    if (kind === 'weekly') payload.weekday = Number($('#jWeekday').value);
    if (kind === 'monthly') payload.monthday = Number($('#jMonthday').value);
    if (kind === 'once') {
      var v = $('#jOnce').value;
      if (!v) { YV.toast('اختار الميعاد', true); return; }
      payload.once_at = new Date(v).toISOString();
    } else {
      payload.hour = Number($('#jHour').value);
      payload.minute = Number($('#jMinute').value);
    }
    this.disabled = true;
    try {
      await YV.api('t5_jobs_add', payload);
      $('#mNew').classList.remove('show');
      YV.toast('المهمة اتجدولت');
      await load();
    } catch (e) { YV.toast(e.message, true); }
    this.disabled = false;
  });

  $('#refreshRuns').addEventListener('click', function () { loadRuns(); YV.toast('اتحدّث'); });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) e.target.closest('.modal').classList.remove('show');
    if (e.target.classList && e.target.classList.contains('modal')) e.target.classList.remove('show');
  });

  boot();
})();
