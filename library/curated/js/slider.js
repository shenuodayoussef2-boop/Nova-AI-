/* سلايدر صور: أسهم + نقاط + سحب بالإصبع + تشغيل تلقائي. HTML: <div class="yv-slider"><div class="yv-track">…</div></div> */
(function () {
  document.querySelectorAll('.yv-slider').forEach(function (root) {
    const track = root.querySelector('.yv-track');
    if (!track) return;
    const slides = Array.from(track.children);
    let i = 0, timer = null;
    const dots = document.createElement('div');
    dots.className = 'yv-dots';
    slides.forEach(function (_, n) {
      const b = document.createElement('button');
      b.setAttribute('aria-label', 'شريحة ' + (n + 1));
      b.addEventListener('click', function () { go(n); });
      dots.appendChild(b);
    });
    root.appendChild(dots);
    const prev = document.createElement('button');
    const next = document.createElement('button');
    prev.className = 'yv-prev'; next.className = 'yv-next';
    prev.textContent = '‹'; next.textContent = '›';
    prev.setAttribute('aria-label', 'السابق'); next.setAttribute('aria-label', 'التالي');
    prev.addEventListener('click', function () { go(i - 1); });
    next.addEventListener('click', function () { go(i + 1); });
    root.append(prev, next);
    function go(n) {
      i = (n + slides.length) % slides.length;
      track.style.transform = 'translateX(' + (i * -100) + '%)';
      dots.querySelectorAll('button').forEach(function (d, k) { d.classList.toggle('on', k === i); });
      restart();
    }
    function restart() { clearInterval(timer); timer = setInterval(function () { go(i + 1); }, 5000); }
    // سحب بالإصبع
    let x0 = null;
    root.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
      x0 = null;
    });
    go(0);
  });
})();
