/* يوفيا — ربط الملفات بملفي: أي ملف المستخدم يرفعه أو يوفيا يعمله بيتسجل في ملفي */
(function () {
  'use strict';
  var seen = {};
  try { seen = JSON.parse(sessionStorage.getItem('yv_files_saved') || '{}') || {}; } catch (e) { seen = {}; }

  function remember(k) {
    seen[k] = 1;
    try { sessionStorage.setItem('yv_files_saved', JSON.stringify(seen)); } catch (e) { }
  }

  function token() {
    return new Promise(function (res) {
      try {
        if (typeof window.getYoviaAccessToken === 'function') {
          window.getYoviaAccessToken().then(function (t) { res(t || null); }).catch(function () { res(null); });
        } else res(null);
      } catch (e) { res(null); }
    });
  }

  window.yvFileSave = function (blob, name, source) {
    try {
      if (!blob || !blob.size) return;
      if (blob.size > 3500000) return;
      var key = String(name || 'file') + '|' + blob.size;
      if (seen[key]) return;
      var mime = blob.type || '';
      token().then(function (t) {
        if (!t) return;
        var r = new FileReader();
        r.onload = function () {
          var data = String(r.result || '');
          if (!data) return;
          remember(key);
          fetch('/api/agent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
            body: JSON.stringify({ mode: 'agent', action: 't5_files_save', name: String(name || 'file'), mime: mime, data: data, source: source || 'generated' })
          }).catch(function () { });
        };
        try { r.readAsDataURL(blob); } catch (e) { }
      });
    } catch (e) { }
  };

  /* أول ما يفتح يوفيا: نشيّك على المهام المستحقة (مرة كل نص ساعة على الأكثر) */
  function tickJobs() {
    try {
      var last = Number(localStorage.getItem('yv_jobs_tick') || 0);
      if (Date.now() - last < 30 * 60 * 1000) return;
      localStorage.setItem('yv_jobs_tick', String(Date.now()));
      token().then(function (t) {
        if (!t) return;
        fetch('/api/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
          body: JSON.stringify({ mode: 'agent', action: 't5_jobs_tick' })
        }).catch(function () { });
      });
    } catch (e) { }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tickJobs);
  else tickJobs();
})();
