'use strict';
// مواقع المستخدم: البناء بينشر على لينك عام، الحد بيتحسب على الباقة،
// التعديل بيحافظ على نفس اللينك ومبياخدش مكان، واللينك العام بيفتح من غير حساب
// وبيرجع الصفحة بس من غير أي بيانات عن صاحبها.
const assert = require('assert');
process.env.SUPABASE_URL = 'https://sb.test';
process.env.SUPABASE_PUBLISHABLE_KEY = 'pub';
process.env.SUPABASE_SERVICE_KEY = 'svc';
process.env.GROQ_API_KEY = 'groq';

const rows = []; // { user_id, key, value, updated_at }
let sub = { plan: 'GO', expires_at: null }; // الباقة بتيجي من yovia_subscriptions مش من ctx

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  const ok = (b, status = 200) => ({ ok: status < 400, status, json: async () => b, text: async () => JSON.stringify(b) });
  const method = String((opts && opts.method) || 'GET').toUpperCase();

  if (u.includes('/auth/v1/user')) return ok({ id: 'u-1' });
  if (u.includes('yovia_subscriptions')) return ok(sub && sub.plan ? [sub] : []);

  if (u.includes('user_memory')) {
    if (method === 'POST') {
      const parsed = JSON.parse(opts.body);
      (Array.isArray(parsed) ? parsed : [parsed]).forEach(r => {
        const found = rows.find(x => x.user_id === r.user_id && x.key === r.key);
        if (found) { found.value = r.value; found.updated_at = r.updated_at; }
        else rows.push({ user_id: r.user_id, key: r.key, value: r.value, updated_at: r.updated_at || '' });
      });
      return ok({});
    }
    if (method === 'DELETE') {
      const m = /user_id=eq\.([^&]+)/.exec(u);
      const k = /key=eq\.([^&]+)/.exec(u);
      for (let i = rows.length - 1; i >= 0; i--) {
        if (m && rows[i].user_id !== decodeURIComponent(m[1])) continue;
        if (k && rows[i].key !== decodeURIComponent(k[1])) continue;
        rows.splice(i, 1);
      }
      return ok({});
    }
    const kEq = /key=eq\.([^&]+)/.exec(u);
    const like = /key=like\.([^&]+)/.exec(u);
    const userEq = /user_id=eq\.([^&]+)/.exec(u);
    let out = rows.slice();
    if (userEq) out = out.filter(r => r.user_id === decodeURIComponent(userEq[1]));
    if (kEq) out = out.filter(r => r.key === decodeURIComponent(kEq[1]));
    if (like) {
      const pat = decodeURIComponent(like[1]).replace(/\*/g, '');
      out = out.filter(r => r.key.indexOf(pat) === 0);
    }
    return ok(out.map(r => ({ key: r.key, value: r.value, user_id: r.user_id, updated_at: r.updated_at })));
  }
  return ok({});
};

const PAGE = '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>حلويات النور</title>'
  + '<style>body{font-family:Cairo,sans-serif;background:#fff8f0;color:#3b2a20;margin:0}h1{font-size:34px}@media(max-width:600px){h1{font-size:24px}}</style></head>'
  + '<body><header><nav><a href="#menu">المنيو</a><a href="#contact">اتصل بنا</a></nav></header>'
  + '<section id="hero"><h1>حلويات النور</h1><p>كنافة وبسبوسة طازة كل يوم من الفرن</p></section>'
  + '<section id="menu"><h2>المنيو</h2><ul><li>كنافة بالكريمة — ٦٠ جنيه</li><li>بسبوسة بالمكسرات — ٤٥ جنيه</li><li>بقلاوة مشكلة — ٧٥ جنيه</li></ul></section>'
  + '<section id="contact"><h2>اتصل بنا</h2><form id="f"><input placeholder="اسمك"><button type="submit">ابعت</button><p>الفورم ده للعرض بس — مش بيبعت طلبات فعليًا.</p></form><p id="ok" hidden>شكرًا، سجلنا بياناتك على جهازك</p></section>'
  + '<footer>شارع الجيش، طنطا</footer>'
  + '<script>document.getElementById("f").addEventListener("submit",function(e){e.preventDefault();document.getElementById("ok").hidden=false;});document.querySelectorAll("a[href^=\'#\']").forEach(function(a){a.addEventListener("click",function(e){e.preventDefault();document.querySelector(a.getAttribute("href")).scrollIntoView({behavior:"smooth"});});});</script>'
  + '</body></html>';

const { runTool, extractHtmlDoc, sitePhotoCategory, sitePhotosBlock } = require('../api/agent').__test;
const SITES = require('../api/_quota');

function fakeRes() {
  const res = {
    statusCode: 0, headers: {}, body: '',
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = v; },
    status(c) { this.statusCode = c; return this; },
    end(b) { this.body = String(b || ''); return this; },
    json(o) { this.body = JSON.stringify(o); return this; },
    send(b) { this.body = String(b || ''); return this; }
  };
  return res;
}

let n = 0;
function t(name, fn) { fn(); n++; }

(async () => {
  const ctx = { auth: 'Bearer tok', host: 'yovia.test', plan: 'GO', userText: 'اعمللي صفحة لمحل حلويات' };

  // 1) الحدود
  t('حدود المواقع', () => {
    assert.strictEqual(SITES.siteLimitFor('FREE'), 0, 'المجاني من غير مواقع');
    assert.strictEqual(SITES.siteLimitFor('GO'), 3);
    assert.strictEqual(SITES.siteLimitFor('PRO'), 10);
    assert.strictEqual(SITES.siteLimitFor('ULTRA'), null, 'ULTRA بلا حد');
    assert.strictEqual(SITES.siteLimitFor('anything'), 0, 'أي باقة مش معروفة بترجع لحد FREE');
  });

  // 1ب) فورم من غير باك-إند لازم يقول إنه مش بيبعت (أو يتشال)
  t('الفورم الصادق', () => {
    const withForm = PAGE.replace('<p>الفورم ده للعرض بس — مش بيبعت طلبات فعليًا.</p>', '');
    const probs = SITES.siteQualityProblems(withForm);
    assert.ok(probs.some(x => x.indexOf('مش بيبعت') !== -1), 'لازم يطلب توضيح إن الفورم مش بيبعت');
    assert.deepStrictEqual(SITES.siteQualityProblems(PAGE), [], 'الصفحة اللي فيها التوضيح بتعدي');
    const injected = SITES.prepareSiteHtml(withForm);
    assert.ok(injected.indexOf('مش بيبعت') !== -1, 'النشر بيحط التوضيح تلقائي لو الموديل نسي');
    const served = SITES.ensureFormHonestNote(withForm);
    assert.ok(served.indexOf('مش بيبعت') !== -1, 'العرض كمان بيحط التوضيح (للمواقع القديمة)');
    assert.strictEqual(SITES.ensureFormHonestNote(PAGE), PAGE, 'الصفحة اللي فيها التوضيح مش بتتعدل');
  });

  // 2) بناء موقع بينشر على لينك عام
  let first = null;
  {
    const artifacts = [];
    const out = await runTool('build_website', { title: 'حلويات النور', html: PAGE }, artifacts, 'u-1', ctx);
    assert.strictEqual(artifacts.length, 1, 'كارت واحد');
    assert.strictEqual(artifacts[0].type, 'html');
    assert.ok(/^[a-z0-9]{8}$/.test(artifacts[0].slug), 'slug قصير');
    assert.strictEqual(artifacts[0].url, 'https://yovia.test/s/' + artifacts[0].slug);
    assert.ok(out.indexOf('اتنشر') !== -1, 'الأداة بتقول إنه اتنشر');
    first = artifacts[0];
    n++;
  }

  // 3) لينك عام بيفتح من غير حساب، وبيرجع الصفحة بس
  {
    const page = await SITES.publicSitePage(first.slug);
    const res = fakeRes();
    res.statusCode = page.status; res.body = page.body;
    assert.strictEqual(res.statusCode, 200);
    assert.ok(res.body.indexOf('<!DOCTYPE html') === 0, 'صفحة HTML كاملة');
    assert.ok(res.body.indexOf('حلويات النور') !== -1, 'محتوى الصفحة موجود');
    assert.ok(res.body.indexOf('u-1') === -1, 'مفيش أي بيانات عن صاحب الموقع');
    assert.ok(res.body.indexOf('user_memory') === -1);
    assert.ok(/name="viewport"/.test(res.body), 'viewport موجود');
    n++;
  }

  // 4) لينك غلط = 404
  {
    const page = await SITES.publicSitePage('zzzzzzzz');
    const res = fakeRes();
    res.statusCode = page.status; res.body = page.body;
    assert.strictEqual(res.statusCode, 404);
    assert.ok(res.body.indexOf('مش موجودة') !== -1);
    n++;
  }

  // 5) حد FREE = ٣ مواقع، الرابع بيترفض
  {
    for (let i = 2; i <= 3; i++) {
      const artifacts = [];
      await runTool('build_website', { title: 'موقع ' + i, html: PAGE }, artifacts, 'u-1', ctx);
      assert.ok(artifacts[0].url, 'الموقع ' + i + ' اتنشر');
    }
    const artifacts = [];
    const out = await runTool('build_website', { title: 'موقع 4', html: PAGE }, artifacts, 'u-1', ctx);
    assert.ok(/LIMIT/.test(out), 'الرابع بيترفض');
    assert.ok(out.indexOf('3') !== -1, 'الحد مذكور بالرقم');
    assert.strictEqual(artifacts.length, 0, 'مفيش كارطة للرابع');
    const count = (await SITES.listSites('u-1')).length;
    assert.strictEqual(count, 3, 'مفيش نشر رابع في التخزين');
    n++;
  }

  // 6) قائمة مواقعه بلينكاتها
  {
    const artifacts = [];
    const out = await runTool('list_websites', {}, artifacts, 'u-1', ctx);
    assert.ok(out.indexOf('من 3') !== -1, 'بيقول كام من كام');
    assert.ok((out.match(/https:\/\/yovia\.test\/s\//g) || []).length === 3, 'تلات لينكات');
    n++;
  }

  // 7) تعديل: بيجيب الكود الحالي، يعدّل، وبيفضل نفس اللينك ومش بياخد مكان
  {
    const g = await runTool('get_website', { site: first.slug }, [], 'u-1', ctx);
    assert.ok(g.indexOf('حلويات النور') !== -1, 'الكود الحالي رجع');
    const newHtml = PAGE.replace('كنافة وبسبوسة', 'كنافة وبسبوسة وشيكولاتة');
    const artifacts = [];
    const out = await runTool('update_website', { site: first.slug, html: newHtml }, artifacts, 'u-1', ctx);
    assert.ok(out.indexOf('https://yovia.test/s/' + first.slug) !== -1, 'نفس اللينك');
    assert.strictEqual(artifacts[0].slug, first.slug, 'نفس الـ slug');
    assert.strictEqual((await SITES.listSites('u-1')).length, 3, 'التعديل ماخدش مكان');
    const page = await SITES.publicSitePage(first.slug);
    assert.ok(page.body.indexOf('وشيكولاتة') !== -1, 'التعديل ظهر على اللينك العام');
    n++;
  }

  // 8) مسح موقع بيرجّع المكان
  {
    const sites = await SITES.listSites('u-1');
    const victim = sites.find(s => s.slug !== first.slug);
    const out = await runTool('delete_website', { site: victim.slug }, [], 'u-1', ctx);
    assert.ok(out.indexOf('اتمسح') !== -1);
    assert.strictEqual((await SITES.listSites('u-1')).length, 2, 'بقوا اتنين');
    const gone = await SITES.publicSitePage(victim.slug);
    assert.strictEqual(gone.status, 404, 'لينك الممسوح بقى 404');
    const artifacts = [];
    const pub = await runTool('build_website', { title: 'بدل الممسوح', html: PAGE }, artifacts, 'u-1', ctx);
    assert.ok(artifacts[0].url, 'المكان اللي اتفضى اتملى');
    assert.ok(pub.indexOf('اتنشر') !== -1);
    n++;
  }

  // 9) باقة أعلى = حد أعلى (GO = ١٠)
  {
    sub = { plan: 'PRO', expires_at: null };
    for (let i = 0; i < 4; i++) {
      const artifacts = [];
      await runTool('build_website', { title: 'جديد ' + i, html: PAGE }, artifacts, 'u-1', Object.assign({}, ctx, { plan: 'PRO' }));
      assert.ok(artifacts[0].url, 'PRO بيسمح بأكتر من ٣');
    }
    const out = await runTool('list_websites', {}, [], 'u-1', Object.assign({}, ctx, { plan: 'PRO' }));
    assert.ok(out.indexOf('من 10') !== -1, 'الحد ١٠ في PRO');
    sub = { plan: 'FREE', expires_at: null };
    n++;
  }

  // 10) باقة منتهية بترجع FREE
  {
    sub = { plan: 'PRO', expires_at: '2020-01-01T00:00:00Z' };
    assert.strictEqual(await SITES.planFor('u-1', 'Bearer tok'), 'FREE', 'الباقة المنتهية بترجع FREE');
    sub = { plan: 'FREE', expires_at: null };
    n++;
  }

  // 11) من غير تسجيل دخول: مفيش نشر ومفيش تسريب
  {
    const artifacts = [];
    await runTool('build_website', { title: 'زائر', html: PAGE }, artifacts, '', { host: 'yovia.test' });
    assert.ok(!artifacts[0].url, 'الزائر مش بينشر');
    const out = await runTool('list_websites', {}, [], '', { host: 'yovia.test' });
    assert.ok(out.indexOf('تسجيل دخول') !== -1);
    n++;
  }

  // 12) كود مقطوع (حد التوكنز) بيترفض بدل ما يتنشر
  {
    const cut = PAGE.slice(0, PAGE.length - 20); // من غير </html>
    assert.strictEqual(SITES.isCompletePage(cut), false, 'المقطوع مش صفحة كاملة');
    assert.strictEqual(SITES.isCompletePage(PAGE), true);
    const before = (await SITES.listSites('u-1')).length;
    const artifacts = [];
    const out = await runTool('build_website', { title: 'مقطوع', html: cut }, artifacts, 'u-1', ctx);
    assert.ok(out.indexOf('ناقصة') !== -1, 'بيرفض المقطوع');
    assert.strictEqual(artifacts.length, 0, 'مفيش كارت لصفحة مقطوعة');
    assert.strictEqual((await SITES.listSites('u-1')).length, before, 'مفيش نشر');
    n++;
  }

  // 13) لو الموديل كتب الصفحة في النص، السيرفر بيستخرجها وينشرها
  {
    const fromFence = extractHtmlDoc('اتفضل الموقع:\n```html\n' + PAGE + '\n```\nأي خدمة تانية؟');
    assert.strictEqual(fromFence, PAGE, 'بيستخرج الصفحة من كود ماركداون');
    const fromRaw = extractHtmlDoc('خلاص: ' + PAGE);
    assert.strictEqual(fromRaw, PAGE, 'بيستخرج الصفحة من نص عادي');
    assert.strictEqual(extractHtmlDoc('مفيش كود هنا'), '', 'مفيش صفحة = مفيش استخراج');
    assert.strictEqual(extractHtmlDoc(PAGE.slice(0, PAGE.length - 20)), '', 'المقطوع مبيتنشرش');
    n++;
  }

  // 14) فئة الصور بتتحدد من كلام المستخدم، والبلوك فيه صور فئة واحدة بس
  {
    assert.strictEqual(sitePhotoCategory('اعمللي صفحة لبراند ملابس اسمه نور ستايل'), 'fashion');
    assert.strictEqual(sitePhotoCategory('صفحة لمحل حلويات اسمها حلويات النور'), 'bakery');
    assert.strictEqual(sitePhotoCategory('اعمللي صفحة لكافيه اسمه قهوة الصبح'), 'coffee');
    assert.strictEqual(sitePhotoCategory('صفحة لمطعم كشري'), 'restaurant');
    assert.strictEqual(sitePhotoCategory('جيم القوة'), 'gym');
    assert.strictEqual(sitePhotoCategory('صالون تجميل'), 'beauty');
    assert.strictEqual(sitePhotoCategory('محل موبايلات'), 'phones');
    assert.strictEqual(sitePhotoCategory('ورشة نجارة'), 'general');
    const fashionBlock = sitePhotosBlock('براند ملابس');
    const beauty = sitePhotosBlock('صالون تجميل');
    const fashionIds = (fashionBlock.match(/photo-[a-z0-9-]+/g) || []);
    const beautyIds = (beauty.match(/photo-[a-z0-9-]+/g) || []);
    assert.ok(fashionIds.length >= 3, 'فيه صور كفاية');
    assert.ok(fashionIds.every(id => beautyIds.indexOf(id) === -1), 'مفيش خلط بين فئتين');
    assert.ok(/images\.unsplash\.com/.test(fashionBlock), 'روابط حقيقية');
    n++;
  }

  // 15) صفحة ناقصة (زرار بلا وظيفة، من غير هيدر/فوتر/أقسام) بتترفض ومبتتنشرش
  {
    const thin = '<!DOCTYPE html><html><head><title>سريع</title></head><body><h1>محل</h1><button>اضغط</button></body></html>';
    const probs = SITES.siteQualityProblems(thin);
    assert.ok(probs.length >= 3, 'فيها نواقص');
    assert.ok(probs.some(p => /هيدر|footer|فوتر/.test(p)), 'بتقول الهيدر/الفوتر ناقص');
    const before = (await SITES.listSites('u-1')).length;
    const arts = [];
    const out = await runTool('build_website', { title: 'ناقص', html: thin }, arts, 'u-1', ctx);
    assert.strictEqual(arts.length, 0, 'مفيش كارطة');
    assert.ok(/ناقصة|مش جاهزة/.test(out), 'بيقول إنها ناقصة');
    assert.strictEqual((await SITES.listSites('u-1')).length, before, 'مفيش نشر');
    n++;
  }

  console.log('sites: ' + n + ' groups passed');
})().catch(e => { console.error(e && e.stack || e); process.exit(1); });
