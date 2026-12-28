/* مودال: أي عنصر [data-open="myModal"] يفتح #myModal، والإغلاق بـ [data-close] أو Esc أو الضغط برّه */
(function () {
  function open(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.hidden = false;
    m.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    const f = m.querySelector('input,button,textarea,select');
    if (f) f.focus();
  }
  function close(m) {
    m.hidden = true;
    m.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  document.addEventListener('click', function (e) {
    const t = e.target.closest('[data-open]');
    if (t) { e.preventDefault(); open(t.dataset.open); return; }
    const c = e.target.closest('[data-close]');
    if (c) { const m = c.closest('.yv-modal'); if (m) close(m); return; }
    if (e.target.classList && e.target.classList.contains('yv-modal')) close(e.target);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('.yv-modal:not([hidden])').forEach(close);
  });
})();
