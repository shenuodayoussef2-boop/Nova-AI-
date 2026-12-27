/* ==========================================================
   Yovia promo video — motion graphics في المتصفح
   الشات بيبعت كارت ```yovia-promo-video {json}``` والكود ده
   بيرسم المشهد على canvas، بيعرضه معاينة شغالة جوه الشات،
   وبيسجله فيديو حقيقي (MediaRecorder) المستخدم ينزّله.
   كله مجاني: مفيش أي API مدفوع ولا سيرفر.
   ========================================================== */
(function () {
  'use strict';
  var FONT = '"IBM Plex Sans Arabic","Cairo",Arial,sans-serif';
  var SIZES = ['portrait', 'square', 'landscape'];

  function clamp(n, a, b) { n = Number(n); if (!isFinite(n)) n = a; return n < a ? a : (n > b ? b : n); }
  function hex(v, d) { v = String(v == null ? '' : v).trim(); return /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : d; }
  function rgba(h, a) {
    h = hex(h, '#ffffff'); var n = parseInt(h.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function dims(s) {
    if (s === 'square') return [1080, 1080];
    if (s === 'landscape') return [1920, 1080];
    return [1080, 1920];
  }
  function seg(t, a, b) { return clamp((t - a) / ((b - a) || 0.0001), 0, 1); }
  function ease(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - Math.pow(1 - t, 2.2); }

  function norm(po) {
    po = po && typeof po === 'object' ? po : {};
    var o = {};
    o.brand = String(po.brand || 'YOVIA').replace(/\s+/g, ' ').trim().slice(0, 24) || 'YOVIA';
    o.tagline = String(po.tagline || '').replace(/\s+/g, ' ').trim().slice(0, 52);
    o.c1 = hex(po.c1, '#05060a');
    o.c2 = hex(po.c2, '#131f38');
    o.accent = hex(po.accent, '#fbbf24');
    o.duration = Math.round(clamp(po.duration || 10, 6, 15));
    o.size = SIZES.indexOf(String(po.size || '')) >= 0 ? String(po.size) : 'portrait';
    var cards = Array.isArray(po.cards) ? po.cards : [];
    o.cards = cards.slice(0, 5).map(function (c) {
      if (typeof c === 'string') return { t: c.replace(/\s+/g, ' ').trim().slice(0, 26), s: '' };
      c = c && typeof c === 'object' ? c : {};
      return {
        t: String(c.t || c.title || '').replace(/\s+/g, ' ').trim().slice(0, 26),
        s: String(c.s || c.sub || '').replace(/\s+/g, ' ').trim().slice(0, 40)
      };
    }).filter(function (c) { return !!c.t; });
    if (!o.cards.length) o.cards = [{ t: o.brand, s: o.tagline }];
    return o;
  }

  /* ---------- تخطيط الكروت الطايرة ---------- */
  function layout(po, W, H) {
    var cw = (po.size === 'landscape' ? 0.30 : po.size === 'square' ? 0.40 : 0.37) * W;
    var ch = cw * 0.37;
    var spots = po.size === 'landscape'
      ? [['l', 0.13], ['r', 0.21], ['l', 0.58], ['r', 0.66], ['l', 0.36]]
      : po.size === 'square'
        ? [['l', 0.08], ['r', 0.17], ['l', 0.63], ['r', 0.72], ['l', 0.40]]
        : [['l', 0.225], ['r', 0.315], ['l', 0.455], ['r', 0.545], ['l', 0.685]];
    var out = [];
    for (var i = 0; i < po.cards.length && i < spots.length; i++) {
      var side = spots[i][0];
      var x = side === 'l' ? W * 0.045 : W * 0.955 - cw;
      var y = H * spots[i][1];
      out.push({ x: x, y: y, w: cw, h: ch, rot: (side === 'l' ? -1 : 1) * (0.045 + (i % 2) * 0.012), side: side, i: i });
    }
    return out;
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(x, y, w, h, r); return; }
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function fit(ctx, text, maxW) {
    var s = String(text || '');
    if (ctx.measureText(s).width <= maxW) return s;
    while (s.length > 2 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return s + '…';
  }

  /* ---------- الشخصية (ماسكوت بسيط مرسوم بالكود) ---------- */
  function drawMascot(ctx, x, y, sc, po, t, alpha) {
    var ac = po.accent;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.globalAlpha = alpha;
    var bob = Math.sin(t * 2.1) * 7;
    var tilt = Math.sin(t * 1.35) * 0.028;
    ctx.translate(0, bob);
    ctx.rotate(tilt);

    // هالة
    var halo = ctx.createRadialGradient(0, 40, 10, 0, 40, 330);
    halo.addColorStop(0, rgba(ac, 0.30));
    halo.addColorStop(0.55, rgba(ac, 0.10));
    halo.addColorStop(1, rgba(ac, 0));
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 40, 330, 0, 6.2832); ctx.fill();

    // ظل أرضي
    ctx.save();
    ctx.globalAlpha = 0.22 * alpha;
    ctx.fillStyle = '#000000';
    ctx.beginPath(); ctx.ellipse(0, 340, 130, 26, 0, 0, 6.2832); ctx.fill();
    ctx.restore();

    // الجسم (هودي بلون البراند)
    var bg = ctx.createLinearGradient(0, 110, 0, 340);
    bg.addColorStop(0, rgba(ac, 0.95));
    bg.addColorStop(1, rgba(ac, 0.68));
    ctx.fillStyle = bg;
    roundRect(ctx, -108, 108, 216, 232, 74); ctx.fill();
    // ياقة
    ctx.fillStyle = rgba('#ffffff', 0.22);
    roundRect(ctx, -44, 104, 88, 34, 17); ctx.fill();
    // ذراعين
    ctx.fillStyle = rgba(ac, 0.8);
    roundRect(ctx, -142, 150, 52, 150, 26); ctx.fill();
    roundRect(ctx, 90, 150, 52, 150, 26); ctx.fill();

    // رقبة
    ctx.fillStyle = '#e8b48c';
    roundRect(ctx, -26, 70, 52, 52, 18); ctx.fill();

    // الرأس
    ctx.fillStyle = '#f7cba4';
    ctx.beginPath(); ctx.arc(0, 0, 100, 0, 6.2832); ctx.fill();

    // الشعر
    ctx.fillStyle = '#16161d';
    ctx.beginPath();
    ctx.moveTo(-102, 6);
    ctx.bezierCurveTo(-104, -108, 104, -108, 102, 6);
    ctx.lineTo(78, -6);
    ctx.lineTo(62, 26);
    ctx.lineTo(40, -14);
    ctx.lineTo(12, 22);
    ctx.lineTo(-14, -16);
    ctx.lineTo(-44, 20);
    ctx.lineTo(-64, -12);
    ctx.lineTo(-84, 24);
    ctx.closePath();
    ctx.fill();
    // خصلة بلون البراند
    ctx.fillStyle = rgba(ac, 0.92);
    ctx.beginPath();
    ctx.moveTo(-84, -34); ctx.quadraticCurveTo(-52, -86, -6, -78);
    ctx.quadraticCurveTo(-44, -58, -58, -22);
    ctx.closePath(); ctx.fill();

    // عيون
    ctx.fillStyle = '#14141b';
    ctx.beginPath(); ctx.ellipse(-36, 14, 13, 17, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(36, 14, 13, 17, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.arc(-32, 8, 4.6, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(40, 8, 4.6, 0, 6.2832); ctx.fill();
    // خدود
    ctx.fillStyle = rgba(ac, 0.28);
    ctx.beginPath(); ctx.ellipse(-58, 44, 15, 9, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(58, 44, 15, 9, 0, 0, 6.2832); ctx.fill();
    // فم
    ctx.strokeStyle = '#a8683f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 40, 20, 0.35, Math.PI - 0.35); ctx.stroke();
    ctx.restore();
  }

  /* ---------- كارت طاير ---------- */
  function drawCard(ctx, c, po, t, alpha, u) {
    ctx.save();
    ctx.globalAlpha = alpha;
    var bob = Math.sin(t * 1.5 + c.i * 1.3) * 5 * u;
    var cx = c.x + c.w / 2, cy = c.y + c.h / 2 + bob;
    ctx.translate(cx, cy);
    ctx.rotate(c.rot);
    var x = -c.w / 2, y = -c.h / 2;
    // ظل + زجاج
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 34 * u; ctx.shadowOffsetY = 14 * u;
    ctx.fillStyle = 'rgba(255,255,255,.075)';
    roundRect(ctx, x, y, c.w, c.h, 26 * u); ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.lineWidth = 2 * u;
    roundRect(ctx, x, y, c.w, c.h, 26 * u); ctx.stroke();
    // لمعة أعلى
    var gl = ctx.createLinearGradient(x, y, x, y + c.h * 0.55);
    gl.addColorStop(0, 'rgba(255,255,255,.10)');
    gl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gl;
    roundRect(ctx, x, y, c.w, c.h, 26 * u); ctx.fill();

    // حلقة تقدّم (على الشمال، والنص على اليمين جنبها)
    var pad = c.h * 0.17;
    var rx = -c.w / 2 + c.h * 0.55;
    var ry = 0;
    var r = c.h * 0.23;
    ctx.lineWidth = 7 * u;
    ctx.strokeStyle = 'rgba(255,255,255,.14)';
    ctx.beginPath(); ctx.arc(rx, ry, r, 0, 6.2832); ctx.stroke();
    var p = 0.25 + ((t * 0.22 + c.i * 0.23) % 1) * 0.75;
    ctx.strokeStyle = rgba(po.accent, 0.95);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(rx, ry, r, -Math.PI / 2, -Math.PI / 2 + 6.2832 * p); ctx.stroke();
    ctx.fillStyle = rgba(po.accent, 0.95);
    ctx.beginPath(); ctx.arc(rx, ry, r * 0.34, 0, 6.2832); ctx.fill();

    // النص
    var tx = c.w / 2 - pad;
    var maxW = Math.max(c.w * 0.15, tx - (rx + r + pad * 1.1));
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var tSize = Math.round(c.h * 0.23);
    ctx.font = '700 ' + tSize + 'px ' + FONT;
    ctx.fillStyle = 'rgba(255,255,255,.96)';
    ctx.fillText(fit(ctx, c.t, maxW), tx, c.s ? -c.h * 0.14 : 0);
    if (c.s) {
      var sSize = Math.round(c.h * 0.165);
      ctx.font = '400 ' + sSize + 'px ' + FONT;
      ctx.fillStyle = 'rgba(255,255,255,.72)';
      ctx.fillText(fit(ctx, c.s, maxW), tx, c.h * 0.18);
    }
    ctx.restore();
  }

  /* ---------- المشهد كامل ---------- */
  function drawScene(ctx, W, H, t, po, opt) {
    opt = opt || {};
    var u = W / 1080;
    var D = po.duration;
    var ac = po.accent;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    var appear = ease(seg(t, 0, 0.9));

    // خلفية
    var g = ctx.createLinearGradient(0, 0, W * 0.55, H);
    g.addColorStop(0, po.c1);
    g.addColorStop(1, po.c2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // إضاءة
    var cx = W * 0.5, cy = H * 0.42;
    var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.82);
    rg.addColorStop(0, rgba(ac, 0.20 * appear));
    rg.addColorStop(0.45, rgba(ac, 0.06 * appear));
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);

    // نقاط شبكة
    var gap = Math.round(86 * u), dr = 1.8 * u;
    var off = (t * 16 * u) % gap;
    ctx.fillStyle = rgba('#ffffff', 0.05 * appear);
    for (var yy = -gap; yy < H + gap; yy += gap) {
      var rowShift = (Math.round(yy / gap) % 2) ? gap / 2 : 0;
      for (var xx = -gap; xx < W + gap; xx += gap) {
        ctx.beginPath(); ctx.arc(xx + rowShift, yy + off, dr, 0, 6.2832); ctx.fill();
      }
    }

    // أشرطة ضوء مائلة
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 3; i++) {
      var ph = ((t * 0.09) + i * 0.34) % 1;
      var sx = -W * 0.4 + ph * W * 1.9;
      var bw = W * 0.20;
      ctx.save();
      ctx.translate(sx, -H * 0.2);
      ctx.rotate(-0.38);
      var lg = ctx.createLinearGradient(0, 0, bw, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, rgba('#ffffff', 0.05 * appear));
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, bw, H * 2);
      ctx.restore();
    }
    ctx.restore();

    // حلقة خلف الشخصية
    var ringIn = ease(seg(t, 0.35, 1.5));
    if (ringIn > 0) {
      ctx.save();
      ctx.globalAlpha = 0.55 * ringIn;
      ctx.strokeStyle = rgba(ac, 0.55);
      ctx.lineWidth = 3 * u;
      var rr = (170 + Math.sin(t * 1.6) * 12) * u;
      ctx.beginPath(); ctx.arc(W * 0.5, H * 0.42, rr, 0, 6.2832); ctx.stroke();
      ctx.globalAlpha = 0.30 * ringIn;
      ctx.beginPath(); ctx.arc(W * 0.5, H * 0.42, rr * 1.35, 0, 6.2832); ctx.stroke();
      ctx.restore();
    }

    // الشخصية
    var mIn = ease(seg(t, 0.45, 1.45));
    var fin = seg(t, D - 2.4, D - 1.4);
    // عرض الشخصية حوالي ٢٨٪ من عرض الكادر (الرسم نفسه عرضه ~٢٩٠ وحدة)
    var mSc = (po.size === 'landscape' ? W * 0.00055 : po.size === 'square' ? W * 0.00090 : W * 0.00096) * (1 - 0.12 * fin);
    var mY = H * (po.size === 'landscape' ? 0.44 : 0.40) - 70 * u * fin + (1 - mIn) * 120 * u;
    if (mIn > 0) drawMascot(ctx, W * 0.5, mY, mSc, po, t, mIn);

    // الكروت
    var spots = layout(po, W, H);
    var cardStart = 1.7;
    var step = Math.min(0.62, Math.max(0.28, (D - 2.6 - cardStart) / Math.max(1, spots.length)));
    for (var k = 0; k < spots.length; k++) {
      var c = spots[k];
      var inP = ease(seg(t, cardStart + k * step, cardStart + k * step + 0.55));
      if (inP <= 0) continue;
      var a = inP * (1 - fin);
      if (a <= 0.01) continue;
      var dx = (c.side === 'l' ? -1 : 1) * (1 - inP) * 130 * u;
      var spec = po.cards[c.i] || { t: '', s: '' };
      c = { x: c.x + dx, y: c.y + (1 - inP) * 20 * u, w: c.w, h: c.h, rot: c.rot, side: c.side, i: c.i, t: spec.t, s: spec.s };
      drawCard(ctx, c, po, t, a, u);
    }

    // اسم البراند الصغير فوق
    var bIn = ease(seg(t, 1.0, 1.9));
    if (bIn > 0) {
      ctx.save();
      ctx.globalAlpha = 0.62 * bIn * (1 - fin);
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '600 ' + Math.round(W * 0.036) + 'px ' + FONT;
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      if ('letterSpacing' in ctx) ctx.letterSpacing = Math.round(W * 0.006) + 'px';
      ctx.fillText(po.brand, W * 0.5, H * 0.115);
      ctx.restore();
    }

    // الوردمارك الكبير في النهاية
    if (fin > 0) {
      ctx.save();
      ctx.globalAlpha = fin;
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var bs = Math.round(W * (po.size === 'landscape' ? 0.082 : 0.105));
      ctx.font = '700 ' + bs + 'px ' + FONT;
      if ('letterSpacing' in ctx) ctx.letterSpacing = Math.round(W * 0.004) + 'px';
      var wy = H * (po.size === 'landscape' ? 0.74 : 0.665);
      ctx.shadowColor = rgba(ac, 0.55); ctx.shadowBlur = 46 * u;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(po.brand, W * 0.5, wy);
      ctx.shadowBlur = 0; ctx.shadowColor = 'transparent';
      if (po.tagline) {
        ctx.font = '400 ' + Math.round(W * 0.032) + 'px ' + FONT;
        ctx.fillStyle = 'rgba(255,255,255,.66)';
        ctx.fillText(po.tagline, W * 0.5, wy + bs * 0.86);
      }
      // لمعة بتمر على الاسم
      var sh = (seg(t, D - 1.5, D - 0.35));
      if (sh > 0 && sh < 1) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fin * 0.55;
        var tw = ctx.measureText(po.brand).width;
        var sx2 = W * 0.5 - tw / 2 + tw * sh;
        var sw = 46 * u;
        var sg = ctx.createLinearGradient(sx2 - sw, 0, sx2 + sw, 0);
        sg.addColorStop(0, 'rgba(255,255,255,0)');
        sg.addColorStop(0.5, rgba(ac, 0.85));
        sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg;
        ctx.fillRect(sx2 - sw, wy - bs * 0.9, sw * 2, bs * 1.7);
        ctx.restore();
      }
      ctx.restore();
    }

    // إطار داكن خفيف (فينييت)
    var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.30, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  function fontsReady() {
    return new Promise(function (res) {
      var done = false;
      function fin() { if (!done) { done = true; res(); } }
      try {
        if (document.fonts && document.fonts.ready) { document.fonts.ready.then(fin, fin); }
        else fin();
      } catch (e) { fin(); }
      setTimeout(fin, 1400);
    });
  }

  /* ---------- كارت الشات ---------- */
  function cardHTML(po) {
    var p = norm(po);
    var d = dims(p.size);
    var attr = encodeURIComponent(JSON.stringify(p)).replace(/'/g, '%27');
    var lbl = p.size === 'square' ? 'مربع' : (p.size === 'landscape' ? 'عرضي' : 'طولي');
    return '<div class="yfile-card ypromo-card" data-ypromo="' + attr + '">'
      + '<div class="ypost-head"><span class="yfile-ic">🎬</span>'
      + '<span class="yfile-name">فيديو دعائي - ' + esc(p.brand) + '<small>' + p.duration + ' ثانية · ' + d[0] + '×' + d[1] + ' · ' + lbl + ' · من غير صوت</small></span>'
      + '<button class="yfile-btn ypromo-btn" type="button">⬇ تنزيل الفيديو</button></div>'
      + '<div class="ypromo-slot"></div>'
      + '<div class="ypromo-note">دي معاينة شغالة. التنزيل بيسجّل الفيديو في الوقت الحقيقي، فسيب الصفحة مفتوحة لحد ما يخلص.</div>'
      + '</div>';
  }

  function say(m, bad) {
    try { if (typeof window.toast === 'function') { window.toast(m, !!bad); return; } } catch (e) { }
  }

  function mount(card) {
    if (!card || card.dataset.mounted) return;
    var po;
    try { po = norm(JSON.parse(decodeURIComponent(card.dataset.ypromo))); } catch (e) { return; }
    var slot = card.querySelector('.ypromo-slot');
    if (!slot) return;
    card.dataset.mounted = '1';
    var d = dims(po.size);
    var scale = po.size === 'portrait' ? 0.40 : 0.46;
    var cv = document.createElement('canvas');
    cv.width = Math.round(d[0] * scale);
    cv.height = Math.round(d[1] * scale);
    cv.className = 'ypromo-canvas';
    cv.style.maxWidth = (po.size === 'landscape' ? 420 : 290) + 'px';
    slot.appendChild(cv);
    var ctx = cv.getContext('2d');
    var t0 = performance.now(), raf = 0, last = 0, visible = true;
    function loop(now) {
      raf = 0;
      if (!visible || !cv.isConnected) return;
      if (now - last < 32) { raf = requestAnimationFrame(loop); return; }
      last = now;
      var t = ((now - t0) / 1000) % po.duration;
      try { drawScene(ctx, cv.width, cv.height, t, po, {}); } catch (e) { }
      raf = requestAnimationFrame(loop);
    }
    function start() { if (!raf && visible && cv.isConnected) raf = requestAnimationFrame(loop); }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    if ('IntersectionObserver' in window) {
      try {
        var io = new IntersectionObserver(function (es) {
          visible = !!(es[0] && es[0].isIntersecting);
          if (visible) start(); else stop();
        }, { threshold: 0.05 });
        io.observe(cv);
      } catch (e) { }
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else start();
    });
    try { drawScene(ctx, cv.width, cv.height, 0.9, po, {}); } catch (e) { }
    start();
    card._promo = po;
  }

  function renderAll(root) {
    if (!root || !root.querySelectorAll) return;
    var cards = root.querySelectorAll('.ypromo-card');
    for (var i = 0; i < cards.length; i++) { try { mount(cards[i]); } catch (e) { } }
  }

  /* ---------- التسجيل ---------- */
  function pickMime() {
    if (!window.MediaRecorder) return '';
    var list = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (var i = 0; i < list.length; i++) {
      try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) { }
    }
    return '';
  }

  function record(po, onProgress) {
    return new Promise(function (resolve, reject) {
      var d = dims(po.size), W = d[0], H = d[1];
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');
      fontsReady().then(function () {
        try {
          drawScene(ctx, W, H, 0, po, {});
          var stream = cv.captureStream(30);
          var mime = pickMime();
          var opts = { videoBitsPerSecond: po.size === 'landscape' ? 11000000 : 9000000 };
          if (mime) opts.mimeType = mime;
          var rec;
          try { rec = new MediaRecorder(stream, opts); }
          catch (e1) { rec = new MediaRecorder(stream); }
          var chunks = [];
          rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
          var stopped = new Promise(function (res) { rec.onstop = function () { res(); }; });
          rec.start(120);
          var t0 = performance.now();
          var drive = new Promise(function (res) {
            function frame() {
              var el = (performance.now() - t0) / 1000;
              if (el >= po.duration || el > po.duration + 25) { res(); return; }
              try { drawScene(ctx, W, H, el, po, {}); } catch (e) { }
              if (onProgress) { try { onProgress(el / po.duration); } catch (e) { } }
              requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
          });
          drive.then(function () {
            try { drawScene(ctx, W, H, po.duration - 0.02, po, {}); } catch (e) { }
            setTimeout(function () {
              try { rec.stop(); } catch (e) { }
              stopped.then(function () {
                try { stream.getTracks().forEach(function (tr) { tr.stop(); }); } catch (e) { }
                var type = (mime || 'video/webm').split(';')[0];
                var blob = new Blob(chunks, { type: type });
                if (!blob.size) { reject(new Error('empty')); return; }
                resolve({ blob: blob, ext: type.indexOf('mp4') >= 0 ? 'mp4' : 'webm' });
              });
            }, 160);
          });
        } catch (err) { reject(err); }
      }, reject);
    });
  }

  function save(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 30000);
  }

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.ypromo-btn') : null;
    if (!b) return;
    var card = b.closest('.ypromo-card');
    if (!card) return;
    if (b.dataset.busy) return;
    var po = card._promo;
    if (!po) {
      try { po = norm(JSON.parse(decodeURIComponent(card.dataset.ypromo))); } catch (err) { return; }
    }
    if (!window.MediaRecorder || !document.createElement('canvas').captureStream) {
      say('المتصفح ده مش بيسجّل فيديو من الصفحة. افتح يوفيا من Chrome أو Safari وجرّب تاني.', true);
      return;
    }
    b.dataset.busy = '1';
    var old = b.textContent;
    b.disabled = true;
    b.textContent = 'بيسجّل…';
    record(po, function (p) { b.textContent = 'بيسجّل ' + Math.round(p * 100) + '%'; }).then(function (out) {
      var nm = (String(po.brand || 'promo').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'promo') + '-promo.' + out.ext;
      save(out.blob, nm);
      b.textContent = 'تم ✓';
      setTimeout(function () { b.textContent = old; b.disabled = false; delete b.dataset.busy; }, 2400);
    }).catch(function () {
      b.textContent = old; b.disabled = false; delete b.dataset.busy;
      say('تعذّر تسجيل الفيديو، جرّب تاني.', true);
    });
  });

  window.yPromoCardHTML = cardHTML;
  window.yPromoRenderAll = renderAll;
  window.yPromoDrawScene = drawScene;
  window.yPromoNorm = norm;
})();
