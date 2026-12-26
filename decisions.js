/* سجل القرارات — القرار، الخيارات، اللي اتختار، والنتيجة بعدين */
(function () {
  'use strict';
  var YV = window.YV;
  var $ = function (s) { return document.querySelector(s); };
  var list = [], q = '', filter = '', editingOut = '', outVal = '';

  YV.header('سجل القرارات');

  var OUT = {
    pending: { t: 'من غير نتيجة', c: '' },
    success: { t: 'نجح', c: 'ok' },
    partial: { t: 'نجح جزئيًا', c: 'gold' },
    failed: { t: 'فشل', c: 'bad' }
  };

  function msg(html, bad) { $('#msg').innerHTML = html ? '<div class="' + (bad ? 'err' : 'okmsg') + '">' + html + '</div>' : ''; }

  async function boot() {
    var t = await YV.token();
    if (!t) { YV.gate('سجل القرارات مربوط بحسابك عشان يفضل معاك.'); return; }
    load();
  }

  async function load() {
    $('#list').innerHTML = '<div class="skel"></div><div class="skel"></div>';
    try {
      var j = await YV.api('t5_dec_list');
      list = (j && j.decisions) || [];
      render();
    } catch (e) {
      if (e.needLogin) return YV.gate();
      $('#list').innerHTML = '<div class="err">' + YV.esc(e.message) + '</div>';
    }
  }

  function optionsOf(d) {
    var o = d.options;
    if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = []; } }
    return Array.isArray(o) ? o : [];
  }

  function render() {
    var rows = list.filter(function (d) {
      if (filter && d.outcome !== filter) return false;
      if (!q) return true;
      var hay = [d.title, d.context, d.chosen, d.reason, d.outcome_note, optionsOf(d).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q.toLowerCase()) >= 0;
    });
    $('#count').textContent = rows.length ? (rows.length + ' قرار') : '';
    var box = $('#list');
    if (!rows.length) {
      box.innerHTML = '<div class="empty"><b>مفيش قرارات هنا</b>سجّل قرار من الشات («سجل القرار ده») أو من الزرار فوق، وبعدين ارجع قول لنا إيه اللي حصل.</div>';
      return;
    }
    box.innerHTML = rows.map(function (d) {
      var o = OUT[d.outcome] || OUT.pending;
      var opts = optionsOf(d);
      return '<div class="item" data-id="' + YV.esc(d.id) + '" style="align-items:flex-start">'
        + '<div class="ic">📋</div>'
        + '<div class="main">'
        + '<div class="nm" style="white-space:normal">' + YV.esc(d.title) + '</div>'
        + (opts.length ? '<div class="mini" style="margin-top:6px">الخيارات: ' + opts.map(YV.esc).join(' · ') + '</div>' : '')
        + (d.chosen ? '<div style="margin-top:6px;font-size:13.5px">اللي اتختار: <b style="color:var(--gold2)">' + YV.esc(d.chosen) + '</b></div>' : '')
        + (d.reason ? '<div class="mini" style="margin-top:4px">ليه: ' + YV.esc(d.reason) + '</div>' : '')
        + '<div class="meta"><span class="tag ' + o.c + '">' + o.t + '</span><span>' + YV.fmtDate(d.decided_at) + '</span>'
        + (d.outcome_note ? '<span>' + YV.esc(d.outcome_note) + '</span>' : '') + '</div>'
        + '</div>'
        + '<div class="acts"><button class="btn sm primary" data-act="outcome">سجّل النتيجة</button>'
        + '<button class="btn sm danger" data-act="del">مسح</button></div></div>';
    }).join('');
  }

  document.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var item = b.closest('.item'); if (!item) return;
    var id = item.getAttribute('data-id');
    var d = list.filter(function (x) { return x.id === id; })[0];
    var act = b.getAttribute('data-act');

    if (act === 'outcome') {
      editingOut = id; outVal = (d && d.outcome) || 'pending';
      $('#outNote').value = (d && d.outcome_note) || '';
      $('#outChips').querySelectorAll('.chip').forEach(function (c) {
        c.classList.toggle('on', c.getAttribute('data-out') === outVal);
      });
      $('#mOut').classList.add('show');
      return;
    }
    if (act === 'del') {
      if (!confirm('تمسح القرار ده من السجل؟')) return;
      b.disabled = true;
      try { await YV.api('t5_dec_delete', { id: id }); await load(); YV.toast('اتمسح'); }
      catch (err) { b.disabled = false; YV.toast(err.message, true); }
    }
  });

  $('#outChips').addEventListener('click', function (e) {
    var c = e.target.closest('[data-out]'); if (!c) return;
    outVal = c.getAttribute('data-out');
    this.querySelectorAll('.chip').forEach(function (x) { x.classList.toggle('on', x === c); });
  });

  $('#outSave').addEventListener('click', async function () {
    this.disabled = true;
    try {
      await YV.api('t5_dec_outcome', { id: editingOut, outcome: outVal, note: $('#outNote').value.trim() });
      $('#mOut').classList.remove('show');
      await load(); YV.toast('اتسجلت النتيجة');
    } catch (e) { YV.toast(e.message, true); }
    this.disabled = false;
  });

  $('#newBtn').addEventListener('click', function () {
    ['#dTitle', '#dOptions', '#dChosen', '#dReason'].forEach(function (s) { $(s).value = ''; });
    $('#mNew').classList.add('show'); $('#dTitle').focus();
  });

  $('#dSave').addEventListener('click', async function () {
    var title = $('#dTitle').value.trim();
    if (title.length < 3) { YV.toast('اكتب القرار', true); return; }
    var opts = $('#dOptions').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    this.disabled = true;
    try {
      await YV.api('t5_dec_save', {
        title: title, options: opts, chosen: $('#dChosen').value.trim(), reason: $('#dReason').value.trim()
      });
      $('#mNew').classList.remove('show');
      await load(); YV.toast('اتحفظ القرار');
    } catch (e) { YV.toast(e.message, true); }
    this.disabled = false;
  });

  $('#q').addEventListener('input', function () { q = this.value.trim(); render(); });
  $('#filter').addEventListener('change', function () { filter = this.value; render(); });

  function csvCell(v) {
    var s = String(v == null ? '' : v).replace(/"/g, '""');
    return '"' + s + '"';
  }
  $('#csvBtn').addEventListener('click', function () {
    if (!list.length) { YV.toast('مفيش قرارات تصدّرها', true); return; }
    var head = ['القرار', 'الخيارات', 'اللي اتختار', 'ليه', 'النتيجة', 'ملاحظة النتيجة', 'تاريخ القرار', 'تاريخ النتيجة'];
    var lines = [head.map(csvCell).join(',')];
    list.forEach(function (d) {
      lines.push([
        d.title, optionsOf(d).join(' | '), d.chosen || '', d.reason || '',
        (OUT[d.outcome] || OUT.pending).t, d.outcome_note || '',
        YV.fmtDate(d.decided_at, true), d.outcome_at ? YV.fmtDate(d.outcome_at, true) : ''
      ].map(csvCell).join(','));
    });
    var blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'yovia-decisions-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    YV.toast('اتصدّر CSV');
  });

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) e.target.closest('.modal').classList.remove('show');
    if (e.target.classList && e.target.classList.contains('modal')) e.target.classList.remove('show');
  });

  boot();
})();
