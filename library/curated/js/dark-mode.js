/* دارك مود: بيحفظ الاختيار في localStorage وبيتبع إعداد الجهاز لو مفيش اختيار */
(function () {
  const KEY = 'yv-theme';
  function apply(mode) {
    const dark = mode === 'dark' || (mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.setAttribute('aria-pressed', dark ? 'true' : 'false');
      b.textContent = dark ? '☀️' : '🌙';
    });
  }
  apply(localStorage.getItem(KEY) || 'auto');
  document.addEventListener('click', function (e) {
    const b = e.target.closest('[data-theme-toggle]');
    if (!b) return;
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(KEY, next);
    apply(next);
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
    if (!localStorage.getItem(KEY)) apply('auto');
  });
})();
