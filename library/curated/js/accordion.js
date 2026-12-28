/* أكورديون (أسئلة شائعة): <div class="yv-acc"><button>سؤال</button><div>جواب</div></div> */
document.querySelectorAll('.yv-acc').forEach(function (acc) {
  const items = Array.from(acc.children).filter(function (el) { return el.tagName === 'BUTTON'; });
  items.forEach(function (btn) {
    const panel = btn.nextElementSibling;
    if (!panel) return;
    panel.style.overflow = 'hidden';
    panel.style.height = '0px';
    panel.style.transition = 'height .25s ease';
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', function () {
      const open = btn.getAttribute('aria-expanded') === 'true';
      // اقفل الباقي (سلوك أكورديون)
      items.forEach(function (other) {
        if (other === btn) return;
        other.setAttribute('aria-expanded', 'false');
        const p = other.nextElementSibling;
        if (p) p.style.height = '0px';
      });
      btn.setAttribute('aria-expanded', open ? 'false' : 'true');
      panel.style.height = open ? '0px' : panel.scrollHeight + 'px';
    });
  });
});
