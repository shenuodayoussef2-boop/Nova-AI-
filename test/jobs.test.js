'use strict';
// المهام المجدولة والتذكيرات: التخزين، حساب الميعاد الجاي بتوقيت القاهرة،
// والرنر اللي بيشتغل من أي مُشغّل ويكتب النتيجة والموعد الجديد.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_PUBLISHABLE_KEY = 'pub';
process.env.SUPABASE_SERVICE_KEY = 'svc';
process.env.GROQ_API_KEY = 'groq';

const rows = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const ok = (b, status = 200) => ({ ok: status < 400, status, json: async () => b, text: async () => JSON.stringify(b) });
  const method = String((opts && opts.method) || 'GET').toUpperCase();
  if (u.indexOf('api.groq.com') !== -1) {
    return ok({ choices: [{ message: { content: 'ملخص المهمة اللي اتنفذت.' } }] });
  }
  if (u.indexOf('user_memory') !== -1) {
    if (method === 'POST') {
      const b = JSON.parse(opts.body);
      const found = rows.find(r => r.user_id === b.user_id && r.key === b.key);
      if (found) found.value = b.value; else rows.push({ user_id: b.user_id, key: b.key, value: b.value, updated_at: '' });
      return ok({});
    }
    if (method === 'DELETE') {
      const k = /key=eq\.([^&]+)/.exec(u);
      for (let i = rows.length - 1; i >= 0; i--) if (!k || rows[i].key === decodeURIComponent(k[1])) rows.splice(i, 1);
      return ok({});
    }
    const like = /key=like\.([^&]+)/.exec(u);
    const kEq = /key=eq\.([^&]+)/.exec(u);
    const userEq = /user_id=eq\.([^&]+)/.exec(u);
    let out = rows.slice();
    if (userEq) out = out.filter(r => r.user_id === decodeURIComponent(userEq[1]));
    if (kEq) out = out.filter(r => r.key === decodeURIComponent(kEq[1]));
    if (like) { const p = decodeURIComponent(like[1]).replace(/\*/g, ''); out = out.filter(r => r.key.indexOf(p) === 0); }
    return ok(out.map(r => ({ key: r.key, value: r.value, user_id: r.user_id })));
  }
  return ok([]);
};

const Q = require('../api/_quota');
const { runDueJobs } = require('../api/agent').__test;

let n = 0;
(async () => {
  // 1) حساب المواعيد بتوقيت القاهرة
  const wed8pm = new Date('2026-12-16T20:00:00+02:00');
  assert.strictEqual(Q.nextRunFor({ type: 'daily', hour: 8, minute: 0 }, wed8pm), '2026-12-17T06:00:00.000Z', '٨ الصبح بكرة');
  assert.strictEqual(Q.nextRunFor({ type: 'daily', hour: 22, minute: 0 }, wed8pm), '2026-12-16T20:00:00.000Z', '١٠ بالليل النهارده');
  assert.strictEqual(Q.nextRunFor({ type: 'weekly', hour: 8, minute: 0, weekday: 5 }, wed8pm), '2026-12-18T06:00:00.000Z', 'الجمعة الجاية');
  assert.strictEqual(Q.nextRunFor({ type: 'once', at: '2026-12-17T17:00:00+02:00' }, wed8pm), '2026-12-17T15:00:00.000Z', 'مرة واحدة');
  n++;

  // 2) تخزين وقائمة
  const job = { id: Q.jobId(), kind: 'reminder', text: 'اشرب مية', cadence: { type: 'once', at: '2026-12-16T21:00:00+02:00' }, next_run: '2026-12-16T19:00:00.000Z', status: 'active', created: new Date().toISOString(), seen: true };
  assert.ok(await Q.saveJob('u-1', job), 'اتحفظ');
  const list = await Q.listJobs('u-1');
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].text, 'اشرب مية');
  assert.strictEqual(list[0].kind, 'reminder');
  n++;

  // 3) المهام المستحقة
  const dueNow = await Q.dueJobs('u-1', '2026-12-16T20:00:00.000Z');
  assert.strictEqual(dueNow.length, 1, 'المهمة مستحقة');
  const notDue = await Q.dueJobs('u-1', '2026-12-16T18:00:00.000Z');
  assert.strictEqual(notDue.length, 0, 'لسه مش وقتها');
  n++;

  // 4) الرنر: بيشتغل، بيسجل النتيجة، والتذكير لمرة واحدة بيقفل
  const ran = await runDueJobs('u-1', 5);
  assert.strictEqual(ran.length, 1, 'اتنفذت واحدة');
  assert.ok(/تذكير/.test(ran[0].result), 'النتيجة تذكير');
  const after = await Q.listJobs('u-1');
  assert.strictEqual(after[0].status, 'done', 'التذكير لمرة واحدة خلص');
  assert.ok(after[0].last_result.length > 0, 'النتيجة متسجلة');
  assert.strictEqual(after[0].seen, false, 'متعلّم إنه لسه ما اتشافش');
  const again = await runDueJobs('u-1', 5);
  assert.strictEqual(again.length, 0, 'مش بيتنفذ تاني');
  n++;

  // 5) مهمة يومية: بعد التنفيذ بيتحسب الميعاد الجاي
  const daily = { id: Q.jobId(), kind: 'task', text: 'اعمللي ملخص أخبار', cadence: { type: 'daily', hour: 8, minute: 0 }, next_run: new Date(Date.now() - 60000).toISOString(), status: 'active', created: new Date().toISOString(), seen: true };
  await Q.saveJob('u-1', daily);
  const ran2 = await runDueJobs('u-1', 5);
  assert.strictEqual(ran2.length, 1);
  const d2 = (await Q.listJobs('u-1')).find(j => j.id === daily.id);
  assert.strictEqual(d2.status, 'active', 'اليومية تفضل شغالة');
  assert.ok(new Date(d2.next_run).getTime() > Date.now(), 'الميعاد الجاي في المستقبل');
  assert.ok(/ملخص/.test(d2.last_result), 'نتيجة المهمة اتسجلت من الموديل');
  n++;

  // 6) إيقاف: المهمة الموقوفة مش بتتنفذ
  const paused = Object.assign({}, d2, { status: 'paused', next_run: new Date(Date.now() - 60000).toISOString() });
  await Q.saveJob('u-1', paused);
  assert.strictEqual((await runDueJobs('u-1', 5)).length, 0, 'الموقوفة مش بتشتغل');
  n++;

  // 7) مسح
  assert.ok(await Q.deleteJob('u-1', daily.id), 'اتمسحت');
  assert.strictEqual((await Q.listJobs('u-1')).find(j => j.id === daily.id), undefined);
  n++;

  console.log('jobs: ' + n + ' groups passed');
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
