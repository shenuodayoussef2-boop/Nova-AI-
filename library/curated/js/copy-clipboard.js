/* نسخ للنص: أي زر [data-copy="النص"] أو [data-copy-target="#id"] */
document.addEventListener('click', async function (e) {
  const btn = e.target.closest('[data-copy],[data-copy-target]');
  if (!btn) return;
  const sel = btn.dataset.copyTarget;
  const text = sel ? (document.querySelector(sel) || {}).value || (document.querySelector(sel) || {}).textContent : btn.dataset.copy;
  try {
    await navigator.clipboard.writeText(String(text || ''));
  } catch (err) {
    const ta = document.createElement('textarea');
    ta.value = String(text || '');
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
  const old = btn.textContent;
  btn.textContent = 'اتنسخ ✓';
  setTimeout(function () { btn.textContent = old; }, 1500);
});
