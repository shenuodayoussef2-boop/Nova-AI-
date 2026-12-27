/* تلج يوفيا — ندف بشكل نجمة تلج حقيقية (٦ شعب وفرعين على كل شعبة)، زي تلج تليجرام.
   - الشكل بيترسم مرة واحدة على كانفس صغير بدقة عالية (sprite)، وبعدها بيتكبر/بيتصغر لكل ندلة.
   - ٣ أشكال مختلفة عشان الشكل مايبقاش مكرر.
   - كل ندلة بتلف حول نفسها ببطء، وبتنزل بسرعة مختلفة، وبتتمايل بموجة sin.
   - ٣ طبقات عمق: نجوم صغيرة بطيئة ورا، وأكبر شفافة قدام.
   - بيقف لوحده بعد رأس السنة ٢٠٢٧ (تاريخ في الكود، من غير كرون).
   - خفيف: كانفس واحد + sprites جاهزة، بيتوقف لما التاب يبقى مش ظاهر.
   - مابيمنعش أي كليك (pointer-events: none). */
(function () {
  'use strict';
  // آخر لحظة يشتغل فيها: ١ يناير ٢٠٢٧ الساعة ١٢ بالليل بتوقيت القاهرة
  var END = Date.parse('2027-01-01T00:00:00+02:00');
  if (!isFinite(END) || Date.now() >= END) return;
  try { if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
  if (window.__yvSnow) return;
  window.__yvSnow = true;

  function start() {
    var c = document.createElement('canvas');
    c.id = 'yvSnow';
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9998;';
    (document.body || document.documentElement).appendChild(c);
    var ctx = c.getContext('2d');
    if (!ctx) { c.remove(); return; }

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = 0, h = 0, flakes = [], sprites = {};

    function isLight() {
      try {
        return document.documentElement.getAttribute('data-theme') === 'light' ||
               document.body.classList.contains('light');
      } catch (e) { return false; }
    }

    // نجمة تلج: ٦ شعب + فرعين صغيرين على كل شعبة
    // shape 0 = كاملة، 1 = أبسط، 2 = صغيرة (شعاع قصير)
    function drawFlake(g, S, shape, grow, size) {
      var cx = S / 2, cy = S / 2;
      // سماكة الخط بتتحسب بالنسبة لحجم الندلة المعروض، عشان الشعبة تبان حتى لو الندلة صغيرة
      var base = Math.max(1.0, S * (1.5 / size)) + grow;
      var pad = S * 0.06 + base;
      var R = S / 2 - pad;
      g.lineCap = 'round';
      g.lineJoin = 'round';

      function seg(x1, y1, x2, y2, lw) {
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
      }
      function branch(a, t, side, blen, lw) {
        var px = cx + Math.cos(a) * R * t, py = cy + Math.sin(a) * R * t;
        var a2 = a + side * 0.72;              // ~٤١ درجة
        seg(px, py, px + Math.cos(a2) * blen, py + Math.sin(a2) * blen, lw);
      }

      for (var k = 0; k < 6; k++) {
        var a = k * Math.PI / 3;
        var ex = cx + Math.cos(a) * R, ey = cy + Math.sin(a) * R;
        if (shape === 0) {
          seg(cx, cy, ex, ey, base);
          branch(a, 0.50, 1, R * 0.30, base * 0.8);
          branch(a, 0.50, -1, R * 0.30, base * 0.8);
          branch(a, 0.76, 1, R * 0.20, base * 0.72);
          branch(a, 0.76, -1, R * 0.20, base * 0.72);
        } else if (shape === 1) {
          seg(cx, cy, ex, ey, base);
          branch(a, 0.60, 1, R * 0.28, base * 0.82);
          branch(a, 0.60, -1, R * 0.28, base * 0.82);
        } else {
          seg(cx, cy, cx + Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.86, base * 1.05);
        }
      }
      if (shape === 2) {
        g.beginPath();
        g.arc(cx, cy, base * 0.85, 0, Math.PI * 2);
        g.fillStyle = g.strokeStyle;
        g.fill();
      }
    }

    function sprite(shape, size) {
      var light = isLight();
      var key = shape + '|' + Math.round(size) + '|' + (light ? 'L' : 'D');
      if (sprites[key]) return sprites[key];
      var S = Math.ceil(Math.min(160, Math.max(28, size * 3 * dpr)));
      var cv = document.createElement('canvas');
      cv.width = cv.height = S;
      var g = cv.getContext('2d');
      if (light) {
        // خط رمادي رفيع حوالين الشكل عشان الندلة البيضا تبان على الخلفية البيضا
        g.strokeStyle = 'rgba(92,114,148,0.62)';
        g.fillStyle = 'rgba(92,114,148,0.62)';
        drawFlake(g, S, shape, Math.max(0.9, S * (0.85 / size)), size);
      }
      g.strokeStyle = '#ffffff';
      g.fillStyle = '#ffffff';
      drawFlake(g, S, shape, 0, size);
      sprites[key] = { cv: cv, s: S };
      return sprites[key];
    }

    function make(anywhere, layer) {
      var t = Math.random();
      var size, vy, alpha;
      if (layer === 0) {                       // ورا: صغيرة، بطيئة، أوضح
        size = 6.6 + t * 2.4;                  // ٦.٦–٩ بكسل
        vy = 10 + Math.random() * 8;           // ١٠–١٨ بكسل/ثانية
        alpha = 0.72 + Math.random() * 0.26;   // ٠.٧٢–٠.٩٨
      } else if (layer === 1) {                // وسط
        size = 9 + t * 3.2;                    // ٩–١٢.٢
        vy = 18 + Math.random() * 8;           // ١٨–٢٦
        alpha = 0.6 + Math.random() * 0.28;    // ٠.٦–٠.٨٨
      } else {                                 // قدام: أكبر وأشف
        size = 12.2 + t * 4;                   // ١٢.٢–١٦.٢
        vy = 26 + Math.random() * 8;           // ٢٦–٣٤
        alpha = 0.42 + Math.random() * 0.22;   // ٠.٤٢–٠.٦٤
      }
      var shape = layer === 2 ? (Math.random() < 0.65 ? 0 : 1)
                : layer === 1 ? (Math.random() < 0.45 ? 0 : 1)
                : (Math.random() < 0.5 ? 2 : 1);
      var degPerSec = (0.2 + Math.random() * 0.6) * 60;   // ٠.٢–٠.٨ درجة/فريم
      return {
        x: Math.random() * (w + 60) - 30,
        y: anywhere ? Math.random() * h : -24 - Math.random() * 60,
        size: size,
        shape: shape,
        sp: sprite(shape, size),
        vy: vy,
        alpha: alpha,
        sway: Math.random() * Math.PI * 2,
        swayAmp: 4 + Math.random() * 14,
        swaySp: 0.5 + Math.random() * 1.2,
        drift: (Math.random() - 0.5) * 6,
        rot: Math.random() * Math.PI * 2,
        rotSpd: (degPerSec * Math.PI / 180) * (Math.random() < 0.5 ? -1 : 1),
        layer: layer
      };
    }

    function count() {
      if (w < 560) return 50;                  // موبايل: ٤٠–٦٠
      if (w < 900) return 95;
      return 140;                              // ديسكتوب: ١٢٠–١٨٠
    }

    function size() {
      w = window.innerWidth; h = window.innerHeight;
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = count();
      if (flakes.length > n) flakes.length = n;
      while (flakes.length < n) {
        var i = flakes.length;
        var layer = i % 100 < 45 ? 0 : (i % 100 < 80 ? 1 : 2);
        flakes.push(make(true, layer));
      }
    }

    var raf = 0, last = 0;
    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (!last) { last = t; return; }
      var dt = Math.min(0.05, (t - last) / 1000);   // ثواني، بحد أقصى ٥٠ مللي
      last = t;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.sway += f.swaySp * dt;
        f.y += f.vy * dt;
        f.x += (Math.sin(f.sway) * f.swayAmp + f.drift) * dt;
        f.rot += f.rotSpd * dt;
        if (f.y - f.size > h + 16 || f.x < -60 || f.x > w + 60) {
          flakes[i] = make(false, f.layer);
          continue;
        }
        var half = f.size / 2;
        ctx.save();
        ctx.globalAlpha = f.alpha;
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.drawImage(f.sp.cv, -half, -half, f.size, f.size);
        ctx.restore();
      }
    }
    function run() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
    function pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    size();
    run();
    window.addEventListener('resize', size);
    // لو المستخدم غيّر الثيم، نعيد رسم الندف بالحواف المناسبة للخلفية
    try {
      new MutationObserver(function () {
        sprites = {};
        for (var j = 0; j < flakes.length; j++) flakes[j].sp = sprite(flakes[j].shape, flakes[j].size);
      }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    } catch (e) {}
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) pause(); else if (Date.now() < END) run();
    });
    // يقفل نفسه لوحده لو الصفحة قعدت مفتوحة لحد ما السنة تتغير
    setInterval(function () {
      if (Date.now() >= END) { pause(); try { c.remove(); } catch (e) {} }
    }, 60000);

    window.YvSnow = { stop: function () { pause(); try { c.remove(); } catch (e) {} } };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
