'use strict';
// اختبارات العدّاد اليومي الجديد: اليوم بتوقيت القاهرة، وقت التجديد، والفتح التلقائي.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_SERVICE_KEY = 'svc';
const q = require('../api/_quota');
let n = 0;

// 1) اليوم والتجديد بتوقيت القاهرة
assert.strictEqual(q.cairoDay(new Date('2026-12-12T21:30:00Z')), '2026-12-12'); n++;
assert.strictEqual(q.cairoDay(new Date('2026-12-12T22:30:00Z')), '2026-12-13', 'بعد 22:00 UTC يبقى يوم جديد في القاهرة'); n++;
assert.strictEqual(q.cairoNextMidnight(new Date('2026-12-12T21:00:00Z')), '2026-12-12T22:00:00.000Z'); n++;

// 2) العدّاد مع قاعدة بيانات وهمية
let store = {};
let subRow = null; // صف الباقة الفعلية في yovia_subscriptions
let plan = 'free';
let lim = 20;
let seenAuth = {};
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.includes('/plans?') || u.includes('/profiles?')) seenAuth[u.includes('/plans?') ? 'plans' : 'profiles'] = (opts.headers || {}).Authorization || null;
  const ok = (b) => ({ ok: true, status: 200, json: async () => b });
  if (u.includes('/profiles?')) return ok([{ plan: plan }]);
  if (u.includes('/plans?')) return ok([{ daily_messages: lim }]);
  if (u.includes('/yovia_subscriptions?')) return ok(subRow ? [subRow] : []);
  if (u.includes('/user_memory?') && (!opts.method || opts.method === 'GET')) {
    return ok(Object.keys(store).map(k => ({ key: k, value: store[k] })));
  }
  if (u.includes('/user_memory?on_conflict')) {
    JSON.parse(opts.body).forEach(r => { store[r.key] = r.value; });
    return { ok: true, status: 201, json: async () => ({}), text: async () => '' };
  }
  return ok([]);
};

(async () => {
  const r1 = await q.checkQuota('u1');
  assert.strictEqual(r1.ok, true); assert.strictEqual(r1.remaining, 19); n++;

  // استهلاك 20 رسالة: بعدها لازم يتقفل
  for (let i = 0; i < 19; i++) await q.checkQuota('u1');
  const blocked = await q.checkQuota('u1');
  assert.strictEqual(blocked.ok, false, 'بعد 20 رسالة لازم يقفل');
  assert.ok(blocked.reset_at, 'القفل لازم يقول وقت التجديد'); n++;

  // قراءة بس مش بتخصم
  const peek = await q.peekQuota('u1');
  assert.strictEqual(peek.ok, false); assert.strictEqual(peek.remaining, 0); n++;

  // يوم جديد: بنحط اليوم القديم في التخزين، والعدّاد لازم يفتح لوحده
  store[q.KEY_DAY] = '2026-01-01';
  const reopened = await q.checkQuota('u1');
  assert.strictEqual(reopened.ok, true, 'يوم جديد = فتح تلقائي');
  assert.strictEqual(reopened.remaining, 19); n++;
  assert.strictEqual(store[q.KEY_DAY], q.cairoDay(), 'التخزين بقى على يوم النهاردة'); n++;

  // الرقم المنشور في كارت الأسعار هو المفروض، والجدول بيتقرأ للتشخيص بس
  plan = 'pro'; lim = 500; store = {};
  const pro = await q.checkQuota('u2');
  assert.strictEqual(pro.lim, 150, 'الحد المفروض = رقم الكارت الشهري، مش رقم الجدول');
  assert.strictEqual(pro.table_says, 500, 'اختلاف الجدول بيتبلّغ مش بيتطبق');
  assert.strictEqual(pro.limit_source, 'code-map'); assert.strictEqual(pro.plan, 'PRO'); n++;

  // رسالة الحد بتقول الوقت
  const msg = q.limitMessage({ plan: 'FREE', lim: 20, reset_at: '2026-12-12T22:00:00.000Z' });
  assert.ok(/20 رسالة/.test(msg) && /بتوقيت القاهرة/.test(msg) && /هتشتغل تاني لوحدها/.test(msg), msg); n++;

  // قراءة الباقات والبروفايل بتمشي بتوكن المستخدم، مش بمفتاح السيرفر
  store = {}; plan = 'free'; lim = 20;
  await q.checkQuota('u3', 'Bearer user-token');
  assert.strictEqual(seenAuth.plans, 'Bearer user-token', 'الباقات بتتقرأ بتوكن المستخدم');
  assert.strictEqual(seenAuth.profiles, 'Bearer user-token', 'البروفايل بيتقرأ بتوكن المستخدم'); n++;

  // عدّاد الشهر لصفحة الاستخدام: بيتجمع مع اليومي، وبيتصفر لوحده لما الشهر يتغير
  store = {}; plan = 'free'; lim = 20;
  const m1 = await q.checkQuota('u4');
  assert.strictEqual(m1.month, q.cairoMonth(), 'الشهر بتوقيت القاهرة'); n++;
  assert.strictEqual(m1.month_used, 1, 'أول رسالة في الشهر = 1'); n++;
  assert.strictEqual(m1.month_limit, null, 'مفيش حد شهري معرّف في الكود، فمافيش رقم مخترع'); n++;
  assert.strictEqual(m1.lim_set, true, 'الحد اليومي معرّف للباقة المجانية'); n++;
  store[q.KEY_MONTH] = '2020-01'; store[q.KEY_MONTH_USED] = '99';
  const m2 = await q.checkQuota('u4');
  assert.strictEqual(m2.month_used, 2, 'شهر جديد = عدّاد شهر جديد، ومش أقل من عدّاد النهارده'); n++;
  const pk = await q.peekQuota('u4');
  assert.strictEqual(pk.month_used, 2, 'القراءة بس بترجع عدّاد الشهر زي ما هو من غير ما تخصم'); n++;

  // الباقة الفعلية من yovia_subscriptions: عمود profiles.plan مش بيتحدّث عند التفعيل
  store = {}; plan = 'free'; lim = 20; subRow = { plan: 'GO', expires_at: '2099-01-01T00:00:00.000Z' };
  const go = await q.checkQuota('u5');
  assert.strictEqual(go.plan, 'GO', 'حساب GO بيتقرأ GO مش FREE'); n++;
  assert.strictEqual(go.lim, 50, 'حد GO الشهري من المصدر الوحيد'); n++;
  assert.strictEqual(go.plan_source, 'subscription'); n++;
  assert.strictEqual(go.expires_at, '2099-01-01T00:00:00.000Z', 'وقت الانتهاء بيوصل للشاشة'); n++;
  // باقة منتهية بترجع FREE
  store = {}; subRow = { plan: 'GO', expires_at: '2020-01-01T00:00:00.000Z' };
  const exp = await q.checkQuota('u6');
  assert.strictEqual(exp.plan, 'FREE', 'باقة منتهية = FREE'); n++;
  assert.strictEqual(exp.lim, 20); n++;
  assert.strictEqual(exp.plan_source, 'subscription-expired'); n++;
  // مفيش صف باقة خالص: بنرجع لعمود البروفايل
  store = {}; subRow = null; plan = 'pro';
  const pf = await q.checkQuota('u7');
  assert.strictEqual(pf.plan, 'PRO'); n++;
  assert.strictEqual(pf.plan_source, 'profile'); n++;

  // الأرقام اللي اتأكدت: شهري وسنوي ليهم أرقام مختلفة، ومفيش غير محدود
  assert.strictEqual(q.limitFor('go','monthly'), 50); n++;
  assert.strictEqual(q.limitFor('go','yearly'), 400); n++;
  assert.strictEqual(q.limitFor('pro','monthly'), 150); n++;
  assert.strictEqual(q.limitFor('pro','yearly'), 608, 'PRO سنوي 608 زي ما اتأكد'); n++;
  assert.strictEqual(q.limitFor('ultra','monthly'), 400); n++;
  assert.strictEqual(q.limitFor('ultra','yearly'), null, 'ULTRA سنوي مفتوح مش رقم كبير'); n++;
  assert.strictEqual(q.isUnlimited('ultra','yearly'), true); n++;
  assert.strictEqual(q.isUnlimited('ultra','monthly'), false); n++;
  assert.strictEqual(q.limitFor('free','yearly'), 20); n++;
  const lm = q.limitsMap();
  assert.strictEqual(lm.PRO.yearly, 608); n++;
  // باقة سنوية: العدّاد بياخد رقم السنة مش رقم الشهر
  store = {}; plan = 'free';
  const nowMs = Date.now();
  subRow = { plan: 'PRO', period: 'yearly', activated_at: new Date(nowMs - 5 * 86400000).toISOString(), expires_at: new Date(nowMs + 360 * 86400000).toISOString() };
  const py = await q.checkQuota('u8');
  assert.strictEqual(py.plan, 'PRO'); n++;
  assert.strictEqual(py.period, 'yearly'); n++;
  assert.strictEqual(py.lim, 608, 'PRO سنوي بياخد 608 في العدّاد'); n++;
  // ونفس الباقة شهري بتاخد 150
  store = {}; subRow = { plan: 'PRO', period: 'monthly', activated_at: new Date(nowMs - 5 * 86400000).toISOString(), expires_at: new Date(nowMs + 25 * 86400000).toISOString() };
  const pm = await q.checkQuota('u9');
  assert.strictEqual(pm.lim, 150, 'PRO شهري 150'); n++;
  assert.strictEqual(pm.period, 'monthly'); n++;

  // ULTRA سنوي: مفيش حد خالص — 450 رسالة في نفس اليوم كلها بتعدي
  store = {}; plan = 'free';
  subRow = { plan: 'ULTRA', period: 'yearly', activated_at: new Date(nowMs - 5 * 86400000).toISOString(), expires_at: new Date(nowMs + 360 * 86400000).toISOString() };
  let blockedAt = 0;
  for (let i = 1; i <= 450; i++) {
    const r = await q.checkQuota('u10');
    if (!r.ok) { blockedAt = i; break; }
    if (r.lim !== null || r.unlimited !== true) { blockedAt = -i; break; }
  }
  assert.strictEqual(blockedAt, 0, 'ULTRA سنوي عدّى 450 رسالة من غير قفل'); n++;
  const uPeek = await q.peekQuota('u10');
  assert.strictEqual(uPeek.ok, true); n++;
  assert.strictEqual(uPeek.unlimited, true); n++;
  assert.strictEqual(uPeek.lim, null, 'مفيش رقم مخترع للحد'); n++;
  assert.strictEqual(uPeek.remaining, null); n++;
  assert.strictEqual(uPeek.used, 450, 'العدّاد بيسجل الاستخدام حتى من غير حد'); n++;
  assert.strictEqual(q.limitsMap().ULTRA.yearly, null); n++;

  console.log('quota: ' + n + ' cases passed');
})().catch(e => { console.error('FAIL', e && e.message); process.exit(1); });
