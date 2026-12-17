'use strict';
// خصوصية: ممنوع أي محتوى مستخدم (صورة أو نص مستخرج من ملف) يروح للطبقة المجانية من Gemini.
// الفحص ده بيقفل الباب من ناحيتين: الكود نفسه (مفيش أي نداء لجوجل)،
// والمزوّدين وقت التشغيل (مفيش gemini في سلسلة الاحتياط).
const assert = require('assert');
const fs = require('fs');
const path = require('path');

process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_PUBLISHABLE_KEY = 'pub';
process.env.SUPABASE_SERVICE_KEY = 'svc';
process.env.GROQ_API_KEY = 'groq';
process.env.GEMINI_API_KEY = 'free-gemini-key'; // حتى لو موجود، ممنوع يتستخدم

const root = path.join(__dirname, '..');
function source(f) { return fs.readFileSync(path.join(root, f), 'utf8'); }

let n = 0;

// 1) مفيش أي نداء فعلي لجوجل في المسارات اللي فيها محتوى مستخدم
['api/chat.js', 'api/agent.js', 'api/generate-image.js'].forEach(function (f) {
  const src = source(f);
  // الكومنتات بتشرح السبب وممكن تذكر الاسم، فبنشيل سطور الكومنت الأول
  const code = src.split('\n').filter(function (l) {
    const t = l.trim();
    return !(t.indexOf('//') === 0 || t.indexOf('*') === 0 || t.indexOf('/*') === 0);
  }).join('\n');
  assert.strictEqual(code.indexOf('generativelanguage.googleapis.com'), -1, f + ' لسه بيبعت لجوجل');
  n++;
});

// 1b) مسار الإيصالات: نداء جوجل مسموح بس لو الطبقة المدفوعة مفعّلة صريح
{
  const rc = source('api/_receipt.js');
  assert.ok(/RECEIPT_VISION/.test(rc) && /GEMINI_PAID_API_KEY/.test(rc), 'البوابة موجودة');
  assert.ok(/if \(!VISION_ON\)/.test(rc), 'النداء محكوم بتفعيل صريح');
  const R = require('../api/_receipt');
  assert.strictEqual(R.visionEnabled(), false, 'ومقفول بالمفتاح المجاني بس');
  n++;
}

// 2) سلسلة المزوّدين الاحتياطيين مفيهاش Gemini
const { altProviders } = require('../api/agent').__test;
const names = altProviders().map(function (p) { return p.name; });
assert.strictEqual(names.indexOf('gemini'), -1, 'gemini لسه في الاحتياط');
n++;

// 3) مفتاح جوجل المجاني موجود في البيئة ومع ذلك مفيش مزوّد جوجل
assert.strictEqual(process.env.GEMINI_API_KEY, 'free-gemini-key');
assert.ok(names.every(function (x) { return x !== 'gemini'; }), 'مفيش جوجل حتى مع وجود المفتاح');
n++;

// 4) مسار الصور في الشات: مفيش موديل رؤية لجوجل في الكود
const chatSrc = source('api/chat.js');
assert.strictEqual(/gemini:\s*process\.env\.GEMINI_VISION_MODEL/.test(chatSrc), false, 'موديل رؤية جوجل لسه موجود');
assert.ok(/hasVision/.test(chatSrc), 'مسار الصور لسه موجود ومحتاج رسالة واضحة');
assert.ok(/مش قادر أفتح الصورة/.test(chatSrc), 'فيه رسالة صريحة لما الصورة ماتقدرش تتقرا');
n++;

// 5) مسار توليد الصور القديم مقفول برسالة واضحة
const giSrc = source('api/generate-image.js');
assert.ok(/متوقف/.test(giSrc), 'المسار القديم بيرجع رسالة واضحة');
n++;

console.log('privacy: ' + n + ' checks passed');
