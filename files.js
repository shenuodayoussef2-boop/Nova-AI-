/* ملفي — كل ملفات المستخدم */
(function () {
  'use strict';
  var YV = window.YV;
  var $ = function (s) { return document.querySelector(s); };
  var files = [], projects = [], filterQ = '', filterProj = '';
  var ICON = { pdf: '📕', docx: '📘', xlsx: '📗', pptx: '📙', image: '🖼️', video: '🎬', audio: '🎵', text: '📄', code: '💻', archive: '🗜️', other: '📄' };
  var SRC = { upload: 'رفعته', generated: 'عمله يوفيا' };

  YV.header('ملفي');

  function msg(html, bad) {
    var box = $('#msg');
    box.innerHTML = html ? '<div class="' + (bad ? 'err' : 'okmsg') + '">' + html + '</div>' : '';
  }

  async function boot() {
    var t = await YV.token();
    if (!t) { YV.gate('ملفي مربوط بحسابك، عشان تلاقي كل ملفاتك محفوظة.'); return; }
    $('#list').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
    loadProjects();
    load();
  }

  async function loadProjects() {
    try {
      var j = await YV.api('t5_proj_list');
      projects = (j && j.projects) || [];
      var sel = $('#projFilter');
      sel.innerHTML = '<option value="">كل المشاريع</option>' + projects.map(function (p) {
        return '<option value="' + YV.esc(p.id) + '">' + YV.esc(p.name) + '</option>';
      }).join('');
    } catch (e) { }
  }

  async function load() {
    try {
      var j = await YV.api('t5_files_list', { q: filterQ, project_id: filterProj });
      files = (j && j.files) || [];
      render();
    } catch (e) {
      if (e.needLogin) return YV.gate();
      $('#list').innerHTML = '<div class="err">' + YV.esc(e.message) + '</div>';
    }
  }

  function projName(id) {
    var p = projects.filter(function (x) { return x.id === id; })[0];
    return p ? p.name : '';
  }

  function render() {
    var box = $('#list');
    var total = files.reduce(function (s, f) { return s + Number(f.size_bytes || 0); }, 0);
    $('#count').textContent = files.length
      ? (files.length + ' ملف · ' + YV.fmtSize(total))
      : 'لسه مفيش ملفات هنا.';
    if (!files.length) {
      box.innerHTML = '<div class="empty"><b>ملفك فاضي</b>ارفع ملف من الزرار فوق، أو اطلب من يوفيا يعمل لك ملف في الشات — وهتلاقيه هنا على طول.</div>';
      return;
    }
    box.innerHTML = files.map(function (f) {
      var pn = projName(f.project_id);
      return '<div class="item" data-id="' + YV.esc(f.id) + '">'
        + '<div class="ic">' + (ICON[f.kind] || ICON.other) + '</div>'
        + '<div class="main"><div class="nm">' + YV.esc(f.name) + '</div>'
        + '<div class="meta"><span>' + YV.fmtSize(f.size_bytes) + '</span><span>' + YV.esc(SRC[f.source] || '') + '</span>'
        + '<span>' + YV.rel(f.created_at) + '</span>' + (pn ? '<span class="tag gold">' + YV.esc(pn) + '</span>' : '') + '</div></div>'
        + '<div class="acts">'
        + '<button class="btn sm" data-act="open">فتح</button>'
        + '<button class="btn sm" data-act="dl">تنزيل</button>'
        + '<button class="btn sm" data-act="proj">مشروع</button>'
        + '<button class="btn sm danger" data-act="del">مسح</button>'
        + '</div></div>';
    }).join('');
  }

  function byId(id) { return files.filter(function (f) { return String(f.id) === String(id); })[0]; }

  async function openFile(f, download) {
    try {
      var j = await YV.api('t5_files_url', { id: f.id });
      if (!j || !j.url) throw new Error('مفيش لينك.');
      var a = document.createElement('a');
      a.href = j.url;
      if (download) a.download = j.name || f.name;
      else a.target = '_blank';
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { YV.toast(e.message, true); }
  }

  document.addEventListener('click', async function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var item = b.closest('.item'); if (!item) return;
    var f = byId(item.getAttribute('data-id')); if (!f) return;
    var act = b.getAttribute('data-act');

    if (act === 'open') return openFile(f, false);
    if (act === 'dl') return openFile(f, true);

    if (act === 'del') {
      if (!confirm('تمسح «' + f.name + '» من ملفي؟ الملف هيتمسح خالص.')) return;
      b.disabled = true;
      try {
        await YV.api('t5_files_delete', { id: f.id });
        files = files.filter(function (x) { return x.id !== f.id; });
        render(); YV.toast('اتمسح');
      } catch (err) { b.disabled = false; YV.toast(err.message, true); }
      return;
    }

    if (act === 'proj') {
      if (!projects.length) { YV.toast('اعمل مشروع الأول من صفحة المشاريع', true); return; }
      var cur = f.project_id || '';
      var names = projects.map(function (p, i) { return (i + 1) + ') ' + p.name; }).join('\n');
      var ans = prompt('تحطه في أنهي مشروع؟ اكتب الرقم، أو 0 تشيله من المشروع:\n' + names, cur ? String(projects.map(function (p) { return p.id; }).indexOf(cur) + 1) : '0');
      if (ans === null) return;
      var n = parseInt(ans, 10);
      var pid = (!n || n < 1 || n > projects.length) ? null : projects[n - 1].id;
      try {
        await YV.api('t5_files_link', { id: f.id, project_id: pid });
        f.project_id = pid; render(); YV.toast(pid ? 'اتحط في المشروع' : 'اتشال من المشروع');
      } catch (err) { YV.toast(err.message, true); }
    }
  });

  $('#q').addEventListener('input', function () {
    filterQ = this.value.trim();
    clearTimeout(window.__qv);
    window.__qv = setTimeout(load, 220);
  });
  $('#projFilter').addEventListener('change', function () {
    filterProj = this.value; load();
  });
  $('#upBtn').addEventListener('click', function () { $('#upInput').click(); });

  $('#upInput').addEventListener('change', async function () {
    var list = Array.from(this.files || []);
    this.value = '';
    if (!list.length) return;
    var ok = 0, fail = [];
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      if (f.size > 3500000) { fail.push(f.name + ' (أكبر من ٣.٥ ميجا)'); continue; }
      try {
        var data = await new Promise(function (res, rej) {
          var r = new FileReader();
          r.onload = function () { res(String(r.result || '')); };
          r.onerror = rej;
          r.readAsDataURL(f);
        });
        await YV.api('t5_files_save', { name: f.name, mime: f.type || '', data: data, source: 'upload' });
        ok++;
      } catch (e) { fail.push(f.name + ' (' + e.message + ')'); }
    }
    if (ok) { YV.toast('اترفع ' + ok + ' ملف'); msg(''); load(); }
    if (fail.length) msg('مقدرتش أرفع: ' + fail.map(YV.esc).join('، '), true);
  });

  boot();
})();
