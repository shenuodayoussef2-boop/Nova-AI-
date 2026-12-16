'use strict';
// خصوصية صورة التحويل: من غير طبقة مدفوعة مفعّلة، مفيش أي صورة بتطلع لأي مزوّد خارجي،
// والطلب بيكمّل للمراجعة اليدوية عند المالك في تيليجرام.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_KEY = 'svc';
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_PAID_API_KEY;
delete process.env.RECEIPT_VISION;

const calls = [];
const seen = {};
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  calls.push(u);
  const ok = (b, status = 200) => ({ ok: status < 400, status, json: async () => b, text: async () => JSON.stringify(b) });
  if (u.indexOf('generativelanguage.googleapis.com') !== -1) {
    return ok({ candidates: [{ content: { parts: [{ text: '{"is_receipt":true,"amount":100,"confidence":"high","from":"01000000000","to":"01229010082"}' }] } }] });
  }
  if (u.indexOf('user_memory?key=eq.sys_receipt_') !== -1) {
    const k = /key=eq\.([^&]+)/.exec(u);
    return ok(k && seen[decodeURIComponent(k[1])] ? [{ user_id: 'u-1' }] : []);
  }
  if (u.indexOf('user_memory?on_conflict') !== -1) {
    const b = JSON.parse(opts.body);
    seen[b.key] = b.value;
    return ok({});
  }
  return ok([]);
};

const R = require('../api/_receipt');

let n = 0;
(async () => {
  // 1) الافتراضي: الفحص مقفول
  assert.strictEqual(R.visionEnabled(), false, 'الفحص التلقائي مقفول افتراضيًا');

  // 2) صورة إيصال: مفيش أي نداء خارجي، والطلب بيكمّل بمراجعة يدوية
  const img = Buffer.from('receipt-bytes-' + 'x'.repeat(200));
  const out = await R.judge({ buffer: img, mime: 'image/jpeg', price: 50, userId: 'u-1' });
  assert.strictEqual(out.ok, true, 'الطلب مرفضش');
  assert.strictEqual(out.checked, false, 'مفيش فحص تلقائي');
  assert.strictEqual(out.manual, true, 'معلّم كمراجعة يدوية');
  assert.ok(/راجع/.test(out.note || ''), 'بيقول للمالك يراجع بنفسه');
  assert.strictEqual(calls.filter(u => /generativelanguage\.googleapis\.com/.test(u)).length, 0, 'مفيش أي نداء لجوجل');
  assert.strictEqual(calls.filter(u => /gemini|googleapis/i.test(u)).length, 0, 'مفيش أي مزوّد رؤية خارجي');
  assert.ok(calls.every(u => u.indexOf('sb.test') !== -1), 'كل النداءات على قاعدة بياناتنا بس');
  n++;

  // 3) نفس الصورة اتبعتت قبل كده: بيترفض من غير أي نداء خارجي برضه
  const first = await R.judge({ buffer: img, mime: 'image/jpeg', price: 50, userId: 'u-1' });
  assert.strictEqual(first.ok, true);
  const hash = R.hashOf(img);
  seen['sys_receipt_' + hash] = '2026-12-16T00:00:00Z'; // كأن صورة سابقة اتسجلت
  const again = await R.judge({ buffer: img, mime: 'image/jpeg', price: 50, userId: 'u-1' });
  assert.strictEqual(again.ok, false, 'الصورة المتكررة بترفض');
  assert.ok(/قبل كده/.test(again.reason || ''));
  assert.strictEqual(calls.filter(u => /generativelanguage/.test(u)).length, 0, 'لسه مفيش نداء خارجي');
  n++;

  // 4) حتى لو مفتاح مجاني موجود في البيئة، مفيش نداء: لازم مفتاح مدفوع + تفعيل صريح
  process.env.GEMINI_API_KEY = 'free-key';
  delete require.cache[require.resolve('../api/_receipt')];
  const R2 = require('../api/_receipt');
  assert.strictEqual(R2.visionEnabled(), false, 'المفتاح المجاني لوحده مش كفاية');
  await R2.judge({ buffer: Buffer.from('other-receipt-' + 'y'.repeat(100)), mime: 'image/jpeg', price: 50, userId: 'u-1' });
  assert.strictEqual(calls.filter(u => /generativelanguage/.test(u)).length, 0, 'مفيش نداء بالمفتاح المجاني');
  n++;

  console.log('receipt privacy: ' + n + ' cases passed');
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
