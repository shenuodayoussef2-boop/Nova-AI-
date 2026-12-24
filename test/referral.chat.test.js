'use strict';
// اختبار قواعد كود الدعوة في الشات: السؤال يتعرف، الكود بيتحقن من السيرفر،
// والرد النهائي ما يخلاش من غير الكود الصح. مفيش شبكة ولا موديل هنا.
const assert = require('assert');
const t = require('../api/agent').__test;
let n = 0;

// 1) السؤال عن الدعوة بيتعرف، وكلام البرمجة ميتلخبطش معاه
assert.strictEqual(t.isRefQuestion('إيه كود الدعوة بتاعي؟'), true); n++;
assert.strictEqual(t.isRefQuestion('كود الدعوة بتاعي ايه'), true); n++;
assert.strictEqual(t.isRefQuestion('إيه الكود بتاعي؟'), true); n++;
assert.strictEqual(t.isRefQuestion('فين الكود؟'), true); n++;
assert.strictEqual(t.isRefQuestion('فين ألاقي كود الدعوة'), true); n++;
assert.strictEqual(t.isRefQuestion('كود دعوتي ايه'), true, 'صيغة يوسف نفسها'); n++;
assert.strictEqual(t.isRefQuestion('كود دعوتى ايه'), true); n++;
assert.strictEqual(t.isRefQuestion('ايه كود حسابي'), true); n++;
const gBad = t.guardRefReply('معذرةً، ما عنديش أي معلومات عن كود الدعوة الخاص بيك.', { mine: 'YOVIAQA', joined: 0, where: false, own: true, found: [], missing: [] });
assert.ok(gBad.indexOf('YOVIAQA') !== -1 && gBad.indexOf('ما عنديش') === -1, 'رد «ما عنديش» بيتشال'); n++;
assert.strictEqual(t.isRefQuestion('اكتبلي كود بايثون يطبع مرحبا'), false, 'كود برمجة مش دعوة'); n++;
assert.strictEqual(t.isRefQuestion('فين الخطأ في الكود ده؟'), false, 'كود برمجة مش دعوة'); n++;
assert.strictEqual(t.isRefQuestion('اكتبلي كود HTML لصفحة متجر'), false); n++;

// 2) الأكواد المكتوبة في الرسالة
assert.deepStrictEqual(t.refTokens('كود الدعوة بتاعي QLFKT9'), ['QLFKT9']); n++;
assert.deepStrictEqual(t.refTokens('كتبت كود ahmed10'), ['AHMED10']); n++;
assert.deepStrictEqual(t.refTokens('إيه الكود بتاعي؟'), [], 'مفيش كود في السؤال'); n++;
assert.deepStrictEqual(t.refTokens('yovia code https www'), []); n++;

// 3) البلوك اللي بيتحقن فيه الكود من السيرفر
const info = { mine: 'SWPK9H', joined: 3, where: true, own: true, found: [{ code: 'AHMED10', label: 'ahmed' }], missing: ['ZZZZ99'] };
const blk = t.refBlockText(info);
assert.ok(blk.indexOf('SWPK9H') !== -1, 'كود المستخدم في البلوك'); n++;
assert.ok(blk.indexOf('الإعدادات') !== -1, 'مكان الكود في البلوك'); n++;
assert.ok(blk.indexOf('ahmed') !== -1, 'اسم حساب صاحب الكود'); n++;
assert.ok(blk.indexOf('ZZZZ99') !== -1, 'الكود الغلط في البلوك'); n++;

// 4) شبكة الأمان: رد الموديل ما يخلاش من غير الكود
const g1 = t.guardRefReply('كودك موجود في الإعدادات.', info);
assert.ok(g1.indexOf('SWPK9H') !== -1, 'الكود اتضاف للرد'); n++;
const g2 = t.guardRefReply('كودك هو SWPK9H.', { mine: 'SWPK9H', joined: 0, where: false, own: true, found: [], missing: [] });
assert.strictEqual(g2, 'كودك هو SWPK9H.', 'الرد الصح ميتلمسش'); n++;
const g3 = t.guardRefReply('تمام.', { mine: 'SWPK9H', joined: 0, where: true, own: false, found: [], missing: [] });
assert.ok(g3.indexOf('الإعدادات') !== -1, 'مكان الكود بيتضاف'); n++;
const g4 = t.guardRefReply('ده كود حساب ahmed.', { mine: 'SWPK9H', joined: 0, where: false, own: false, found: [{ code: 'AHMED10', label: 'ahmed' }], missing: [] });
assert.ok(g4.indexOf('AHMED10') !== -1, 'الكود التاني بيتضاف لو ناقص'); n++;
const g5 = t.guardRefReply('مش لاقيه.', { mine: 'SWPK9H', joined: 0, where: false, own: false, found: [], missing: ['ZZZZ99'] });
assert.ok(g5.indexOf('ZZZZ99') !== -1 && g5.indexOf('مش موجود') !== -1, 'الكود الغلط بيتقال صريح'); n++;

// 5) الرد المهلوس (مفيش كود / إيميل / فريق دعم) بيتشال ويتحل محله كلام السيرفر
const g6 = t.guardRefReply('معنديش كود دعوة خاص بيك محفوظ. لو محتاج الكود ممكن تلاقيه في الإيميل أو تسأل فريق الدعم.', { mine: 'SWPK9H', joined: 0, where: false, own: true, found: [], missing: [] });
assert.ok(g6.indexOf('SWPK9H') !== -1 && g6.indexOf('فريق الدعم') === -1 && g6.indexOf('الإيميل') === -1, 'الرد المهلوس اتشال: ' + g6); n++;
// 6) كود حد تاني / كود غلط: الإجابة الحتمية من الداتابيز
assert.strictEqual(t.isRefQuestion('كتبت كود YOVIAQA'), true, 'كود مكتوب مع كلمة كود'); n++;
assert.strictEqual(t.isRefQuestion('كتبت كود ZZZZ99'), true); n++;
assert.strictEqual(t.isRefQuestion('اكتبلي كود بايثون يطبع مرحبا'), false, 'لسه مش دعوة'); n++;
const gOther = t.guardRefReply('تمام، لو محتاج أي مساعدة في الكود قوللي.', { mine: 'QLFKT9', joined: 1, where: false, own: false, found: [{ code: 'YOVIAQA', label: 'yovia.qa.1206a' }], missing: [] });
assert.ok(gOther.indexOf('YOVIAQA') !== -1 && gOther.indexOf('yovia.qa.1206a') !== -1, 'كود حد تاني بيتقال صح: ' + gOther); n++;
const gWrong = t.guardRefReply('الكود ده غير صالح في أغلب الأنظمة، أحتاج تفاصيل أكتر.', { mine: 'QLFKT9', joined: 1, where: false, own: false, found: [], missing: ['ZZZZ99'] });
assert.ok(gWrong.indexOf('ZZZZ99') !== -1 && gWrong.indexOf('مش موجود') !== -1 && gWrong.indexOf('أغلب الأنظمة') === -1, 'الكود الغلط بيتقال صح: ' + gWrong); n++;
console.log('referral chat: ' + n + ' cases passed');
