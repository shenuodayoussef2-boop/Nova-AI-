/* فورم متعدد الخطوات: أقسام [data-step] + أزرار [data-next]/[data-prev] + شريط تقدم */
(function () {
  document.querySelectorAll('[data-steps]').forEach(function (root) {
    const steps = Array.from(root.querySelectorAll('[data-step]'));
    const bar = root.querySelector('[data-progress]');
    let i = 0;
    function paint() {
      steps.forEach(function (s, n) { s.hidden = n !== i; });
      root.querySelectorAll('[data-next]').forEach(function (b) { b.disabled = i === steps.length - 1; });
      root.querySelectorAll('[data-prev]').forEach(function (b) { b.disabled = i === 0; });
      if (bar) bar.style.width = ((i + 1) / steps.length * 100) + '%';
      const label = root.querySelector('[data-step-label]');
      if (label) label.textContent = 'خطوة ' + (i + 1) + ' من ' + steps.length;
    }
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-next]')) {
        const bad = Array.from(steps[i].querySelectorAll('[required]')).find(function (f) { return !f.value.trim(); });
        if (bad) { bad.focus(); bad.style.borderColor = '#dc2626'; return; }
        i = Math.min(i + 1, steps.length - 1);
      }
      if (e.target.closest('[data-prev]')) i = Math.max(0, i - 1);
      paint();
    });
    paint();
  });
})();
