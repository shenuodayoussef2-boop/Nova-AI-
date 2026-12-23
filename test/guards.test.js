'use strict';
// اختبارات الحماية: أي رسالة بتتكلم عن عميل أو ملف أو تقرير من غير ما تطلب ملف
// مينفعش تترد عليها بجملة "مقدرتش أطلع الملف".
const assert = require('assert');
const { guardNoFileReply, NO_FILE_LINE } = require('../api/agent').__test;

const FILE = [{ type: 'file', kind: 'xlsx', title: 'x' }];
let n = 0;
function t(name, reply, lq, artifacts, expect) {
  const out = guardNoFileReply(reply, lq, artifacts || []);
  if (expect === 'same') assert.strictEqual(out, reply, name);
  else assert.strictEqual(out, NO_FILE_LINE, name);
  n++;
}

// 1) رسايل عادية فيها كلمة عميل/ملف/تقرير من غير طلب ملف: الرد يفضل زي ما هو
t('رسالة اعتذار لعميل', 'عزيزي [اسم العميل]، بعتذر على التأخير. مع خالص التحية، [اسمك]', 'اكتبلي رسالة اعتذار لعميل عن تأخير الطلب', [], 'same');
t('سؤال عن أكبر عميل', 'شركة الأمل للأثاث يا فندم، ودي أكبر عميل عندك.', 'مين أكبر عميل عندي؟', [], 'same');
t('كلام عن ملف العميل', 'لو عندك ملف فيه بيانات العملاء ابعتهولي وأنا أرتّبه.', 'عندي شغل كتير', [], 'same');
t('سؤال عن التقرير', 'التقرير الأسبوعي بيتبني من مهامك جوه التطبيق.', 'إيه هو التقرير الأسبوعي؟', [], 'same');
t('طلب جدول من غير أداة', 'الجدول ده: | شهر | مبيعات |', 'اعمللي جدول مبيعات الشهر', [], 'same');

// 2) رد بيدّعي ملف مش موجود: يتبدل بالجملة الصادقة
t('ادعاء ملف جاهز (عربي)', 'الملف جاهز، اضغط زرار التنزيل.', 'هاتلي ملف عملاء محتملين في القاهرة', [], 'noFile');
t('ادعاء "الملف تحت"', 'تمام، الملف تحت فيه كل التفاصيل.', 'اعمللي ملف عملاء محتملين', [], 'noFile');
t('ادعاء بالإنجليزي', 'Done. The file is ready, click download.', 'make me a leads file', [], 'noFile');
t('ادعاء بعد فشل التقرير', 'تم إنشاء الملف وبينزل من تحت.', 'اعمللي تقرير الأسبوع', [], 'noFile');
t('رد فاضي على طلب ملف', '', 'هاتلي ملف عملاء محتملين', [], 'noFile');
t('رد فاضي على طلب اكسل', '   ', 'عايز اكسل بالعملاء', [], 'noFile');

// 3) لو الملف اتعمل فعلاً: الرد يفضل زي ما هو حتى لو فيه ادعاء
t('ملف موجود فعلاً', 'الملف جاهز، اضغط زرار التنزيل.', 'هاتلي ملف عملاء محتملين', FILE, 'same');
t('ملف موجود + رد فاضي', '', 'اعمللي تقرير الأسبوع', FILE, 'same');

// 4) الرد الفاضي من غير طلب ملف: يتساب (مش شغلنا هنا)
t('رد فاضي بدون طلب ملف', '', 'ازيك', [], 'same');

console.log('guards: ' + n + ' cases passed');

// ===== نطاق ملف الشغل: مش بنحقن كل الحقول في كل رد =====
const { workScope, cameFromUser, userTokens } = require('../api/agent').__test;
function scope(name, q, expect) {
  const got = workScope(q).join(',');
  assert.strictEqual(got, expect, name + ' -> ' + got);
  n++;
}
scope('رسالة عادية', 'ازيك عامل ايه', 'work_company,work_offer');
scope('كتابة رسالة', 'اكتبلي رسالة اعتذار لعميل عن تأخير الطلب', 'work_style,work_offer,work_company,work_contact');
scope('عملاء محتملين', 'هاتلي ملف عملاء محتملين في القاهرة', 'work_offer,work_clients,work_company');
scope('سؤال عن شغله', 'إيه اسم شركتي؟', 'work_company,work_clients,work_style,work_offer,work_contact');
scope('تقرير أسبوعي', 'اعمللي تقرير الأسبوع', 'work_company,work_clients,work_style,work_offer,work_contact');
assert.ok(workScope('ازيك').length < workScope('اعمللي تقرير الأسبوع').length, 'الطلب العادي بياخد حقول أقل');

// ===== قيد المصدر: الذاكرة بتتكتب بس من كلام المستخدم =====
function src(name, value, text, expect) {
  const got = cameFromUser(value, userTokens(text));
  assert.strictEqual(got, expect, name + ' -> ' + got);
  n++;
}
src('قيمة من كلامه', 'شركة الأمل للأثاث', 'شركتي اسمها شركة الأمل للأثاث', true);
src('قيمة مخترعة', 'شركة النور للتصدير', 'شركتي بتشتغل في الأثاث', false);
src('نص مقتبس من عميل', 'عميل اسمه محمد كامل', 'حوّلي رسالة العميل دي: عميل اسمه محمد كامل عايز عرض سعر', true);
src('قيمة إنجليزية مخترعة', 'Nile Stars Export', 'شركتي في الأثاث', false);
src('رسالة فاضية', 'شركة الأمل', '', false);
console.log('guards+memory: ' + n + ' cases passed');

// ===== النص المنقول ميتعلمش منه حاجة عن المستخدم =====
const quotedRe = /(قال لي|قالت لي|بعتلي|بعتلنا|رسالة من|جالي من|جالى من|كلام العميل|العميل كتب|كتب لي|فوروارد|forwarded|«|»|\bمنقول\b)/i;
function quoted(name, text, expect) {
  const got = quotedRe.test(text) || /(^|\n)\s*>/.test(text);
  assert.strictEqual(got, expect, name);
  n++;
}
quoted('كلام المستخدم عن نفسه', 'شركتي اسمها نور ستوديو وبنعمل هويات بصرية', false);
quoted('رسالة عميل مقتبسة بعلامات تنصيص', 'العميل كتب: «شركتي اسمها النور للتصدير»', true);
quoted('اقتباس بعلامة >', '> شركتنا في التصدير\nعايز أرد عليه', true);
quoted('قول منسوب', 'قال لي عميل إنه محتاج عرض سعر', true);
quoted('رسالة منقولة', 'رسالة من شركة الأمل: محتاجين عرض سعر', true);
console.log('all: ' + n + ' cases passed');

// ===== المسودة: مفيش إرسال، ومفيش رقم أو توقيع مخترع =====
const { draftProblems, guardSendClaim } = require('../api/agent').__test;
const allowed = 'شركتي ورشتنا للأثاث، رقمي 01000000000، سعر المتر 1200 جنيه';
function draft(name, text, expectClean) {
  const probs = draftProblems(text, allowed);
  assert.strictEqual(probs.length === 0, expectClean, name + ' -> ' + JSON.stringify(probs));
  n++;
}
draft('مسودة نضيفة بأرقام من كلامه', 'عزيزي العميل، سعر المتر 1200 جنيه، وتقدر تكلمني على 01000000000.', true);
draft('مسودة بمكان ناقص', 'عزيزي [اسم العميل]، هبعتلك السعر [السعر] خلال [المدة].', true);
draft('توقيع فريق يوفيا', 'مع خالص التحية، فريق يوفيا', false);
draft('توقيع فريق الدعم', 'مع خالص التحية، فريق الدعم', false);
draft('خصم مخترع', 'خصم 15% لو دفعت النهاردة', false);
draft('سعر مخترع', 'السعر 950 جنيه', false);
draft('مسودة فاضية', '   ', false);

function claim(name, reply, expectChanged) {
  const got = guardSendClaim(reply);
  assert.strictEqual(got !== reply, expectChanged, name + ' -> ' + got.slice(0, 60));
  n++;
}
claim('رد بيدعي إرسال', 'أرسلت الرسالة للعميل.', true);
claim('رد بيدعي إرسال بالإنجليزي', 'Message sent to the client.', true);
claim('مسودة عادية', 'دي مسودة للمراجعة، قولي لو تحب أعدّل أي حاجة.', false);
console.log('all: ' + n + ' cases passed');

// ===== الأسلوب: المسودة لازم تكون بصوته =====
const { styleProfile, draftStyleProblems } = require('../api/agent').__test;
const HIS_STYLE = 'ردود قصيرة بالمصري، يستخدم "يا فندم"';
const formalLong = 'عميلنا العزيز، نعتذر لك بشدة عن التأخير الذي حدث في تنفيذ طلبكم الكريم، ونؤكد لك أننا نعمل على إتمامه في أقرب وقت ممكن، ونشكركم على تفهمكم وصبركم، ونحيطكم علماً بأننا سنواصل التواصل معكم. مع خالص الشكر والاحترام، فريق الشركة.';
const hisDraft = 'يا فندم، معلش على التأخير في طلبك — بنخلصه [المدة]. أي حاجة كلمني.';
function sty(name, text, expectClean) {
  const probs = draftStyleProblems(text, HIS_STYLE);
  assert.strictEqual(probs.length === 0, expectClean, name + ' -> ' + JSON.stringify(probs));
  n++;
}
sty('مسودة بأسلوبه', hisDraft, true);
sty('مسودة قصيرة بالمصري من غير جملته', 'مساء الخير، عايز أعرف ميعاد التوريد [التاريخ].', true);
sty('مسودة فصحى طويلة', formalLong, false);
assert.strictEqual(draftStyleProblems(formalLong, '').length, 0, 'مفيش أسلوب محفوظ: مفيش حكم'); n++;
assert.strictEqual(styleProfile(HIS_STYLE).egyptian, true);
assert.strictEqual(styleProfile(HIS_STYLE).short, true);
assert.ok(styleProfile(HIS_STYLE).phrases.includes('يا فندم'));
console.log('all: ' + n + ' cases passed');

// ===== مرفق مش مقروء: بيتعرف عليه ومبيتحولش لتحليل ولا ملف =====
const { unreadableAttachment } = require('../api/agent').__test;
assert.strictEqual(unreadableAttachment('[مش قادر أقرا PDF: تقرير.pdf. حوّله PDF لصورة أو ابعته نص/Excel.]'), true); n++;
assert.strictEqual(unreadableAttachment('حلّل الملف: [ملف مرفق: data.bin — 2 KB]'), true); n++;
assert.strictEqual(unreadableAttachment('--- محتوى sales.csv ---\nproduct,qty\nA,10\n--- نهاية الملف ---'), false); n++;
assert.strictEqual(unreadableAttachment('ازيك يا يوفيا'), false); n++;
console.log('all: ' + n + ' cases passed');

// ===== أرقام الملف: القاعدة بتظهر بس لما فيه بلوك محسوب =====
const { computedBlockRule } = require('../api/agent').__test;
assert.ok(computedBlockRule('--- حسابات محسوبة بالكود على الملف ---').includes('المصدر الوحيد')); n++;
assert.strictEqual(computedBlockRule('حلّل الملف ده'), ''); n++;
console.log('all: ' + n + ' cases passed');

// ===== نية الصورة: أي صياغة لازم تتعرض لها أداة الصور =====
// الأربع أخطاء بتاعة ٢٢ ديسمبر كانت طلبات صورة بالإنجليزي ما طابقتش الكلمات العربية،
// فأداة generate_image ما اتعرضتش للموديل، ناداها برضه، وGroq رفض الطلب كله (٥٠٠).
const { RE_IMAGE, ALL_TOOL_DEFS } = require('../api/agent').__test;
[
  'اعملي صورة قطة',
  'عايز صورة لوجو لشركة قهوة',
  'ارسملي بحر',
  'make me an image of a red car',
  'generate a picture of a dog',
  'draw a logo for my coffee shop',
  'can you make a photo of a sunset',
  'I need an illustration for my post'
].forEach(q => { assert.ok(RE_IMAGE.test(q), 'صورة لازم تتطابق: ' + q); n++; });
[
  'ازيك يا يوفيا',
  'مين أكبر عميل عندي؟',
  'احسب ٢ + ٢',
  'اعمل ملف PDF للسيرة الذاتية',
  'سعر الدولار النهاردة'
].forEach(q => { assert.strictEqual(RE_IMAGE.test(q), false, 'مش طلب صورة: ' + q); n++; });
assert.ok(ALL_TOOL_DEFS.generate_image && ALL_TOOL_DEFS.generate_image.function, 'كتالوج الأدوات فيه generate_image'); n++;
['web_search', 'create_file', 'build_website', 'weekly_report', 'find_leads'].forEach(nm => {
  assert.ok(ALL_TOOL_DEFS[nm], 'كتالوج الأدوات فيه ' + nm); n++;
});
console.log('image intent: ' + n + ' cases passed');
