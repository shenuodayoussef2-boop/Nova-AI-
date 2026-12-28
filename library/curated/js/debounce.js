/* debounce و throttle: تقليل نداءات البحث/التمرير */
function yvDebounce(fn, wait) {
  let t;
  return function () {
    const args = arguments, ctx = this;
    clearTimeout(t);
    t = setTimeout(function () { fn.apply(ctx, args); }, wait || 300);
  };
}
function yvThrottle(fn, every) {
  let last = 0, timer = null;
  return function () {
    const args = arguments, ctx = this, now = Date.now();
    const left = every - (now - last);
    if (left <= 0) { last = now; fn.apply(ctx, args); }
    else if (!timer) {
      timer = setTimeout(function () { last = Date.now(); timer = null; fn.apply(ctx, args); }, left);
    }
  };
}
// مثال: بحث بعد ما المستخدم يبطّل كتابة نص ثانية
const searchInput = document.querySelector('#search');
if (searchInput) {
  searchInput.addEventListener('input', yvDebounce(function (e) {
    console.log('ابحث عن:', e.target.value);
  }, 400));
}
