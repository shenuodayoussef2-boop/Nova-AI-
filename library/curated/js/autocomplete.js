/* بحث فوري مع اقتراحات: <input data-autocomplete='["القاهرة","الجيزة"]'> أو من API عبر data-url */
(function () {
  document.querySelectorAll('[data-autocomplete]').forEach(function (input) {
    let items = [];
    try { items = JSON.parse(input.dataset.autocomplete || '[]'); } catch (e) { items = []; }
    const box = document.createElement('div');
    box.className = 'yv-suggest';
    box.style.cssText = 'position:absolute;z-index:50;background:#fff;border:1px solid #e5e7eb;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.08);min-width:220px;display:none';
    input.parentElement.style.position = 'relative';
    input.parentElement.appendChild(box);
    let idx = -1;
    function paint(list) {
      box.innerHTML = '';
      if (!list.length) { box.style.display = 'none'; return; }
      list.slice(0, 6).forEach(function (t, i) {
        const d = document.createElement('div');
        d.textContent = t;
        d.style.cssText = 'padding:10px 14px;cursor:pointer;font-size:14px' + (i === idx ? ';background:#f3f4f6' : '');
        d.addEventListener('mousedown', function () { input.value = t; box.style.display = 'none'; input.dispatchEvent(new Event('change')); });
        box.appendChild(d);
      });
      box.style.display = 'block';
    }
    input.addEventListener('input', async function () {
      const q = input.value.trim();
      if (!q) { box.style.display = 'none'; return; }
      if (input.dataset.url) {
        try {
          const r = await fetch(input.dataset.url + encodeURIComponent(q));
          items = await r.json();
        } catch (e) { items = []; }
      }
      paint(items.filter(function (t) { return String(t).includes(q); }));
    });
    input.addEventListener('keydown', function (e) {
      const list = Array.from(box.children);
      if (e.key === 'ArrowDown') { idx = Math.min(idx + 1, list.length - 1); paint(list.map(function (d) { return d.textContent; })); e.preventDefault(); }
      if (e.key === 'ArrowUp') { idx = Math.max(idx - 1, 0); paint(list.map(function (d) { return d.textContent; })); e.preventDefault(); }
      if (e.key === 'Enter' && idx >= 0 && list[idx]) { input.value = list[idx].textContent; box.style.display = 'none'; e.preventDefault(); }
      if (e.key === 'Escape') box.style.display = 'none';
    });
    document.addEventListener('click', function (e) { if (!input.parentElement.contains(e.target)) box.style.display = 'none'; });
  });
})();
