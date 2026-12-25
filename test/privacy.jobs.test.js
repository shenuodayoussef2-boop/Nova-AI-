'use strict';
// خصوصية البحث في المهام الخلفية: بيانات المستخدم الخاصة ما تطلعش ككويري بحث خارجي.
const assert = require('assert');
const t = require('../api/agent').__test;
let n = 0;
const safe = t.searchSafeQuery;

const a = safe('لاقيلي أرخص لابتوب في مصر');
assert.strictEqual(a.risky, false); assert.ok(a.query.indexOf('لابتوب') !== -1); n++;

const b = safe('جهزلي عرض سعر لعميل إيميله ahmed.ali@example.com');
assert.strictEqual(b.risky, true, 'الإيميل بيانات خاصة');
assert.strictEqual(b.query.indexOf('@'), -1, 'الإيميل اتشال من الكويري'); n++;

const c = safe('ابحث عن العميل صاحب الرقم 01012345678');
assert.strictEqual(c.risky, true, 'التليفون بيانات خاصة');
assert.ok(!/01012345678/.test(c.query), 'التليفون اتشال'); n++;

const d = safe('لاقيلي سعر جهاز برقم فاتورة 123456789');
assert.strictEqual(d.risky, true, 'الأرقام الطويلة بيانات خاصة');
assert.ok(!/123456789/.test(d.query), 'الرقم اتشال'); n++;

const e = safe('قارنلي بين https://shop.example.com/item?id=99 وأرخص سعر');
assert.strictEqual(e.query.indexOf('http'), -1, 'الروابط بتتشال'); n++;

console.log('privacy jobs: ' + n + ' cases passed');
