/* تابات: كل مجموعة <div class="yv-tabs" data-tabs> فيها أزرار [data-tab="x"] ولوحات [data-panel="x"] */
document.querySelectorAll('[data-tabs]').forEach(function (root) {
  const buttons = Array.from(root.querySelectorAll('[data-tab]'));
  const panels = Array.from(root.querySelectorAll('[data-panel]'));
  function show(id) {
    buttons.forEach(function (b) {
      const on = b.dataset.tab === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    panels.forEach(function (p) {
      const on = p.dataset.panel === id;
      p.hidden = !on;
      p.classList.toggle('on', on);
    });
    history.replaceState(null, '', '#' + id);
  }
  buttons.forEach(function (b) {
    b.setAttribute('role', 'tab');
    b.addEventListener('click', function () { show(b.dataset.tab); });
  });
  const fromHash = location.hash.replace('#', '');
  show(buttons.some(function (b) { return b.dataset.tab === fromHash; }) ? fromHash : (buttons[0] && buttons[0].dataset.tab));
});
