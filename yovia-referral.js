/* yovia-referral.js - نظام الدعوات. يتحط في جذر الريبو بإسم yovia-referral.js */
(function () {
  var API = '/api/plan';
  function token() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (/^sb-.*-auth-token$/.test(k)) {
          var v = JSON.parse(localStorage.getItem(k));
          if (v && v.access_token) return v.access_token;
          if (v && v.currentSession && v.currentSession.access_token) return v.currentSession.access_token;
        }
      }
    } catch (e) {}
    return null;
  }
  // 1) نلقط كود الدعوة من اللينك
  try {
    var p = new URLSearchParams(location.search).get('ref');
    if (p && /^[A-Za-z0-9]{4,12}$/.test(p)) localStorage.setItem('yovia_ref', p.toUpperCase());
  } catch (e) {}

  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;bottom:90px;left:50%;transform:translateX(-50%);background:#1f2937;color:#fff;padding:12px 18px;border-radius:12px;z-index:100000;font:14px sans-serif;direction:rtl;box-shadow:0 4px 20px rgba(0,0,0,.4)';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 5000);
  }

  // 2) أول ما المستخدم يسجل دخول نستلم الكود مرة واحدة
  var claiming = false;
  function tryClaim() {
    var code = localStorage.getItem('yovia_ref');
    var tk = token();
    if (!code || !tk || claiming) return;
    claiming = true;
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk }, body: JSON.stringify({ action: 'claim_ref', code: code }) })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok) { toast('🎁 مبروك! خدت ' + d.days + ' أيام رسائل زيادة هدية من صاحبك'); localStorage.removeItem('yovia_ref'); }
        else if (d && d.error && d.error !== undefined) { localStorage.removeItem('yovia_ref'); }
        claiming = false;
      })
      .catch(function () { claiming = false; });
  }
  setInterval(tryClaim, 3000);

  // 3) زرار الدعوة
  var box, btn;
  function build() {
    btn = document.createElement('button');
    btn.textContent = '🎁 ادعُ صاحبك';
    btn.style.cssText = 'position:fixed;bottom:20px;left:20px;z-index:99999;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#fff;border:0;border-radius:24px;padding:10px 16px;font:600 14px sans-serif;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.4)';
    btn.onclick = open;
    document.body.appendChild(btn);
  }
  function open() {
    var tk = token();
    if (!tk) { toast('سجّل دخولك الأول عشان تاخد كود الدعوة'); return; }
    fetch(API + '?action=ref_me', { headers: { Authorization: 'Bearer ' + tk } })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.code) { toast('حصل خطأ، جرب تاني'); return; }
        var link = location.origin + '/?ref=' + d.code;
        if (box) box.remove();
        box = document.createElement('div');
        box.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:100001;display:flex;align-items:center;justify-content:center;direction:rtl;font-family:sans-serif';
        box.innerHTML = '<div style="background:#111827;color:#fff;border-radius:18px;padding:22px;max-width:340px;width:90%;text-align:center">'
          + '<div style="font-size:20px;font-weight:700;margin-bottom:8px">🎁 ادعُ صاحبك</div>'
          + '<div style="font-size:14px;opacity:.85;margin-bottom:14px">أي حد يسجل من لينكك، انتم الاتنين تاخدوا 3 أيام رسائل زيادة</div>'
          + '<div style="background:#1f2937;border-radius:10px;padding:10px;font-size:13px;word-break:break-all;direction:ltr;margin-bottom:10px" id="yv-link"></div>'
          + '<div style="margin-bottom:12px;font-size:14px">كودك: <b id="yv-code"></b> • دخلوا: <b id="yv-n"></b></div>'
          + '<button id="yv-copy" style="background:#7c3aed;color:#fff;border:0;border-radius:10px;padding:10px 18px;font-weight:600;cursor:pointer;margin-left:8px">نسخ اللينك</button>'
          + '<button id="yv-close" style="background:#374151;color:#fff;border:0;border-radius:10px;padding:10px 18px;cursor:pointer">إغلاق</button></div>';
        document.body.appendChild(box);
        box.querySelector('#yv-link').textContent = link;
        box.querySelector('#yv-code').textContent = d.code;
        box.querySelector('#yv-n').textContent = d.joined;
        box.querySelector('#yv-close').onclick = function () { box.remove(); };
        box.querySelector('#yv-copy').onclick = function () {
          var msg = 'جرب يوفيا، مساعد ذكاء اصطناعي مصري: ' + link;
          if (navigator.share) { navigator.share({ text: msg }).catch(function () {}); }
          else if (navigator.clipboard) { navigator.clipboard.writeText(link).then(function () { toast('اتنسخ اللينك ✅'); }); }
        };
      })
      .catch(function () { toast('حصل خطأ، جرب تاني'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
