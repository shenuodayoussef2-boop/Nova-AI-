/* تلج يوفيا — تلج حقيقي بيسقط على كل صفحات التطبيق (زي تلج تليجرام).
   - أحجام مختلفة، سرعات مختلفة، تمايل بموجة sin، شفافية متغيرة، حواف ناعمة.
   - ٣ طبقات عمق: صغيرة بطيئة ورا، ومتوسطة، وكبيرة أسرع قدام.
   - بيقف لوحده بعد رأس السنة ٢٠٢٧ (تاريخ في الكود، من غير كرون).
   - خفيف: كانفس واحد + صور جاهزة للندف، بيتوقف لما التاب يبقى مش ظاهر.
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

    // صورة ناعمة لكل حجم ندلة: أبيض في النص + هالة رمادية خفيفة تبان على الخلفية البيضا
    function isLight() {
      try {
        return document.documentElement.getAttribute('data-theme') === 'light' ||
               document.body.classList.contains('light');
      } catch (e) { return false; }
    }

    function sprite(r) {
      var light = isLight();
      var key = (Math.round(r * 4) / 4) + (light ? 'L' : 'D');
      if (sprites[key]) return sprites[key];
      var rr = Math.round(r * 4) / 4;
      var pad = Math.max(3.2, rr * 1.9);
      var s = Math.ceil((rr + pad) * 2);
      var cv = document.createElement('canvas');
      cv.width = cv.height = Math.ceil(s * dpr);
      var g = cv.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      var cx = s / 2, cy = s / 2;
      // ظل رمادي خفيف (بلور) — هو اللي بيخلي الندلة تبان على الأبيض
      g.beginPath();
      g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.shadowColor = light ? 'rgba(96,118,150,0.85)' : 'rgba(104,126,158,0.6)';
      g.shadowBlur = Math.max(1.8, (Math.round(r * 4) / 4) * 1.5);
      g.fillStyle = '#ffffff';
      g.fill();
      g.fill();
      g.shadowBlur = 0;
      // حد رمادي باهت جداً
      g.beginPath();
      g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.strokeStyle = light ? 'rgba(108,130,162,0.5)' : 'rgba(112,134,164,0.28)';
      g.lineWidth = Math.max(0.5, (Math.round(r * 4) / 4) * 0.14);
      g.stroke();
      sprites[key] = { cv: cv, s: s };
      return sprites[key];
    }

    function make(anywhere, layer) {
      // layer 0 = ورا (صغيرة وبطيئة)، 1 = وسط، 2 = قدام (كبيرة وأسرع وأشف)
      var t = Math.random();
      var r, vy, alpha, swayAmp, swaySp;
      if (layer === 0) {
        r = 1.0 + t * 0.5;                   // حجم ١–١.٥
        vy = 10 + Math.random() * 8;         // ١٠–١٨ بكسل/ثانية
        alpha = 0.6 + Math.random() * 0.35;  // ٠.٦–٠.٩٥
        swayAmp = 4 + Math.random() * 5;
        swaySp = 0.5 + Math.random() * 0.7;
      } else if (layer === 1) {
        r = 1.5 + t * 0.8;                   // حجم ١.٥–٢.٣
        vy = 18 + Math.random() * 8;         // ١٨–٢٦
        alpha = 0.5 + Math.random() * 0.3;   // ٠.٥–٠.٨
        swayAmp = 8 + Math.random() * 7;
        swaySp = 0.7 + Math.random() * 0.8;
      } else {
        r = 2.3 + t * 1.1;                   // حجم ٢.٣–٣.٤
        vy = 26 + Math.random() * 8;         // ٢٦–٣٤
        alpha = 0.35 + Math.random() * 0.2;  // ٠.٣٥–٠.٥٥ (الكبيرة أشف = تبان قريبة)
        swayAmp = 13 + Math.random() * 9;
        swaySp = 0.9 + Math.random() * 0.9;
      }
      return {
        x: Math.random() * (w + 60) - 30,
        y: anywhere ? Math.random() * h : -20 - Math.random() * 60,
        r: r,
        vy: vy,
        alpha: alpha,
        sway: Math.random() * Math.PI * 2,
        swayAmp: swayAmp,
        swaySp: swaySp,
        drift: (Math.random() - 0.5) * 6,    // انحراف بسيط مع الريح
        layer: layer,
        sp: sprite(r)
      };
    }

    function count() {
      if (w < 560) return 50;               // موبايل: ٤٠–٦٠
      if (w < 900) return 110;
      return 165;                           // ديسكتوب: ١٢٠–١٨٠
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
        // توزيع الطبقات: ٤٥٪ ورا، ٣٥٪ وسط، ٢٠٪ قدام
        var layer = i % 100 < 45 ? 0 : (i % 100 < 80 ? 1 : 2);
        flakes.push(make(true, layer));
      }
    }

    var raf = 0, last = 0;
    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (!last) { last = t; return; }
      var dt = Math.min(0.05, (t - last) / 1000); // ثواني، بحد أقصى ٥٠ مللي
      last = t;
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.sway += f.swaySp * dt;
        f.y += f.vy * dt;
        f.x += (Math.sin(f.sway) * f.swayAmp + f.drift) * dt;
        if (f.y - f.sp.s > h + 10 || f.x < -60 || f.x > w + 60) {
          flakes[i] = make(false, f.layer);
          continue;
        }
        ctx.globalAlpha = f.alpha;
        ctx.drawImage(f.sp.cv, f.x - f.sp.s / 2, f.y - f.sp.s / 2, f.sp.s, f.sp.s);
      }
      ctx.globalAlpha = 1;
    }
    function run() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
    function pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    size();
    run();
    window.addEventListener('resize', size);
    // لو المستخدم غيّر الثيم، نعيد رسم الندف بحواف أوضح على الأبيض
    try {
      new MutationObserver(function () {
        sprites = {};
        for (var j = 0; j < flakes.length; j++) flakes[j].sp = sprite(flakes[j].r);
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
