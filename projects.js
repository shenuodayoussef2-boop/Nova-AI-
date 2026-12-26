/* المشاريع — تجميع المحادثات والملفات والمهام تحت مشروع */
(function () {
  'use strict';
  var YV = window.YV;
  var $ = function (s) { return document.querySelector(s); };
  var projects = [], currentId = '', items = [], pfiles = [], myFiles = [];
  var KIND = { chat: '💬', task: '⏰', note: '📝', link: '🔗' };
  var KINDNAME = { chat: 'محادثة', task: 'مهمة', note: 'ملاحظة', link: 'رابط' };
  var ICON = { pdf: '📕', docx: '📘', xlsx: '📗', pptx: '📙', image: '🖼️', video: '🎬', audio: '🎵', text: '📄', code: '💻', archive: '🗜️', other: '📄' };

  YV.header('المشاريع');

  function msg(html, bad) { $('#msg').innerHTML = html ? '<div class="' + (bad ? 'err' : 'okmsg') + '">' + html + '</div>' : ''; }
  function byId(id) { return projects.filter(function (p) { return p.id === id; })[0]; }

  async function boot() {
    var t = await YV.token();
    if (!t) { YV.gate('المشاريع مربوطة بحسابك عشان شغلك يفضل محفوظ.'); return; }
    await load();
  }

  async function load() {
    try {
      var j = await YV.api('t5_proj_list');
      projects = (j && j.projects) || [];
      currentId = YV.qs('p');
      if (currentId && byId(currentId)) { await openOne(currentId); }
      else { $('#viewOne').hidden = true; $('#viewList').hidden = false; renderList(); }
    } catch (e) {
      if (e.needLogin) return YV.gate();
      msg(YV.esc(e.message), true);
    }
  }

  function renderList() {
    var box = $('#list');
    var act = projects.filter(function (p) { return p.status !== 'archived'; });
    var arch = projects.filter(function (p) { return p.status === 'archived'; });
    if (!projects.length) {
      box.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>مفيش مشاريع لسه</b>اعمل مشروع، وبعدها ضيف فيه المحادثات والملفات والمهام.</div>';
      return;
    }
    function card(p) {
      return '<div class="card" data-p="' + YV.esc(p.id) + '" style="cursor:pointer">'
        + '<div style="display:flex;align-items:center;gap:9px"><span style="width:10px;height:10px;border-radius:50%;background:' + YV.esc(p.color || '#e0b25a') + '"></span>'
        + '<div style="font-weight:700;font-size:16px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + YV.esc(p.name) + '</div>'
        + (p.status === 'archived' ? '<span class="tag">مؤرشف</span>' : '') + '</div>'
        + (p.description ? '<div class="mini" style="margin:8px 0 10px;line-height:1.7">' + YV.esc(p.description) + '</div>' : '<div style="height:8px"></div>')
        + '<div class="meta mini">' + (p.counts.items || 0) + ' عنصر · ' + (p.counts.files || 0) + ' ملف · ' + YV.rel(p.created_at) + '</div>'
        + '</div>';
    }
    box.innerHTML = act.map(card).join('') + (arch.length ? arch.map(card).join('') : '');
    box.querySelectorAll('[data-p]').forEach(function (el) {
      el.addEventListener('click', function () { location.href = '/projects.html?p=' + encodeURIComponent(el.getAttribute('data-p')); });
    });
  }

  async function openOne(id) {
    var p = byId(id);
    if (!p) { location.href = '/projects.html'; return; }
    $('#viewList').hidden = true; $('#viewOne').hidden = false;
    $('#oneHead').innerHTML = '<div class="card">'
      + '<div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">'
      + '<div style="flex:1;min-width:180px"><h1 style="font-size:20px;margin-bottom:6px">' + YV.esc(p.name) + '</h1>'
      + '<div class="mini" style="line-height:1.7">' + (p.description ? YV.esc(p.description) : 'من غير وصف') + '</div></div>'
      + '<div class="acts" style="display:flex;gap:6px;flex-wrap:wrap">'
      + '<button class="btn sm" data-pact="edit">تعديل</button>'
      + '<button class="btn sm" data-pact="' + (p.status === 'archived' ? 'unarchive' : 'archive') + '">' + (p.status === 'archived' ? 'إرجاع' : 'أرشفة') + '</button>'
      + '<button class="btn sm danger" data-pact="del">مسح</button>'
      + '</div></div></div>';
    $('#oneBody').innerHTML = '<div class="skel"></div><div class="skel"></div>';
    try {
      var j = await YV.api('t5_proj_items', { id: id });
      items = (j && j.items) || []; pfiles = (j && j.files) || [];
      renderOne();
    } catch (e) { $('#oneBody').innerHTML = '<div class="err">' + YV.esc(e.message) + '</div>'; }
  }

  function chatList() {
    try {
      var st = JSON.parse(localStorage.getItem('Yovia.v3') || '{}');
      return (st.chats || []).filter(function (c) { return c && c.id; });
    } catch (e) { return []; }
  }

  function renderOne() {
    var html = '<div class="card" style="margin-bottom:14px">'
      + '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px">'
      + '<button class="btn sm primary" data-add="chat">＋ محادثة</button>'
      + '<button class="btn sm" data-add="note">＋ ملاحظة</button>'
      + '<button class="btn sm" data-add="link">＋ رابط</button>'
      + '<button class="btn sm" data-add="file">＋ ملف من ملفي</button>'
      + '</div><div class="hint">أي حاجة تضيفها هنا بتفضل مربوطة بالمشروع.</div></div>';

    html += '<div class="list">';
    if (!items.length) html += '<div class="empty">مفيش عناصر في المشروع ده لسه.</div>';
    items.forEach(function (it) {
      html += '<div class="item" data-item="' + YV.esc(it.id) + '">'
        + '<div class="ic">' + (KIND[it.kind] || '📝') + '</div>'
        + '<div class="main"><div class="nm">' + YV.esc(it.title || KINDNAME[it.kind] || 'عنصر') + '</div>'
        + '<div class="meta"><span>' + YV.esc(KINDNAME[it.kind] || it.kind) + '</span><span>' + YV.rel(it.created_at) + '</span></div></div>'
        + '<div class="acts">'
        + (it.kind === 'chat' && it.ref_id ? '<a class="btn sm" href="/?chat=' + encodeURIComponent(it.ref_id) + '">افتح</a>' : '')
        + (it.kind === 'link' && it.url ? '<a class="btn sm" href="' + YV.esc(it.url) + '" target="_blank" rel="noopener">افتح</a>' : '')
        + '<button class="btn sm danger" data-rm="' + YV.esc(it.id) + '">شيل</button>'
        + '</div></div>';
    });
    html += '</div>';

    html += '<div class="divider"></div><div style="font-weight:700;margin-bottom:10px">ملفات المشروع</div><div class="list">';
    if (!pfiles.length) html += '<div class="empty" style="padding:22px">مفيش ملفات مربوطة بالمشروع.</div>';
    pfiles.forEach(function (f) {
      html += '<div class="item" data-file="' + YV.esc(f.id) + '">'
        + '<div class="ic">' + (ICON[f.kind] || ICON.other) + '</div>'
        + '<div class="main"><div class="nm">' + YV.esc(f.name) + '</div>'
        + '<div class="meta"><span>' + YV.fmtSize(f.size_bytes) + '</span><span>' + YV.rel(f.created_at) + '</span></div></div>'
        + '<div class="acts"><button class="btn sm" data-fdl="' + YV.esc(f.id) + '">تنزيل</button>'
        + '<button class="btn sm danger" data-frm="' + YV.esc(f.id) + '">شيل</button></div></div>';
    });
    html += '</div>';
    $('#oneBody').innerHTML = html;
  }

  /* أحداث صفحة المشروع */
  $('#oneHead').addEventListener('click', async function (e) {
    var b = e.target.closest('[data-pact]'); if (!b) return;
    var act = b.getAttribute('data-pact');
    var p = byId(currentId); if (!p) return;
    if (act === 'edit') {
      $('#eName').value = p.name; $('#eDesc').value = p.description || '';
      $('#mEdit').classList.add('show'); $('#eName').focus();
      return;
    }
    if (act === 'archive' || act === 'unarchive') {
      b.disabled = true;
      try {
        await YV.api('t5_proj_update', { id: p.id, status: act === 'archive' ? 'archived' : 'active' });
        await load(); YV.toast(act === 'archive' ? 'اتأرشف' : 'رجع نشط');
      } catch (err) { b.disabled = false; YV.toast(err.message, true); }
      return;
    }
    if (act === 'del') {
      if (!confirm('تمسح المشروع «' + p.name + '»؟ الملفات مش هتتمسح، بس هتفضل من غير مشروع.')) return;
      try {
        await YV.api('t5_proj_delete', { id: p.id });
        location.href = '/projects.html';
      } catch (err) { YV.toast(err.message, true); }
    }
  });

  $('#oneBody').addEventListener('click', async function (e) {
    var rm = e.target.closest('[data-rm]');
    if (rm) {
      try { await YV.api('t5_proj_del_item', { id: rm.getAttribute('data-rm') }); await refreshOne(); }
      catch (err) { YV.toast(err.message, true); }
      return;
    }
    var frm = e.target.closest('[data-frm]');
    if (frm) {
      try { await YV.api('t5_files_link', { id: frm.getAttribute('data-frm'), project_id: null }); await refreshOne(); YV.toast('اتشال من المشروع'); }
      catch (err) { YV.toast(err.message, true); }
      return;
    }
    var fdl = e.target.closest('[data-fdl]');
    if (fdl) {
      try {
        var j = await YV.api('t5_files_url', { id: fdl.getAttribute('data-fdl') });
        var a = document.createElement('a'); a.href = j.url; a.download = j.name || 'file';
        document.body.appendChild(a); a.click(); a.remove();
      } catch (err) { YV.toast(err.message, true); }
      return;
    }
    var add = e.target.closest('[data-add]');
    if (!add) return;
    var kind = add.getAttribute('data-add');

    if (kind === 'chat') {
      var chats = chatList();
      if (!chats.length) { YV.toast('مفيش محادثات محفوظة على الجهاز ده', true); return; }
      var lines = chats.slice(0, 25).map(function (c, i) { return (i + 1) + ') ' + (c.title || 'محادثة من غير عنوان'); }).join('\n');
      var ans = prompt('اختار رقم المحادثة:\n' + lines);
      if (ans === null) return;
      var n = parseInt(ans, 10);
      if (!n || n < 1 || n > Math.min(25, chats.length)) return;
      var c = chats[n - 1];
      try {
        await YV.api('t5_proj_add_item', { project_id: currentId, kind: 'chat', ref_id: c.id, title: c.title || 'محادثة' });
        await refreshOne(); YV.toast('اتضافت');
      } catch (err) { YV.toast(err.message, true); }
      return;
    }

    if (kind === 'note') {
      var txt = prompt('اكتب الملاحظة:');
      if (!txt) return;
      try { await YV.api('t5_proj_add_item', { project_id: currentId, kind: 'note', title: txt.slice(0, 200) }); await refreshOne(); }
      catch (err) { YV.toast(err.message, true); }
      return;
    }

    if (kind === 'link') {
      var url = prompt('حط اللينك:');
      if (!url) return;
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      var ttl = prompt('اسم اللينك (اختياري):') || url;
      try { await YV.api('t5_proj_add_item', { project_id: currentId, kind: 'link', url: url, title: ttl.slice(0, 200) }); await refreshOne(); }
      catch (err) { YV.toast(err.message, true); }
      return;
    }

    if (kind === 'file') {
      try {
        var j2 = await YV.api('t5_files_list', {});
        myFiles = (j2 && j2.files) || [];
      } catch (err) { YV.toast(err.message, true); return; }
      var free = myFiles.filter(function (f) { return f.project_id !== currentId; });
      if (!free.length) { YV.toast('مفيش ملفات متاحة في ملفي', true); return; }
      var ls = free.slice(0, 25).map(function (f, i) { return (i + 1) + ') ' + f.name; }).join('\n');
      var a2 = prompt('اختار رقم الملف:\n' + ls);
      if (a2 === null) return;
      var n2 = parseInt(a2, 10);
      if (!n2 || n2 < 1 || n2 > Math.min(25, free.length)) return;
      try { await YV.api('t5_files_link', { id: free[n2 - 1].id, project_id: currentId }); await refreshOne(); YV.toast('الملف اتحط في المشروع'); }
      catch (err) { YV.toast(err.message, true); }
    }
  });

  async function refreshOne() {
    var j = await YV.api('t5_proj_items', { id: currentId });
    items = (j && j.items) || []; pfiles = (j && j.files) || [];
    renderOne();
    var j2 = await YV.api('t5_proj_list');
    projects = (j2 && j2.projects) || [];
  }

  /* إنشاء وتعديل */
  $('#newBtn').addEventListener('click', function () {
    $('#pName').value = ''; $('#pDesc').value = '';
    $('#mNew').classList.add('show'); $('#pName').focus();
  });
  $('#pSave').addEventListener('click', async function () {
    var name = $('#pName').value.trim();
    if (name.length < 2) { YV.toast('اكتب اسم المشروع', true); return; }
    this.disabled = true;
    try {
      var j = await YV.api('t5_proj_create', { name: name, description: $('#pDesc').value.trim() });
      $('#mNew').classList.remove('show');
      if (j && j.project && j.project.id) location.href = '/projects.html?p=' + encodeURIComponent(j.project.id);
      else await load();
    } catch (e) { YV.toast(e.message, true); }
    this.disabled = false;
  });
  $('#eSave').addEventListener('click', async function () {
    var name = $('#eName').value.trim();
    if (name.length < 2) { YV.toast('اكتب اسم المشروع', true); return; }
    this.disabled = true;
    try {
      await YV.api('t5_proj_update', { id: currentId, name: name, description: $('#eDesc').value.trim() });
      $('#mEdit').classList.remove('show');
      await load(); YV.toast('اتحفظ');
    } catch (e) { YV.toast(e.message, true); }
    this.disabled = false;
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-close]')) { e.target.closest('.modal').classList.remove('show'); }
    if (e.target.classList && e.target.classList.contains('modal')) e.target.classList.remove('show');
  });

  boot();
})();
