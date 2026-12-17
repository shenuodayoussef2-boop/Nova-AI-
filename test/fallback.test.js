'use strict';
// سياسة الخصوصية (17 ديسمبر): لما Groq يقع أو يوصل حده، ممنوع نروح لمزوّد مجاني
// زي Gemini لأن الطبقة المجانية بتمنع المحتوى الشخصي. الطلب لازم يفشل برسالة واضحة،
// وممنوع أي صورة أو نص مستخدم يطلع لجوجل.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_PUBLISHABLE_KEY = 'pub';
process.env.SUPABASE_SERVICE_KEY = 'svc';
process.env.GROQ_API_KEY = 'groq';
process.env.GEMINI_API_KEY = 'gem'; // موجود في البيئة ومع ذلك ممنوع يتستخدم
delete process.env.YOVIA_MODEL_URL;
const handler = require('../api/agent');

let groqCalls = 0, geminiCalls = 0, otherCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const ok = (b, status = 200) => ({ ok: status < 400, status, json: async () => b, text: async () => JSON.stringify(b) });
  if (u.includes('/auth/v1/user')) return ok({ id: '11111111-2222-3333-4444-555555555555' });
  if (u.includes('/user_memory')) return ok([]);
  if (u.includes('check_message_limit')) return ok({ ok: true, plan: 'FREE', lim: 20, remaining: 5 });
  if (u.includes('yovia_server_logs')) return ok({});
  if (u.includes('api.groq.com')) { groqCalls++; return ok({ error: { message: 'Rate limit reached for model' } }, 429); }
  if (u.includes('generativelanguage.googleapis.com')) { geminiCalls++; return ok({ choices: [{ message: { content: 'لازم مايحصلش' } }] }); }
  otherCalls.push(u.slice(0, 60));
  return ok([]);
};

function callAgent(text) {
  return new Promise((resolve) => {
    const res = { statusCode: 200, body: null,
      status(c) { this.statusCode = c; return this; },
      json(o) { this.body = o; resolve({ code: this.statusCode, body: o }); return this; },
      setHeader() {}, end() {} };
    handler({ method: 'POST', headers: { authorization: 'Bearer tok', host: 'yovia.test' }, body: { messages: [{ role: 'user', content: text }] } }, res);
  });
}

(async () => {
  const r = await callAgent('ازيك');
  assert.ok(groqCalls >= 1, 'Groq اتجرب');
  assert.strictEqual(geminiCalls, 0, 'مفيش أي نداء لجوجل');
  assert.ok(r.code >= 400, 'الطلب بيفشل بوضوح بدل ما يروح لمزوّد ممنوع');
  assert.ok(/مشغول|مشكلة|تعذّر|جرب/.test(JSON.stringify(r.body || {})), 'رسالة مفهومة للمستخدم');
  console.log('fallback policy: ok (groq calls ' + groqCalls + ', gemini calls ' + geminiCalls + ')');
})().catch(e => { console.error('FAIL', e && e.message); process.exit(1); });
