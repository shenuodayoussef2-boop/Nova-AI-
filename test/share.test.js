'use strict';
// مشاركة محادثة: لقطة نصية بلينك، اللينك بيفتح من غير حساب، والإلغاء بيمنعه.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_PUBLISHABLE_KEY = 'pub';
process.env.SUPABASE_SERVICE_KEY = 'svc';
process.env.GROQ_API_KEY = 'groq';
delete process.env.YOVIA_MODEL_URL;
const handler = require('../api/agent');

const store = {}; // key -> value
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const ok = (b, status = 200) => ({ ok: status < 400, status, json: async () => b, text: async () => JSON.stringify(b) });
  if (u.includes('/auth/v1/user')) return ok({ id: 'u-1' });
  if (u.includes('user_memory?on_conflict')) {
    const parsed = JSON.parse(opts.body);
    (Array.isArray(parsed) ? parsed : [parsed]).forEach(r => { store[r.key] = r.value; });
    return ok({});
  }
  if (u.includes('user_memory?key=eq.share_')) {
    const m = /key=eq\.(share_[a-f0-9]+)/i.exec(u);
    const k = m && m[1];
    return ok(k && store[k] ? [{ value: store[k] }] : []);
  }
  if (u.includes('user_memory?key=like.share_')) {
    return ok(Object.keys(store).filter(k => k.indexOf('share_') === 0).map(k => ({ key: k, value: store[k], updated_at: '' })));
  }
  if (u.includes('user_memory?user_id=eq.') && opts.method === 'DELETE') {
    const m = /key=eq\.(share_[a-f0-9]+)/i.exec(u);
    if (m) delete store[m[1]];
    return ok({});
  }
  if (u.includes('user_memory')) return ok([]);
  if (u.includes('check_message_limit')) return ok({ ok: true, plan: 'FREE', lim: 20, remaining: 5 });
  if (u.includes('yovia_server_logs')) return ok({});
  return ok([]);
};

function post(body) {
  return new Promise((resolve) => {
    const res = { statusCode: 200, body: null,
      status(c) { this.statusCode = c; return this; },
      json(o) { this.body = o; resolve({ code: this.statusCode, body: o }); return this; },
      setHeader() {}, end() {} };
    handler({ method: 'POST', headers: { authorization: 'Bearer tok', host: 'yovia.test', 'x-forwarded-host': 'yovia.test' }, body }, res);
  });
}
function get(query) {
  return new Promise((resolve) => {
    const res = { statusCode: 200, body: null,
      status(c) { this.statusCode = c; return this; },
      json(o) { this.body = o; resolve({ code: this.statusCode, body: o }); return this; },
      setHeader() {}, end() {} };
    handler({ method: 'GET', headers: { host: 'yovia.test' }, query }, res);
  });
}

(async () => {
  const msgs = [
    { role: 'user', text: 'ازاي أحسب ضريبة القيمة المضافة؟' },
    { role: 'assistant', text: 'بتحسب 14% على السعر قبل الضريبة.', files: [{ name: 'x.pdf' }], artifacts: [{ type: 'file' }] },
    { role: 'user', text: '' }
  ];
  const c = await post({ mode: 'agent', action: 'share_create', title: 'سؤال ضرايب', messages: msgs });
  assert.strictEqual(c.code, 200, 'الإنشاء نجح');
  assert.ok(/^[a-f0-9]{32}$/.test(c.body.token), 'توكن عشوائي');
  assert.strictEqual(c.body.count, 2, 'الرسايل الفاضية بتتشال');
  const token = c.body.token;
  assert.ok(store['share_' + token], 'اللقطة اتحفظت');
  assert.ok(!/files|artifacts/.test(store['share_' + token]), 'الملفات ونتائج الأدوات مش بتتخزن');
  assert.ok(!/@|user_id|u-1/.test(store['share_' + token]), 'مفيش أي بيانات عن صاحب المحادثة');

  const open = await get({ share: token });
  assert.strictEqual(open.code, 200, 'اللينك بيفتح من غير تسجيل دخول');
  assert.strictEqual(open.body.share.messages.length, 2);
  assert.ok(!JSON.stringify(open.body).includes('u-1'), 'الرد مبيقولش مين صاحب المحادثة');

  const random = await get({ share: 'a'.repeat(32) });
  assert.strictEqual(random.code, 404, 'توكن مش موجود = 404');

  const rv = await post({ mode: 'agent', action: 'share_revoke', token });
  assert.strictEqual(rv.code, 200);
  const after = await get({ share: token });
  assert.strictEqual(after.code, 404, 'بعد الإلغاء اللينك مرفوض');

  const bad = await get({ share: 'not-a-token' });
  assert.strictEqual(bad.code, 400, 'توكن مش بالشكل الصح = 400');

  console.log('share: ok (create, open without account, random token 404, revoke blocks, no owner data)');
})().catch(e => { console.error('FAIL', e && e.message); process.exit(1); });
