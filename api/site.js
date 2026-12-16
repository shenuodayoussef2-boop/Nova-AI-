'use strict';
// الصفحة العامة للمواقع المولّدة: /s/<slug> — بتفتح من غير تسجيل دخول.
// بترجع HTML الصفحة بس. مفيش أي بيانات عن صاحب الموقع، ولا أي حاجة من حسابه.
// الحماية: الصفحة بتتقدم بـ CSP sandbox من غير allow-same-origin، يعني المتصفح
// بيعزلها في أصل (origin) منفصل: كود الصفحة مش قادر يقرا كوكيز التطبيق ولا
// localStorage بتاعته ولا توكن الجلسة، فموقع مستخدم ميقدرش يلمس حساب زائر داخل التطبيق.

const { getSite } = require('./_sites');

const STORAGE_SHIM =
  '<script>(function(){try{var m={};var s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},' +
  'setItem:function(k,v){m[String(k)]=String(v)},removeItem:function(k){delete m[String(k)]},clear:function(){m={}},' +
  'key:function(i){var ks=Object.keys(m);return i<ks.length?ks[i]:null}};' +
  'try{Object.defineProperty(s,"length",{get:function(){return Object.keys(m).length}})}catch(e){}' +
  'try{Object.defineProperty(window,"localStorage",{configurable:true,get:function(){return s}})}catch(e){}' +
  'try{Object.defineProperty(window,"sessionStorage",{configurable:true,get:function(){return s}})}catch(e){}}catch(e){}})();</script>';

function notFoundHtml() {
  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>الصفحة مش موجودة — Yovia</title><style>' +
    'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1116;color:#e8eaf0;' +
    'font-family:Cairo,system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;text-align:center;padding:24px}' +
    'h1{font-size:22px;margin:0 0 10px}p{opacity:.7;margin:0 0 18px;font-size:15px}' +
    'a{color:#7aa2ff;text-decoration:none;font-weight:600}</style></head><body><div>' +
    '<h1>الصفحة مش موجودة</h1><p>اللينك ده مش شغال، أو صاحبه مسح الموقع.</p>' +
    '<a href="/">افتح Yovia</a></div></body></html>';
}

// ضمان إن الصفحة ليها charset و viewport، وإدخال بديل التخزين قبل أي سكربت في الصفحة
function prepare(html) {
  let out = String(html || '');
  if (!/<meta[^>]+charset/i.test(out.slice(0, 3000))) {
    if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, m => m + '<meta charset="utf-8">');
    else out = '<meta charset="utf-8">' + out;
  }
  if (!/<meta[^>]+name=["']?viewport/i.test(out.slice(0, 3000))) {
    if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, m => m + '<meta name="viewport" content="width=device-width,initial-scale=1">');
  }
  if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, m => m + STORAGE_SHIM);
  else if (/<html[^>]*>/i.test(out)) out = out.replace(/<html[^>]*>/i, m => m + '<head>' + STORAGE_SHIM + '</head>');
  else out = STORAGE_SHIM + out;
  return out;
}

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || '').toLowerCase();

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads allow-popups-to-escape-sandbox');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');

  let site = null;
  try {
    site = await getSite(slug);
  } catch (e) {
    site = null;
  }

  if (!site) {
    res.statusCode = 404;
    return res.end(notFoundHtml());
  }

  res.statusCode = 200;
  return res.end(prepare(site.html));
};
