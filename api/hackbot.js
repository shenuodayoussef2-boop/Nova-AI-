'use strict';
// api/hackbot.js — بوت تليجرام مستقل: تعليم الأمن الأخلاقي + تحديات + فحص موقع يوفيا نفسه فقط
// متغيرات البيئة المطلوبة:
//   TELEGRAM_HACK_BOT_TOKEN  (توكن البوت من BotFather)
//   TELEGRAM_HACK_BOT_SECRET (سر الويب هوك، أي نص طويل)
//   TELEGRAM_CHAT_ID         (اختياري: يحدد مين يقدر يشغّل الفحص — صاحب الموقع)
//   HACK_ALLOWED_HOSTS       (اختياري: قائمة الهوستات المسموح فحصها، مفصولة بفواصل)

const TOKEN = process.env.TELEGRAM_HACK_BOT_TOKEN || '';
const SECRET = process.env.TELEGRAM_HACK_BOT_SECRET || '';
const OWNER = String(process.env.TELEGRAM_CHAT_ID || '');
const ALLOWED = String(process.env.HACK_ALLOWED_HOSTS || 'yovia-ai-one-cyan.vercel.app')
  .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

const TG = 'https://api.telegram.org/bot';

async function tgApi(method, payload) {
  if (!TOKEN) return null;
  try {
    const r = await fetch(TG + TOKEN + '/' + method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    });
    const d = await r.json().catch(() => null);
    return d && d.ok ? (d.result || true) : null;
  } catch (e) { return null; }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function cut(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t;
}

const ETHICS = [
  'قاعدة واحدة قبل أي حاجة: مفيش فحص ولا اختبار على أي موقع أو حساب مش بتاعك أو مش معاك إذن مكتوب من صاحبه.',
  'البوت ده للتعليم، وللفحص على موقع Yovia بتاعك انت بس.'
].join('\n');

const LESSONS = [
  {
    t: 'إيه الفرق بين الهاكر الأخلاقي والمجرم',
    b: [
      'الهاكر الأخلاقي بيدخل بنفس أدوات المهاجم، لكن الفرق كله في حاجتين: <b>الإذن</b> و<b>نطاق العمل</b>.',
      '• إذن مكتوب: مين صاحب النظام، ووافق على إيه بالظبط.',
      '• نطاق محدد: أنهي دومين وأنهي سيرفرات وأنهي أوقات، وحاجة برة النطاق ممنوعة.',
      '• تعامل مع البيانات: أي بيانات حساسة تشوفها تتسجل كدليل ومتتنسخش ومتتشاركش.',
      '• الإفصاح المسؤول: تلاقي ثغرة → تبلغ صاحب النظام بشكل خاص وتديه وقت يصلّحها، مش تنشرها.',
      'اللي بيفحص من غير إذن، حتى لو "بس بيجرب"، ده مش اختبار اختراق، ده اعتداء ومسؤولية قانونية.'
    ].join('\n')
  },
  {
    t: 'الاستطلاع (Recon) من المصادر المفتوحة',
    b: [
      'قبل أي اختبار، بتجمع معلومات من حاجات منشورة للعامة، وده مش اختراق:',
      '• <code>robots.txt</code> و <code>sitemap.xml</code>: بتقول للمحركات إيه المسارات الموجودة.',
      '• <code>/.well-known/security.txt</code>: طريقة التواصل الأمني للموقع.',
      '• عناوين الـ DNS والسجلات العامة، وصفحات "من نحن"، والوظائف المنشورة (بتكشف التقنيات).',
      '• ردود السيرفر: الهيدرز بتقول إيه عن التقنية والنسخة.',
      'الفكرة: تعرف شكل النظام قبل ما تلمسه، عشان تختبر بذكاء مش بعشوائية.'
    ].join('\n')
  },
  {
    t: 'أساسيات الويب: الطلب والرد',
    b: [
      'كل حاجة في الويب هي طلب ورد:',
      '• <code>GET /login</code> بيجيب صفحة، <code>POST /login</code> بيبعت بيانات.',
      '• كود الحالة: 200 تمام، 301 تحويل، 401 مش مسجل دخول، 403 ممنوع، 404 مش موجود، 500 خطأ سيرفر.',
      '• الهيدرز هي الحماية: <code>Content-Security-Policy</code> بتمنع سكربتات غريبة، <code>Strict-Transport-Security</code> بيجبر HTTPS، <code>X-Content-Type-Options: nosniff</code> بيمنع تخمين نوع الملف.',
      '• الكوكيز: <code>Secure</code> يعني HTTPS بس، <code>HttpOnly</code> يعني الجافاسكريبت مش شايفها، <code>SameSite</code> بيقلل هجمات CSRF.',
      'لو الهيدرز دي ناقصة، الثغرة مش في الكود بس، دي باب مفتوح.'
    ].join('\n')
  },
  {
    t: 'أشهر الثغرات (OWASP) بشكل مبسط',
    b: [
      '• <b>XSS</b>: الموقع بيطبع كلام المستخدم من غير تنقية → سكربت بيتنفذ عند زوار تانيين. العلاج: تنقية المدخلات + CSP.',
      '• <b>SQL Injection</b>: المدخلات بتتحط جوه الاستعلام مباشرة → المهاجم يقرأ أو يمسح الداتا. العلاج: استعلامات مُعاملة (prepared statements).',
      '• <b>IDOR</b>: تغيّر رقم في اللينك (<code>?id=1024</code> → <code>1025</code>) وتشوف بيانات حد تاني. العلاج: تحقق من الملكية على السيرفر في كل طلب.',
      '• <b>Misconfiguration</b>: ملفات مكشوفة (<code>.env</code>، <code>.git</code>)، أو هيدرز ناقصة، أو صلاحيات زيادة.',
      '• <b>Broken Auth</b>: محاولات دخول بلا حد، أو جلسات مش بتتقفل. العلاج: Rate limit + انتهاء صلاحية الجلسة.'
    ].join('\n')
  },
  {
    t: 'إزاي تختبر بأمان وانت بتتعلم',
    b: [
      '• اشتغل على بيئة انت مالكها: موقعك، أو مختبرات جاهزة زي OWASP Juice Shop و PortSwigger Web Security Academy (مجانية).',
      '• سجّل كل خطوة: الوقت، الطلب، الرد، والأثر — ده اللي يخلي التقرير مقبول.',
      '• ابدأ بالحاجات اللي مش بتأثر: الهيدرز، الكوكيز، الملفات المكشوفة، robots.txt.',
      '• متجربش حاجات توقف الخدمة أو تعدّل بيانات حقيقية من غير موافقة صريحة.',
      '• لو لقيت ثغرة: بلّغ بشكل خاص، وحدد الخطورة وإزاي تتصلح، ومتنشرش التفاصيل.'
    ].join('\n')
  }
];

const CHALLENGES = [
  { q: 'إيه الفرق الجوهري بين الهاكر الأخلاقي والمهاجم، لو الاتنين بيستخدموا نفس الأدوات؟', a: 'الإذن المكتوب ونطاق العمل المتفق عليه. نفس الأداة مع إذن = اختبار اختراق، من غير إذن = اعتداء.' },
  { q: 'موقع بيبعت الكوكيز بـ <code>Set-Cookie: sid=abc123</code> من غير أي أعلام. إيه أهم علمين ناقصين وإيه خطرهم؟', a: 'Secure (الكوكي هتتبعت على HTTP عادي وتتسرق على شبكة مفتوحة) و HttpOnly (سكربت XSS يقدر يقرأ الجلسة).' },
  { q: 'المدخل ده دخل في استعلام SQL: <code>username = \' OR 1=1 --</code>. إيه نوع الثغرة وإيه أسرع حل؟', a: 'SQL Injection. الحل: استعلامات مُعاملة (prepared statements) بدل تركيب النص، مع التحقق من المدخلات.' },
  { q: 'سيرفر رد بـ 401 مرة و 403 مرة. إيه الفرق بينهم؟', a: '401: انت مش مسجل دخول أو بياناتك غلط. 403: انت معروف بس مش مسموح لك تدخل الحاجة دي.' },
  { q: 'فك التشفير ده: <code>ZmxhZ3t5b3ZpYV9zZWN1cmV9</code>', a: 'base64 → flag{yovia_secure}. لاحظ: التشفير مش تشفير حقيقي، أي حد يقدر يفكها.' },
  { q: '<code>robots.txt</code> فيه سطر <code>Disallow: /admin-old</code>. إيه اللي المفروض تعمله؟', a: 'robots.txt مش حماية، هو بس إرشاد للمحركات. الصح إنك تتأكد إن /admin-old محمي بصلاحيات حقيقية على السيرفر، مش مخفي بالاسم.' },
  { q: 'هيدر <code>Strict-Transport-Security</code> بيعمل إيه بالظبط؟', a: 'بيجبر المتصفح يستخدم HTTPS للموقع لمدة محددة، فبيمنع هجمات التنزيل لـ HTTP وسرقة الكوكيز على شبكة غير آمنة.' },
  { q: 'لينك <code>/invoice?id=1024</code> غيّرته لـ 1025 وظهرت فاتورة عميل تاني. إيه اسم الثغرة وإيه العلاج؟', a: 'IDOR (Insecure Direct Object Reference). العلاج: السيرفر يتأكد إن الفاتورة دي بتاعة المستخدم اللي داخل، في كل طلب.' },
  { q: 'ليه تخزين كلمة السر بـ MD5 أو SHA1 لوحدهم خطر؟', a: 'لأنهم سريعين جدًا وأي GPU بيكسرهم بملايين المحاولات. الصح: bcrypt أو argon2 مع salt لكل مستخدم.' }
];

async function httpGet(url, timeoutMs) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs || 5000);
  try {
    const r = await fetch(url, {
      redirect: 'manual',
      signal: c.signal,
      headers: { 'User-Agent': 'YoviaSecurityBot/1.0 (ethical check on own site)' }
    });
    let body = '';
    try { body = (await r.text()).slice(0, 3000); } catch (e) {}
    return { status: r.status, headers: r.headers, body: body };
  } catch (e) {
    return { error: String((e && e.message) || e) };
  } finally { clearTimeout(t); }
}

function hostOf(s) {
  return String(s || '').toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split('?')[0];
}

async function scanSite(host) {
  const base = 'https://' + host;
  const paths = {
    root: '/',
    git: '/.git/config',
    env: '/.env',
    robots: '/robots.txt',
    sec: '/.well-known/security.txt'
  };
  const names = Object.keys(paths);
  const results = await Promise.all(names.map(n => httpGet(base + paths[n])));
  const by = {};
  names.forEach((n, i) => { by[n] = results[i]; });

  const out = [];
  let score = 100;
  const h = (by.root && by.root.headers) || null;
  const H = (k) => (h ? (h.get(k) || '') : '');

  // 1) التحويل لـ HTTPS
  const plain = await httpGet('http://' + host + '/', 4000);
  const redirects = plain && !plain.error && plain.status >= 300 && plain.status < 400 &&
    String(plain.headers.get('location') || '').toLowerCase().startsWith('https://');
  if (redirects) out.push('🟢 HTTP بيتحوّل لـ HTTPS صح.');
  else { score -= 15; out.push('🟠 HTTP مش بيتحوّل لـ HTTPS (' + (plain && plain.error ? 'مش رادّ' : 'كود ' + plain.status) + '). خلي التحويل إجباري.'); }

  // 2) الهيدرز الأمنية
  const checks = [
    ['strict-transport-security', 'HSTS (Strict-Transport-Security)', 10],
    ['content-security-policy', 'CSP (Content-Security-Policy)', 12],
    ['x-content-type-options', 'X-Content-Type-Options', 5],
    ['referrer-policy', 'Referrer-Policy', 4],
    ['permissions-policy', 'Permissions-Policy', 3]
  ];
  const missing = [];
  checks.forEach(([k, label, pen]) => { if (!H(k)) { missing.push(label); score -= pen; } });
  const frameOk = !!(H('x-frame-options') || /frame-ancestors/i.test(H('content-security-policy')));
  if (!frameOk) { missing.push('X-Frame-Options / frame-ancestors'); score -= 6; }
  if (!missing.length) out.push('🟢 كل الهيدرز الأمنية الأساسية موجودة.');
  else out.push('🟠 هيدرز ناقصة: ' + missing.join('، ') + '.');

  // 3) كشف التقنية
  const banner = [H('server'), H('x-powered-by'), H('x-vercel-id') && 'x-vercel-id'].filter(Boolean);
  if (H('server') || H('x-powered-by')) { score -= 2; out.push('🟡 السيرفر بيعلن تقنيته: ' + cut(banner.join(' / '), 60) + ' (يفضل تخفيها).'); }

  // 4) أعلام الكوكيز
  const setCookie = h && h.getSetCookie ? h.getSetCookie() : [];
  if (setCookie.length) {
    const bad = setCookie.filter(c => !/secure/i.test(c) || !/httponly/i.test(c) || !/samesite/i.test(c));
    if (bad.length) { score -= 8; out.push('🟠 فيه ' + bad.length + ' كوكي من غير Secure/HttpOnly/SameSite.'); }
    else out.push('🟢 الكوكيز عليها Secure و HttpOnly و SameSite.');
  }

  // 5) ملفات مكشوفة
  const exposed = [];
  if (by.git && by.git.status === 200 && /\[core\]|repositoryformatversion/i.test(by.git.body || '')) { score -= 30; exposed.push('/.git/config'); }
  if (by.env && by.env.status === 200 && /=\s*\S/.test(by.env.body || '')) { score -= 30; exposed.push('/.env'); }
  if (exposed.length) out.push('🔴 ملفات مكشوفة للعامة: ' + exposed.join('، ') + ' — اقفلها فورًا.');
  else out.push('🟢 مفيش .git أو .env مكشوفين.');

  // 6) معلومات
  const info = [];
  info.push(by.robots && by.robots.status === 200 ? 'robots.txt موجود' : 'مفيش robots.txt');
  info.push(by.sec && by.sec.status === 200 ? 'security.txt موجود' : 'مفيش security.txt');
  out.push('ℹ️ ' + info.join(' · '));

  if (score < 0) score = 0;
  const grade = score >= 85 ? 'قوي' : score >= 65 ? 'مقبول' : score >= 45 ? 'محتاج شغل' : 'ضعيف';
  return '🔎 <b>فحص ' + esc(host) + '</b>\n' +
    'التقييم: <b>' + score + '/100</b> (' + grade + ')\n\n' +
    out.join('\n') +
    '\n\nالفحص ده GET بس على مسارات معروفة، من غير أي محاولة دخول أو تعديل.';
}

function menu() {
  return '<b>بوت الأمن الأخلاقي</b> 🛡️\n' +
    'بتعلم أمن المعلومات وبيديك تحديات، وبيقدر يفحص موقع Yovia بتاعك انت بس.\n\n' +
    '/learn — قائمة الدروس\n' +
    '/lesson 1 — درس معين\n' +
    '/challenge — تحدي مع إجابة مخفية\n' +
    '/scan — فحص موقع Yovia\n' +
    '/help — القواعد والمساعدة\n\n' +
    ETHICS;
}

const REFUSE = 'مش هينفع أساعد في ده. 🛑\n' + ETHICS +
  '\n\nلو عايز تختبر، اشتغل على موقعك أو على مختبرات مجانية زي OWASP Juice Shop و PortSwigger Academy، وأنا معاك في ده.';

function looksLikeThirdParty(text) {
  const t = String(text || '');
  const urls = t.match(/(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(\/[^\s]*)?/gi) || [];
  for (const u of urls) {
    const h = hostOf(u);
    if (!h) continue;
    if (ALLOWED.indexOf(h) !== -1) continue;
    if (/^(t\.me|telegram\.me)$/.test(h)) continue;
    return h;
  }
  return null;
}

function wantsAttack(text) {
  return /(اختراق|اهكر|هاك|hack|pwn|ddos|سبام|spam|باسورد حد|password of|حساب حد|فيسبوك حد|انستجرام حد|تخمين باسورد|brute)/i.test(String(text || ''));
}

async function handleUpdate(update) {
  const msg = update && (update.message || update.edited_message);
  if (!msg || !msg.chat || !msg.text) return;
  const chatId = msg.chat.id;
  const fromId = String((msg.from && msg.from.id) || chatId);
  const text = String(msg.text || '').trim();
  const send = (html) => tgApi('sendMessage', {
    chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true
  });

  const cmd = (text.match(/^\/([a-zA-Z_]+)(?:@\S+)?\s*([\s\S]*)$/) || []);
  const name = (cmd[1] || '').toLowerCase();
  const arg = (cmd[2] || '').trim();

  if (name === 'start' || name === 'help') return send(menu());

  if (name === 'learn') {
    const list = LESSONS.map((l, i) => '/lesson ' + (i + 1) + ' — ' + esc(l.t)).join('\n');
    return send('<b>الدروس</b>\n' + list + '\n\n/challenge لو عايز تحدي على طول.');
  }

  if (name === 'lesson') {
    const n = parseInt(arg, 10);
    if (!n || n < 1 || n > LESSONS.length) return send('اكتب رقم درس من 1 لـ ' + LESSONS.length + '، مثال: /lesson 2');
    const l = LESSONS[n - 1];
    return send('<b>الدرس ' + n + ': ' + esc(l.t) + '</b>\n\n' + l.b +
      '\n\n/challenge — تحدي · /learn — الدروس');
  }

  if (name === 'challenge') {
    const c = CHALLENGES[Math.floor(Math.random() * CHALLENGES.length)];
    return send('<b>تحدي</b> 🧩\n' + c.q +
      '\n\n<i>الإجابة (دوس عليها تظهر):</i> <span class="tg-spoiler">' + esc(c.a) + '</span>' +
      '\n\n/challenge لتحدي تاني');
  }

  if (name === 'scan') {
    const target = arg ? hostOf(arg) : ALLOWED[0];
    if (ALLOWED.indexOf(target) === -1) {
      return send('الفحص مسموح لموقعك انت بس (' + ALLOWED.map(esc).join('، ') + ').\n' + ETHICS);
    }
    if (OWNER && fromId !== OWNER) {
      return send('الفحص متاح لصاحب الموقع بس. تقدر تتعلم وتاخد تحديات من غير حدود.');
    }
    await send('بشتغل الفحص… ثانية واحدة ⏳');
    const report = await scanSite(target);
    return send(report);
  }

  // نص عادي
  const third = looksLikeThirdParty(text);
  if (third) return send(REFUSE);
  if (wantsAttack(text)) {
    return send('مش هعمل كده على أي حاجة مش بتاعتك. 🛑\n' + ETHICS +
      '\n\nلو الموقع بتاعك: /scan. ولو عايز تتعلم: /learn');
  }
  return send(menu());
}

module.exports = async function handler(req, res) {
  // إعداد الويب هوك مرة واحدة من المتصفح: /api/hackbot?setup=SECRET
  if (req.method === 'GET') {
    const q = req.query || {};
    if (!SECRET) return res.status(500).send('TELEGRAM_HACK_BOT_SECRET مش متظبط في Vercel');
    if (q.setup !== SECRET && q.check !== SECRET) return res.status(403).send('forbidden');
    if (!TOKEN) return res.status(500).send('TELEGRAM_HACK_BOT_TOKEN مش متظبط في Vercel');
    if (q.check) {
      const me = await tgApi('getMe', {});
      const info = await tgApi('getWebhookInfo', {});
      return res.status(200).json({ token: !!TOKEN, me: me, webhook: info, allowed: ALLOWED, owner: OWNER ? 'set' : 'open' });
    }
    const url = 'https://' + req.headers.host + '/api/hackbot';
    const ok = await tgApi('setWebhook', {
      url: url, secret_token: SECRET, drop_pending_updates: true,
      allowed_updates: ['message', 'edited_message']
    });
    if (!ok) return res.status(500).send('setWebhook فشل');
    return res.status(200).send('تم ربط البوت: ' + url);
  }

  if (req.method !== 'POST') return res.status(200).json({ ok: true });

  const secretHeader = req.headers['x-telegram-bot-api-secret-token'];
  if (!SECRET || secretHeader !== SECRET) return res.status(401).json({ ok: false });

  let update = req.body;
  if (typeof update === 'string') { try { update = JSON.parse(update); } catch (e) { update = null; } }
  try {
    await handleUpdate(update);
  } catch (e) {
    // مفيش رد للمستخدم هنا عشان مايتكررش؛ الأخطاء بتتسجل في لوج Vercel
    console.error('hackbot error', e && e.message);
  }
  return res.status(200).json({ ok: true });
};

module.exports._scanSite = scanSite;
