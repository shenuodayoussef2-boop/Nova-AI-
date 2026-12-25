'use strict';
// شغّل ده قبل أي deploy: node test/all.js
// الاختبارات دي شغالة على نفس الكود اللي بيتنشر، وآخر مرة واحد منها كان هيمسك خطأ
// خلّى كل رسالة في الشات ترجع 500 (متغير بيتقرأ قبل تعريفه).
const { execFileSync } = require('child_process');
const files = ['test/guards.test.js', 'test/chat.draft.test.js', 'test/quota.test.js', 'test/fallback.test.js', 'test/share.test.js', 'test/rate.test.js', 'test/sites.test.js', 'test/receipt.test.js', 'test/jobs.test.js', 'test/privacy.test.js', 'test/docs.test.js', 'test/features.test.js', 'test/gate.test.js', 'test/codefix.test.js', 'test/referral.chat.test.js', 'test/privacy.jobs.test.js'];
let failed = 0;
for (const f of files) {
  try {
    const out = execFileSync(process.execPath, [f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const last = out.trim().split('\n').filter(Boolean).pop();
    console.log('OK  ' + f + ' — ' + last);
  } catch (e) {
    failed++;
    console.log('FAIL ' + f);
    console.log((e.stdout || '') + (e.stderr || ''));
  }
}
process.exit(failed ? 1 : 0);
