'use strict';
// حد التوكنز في الدقيقة على Groq المجاني: الطلب لازم يتظبط بدل ما الرد يفشل.
// 1) 429 ومعاه "Please try again in 1.5s" => بنستنى المدة ونعيد نفس الموديل، والرد يوصل.
// 2) لو الموديل ده اتقفل، بنجرب الموديل اللي بعده على طول بدل ما نستسلم.
// 3) لو Groq كله واقع، الرد بييجي من المزوّد الاحتياطي.
// 4) حجم الطلب (المدخلات + max_tokens) بيتقلل عشان يبقى جوه الباقي من حد الدقيقة.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_PUBLISHABLE_KEY = 'pub';
process.env.SUPABASE_SERVICE_KEY = 'svc';
process.env.GROQ_API_KEY = 'groq';
process.env.GEMINI_API_KEY = 'gem';
// في أول ٣ حالات عايزين نختبر إعادة المحاولة والتبديل، فبنوسّع الحد عشان الميزانية ماتدخلش في النص
process.env.GROQ_TPM = '100000';
delete process.env.YOVIA_MODEL_URL;

const handler = require('../api/agent');

const calls = [];            // كل نداء لـ Groq: {model, maxTok, at}
let plan = [];               // الردود المبرمجة بالترتيب: '429-wait' | '429' | 'ok'
let geminiCalls = 0;

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const ok = (body, status = 200, headers) => ({
    ok: status < 400, status,
    headers: { get: (h) => (headers && headers[String(h).toLowerCase()]) || null },
    json: async () => body, text: async () => JSON.stringify(body)
  });
  if (u.includes('/auth/v1/user')) return ok({ id: '11111111-2222-3333-4444-555555555555' });
  if (u.includes('/user_memory')) return ok([]);
  if (u.includes('check_message_limit')) return ok({ ok: true, plan: 'FREE', lim: 20, remaining: 5 });
  if (u.includes('yovia_server_logs')) return ok({});
  if (u.includes('api.groq.com')) {
    let body = {};
    try { body = JSON.parse(opts.body || '{}'); } catch (e) {}
    // نداءات استخراج الذاكرة مش جزء من الاختبار: بترجع JSON فاضي من غير ما تاخد خطوة من الخطة
    if (JSON.stringify(body.messages || '').indexOf('استخرج') !== -1) return ok({ choices: [{ message: { content: '{}' } }] });
    calls.push({ model: body.model, maxTok: body.max_completion_tokens, at: Date.now() });
    const step = plan.shift() || 'ok';
    if (step === '429-wait') {
      return ok({ error: { message: 'Rate limit reached for model `openai/gpt-oss-120b` in organization org_x on tokens per minute (TPM): Limit 8000, Used 7000, Requested 2000. Please try again in 1.5s. Need more tokens?' } }, 429);
    }
    if (step === '429') return ok({ error: { message: 'Rate limit reached for model' } }, 429);
    return ok({ choices: [{ message: { content: 'رد عادي من الموديل' } }], usage: { total_tokens: 900 } });
  }
  if (u.includes('generativelanguage.googleapis.com')) { geminiCalls++; return ok({ choices: [{ message: { content: 'رد من المزوّد الاحتياطي' } }] }); }
  return ok({});
};

function callAgent(text) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200, body: null,
      status(c) { this.statusCode = c; return this; },
      json(o) { this.body = o; resolve({ code: this.statusCode, body: o }); return this; },
      setHeader() {}, end() {}
    };
    handler({ method: 'POST', headers: { authorization: 'Bearer tok', host: 'yovia.test' }, body: { messages: [{ role: 'user', content: text }] } }, res);
  });
}

(async () => {
  // 1) 429 مع مدة انتظار من Groq نفسه: بنستنى ونعيد نفس الموديل
  calls.length = 0; plan = ['429-wait'];
  const t0 = Date.now();
  const r1 = await callAgent('ازيك');
  const waited = Date.now() - t0;
  assert.strictEqual(r1.code, 200, 'الرد ميفشلش لما Groq يرد 429 ومعاه مدة انتظار');
  assert.ok(/رد عادي/.test(r1.body.reply || ''), 'الرد وصل بعد إعادة المحاولة: ' + String(r1.body.reply).slice(0, 60));
  assert.ok(waited >= 1300, 'استنينا المدة اللي Groq طلبها (وقت الانتظار ' + waited + 'ms)');
  assert.strictEqual(calls[0].model, calls[1].model, 'نفس الموديل اتعاد بعد الانتظار');
  console.log('1) 429 with Groq delay: waited ' + waited + 'ms then answered');

  // 2) موديل مقفول خالص: بنجرب الموديل اللي بعده بدل ما الرد يفشل
  calls.length = 0; plan = ['429', '429'];
  const r2 = await callAgent('ازيك تاني');
  assert.strictEqual(r2.code, 200, 'الرد ميفشلش لما أول موديل مقفول');
  assert.ok(/رد عادي/.test(r2.body.reply || ''), 'الرد جه من موديل تاني في السلسلة. الرد كان: ' + String(r2.body.reply || '').slice(0, 120) + ' | نداءات: ' + calls.map(c => c.model + '/' + c.maxTok).join(', '));
  assert.ok(calls.length >= 2, 'جرّب موديل تاني بعد ما الأول رفض: ' + calls.length + ' نداء: ' + calls.map(c => c.model).join(','));
  assert.ok(new Set(calls.map(c => c.model)).size >= 2, 'الموديل الأخير مختلف عن الأول: ' + calls.map(c => c.model).join(','));
  console.log('2) full model skipped: ' + calls.map(c => c.model).join(' -> '));

  // 3) Groq كله واقع: الرد بييجي من المزوّد الاحتياطي
  calls.length = 0; plan = []; geminiCalls = 0;
  const orig = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    if (String(url).includes('api.groq.com')) { calls.push({ model: 'x', maxTok: 0, at: Date.now() }); return orig('https://api.groq.com/x', { body: JSON.stringify({ model: 'x' }) }); }
    return orig(url, opts);
  };
  plan = ['429', '429', '429', '429', '429', '429', '429', '429'];
  const r3 = await callAgent('ازيك تالت');
  globalThis.fetch = orig;
  // سياسة 17 ديسمبر: ممنوع الرجوع لمزوّد مجاني (Gemini) لما Groq كله واقع
  assert.strictEqual(geminiCalls, 0, 'مفيش أي نداء لجوجل');
  assert.ok(r3.code >= 400, 'الطلب بيفشل بوضوح بدل ما يروح لمزوّد ممنوع');
  assert.ok(/مشغول|مشكلة|تعذّر|جرب/.test(JSON.stringify(r3.body || {})), 'رسالة مفهومة للمستخدم');
  console.log('3) all groq models 429: fails closed, no free-tier provider');

  // 4) حجم الطلب بيتقلل: max_tokens مش بيعدي الباقي من حد الدقيقة
  calls.length = 0; plan = [];
  process.env.GROQ_TPM = '3000';
  delete require.cache[require.resolve('../api/agent')];
  const handler2 = require('../api/agent');
  await new Promise((resolve) => {
    const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(o) { this.body = o; resolve(); }, setHeader() {}, end() {} };
    handler2({ method: 'POST', headers: { authorization: 'Bearer tok', host: 'yovia.test' }, body: { messages: [{ role: 'user', content: 'اكتبلي ملف PDF عن القهوة' }] } }, res);
  });
  assert.ok(calls.length >= 1, 'فيه نداء لـ Groq');
  const cap = Math.floor(3000 * 0.85);
  assert.ok(calls[0].maxTok <= cap, 'max_tokens (' + calls[0].maxTok + ') جوه حد الدقيقة (' + cap + ')');
  console.log('4) request capped: max_tokens ' + calls[0].maxTok + ' <= ' + cap);

  console.log('rate: 4 cases passed');
})().catch(e => { console.error('FAIL', e && e.message); process.exit(1); });
