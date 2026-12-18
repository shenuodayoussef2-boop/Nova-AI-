'use strict';
// بوابة الباسورد: توقيع الكوكي، التحقق منه، تشفير الباسورد، والحد اللي بيمنع تزوير الكوكي.
const assert = require('assert');
const Q = require('../api/_quota.js');

let pass = 0;

// الكوكي: التوقيع بيعتمد على سر السيرفر، فمفيش حد يقدر يزوّره
process.env.SUPABASE_SERVICE_KEY = 'test-service-key-value';
process.env.SITE_PASSWORD = '';

const exp = Date.now() + 86400000;
const header = Q.gateCookieHeader();
const value = header.split(';')[0].split('=').slice(1).join('=');
const reqWith = (cookie) => ({ headers: { cookie: cookie || '' } });

assert.strictEqual(Q.gateCookieOk(reqWith('yovia_gate=' + value)), true, 'الكوكي اللي السيرفر عمله بيفتح');
pass++;

assert.strictEqual(Q.gateCookieOk(reqWith('')), false, 'من غير كوكي: مقفول');
pass++;

const tampered = exp + '.' + 'deadbeef'.repeat(8);
assert.strictEqual(Q.gateCookieOk(reqWith('yovia_gate=' + tampered)), false, 'توقيع مزيّف: مقفول');
pass++;

const oldExp = Date.now() - 1000;
const expired = oldExp + '.' + value.split('.')[1];
assert.strictEqual(Q.gateCookieOk(reqWith('yovia_gate=' + expired)), false, 'كوكي منتهي: مقفول');
pass++;

// سر تاني = توقيع مختلف
process.env.SUPABASE_SERVICE_KEY = 'another-key';
const other = Q.gateCookieHeader().split(';')[0].split('=').slice(1).join('=');
assert.notStrictEqual(other.split('.')[1], value.split('.')[1], 'سر مختلف = توقيع مختلف');
assert.strictEqual(Q.gateCookieOk(reqWith('yovia_gate=' + value)), false, 'كوكي متوقّع بسر تاني: مقفول');
process.env.SUPABASE_SERVICE_KEY = 'test-service-key-value';
pass += 2;

// الباسورد: تشفير ومقارنة ثابتة الزمن
const stored = Q.gateHashPassword('Yovia-Test-Pass-1');
assert.ok(stored.indexOf('pbkdf2$210000$') === 0, 'التخزين PBKDF2 بـ210 ألف دورة');
assert.strictEqual(Q.gateCheckPassword('Yovia-Test-Pass-1', stored), true, 'الباسورد الصح بيعدي');
assert.strictEqual(Q.gateCheckPassword('Yovia-Test-Pass-2', stored), false, 'الباسورد الغلط بيترفض');
assert.strictEqual(Q.gateCheckPassword('', stored), false, 'الفاضي بيترفض');
assert.strictEqual(Q.gateCheckPassword('x', 'not-a-hash'), false, 'تخزين بايظ بيترفض');
pass += 4;

console.log('OK  test/gate.test.js — gate: ' + pass + ' cases passed');
