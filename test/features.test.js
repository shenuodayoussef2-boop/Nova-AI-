'use strict';
// مزايا الباقات: التقييد حقيقي على السيرفر من yovia_subscriptions،
// ورسالة الترقية بتقول الميزة في أنهي باقة.
const assert = require('assert');
const Q = require('../api/_quota');

let n = 0;
// 1) المصفوفة زي ما صاحب المنتج حددها
const F = p => Q.featureFor(p);
assert.deepStrictEqual(F('FREE'), { sites: 0, files: false, reminders: false, schedules: false, memory: false, voice: false });
assert.deepStrictEqual(F('GO'), { sites: 3, files: true, reminders: true, schedules: false, memory: false, voice: false });
assert.deepStrictEqual(F('PRO'), { sites: 10, files: true, reminders: true, schedules: true, memory: true, voice: false });
assert.deepStrictEqual(F('ULTRA'), { sites: null, files: true, reminders: true, schedules: true, memory: true, voice: true });
assert.deepStrictEqual(F('unknown'), F('FREE'), 'أي باقة مش معروفة = FREE');
n++;
// مفيش ميزة غير مبنية في الخريطة العامة (قرار صاحب المنتج)
for (const p of ['FREE','GO','PRO','ULTRA']) {
  assert.ok(!('priority' in F(p)) && !('top_model' in F(p)), 'مفيش أولوية ولا أقوى موديل في الإعلان');
}

// 2) المجاني من غير مواقع ولا تذكيرات، والأعلى بياخد كل حاجة
assert.strictEqual(Q.siteLimitForPlan('FREE'), 0);
assert.ok(Q.upgradeNote('sites', 'FREE').length > 0, 'المجاني بياخد رسالة ترقية');
assert.ok(Q.upgradeNote('reminders', 'FREE').length > 0);
assert.ok(Q.upgradeNote('files', 'FREE').length > 0);
assert.ok(Q.upgradeNote('memory', 'GO').length > 0, 'GO من غير ذاكرة');
assert.ok(Q.upgradeNote('schedules', 'GO').length > 0, 'GO من غير مهام مجدولة');
assert.strictEqual(Q.upgradeNote('memory', 'PRO'), '', 'PRO فيها ذاكرة');
assert.strictEqual(Q.upgradeNote('schedules', 'PRO'), '');
assert.strictEqual(Q.upgradeNote('files', 'GO'), '', 'GO فيها ملفات');
assert.strictEqual(Q.upgradeNote('reminders', 'GO'), '');
assert.strictEqual(Q.upgradeNote('sites', 'ULTRA'), '', 'ULTRA بلا حد مواقع');
n++;

// 3) الرسالة بتذكر الباقة اللي فيها الميزة
assert.ok(/GO/.test(Q.upgradeNote('sites', 'FREE')), 'بتقول GO');
assert.ok(/PRO/.test(Q.upgradeNote('memory', 'GO')), 'بتقول PRO');
assert.ok(/الاشتراكات والباقات/.test(Q.upgradeNote('files', 'FREE')), 'بتوريه إزاي يترقّى');
n++;

// 4) حدود الرسايل بالظبط زي ما طلب
const L = Q.limitsMap();
assert.strictEqual(L.FREE.monthly, 20);
assert.strictEqual(L.GO.monthly, 50);
assert.strictEqual(L.PRO.monthly, 150);
assert.strictEqual(L.ULTRA.monthly, 400);
assert.ok(L.ULTRA.monthly > L.PRO.monthly && L.PRO.monthly > L.GO.monthly && L.GO.monthly > L.FREE.monthly, 'مفيش عكس في الترتيب');
n++;

console.log('features: ' + n + ' groups passed');
