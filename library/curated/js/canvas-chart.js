/* رسم بياني بسيط على canvas (بدون مكتبات): أعمدة أو خط — بيانات من مصفوفة أرقام */
function yvChart(canvas, values, opts) {
  opts = opts || {};
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight || 220;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  const max = Math.max.apply(null, values) || 1;
  const pad = 26;
  const color = opts.color || '#111827';
  const n = values.length;
  const gap = 12;
  const bw = (w - pad * 2 - gap * (n - 1)) / n;
  // خطوط أفقية خفيفة
  ctx.strokeStyle = '#e5e7eb';
  for (let g = 0; g <= 3; g++) {
    const y = pad + (h - pad * 2) * (g / 3);
    ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(w - pad, y); ctx.stroke();
  }
  if (opts.type === 'line') {
    ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
    values.forEach(function (v, i) {
      const x = pad + i * ((w - pad * 2) / Math.max(1, n - 1));
      const y = h - pad - (v / max) * (h - pad * 2);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    });
    ctx.stroke();
  } else {
    values.forEach(function (v, i) {
      const x = pad + i * (bw + gap);
      const bh = (v / max) * (h - pad * 2);
      const grad = ctx.createLinearGradient(0, h - pad - bh, 0, h - pad);
      grad.addColorStop(0, color);
      grad.addColorStop(1, color + '99');
      ctx.fillStyle = grad;
      ctx.beginPath();
      const r = Math.min(6, bw / 2);
      ctx.roundRect ? ctx.roundRect(x, h - pad - bh, bw, bh, r) : ctx.rect(x, h - pad - bh, bw, bh);
      ctx.fill();
    });
  }
}
// مثال: yvChart(document.querySelector('#sales'), [12,18,9,24,30,22,28]);
