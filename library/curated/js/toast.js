/* توست: window.yvToast('تم الحفظ', 'success') — بيختفي لوحده بعد ٣ ثواني */
window.yvToast = function (msg, type) {
  let host = document.getElementById('yv-toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'yv-toasts';
    host.style.cssText = 'position:fixed;inset-inline:0;bottom:24px;display:flex;flex-direction:column;gap:8px;align-items:center;z-index:9999;pointer-events:none';
    document.body.appendChild(host);
  }
  const t = document.createElement('div');
  const colors = { success: '#059669', error: '#dc2626', info: '#111827' };
  t.textContent = msg;
  t.style.cssText = 'background:' + (colors[type] || colors.info) + ';color:#fff;padding:11px 18px;border-radius:12px;font:14px system-ui;box-shadow:0 10px 30px rgba(0,0,0,.18);opacity:0;transform:translateY(8px);transition:.2s';
  host.appendChild(t);
  requestAnimationFrame(function () { t.style.opacity = '1'; t.style.transform = 'none'; });
  setTimeout(function () {
    t.style.opacity = '0';
    t.style.transform = 'translateY(8px)';
    setTimeout(function () { t.remove(); }, 220);
  }, 3000);
};
