'use strict';
// اختبارات إصلاح الكود: هل يوفيا بتعرف إن الطلب إصلاح كود؟ وهل السيرفر بيمسك
// الملف المقطوع أو الغلط قبل ما يوصل للمستخدم؟ ولو الرد مفيهوش ملف كامل؟
const assert = require('assert');
const T = require('../api/agent').__test;
const { codeWantsFix, codeExtract, codeCheck, codeAssess, codeTruncated, codeShrunk, codeInputStats, codeCleanProse, codeDefaultName } = T;
let n = 0;

// ---------- ١) كشف نية إصلاح الكود ----------
const yes = [
  ['CSS مقفول ناقص', 'الكود ده مش شغال، فيه قوس ناقص؟\n```css\n.card{color:red;\n```', false],
  ['إيرور جافاسكريبت', 'بقالي ساعة بدور على المشكلة\n```js\nconst x = {a: 1;\nconsole.log(x)\n```\nبيطلعلي Unexpected token', false],
  ['صورة إيرور + كلام عن الملف', 'ده الإيرور اللي بيطلعلي في index.html ومش عارف أحله', true],
  ['وصف حاجة بايظة في ملفه', 'ملف style.css عندي مش شغال ومش بيظهر أي لون في الصفحة', false],
  ['إنجليزي', 'my page is broken, this error keeps showing\n```html\n<div><p>hi</div>\n```', false],
  ['صلح الكود', 'صلّح الكود ده: <div><span>test</div>', false]
];
yes.forEach(([name, text, img]) => {
  assert.strictEqual(codeWantsFix(text, img), true, 'لازم يتعرف: ' + name);
  n++;
});

const no = [
  ['بناء موقع جديد', 'اعمل لي موقع لشركة أثاث'],
  ['شكوى من التطبيق نفسه من غير كود', 'الشات مش شغال عندي ومش بيفتح'],
  ['سؤال عام', 'ايه هو الـ CSS؟'],
  ['تحية', 'ازيك'],
  ['طلب كود من الأول', 'اكتبلي دالة تتحقق من الإيميل'],
  ['طلب ملف', 'اعمللي ملف PDF عن خطة تسويق']
];
no.forEach(([name, text]) => {
  assert.strictEqual(codeWantsFix(text, false), false, 'مينفعش يتعرف كإصلاح كود: ' + name);
  n++;
});

// ---------- ٢) استخراج الملفات من الرد ----------
const r1 = codeExtract('السبب: قوس { ناقص في .card\n\n```css:style.css\n.card{color:red}\n```\n');
assert.strictEqual(r1.files.length, 1);
assert.strictEqual(r1.files[0].name, 'style.css');
assert.strictEqual(r1.files[0].lang, 'css');
assert.strictEqual(r1.files[0].closed, true);
assert.ok(/قوس/.test(r1.prose), 'السبب لازم يفضل في النص');
n++;

const r2 = codeExtract('```html:index.html\n<!DOCTYPE html><html><body><div>x</div></body></html>\n```\nلازم تحط بنفسك: مفتاح API');
assert.strictEqual(r2.files[0].name, 'index.html');
assert.ok(/لازم تحط بنفسك/.test(r2.prose), 'سطر الإدخال اليدوي لازم يظهر');
n++;

const r3 = codeExtract('**script.js**\n```js\nlet a = 1;\n```');
assert.strictEqual(r3.files[0].name, 'script.js', 'اسم الملف اللي قبل الكود');
n++;

const r4 = codeExtract('```js\nconst a = 1;\n```\n```css\nbody{margin:0}\n```');
assert.strictEqual(r4.files.length, 2, 'أكتر من ملف');
assert.strictEqual(r4.files[0].name, 'script.js');
assert.strictEqual(r4.files[1].name, 'style.css');
n++;

const r5 = codeExtract('السبب: حاجة\n```html:index.html\n<div><p>x</p></div>');
assert.strictEqual(r5.files.length, 1);
assert.strictEqual(r5.files[0].closed, false, 'الفينس المقطوع لازم يتعرف');
n++;

const r6 = codeExtract('```\n<!DOCTYPE html>\n<html><body>x</body></html>\n```');
assert.strictEqual(r6.files[0].lang, 'html', 'لغة مستنتجة من الكود');
assert.strictEqual(r6.files[0].name, 'index.html');
n++;

// ---------- ٣) الفحص: الملف الغلط أو المقطوع ----------
const cssBroken = codeCheck('css', '.card{color:red;background:#fff');
assert.strictEqual(cssBroken.ok, false, 'قوس { مفتوح لازم يبان');
assert.ok(/قوس/.test(cssBroken.problem));
n++;

const cssOk = codeCheck('css', '.card{color:red}\n@media(max-width:600px){.card{color:blue}}');
assert.strictEqual(cssOk.ok, true, 'CSS سليم');
n++;

const cssExtra = codeCheck('css', '.card{color:red}}');
assert.strictEqual(cssExtra.ok, false, 'قوس } زيادة');
n++;

const jsBroken = codeCheck('js', 'const x = {a: 1;');
assert.strictEqual(jsBroken.ok, false, 'غلطة جافاسكريبت لازم تبان');
assert.ok(/JavaScript/.test(jsBroken.problem));
n++;

const jsOk = codeCheck('js', 'function f(a){return a*2}\nconsole.log(f(3));');
assert.strictEqual(jsOk.ok, true, 'جافاسكريبت سليم');
n++;

const jsModule = codeCheck('js', "import x from 'y';\nexport default x;");
assert.strictEqual(jsModule.ok, true, 'الموديولات مسموحة');
n++;

const htmlBroken = codeCheck('html', '<!DOCTYPE html><html><body><div><p>hi</p></body></html>');
assert.strictEqual(htmlBroken.ok, false, 'وسم <div> مفتوح ومتقفلش لازم يبان');
assert.ok(/div/.test(htmlBroken.problem));
n++;

const htmlOk = codeCheck('html', '<!DOCTYPE html><html><head><meta charset="utf-8"><link rel="stylesheet" href="a.css"></head><body><div><p>hi</p><img src="a.png"></div><script>if(1<2){console.log("x")}</script></body></html>');
assert.strictEqual(htmlOk.ok, true, 'HTML سليم (void + script)');
n++;

const htmlClosedExtra = codeCheck('html', '<div>x</span></div>');
assert.strictEqual(htmlClosedExtra.ok, false, 'وسم مقفول غلط');
n++;

const jsonBad = codeCheck('json', '{"a":1,}');
assert.strictEqual(jsonBad.ok, false, 'JSON غلط');
n++;

// ---------- ٤) تقييم الرد كله ----------
assert.strictEqual(codeAssess([]).kind, 'missing');
assert.strictEqual(codeAssess([{ lang: 'css', name: 'a.css', code: '.a{color:red}', closed: false }]).kind, 'continue');
assert.strictEqual(codeAssess([{ lang: 'css', name: 'a.css', code: '.a{color:red', closed: true }]).kind, 'repair');
assert.strictEqual(codeAssess([{ lang: 'css', name: 'a.css', code: '.a{color:red}', closed: true }]).done, true);
n += 4;

// ---------- ٤ب) القطع بيتكمّل، والغلط جوه الملف بيترجع للموديل ----------
// الملف اللي اتقطع لازم يتكمّل مش يتولّد من الأول
assert.strictEqual(codeTruncated({ lang: 'html', code: '<!DOCTYPE html><html><body><div><p>x</p>' }, 'وسم <div> مفتوح ومتقفلش'), true, 'HTML من غير </html> = اتقطع');
assert.strictEqual(codeTruncated({ lang: 'html', code: '<!DOCTYPE html><html><body><div>x</div></body></html>' }, ''), false, 'HTML كامل');
// قوس ناقص جوه ملف باقي الملف موجود: ده غلط بيتصلّح، مش قطع
assert.strictEqual(codeTruncated({ lang: 'css', code: '.a{color:red;\n}\n.b{color:blue}' }, 'قوس { مفتوح'), false, 'CSS فيه غلط جوه');
assert.strictEqual(codeTruncated({ lang: 'css', code: '.a{color:red;\n.b{color:blue' }, 'قوس { مفتوح'), true, 'CSS اتقطع في الآخر');
assert.strictEqual(codeTruncated({ lang: 'js', code: 'function f(){\n  return 1' }, 'خطأ في JavaScript'), true, 'JS اتقطع');
assert.strictEqual(codeTruncated({ lang: 'js', code: 'function f(){\n  return 1;\n}' }, 'خطأ في JavaScript'), false, 'JS كامل');
assert.strictEqual(codeTruncated({ lang: 'js', code: 'const a = 1;' }, "Unexpected end of input"), true, 'رسالة القطع من الموديل');
n += 7;

// ---------- ٤ج) ملف رجع أقصر من الأصلي = الموديل اختصر ----------
const bigSrc = '```html\n' + Array.from({ length: 80 }, (_, i) => '<section class="s' + i + '"><p>x</p></section>').join('\n') + '\n```';
const bigStats = codeInputStats('صلّح الملف ده\n' + bigSrc);
assert.ok(bigStats.lines >= 80, 'إحصائيات الإدخال بتتحسب');
assert.strictEqual(codeShrunk(bigStats, { code: Array.from({ length: 78 }, (_, i) => '<section class="s' + i + '"><p>x</p></section>').join('\n') }), false, 'ملف كامل مش متقصّر');
assert.strictEqual(codeShrunk(bigStats, { code: '<section><p>x</p></section>' }), true, 'ملف اختصر أقسامه لازم يبان');
const smallStats = codeInputStats('```css\n.a{color:red}\n.b{color:blue}\n```');
assert.strictEqual(codeShrunk(smallStats, { code: '.a{color:red}' }), false, 'الملفات الصغيرة مش بتتحسب اختصار');
n += 4;

// ---------- ٥) تنظيف النص: ممنوع تعليمات "غيّر السطر" ----------
const dirty = 'السبب: قوس ناقص\nغيّر السطر 12 إلى color:red;\n@@ -1,3 +1,3 @@\n--- a/style.css\nده الملف كامل تحت';
const clean = codeCleanProse(dirty);
assert.ok(clean.indexOf('غيّر السطر') === -1, 'تعليمات تغيير السطر لازم تتشال');
assert.ok(clean.indexOf('@@') === -1, 'أثر الـ diff لازم يتشال');
assert.ok(/قوس ناقص/.test(clean), 'السبب يفضل');
n++;

// ---------- ٦) أسماء الملفات الافتراضية ----------
assert.strictEqual(codeDefaultName('html', 0), 'index.html');
assert.strictEqual(codeDefaultName('css', 0), 'style.css');
assert.strictEqual(codeDefaultName('js', 0), 'script.js');
assert.strictEqual(codeDefaultName('py', 0), 'app.py');
assert.strictEqual(codeDefaultName('', 2), 'file-3.txt');
n += 5;

console.log('codefix: ' + n + ' cases passed');
