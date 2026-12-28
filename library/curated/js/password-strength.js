/* مؤشر قوة كلمة السر + مطابقة التأكيد: [data-pw] و[data-pw2] */
(function () {
  const pw = document.querySelector('[data-pw]');
  if (!pw) return;
  const bar = document.querySelector('[data-pw-bar]');
  const hint = document.querySelector('[data-pw-hint]');
  const confirm = document.querySelector('[data-pw2]');
  const labels = ['—', 'ضعيفة', 'متوسطة', 'قوية', 'قوية جدًا'];
  const colors = ['#e5e7eb', '#dc2626', '#d97706', '#059669', '#065f46'];
  function score(v) {
    let s = 0;
    if (v.length >= 8) s++;
    if (/[A-Z]/.test(v)) s++;
    if (/[0-9]/.test(v)) s++;
    if (/[^A-Za-z0-9]/.test(v)) s++;
    return s;
  }
  pw.addEventListener('input', function () {
    const s = score(pw.value);
    if (bar) { bar.style.width = (s / 4 * 100) + '%'; bar.style.background = colors[s]; }
    if (hint) hint.textContent = 'قوة كلمة السر: ' + labels[s];
  });
  if (confirm) {
    confirm.addEventListener('input', function () {
      confirm.setCustomValidity(confirm.value && confirm.value !== pw.value ? 'كلمتا السر مش متطابقتين' : '');
    });
  }
})();
