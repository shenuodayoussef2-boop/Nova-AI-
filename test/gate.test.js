'use strict';
// بوابة الباسورد: توقيع الكوكي، والتحقق منه، وإن الصفحات بس هي اللي بتتحقق.
const assert = require('assert');

function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function sign(secret, payload) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return b64url(new Uint8Array(mac));
}

(async () => {
  const mw = (await import('../middleware.js')).default;
  const SECRET = 'test-secret-value';
  const PASS = 'test-password-value';
  let pass = 0;

  const req = (path, cookie) => new Request('https://yovia.test' + path, { headers: cookie ? { cookie } : {} });

  // البوابة مقفولة لما المتغيرات مش متظبطة (الموقع مايتقفلش بالغلط)
  delete process.env.GATE_SECRET; delete process.env.GATE_PASSWORD;
  assert.strictEqual(await mw(req('/')), undefined, 'من غير متغيرات: الصفحة بتعدي');
  pass++;

  process.env.GATE_SECRET = SECRET;
  process.env.GATE_PASSWORD = PASS;

  // من غير كوكي: تحويل لصفحة الباسورد
  const r1 = await mw(req('/'));
  assert.strictEqual(r1.status, 307, 'من غير كوكي: تحويل');
  assert.ok(String(r1.headers.get('location')).includes('/gate.html'), 'التحويل لصفحة الباسورد');
  assert.ok(String(r1.headers.get('location')).includes('next=%2F'), 'بيرجع لنفس الصفحة بعد الدخول');
  pass++;

  // صفحة الباسورد نفسها وصفحة /api والملفات الثابتة بتعدي
  assert.strictEqual(await mw(req('/gate.html')), undefined, 'صفحة الباسورد مفتوحة');
  assert.strictEqual(await mw(req('/api/plan?action=limits')), undefined, 'الـAPI مستثنى');
  assert.strictEqual(await mw(req('/script.js')), undefined, 'الملفات الثابتة بتعدي');
  pass += 3;

  // كوكي صحيح: بتعدي
  const exp = Date.now() + 86400000;
  const good = exp + '.' + (await sign(SECRET, exp));
  assert.strictEqual(await mw(req('/', 'yovia_gate=' + good)), undefined, 'كوكي صحيح بيفتح');
  pass++;

  // كوكي متلاعب فيه: بيتقفل
  const bad = exp + '.' + (await sign(SECRET, exp)).slice(0, -2) + 'xx';
  const r2 = await mw(req('/', 'yovia_gate=' + bad));
  assert.strictEqual(r2.status, 307, 'توقيع غلط: تحويل');
  pass++;

  // كوكي منتهي: بيتقفل
  const oldExp = Date.now() - 1000;
  const expired = oldExp + '.' + (await sign(SECRET, oldExp));
  const r3 = await mw(req('/', 'yovia_gate=' + expired));
  assert.strictEqual(r3.status, 307, 'كوكي منتهي: تحويل');
  pass++;

  // توقيع سري تاني: بيتقفل
  const other = exp + '.' + (await sign('another-secret', exp));
  const r4 = await mw(req('/', 'yovia_gate=' + other));
  assert.strictEqual(r4.status, 307, 'توقيع سري تاني: تحويل');
  pass++;

  console.log('OK  test/gate.test.js — gate: ' + pass + ' cases passed');
})().catch(e => { console.error('FAIL test/gate.test.js'); console.error(e && e.message); process.exit(1); });
