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
  // 4) مسودة مش بأسلوبه: بتترجع تتصحح مرة، ولو فضلت برّه أسلوبه بتتعرض بتحذير صريح
  queue = [];
  const formal = 'عميلنا العزيز، نعتذر لك بشدة عن التأخير الذي حدث، ونؤكد لك أننا نعمل على إتمام الطلب في أقرب وقت، ونشكركم على تفهمكم، ونحيطكم علماً بأننا سنواصل التواصل معكم. مع خالص الشكر والاحترام، فريق نور ستوديو.';
  groqReply({ tool_calls: [{ id: 's1', type: 'function', function: { name: 'draft_message', arguments: JSON.stringify({ to: 'شركة الأمل', text: formal }) } }] });
  groqReply({ tool_calls: [{ id: 's2', type: 'function', function: { name: 'draft_message', arguments: JSON.stringify({ to: 'شركة الأمل', text: formal }) } }] });
  groqReply({ content: 'المسودة دي مش بأسلوبك تمامًا، راجعها أو قولي أعيدها بأسلوبك.' });
  const r4 = await callAgent('اكتبلي رسالة اعتذار لعميل عن تأخير الطلب.');
  const d4 = ((r4.body.artifacts) || []).filter(a => a.type === 'draft'); console.log('DRAFTS', JSON.stringify(d4,null,1)); console.log('REPLY', r4.body.reply);
  assert.strictEqual(d4.length, 1, 'المسودة بتتعرض بعد محاولة تصحيح واحدة');
  assert.strictEqual(d4[0].styleWarning, true, 'المسودة اللي مش بأسلوبه بتتحط عليها علامة تحذير');
  assert.ok(/مش بأسلوبك/.test(r4.body.reply || ''), 'الرد بيقول له بصراحة إنها مش بأسلوبه');
  console.log('4) style mismatch flagged: ok');

  console.log('done');
})().catch(e => { console.error('FAIL', e && e.message); process.exit(1); });
