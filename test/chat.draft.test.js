'use strict';
// اختبار تكامل لمسار الشات بنداءات موديل وهمية: بيشوف إن المسودة بتتعرض
// للمراجعة، وإن المسودة اللي فيها رقم أو توقيع مخترع بترجع للموديل يتصلح،
// وإن رد بيدّعي إرسال بيتصحح. مفيش أي شبكة ولا رسالة حقيقية.
const assert = require('assert');

process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_PUBLISHABLE_KEY = 'pub';
process.env.SUPABASE_SERVICE_KEY = 'svc';
process.env.GROQ_API_KEY = 'groq';
delete process.env.YOVIA_MODEL_URL;

const handler = require('../api/agent');

let queue = [];
const savedWork = [];
function groqReply(message) { queue.push(message); }

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const ok = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
  if (u.includes('/auth/v1/user')) return ok({ id: '11111111-2222-3333-4444-555555555555' });
  if (u.includes('/rest/v1/user_memory') && u.includes('on_conflict')) {
    try { JSON.parse(opts.body).forEach(r => { if (String(r.key || '').indexOf('work_') === 0) savedWork.push(r.key + '=' + r.value); }); } catch (e) {}
    return ok({});
  }
  if (u.includes('/rest/v1/user_memory')) return ok([{ key: 'work_style', value: 'ردود قصيرة بالمصري، يستخدم "يا فندم"' }, { key: 'work_company', value: 'نور ستوديو' }]);
  if (u.includes('check_message_limit')) return ok({ ok: true, plan: 'FREE', lim: 20, remaining: 5 });
  if (u.includes('yovia_server_logs')) return ok({});
  if (u.includes('api.groq.com')) {
    const m = queue.shift();
    if (!m) return ok({ choices: [{ message: { content: 'رد احتياطي' } }] });
    return ok({ choices: [{ message: m }] });
  }
  return ok({});
};

function callAgent(text) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      body: null,
      status(c) { this.statusCode = c; return this; },
      json(o) { this.body = o; resolve({ code: this.statusCode, body: o }); return this; },
      setHeader() {}, end() {}
    };
    handler({ method: 'POST', headers: { authorization: 'Bearer tok', host: 'yovia.test' }, body: { messages: [{ role: 'user', content: text }] } }, res);
  });
}

(async () => {
  // 1) مسودة فيها رقم مخترع وتوقيع فريق يوفيا: لازم ترجع للموديل تتصحح، وبعدها تتعرض نضيفة
  queue = [];
  groqReply({ tool_calls: [{ id: 'c1', type: 'function', function: { name: 'draft_message', arguments: JSON.stringify({ to: 'شركة الأمل', text: 'عزيزي العميل، خصم 15% والسعر 950 جنيه. مع خالص التحية، فريق يوفيا' }) } }] });
  groqReply({ tool_calls: [{ id: 'c2', type: 'function', function: { name: 'draft_message', arguments: JSON.stringify({ to: 'شركة الأمل', text: 'يا فندم، معلش على تأخير طلبك — السبب [السبب] وهيوصلك خلال [المدة المتوقعة]. أي حاجة كلمني.' }) } }] });
  groqReply({ content: 'دي مسودة للمراجعة. محتاج أعرف سبب التأخير الحقيقي قبل أي إرسال.' });

  const r1 = await callAgent('اكتبلي رسالة اعتذار لعميل عن تأخير الطلب.');
  const arts = (r1.body && r1.body.artifacts) || [];
  const drafts = arts.filter(a => a.type === 'draft');
  assert.strictEqual(drafts.length, 1, 'لازم مسودة واحدة تتعرض، اللي فيها رقم مخترع تترفض');
  assert.ok(/\[السبب\]/.test(drafts[0].text), 'المسودة النضيفة فيها مكان ناقص ظاهر');
  assert.strictEqual(drafts[0].styleWarning, false, 'المسودة اللي بأسلوبه من غير تحذير');
  assert.ok(!/فريق يوفيا/.test(drafts[0].text), 'مفيش توقيع فريق يوفيا في اللي بيتعرض');
  assert.ok(!/950|15%/.test(drafts[0].text), 'مفيش رقم مخترع في اللي بيتعرض');
  assert.ok(!/أرسلت|اتبعتت/.test(r1.body.reply || ''), 'الرد مبيقولش إن حاجة اتبعتت');
  console.log('1) draft rejected then shown clean: ok');

  // 2) رد بيدّعي إرسال: لازم يتقدمه توضيح إن مفيش حاجة اتبعتت
  queue = [];
  groqReply({ content: 'أرسلت الرسالة للعميل بنجاح.' });
  const r2 = await callAgent('ابعت رسالة العميل دي.');
  assert.ok(/مفيش أي رسالة اتبعتت/.test(r2.body.reply || ''), 'لازم توضيح إن مفيش إرسال');
  assert.ok(/أرسلت الرسالة/.test(r2.body.reply || ''), 'نص الرد الأصلي ميتشالش');
  console.log('2) send-claim guard: ok');

  // 3) مسودة نضيفة من أول مرة: بتتعرض على طول من غير دورة تصحيح
  queue = [];
  groqReply({ tool_calls: [{ id: 'c3', type: 'function', function: { name: 'draft_message', arguments: JSON.stringify({ to: 'المورد', text: 'مساء الخير، عايز أعرف ميعاد التوريد [التاريخ].' }) } }] });
  groqReply({ content: 'دي مسودة قصيرة للمراجعة.' });
  const r3 = await callAgent('اكتبلي رسالة للمورد.');
  const d3 = ((r3.body.artifacts) || []).filter(a => a.type === 'draft');
  assert.strictEqual(d3.length, 1, 'مسودة واحدة');
  assert.ok(/\[التاريخ\]/.test(d3[0].text), 'المكان الناقص ظاهر');
  console.log('3) clean draft shown: ok');
  // 4) مسودة مش بأسلوبه: بتترجع تتصحح مرة، ولو فضلت برّه أسلوبه بتتعرض بتحذير صريح
  queue = [];
  const formal = 'عميلنا العزيز، نعتذر لك بشدة عن التأخير الذي حدث، ونؤكد لك أننا نعمل على إتمام الطلب في أقرب وقت، ونشكركم على تفهمكم، ونحيطكم علماً بأننا سنواصل التواصل معكم. مع خالص الشكر والاحترام، فريق نور ستوديو.';
  groqReply({ tool_calls: [{ id: 's1', type: 'function', function: { name: 'draft_message', arguments: JSON.stringify({ to: 'شركة الأمل', text: formal }) } }] });
  groqReply({ tool_calls: [{ id: 's2', type: 'function', function: { name: 'draft_message', arguments: JSON.stringify({ to: 'شركة الأمل', text: formal }) } }] });
  groqReply({ content: 'المسودة دي مش بأسلوبك تمامًا، راجعها أو قولي أعيدها بأسلوبك.' });
  const r4 = await callAgent('اكتبلي رسالة اعتذار لعميل عن تأخير الطلب.');
  const d4 = ((r4.body.artifacts) || []).filter(a => a.type === 'draft');
  assert.strictEqual(d4.length, 1, 'المسودة بتتعرض بعد محاولة تصحيح واحدة');
  assert.strictEqual(d4[0].styleWarning, true, 'المسودة اللي مش بأسلوبه بتتحط عليها علامة تحذير');
  assert.ok(/مش بأسلوبك/.test(r4.body.reply || ''), 'الرد بيقول له بصراحة إنها مش بأسلوبه');
  console.log('4) style mismatch flagged: ok');
  // 5) محتوى الملف المرفق ميدخلش ملف شغله
  queue = [];
  groqReply({ content: 'تمام، دي خلاصة العقد.' });
  const withFile = 'لخّص العقد: العميل، القيمة، المدة.\n--- محتوى c.docx ---\nشركتي اسمها النور للتصدير وبنعمل موبيليا\n--- نهاية الملف ---';
  savedWork.length = 0;
  await callAgent(withFile);
  assert.strictEqual(savedWork.length, 0, 'مفيش حفظ من محتوى ملف: ' + JSON.stringify(savedWork));
  console.log('5) file content never enters the profile: ok');
  console.log('draft pipeline: 5 scenarios passed');
})().catch(e => { console.error('FAIL', e && e.message); process.exit(1); });
