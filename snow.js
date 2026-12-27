/* تلج يوفيا — ندف بيضاء خفيفة بتقع على كل صفحات التطبيق.
   - بيقف لوحده بعد رأس السنة ٢٠٢٧ (تاريخ في الكود، من غير كرون).
   - خفيف: كانفس واحد، عدد ندف معقول، بيتوقف لما التاب يبقى مش ظاهر.
   - مابيمنعش أي كليك (pointer-events: none) ومابيلمعش. */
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
    var w = 0, h = 0, flakes = [];

    function size() {
      w = window.innerWidth; h = window.innerHeight;
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = w < 520 ? 38 : (w < 900 ? 60 : 85);
      if (flakes.length > n) flakes.length = n;
      while (flakes.length < n) flakes.push(make(true));
    }
    function make(anywhere) {
      var r = Math.random();
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -8 - Math.random() * 40,
        r: 1 + r * 2.4,                       // نصف القطر
        vy: 0.28 + Math.random() * 0.5,       // سرعة النزول: هادية
        drift: (Math.random() - 0.5) * 0.28,  // ميل بسيط
        sway: Math.random() * Math.PI * 2,    // تمايل
        swaySp: 0.006 + Math.random() * 0.012,
        alpha: 0.35 + Math.random() * 0.45
      };
    }

    var raf = 0, last = 0;
    function frame(t) {
      raf = requestAnimationFrame(frame);
      if (!last) last = t;
      var dt = Math.min(48, t - last); last = t;
      var k = dt / 16.7;                      // تعديل حسب سرعة الجهاز
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.sway += f.swaySp * k;
        f.y += f.vy * k;
        f.x += (f.drift + Math.sin(f.sway) * 0.35) * k;
        if (f.y - f.r > h + 6 || f.x < -30 || f.x > w + 30) {
          flakes[i] = make(false);
          continue;
        }
        ctx.beginPath();
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = '#ffffff';
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        // حد باهت خفيف عشان الن دف تبان على الخلفية الفاتحة كمان (أبيض على أبيض مش بيبان)
        ctx.globalAlpha = f.alpha * 0.55;
        ctx.strokeStyle = '#b9cbe6';
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function run() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
    function pause() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }

    size();
    run();
    window.addEventListener('resize', size);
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
