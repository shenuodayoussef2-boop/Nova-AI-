/* عدّاد تنازلي: <div data-countdown="2027-01-01T20:00:00"></div> — بيعرض أيام/ساعات/دقايق/ثواني */
(function () {
  document.querySelectorAll('[data-countdown]').forEach(function (el) {
    const end = new Date(el.dataset.countdown).getTime();
    if (!end) return;
    function pad(n) { return String(n).padStart(2, '0'); }
    function tick() {
      const left = end - Date.now();
      if (left <= 0) { el.textContent = 'انتهى العرض'; clearInterval(id); return; }
      const d = Math.floor(left / 86400000);
      const h = Math.floor(left % 86400000 / 3600000);
      const m = Math.floor(left % 3600000 / 60000);
      const s = Math.floor(left % 60000 / 1000);
      el.innerHTML = '<b>' + d + '</b> يوم <b>' + pad(h) + '</b>:<b>' + pad(m) + '</b>:<b>' + pad(s) + '</b>';
    }
    tick();
    const id = setInterval(tick, 1000);
  });
})();
