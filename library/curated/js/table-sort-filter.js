/* جدول: ترتيب بالضغط على الهيدر + بحث فوري في كل الخلايا */
(function () {
  document.querySelectorAll('[data-table]').forEach(function (table) {
    const body = table.tBodies[0];
    const search = document.querySelector('[data-table-search="' + table.id + '"]');
    let dir = 1, lastCol = -1;
    table.querySelectorAll('th').forEach(function (th, col) {
      th.style.cursor = 'pointer';
      th.title = 'اضغط للترتيب';
      th.addEventListener('click', function () {
        dir = (col === lastCol) ? -dir : 1;
        lastCol = col;
        const rows = Array.from(body.rows);
        rows.sort(function (a, b) {
          const x = a.cells[col].innerText.trim();
          const y = b.cells[col].innerText.trim();
          const nx = parseFloat(x.replace(/[^\d.-]/g, ''));
          const ny = parseFloat(y.replace(/[^\d.-]/g, ''));
          const numeric = !isNaN(nx) && !isNaN(ny);
          return (numeric ? nx - ny : x.localeCompare(y, 'ar')) * dir;
        });
        rows.forEach(function (r) { body.appendChild(r); });
      });
    });
    if (search) {
      search.addEventListener('input', function () {
        const q = search.value.trim().toLowerCase();
        Array.from(body.rows).forEach(function (r) {
          r.hidden = q && !r.innerText.toLowerCase().includes(q);
        });
      });
    }
  });
})();
