/* لانشر يوفيا: أيقونة المربعات في التوب بار بتفتح كل الأدوات */
(function () {
  'use strict';
  var ov = document.getElementById('launcher');
  if (!ov) return;
  var grid = document.getElementById('lcGrid');
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var G = 'stroke="#e0b25a" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"';
  function ic(paths) { return '<svg viewBox="0 0 24 24" ' + G + '>' + paths + '</svg>'; }

  var TILES = [
    { id: 'studio', name: 'استوديو', open: 'studio', icon: ic('<rect x="3" y="4" width="18" height="14" rx="2.5"/><path d="M8 20h8M12 18v2"/><path d="m9 12 2.2-2.2 2 2L16 9"/>') },
    { id: 'files', name: 'ملفي', open: 'files', icon: ic('<path d="M4 7a2 2 0 0 1 2-2h3.5l2 2H18a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/>') },
    { id: 'connectors', name: 'الموصّلات وعقل البيانات', open: 'apps', icon: ic('<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>') },
    { id: 'factory', name: 'إدارة المصنع', open: 'factory', icon: ic('<path d="M3 20V9l5 3V9l5 3V6l8 4v10z"/><path d="M7 20v-3h3v3M14 20v-3h3v3"/>') },
    { id: 'security', name: 'فحص الأمان', open: 'security', icon: ic('<path d="M12 3l7 3v6c0 4.4-3 7.4-7 9-4-1.6-7-4.6-7-9V6z"/><path d="m9 12 2 2 4-4"/>') },
    { id: 'spaces', name: 'المساحات', open: 'spaces', icon: ic('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9h17M9 9v10.5"/>') },
    { id: 'api', name: 'واجهة API', open: 'api', icon: ic('<path d="M8 8 4 12l4 4M16 8l4 4-4 4M13.5 6l-3 12"/>') },
    { id: 'decisions', name: 'سجل القرارات', open: 'decisions', icon: ic('<path d="M6 3.5h9l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14.5 3.5V8H19M8.5 12h7M8.5 15.5h5"/>') },
    { id: 'board', name: 'اللوحة', open: 'board', icon: ic('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M7.5 15V11M12 15V8M16.5 15v-5"/>') },
    { id: 'projects', name: 'المشاريع', open: 'projects', icon: ic('<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h4l1.8 2H18a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M8 13h8"/>') },
    { id: 'tgbot', name: 'يوفيا في تليجرام', href: 'https://t.me/YoviaAssistantBot', icon: ic('<path d="M21 4.5 3.2 11.2c-.8.3-.8 1.4 0 1.7l4.3 1.5 1.6 4.6c.2.7 1.1.8 1.6.3l2.3-2.2 4 2.9c.6.4 1.4.1 1.6-.6L22 5.4c.2-.7-.4-1.2-1-.9z"/><path d="M8.6 14.4 18 8"/>') },
    { id: 'calendar', name: 'التقويم', open: 'calendar', icon: ic('<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M8 3v4M16 3v4M3.5 10h17"/>') },
    { id: 'jobs', name: 'المهام المجدولة', open: 'jobs', icon: ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>') },
    { id: 'memory', name: 'الذاكرة', open: 'memory', icon: ic('<path d="M9 4.5h6v3H9zM7 7.5h10v12H7z"/><path d="M10 11.5h4M10 15h4"/>') },
    { id: 'network', name: 'الشبكة', open: 'network', icon: ic('<circle cx="12" cy="6" r="2.4"/><circle cx="6" cy="17" r="2.4"/><circle cx="18" cy="17" r="2.4"/><path d="M12 8.4v3.2M10.4 13.6 7.6 15.4M13.6 13.6l2.8 1.8"/>') },
    { id: 'student', name: 'وضع الطالب', open: 'student', icon: ic('<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/>') },
    { id: 'liveshare', name: 'شارك المحادثة', open: 'liveshare', icon: ic('<circle cx="9" cy="7.5" r="3.2"/><path d="M3 20v-1a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v1"/><path d="M16.4 4.6a3.2 3.2 0 0 1 0 5.8"/><path d="M17.6 14.2A5 5 0 0 1 21 19v1"/>') },
    { id: 'mistakes', name: 'بنك الغلط', open: 'mistakes', icon: ic('<path d="M4 5.5h16v3.5H4zM5.5 9v9.5h13V9"/><path d="m9.5 13 5 4M14.5 13l-5 4"/>') },
    { id: 'timeline', name: 'خط الزمن', open: 'timeline', icon: ic('<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="1.7" fill="#e0b25a" stroke="none"/><circle cx="14" cy="12" r="1.7" fill="#e0b25a" stroke="none"/><circle cx="10" cy="18" r="1.7" fill="#e0b25a" stroke="none"/>') },
    { id: 'studyclock', name: 'ساعة المذاكرة', open: 'studyclock', icon: ic('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5V13.5l2.6 1.6"/><path d="M9 3.5h6"/>') },
    { id: 'plans', name: 'الخطط', open: 'plans', icon: ic('<path d="M4 18V7l4 2.5V7l4 2.5V6l4 2.5V5l4 2.5V18z"/>') }
  ];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }

  function render() {
    var studentOn = false;
    try { studentOn = !!(window.yvStudentOn && window.yvStudentOn()); } catch (e) {}
    grid.innerHTML = TILES.map(function (t) {
      var on = (t.id === 'student' && studentOn);
      return '<button class="lc-tile' + (t.soon ? ' soon' : '') + (on ? ' on' : '') + '" data-lc="' + t.id + '" type="button">' +
        '<span class="lc-ic">' + t.icon + '</span>' +
        '<span class="lc-name">' + esc(t.name) + '</span>' +
        (t.soon ? '<span class="lc-soon">قريب</span>' : (on ? '<span class="lc-soon on">شغال</span>' : '')) + '</button>';
    }).join('');
  }

  function openLauncher() {
    ov.hidden = false;
    try { render(); } catch (e) {}
    document.body.classList.add('lc-open');
    var b = document.getElementById('appsTopBtn'); if (b) b.classList.add('active');
    if (!grid.innerHTML) render();
  }
  function closeLauncher() {
    ov.hidden = true;
    document.body.classList.remove('lc-open');
    var b = document.getElementById('appsTopBtn'); if (b) b.classList.remove('active');
  }
  window.openLauncher = openLauncher;
  window.closeLauncher = closeLauncher;

  function openSettingsTab(tab) {
    var sb = document.getElementById('settingsBtn');
    if (sb) sb.click();
    setTimeout(function () {
      var t = document.querySelector('.settings-tabs .st-tab[data-tab="' + tab + '"]');
      if (t) t.click();
    }, 120);
  }

  function run(id) {
    var t = TILES.filter(function (x) { return x.id === id; })[0];
    if (!t || t.soon) return;
    closeLauncher();
    setTimeout(function () {
      if (t.open === 'apps') { if (window.openAppsView) window.openAppsView(); return; }
      if (t.open === 'plans') { var pb = document.getElementById('subscriptionsBtn'); if (pb) pb.click(); return; }
      if (t.open === 'api') { location.href = '/api-docs.html'; return; }
      if (t.open === 'projects') { location.href = '/projects.html'; return; }
      if (t.open === 'files') { location.href = '/files.html'; return; }
      if (t.open === 'decisions') { location.href = '/decisions.html'; return; }
      if (t.href) { window.open(t.href, '_blank', 'noopener'); return; }
      if (t.open === 'calendar') { location.href = '/calendar.html'; return; }
      if (t.open === 'jobs') { location.href = '/jobs.html'; return; }
      if (t.open === 'memory') { location.href = '/memory.html'; return; }
      if (t.open === 'jobs') { location.href = '/jobs.html'; return; }
      if (t.open === 'memory') { location.href = '/memory.html'; return; }
      if (t.open === 'security') { if (window.openSecurity) window.openSecurity(); return; }
      if (t.open === 'studio') { if (window.openStudio) window.openStudio(); return; }
      if (t.open === 'board') { if (window.openBoard) window.openBoard(); return; }
      if (t.open === 'factory') { if (window.openFactory) window.openFactory(); return; }
      if (t.open === 'spaces') { if (window.openSpaces) window.openSpaces(); return; }
      if (t.open === 'network') { if (window.openNet) window.openNet(); return; }
      if (t.open === 'liveshare') { if (window.openLiveShare) window.openLiveShare(); return; }
      if (t.open === 'mistakes') { if (window.openYfMistakes) window.openYfMistakes(); return; }
      if (t.open === 'timeline') { if (window.openYfTimeline) window.openYfTimeline(); return; }
      if (t.open === 'studyclock') { if (window.openYfStudy) window.openYfStudy(); return; }
      if (t.open === 'student') {
        var on = false;
        try { on = window.yvToggleStudent ? window.yvToggleStudent() : false; } catch (e) {}
        return;
      }
    }, 60);
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-lc]') : null;
    if (t) { run(t.dataset.lc); return; }
    if (e.target === ov) closeLauncher();
    var x = e.target.closest ? e.target.closest('#lcClose') : null;
    if (x) closeLauncher();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !ov.hidden) closeLauncher(); });

  // أيقونة المربعات في التوب بار تفتح اللانشر
  function wire() {
    var b = document.getElementById('appsTopBtn');
    if (b) b.addEventListener('click', function (ev) { ev.preventDefault(); if (ov.hidden) openLauncher(); else closeLauncher(); });
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
