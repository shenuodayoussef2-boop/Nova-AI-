'use strict';
// عدّاد الرسايل اليومي بتوقيت القاهرة، مع وقت تجديد صريح.
// السبب: الدالة القديمة check_message_limit في قاعدة البيانات بتقفل الحساب أكتر من يوم
// من غير ما تقول امتى هيرجع. هنا العدّاد بيتحسب في السيرفر، وبيقول للمستخدم وقت التجديد بالظبط،
// وبيرجع لوحده لما اليوم بتوقيت القاهرة يتغير — من غير ما نعتمد على دالة مش شايفينها.
const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const FALLBACK_LIM = 20;
const KEY_DAY = 'sys_quota_day';
const KEY_USED = 'sys_quota_used';
// عدّاد الشهر: بيتحسب من نفس اللحظة اللي بنحسب فيها اليومي، عشان صفحة الاستخدام
// تعرض رقم حقيقي مش تخمين. مفاتيح منفصلة عشان اليومي ما يتلخبطش.
const KEY_MONTH = 'sys_month';
const KEY_MONTH_USED = 'sys_month_used';

function sbHeaders(extra) {
  return Object.assign({ apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY }, extra || {});
}

// تاريخ اليوم بتوقيت القاهرة 'YYYY-MM-DD'
function cairoDay(d) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(d || new Date());
  return parts; // en-CA gives YYYY-MM-DD
}

// الشهر بتوقيت القاهرة 'YYYY-MM'
function cairoMonth(d) { return cairoDay(d).slice(0, 7); }

// إزاحة القاهرة عن UTC في لحظة معينة (مصر فيها توقيت صيفي، فبنحسبها كل مرة)
function cairoOffsetMs(date) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo', hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
  });
  const p = {};
  dtf.formatToParts(date).forEach(x => { p[x.type] = x.value; });
  const asUtc = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute), Number(p.second));
  return asUtc - date.getTime();
}

// لحظة منتصف الليل الجاي بتوقيت القاهرة، كـ ISO في UTC
function cairoNextMidnight(d) {
  const now = d || new Date();
  const [y, m, dd] = cairoDay(now).split('-').map(Number);
  const naive = Date.UTC(y, m - 1, dd + 1, 0, 0, 0);
  // مرتين: التوقيت الصيفي في مصر بيتغير عند منتصف الليل، فبنصحح بعد أول تقدير
  let guess = new Date(naive - cairoOffsetMs(now));
  guess = new Date(naive - cairoOffsetMs(guess));
  return guess.toISOString();
}

// بيقرأ وبيرجع الحالة كمان، عشان لو القراءة فشلت نعرف ليه (تشخيص، من غير أي بيانات)
// userAuth: لو موجود بنقرأ بتوكن المستخدم نفسه (الباقات وصفه هو)، لأن مفاتيح السيرفر
// مش معاها صلاحية على الجدولين دول. الذاكرة بتفضل بمفتاح السيرفر.
async function getJsonStatus(path, userAuth) {
  try {
    const headers = userAuth
      ? { apikey: PUBLISHABLE_KEY || SERVICE_KEY, Authorization: userAuth }
      : sbHeaders();
    const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, { headers: headers });
    let body = null;
    try { body = await r.json(); } catch (e) { body = null; }
    return { status: r.status, body: body };
  } catch (e) { return { status: 0, body: null }; }
}

// ============ بوابة الباسورد (مشتركة بين plan.js وchat.js وagent.js) ============
// الكوكي موقّع HMAC بمفتاح مشتق من SUPABASE_SERVICE_KEY (سر موجود في البيئة أصلاً).
// الباسورد: hash في جدول yovia_gate، أو SITE_PASSWORD من البيئة (له الأولوية).
const GATE_COOKIE = 'yovia_gate';
const GATE_MAX_AGE = 30 * 24 * 60 * 60; // ٣٠ يوم

function gateKey() {
  const base = String(process.env.GATE_SECRET || process.env.SUPABASE_SERVICE_KEY || '');
  if (!base) return Buffer.alloc(0);
  return crypto.createHash('sha256').update('yovia-gate-v1|' + base).digest();
}
function gateSig(exp) {
  return crypto.createHmac('sha256', gateKey()).update(String(exp)).digest('hex');
}
function gateCookieValue(req) {
  const raw = String((req && req.headers && req.headers.cookie) || '');
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i).trim() === GATE_COOKIE) return part.slice(i + 1).trim();
  }
  return '';
}
function gateCookieOk(req) {
  const v = gateCookieValue(req);
  const dot = v.lastIndexOf('.');
  if (dot <= 0) return false;
  const exp = v.slice(0, dot), sig = v.slice(dot + 1);
  const expNum = parseInt(exp, 10);
  if (!isFinite(expNum) || expNum <= Date.now()) return false;
  const want = gateSig(exp);
  const a = Buffer.from(sig), b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function gateCookieHeader() {
  const exp = Date.now() + GATE_MAX_AGE * 1000;
  return GATE_COOKIE + '=' + exp + '.' + gateSig(exp) + '; Path=/; Max-Age=' + GATE_MAX_AGE + '; HttpOnly; Secure; SameSite=Lax';
}
async function gateStoredHash() {
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/yovia_gate?id=eq.password&select=value&limit=1', { headers: sbHeaders() });
    const d = await r.json().catch(() => null);
    const row = Array.isArray(d) ? d[0] : null;
    return row ? String(row.value || '') : '';
  } catch (e) { return ''; }
}
async function gateConfigured() {
  if (process.env.SITE_PASSWORD) return true;
  return !!(await gateStoredHash());
}
function gateHashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const iter = 210000;
  const hash = crypto.pbkdf2Sync(String(password), Buffer.from(salt, 'hex'), iter, 32, 'sha256').toString('hex');
  return 'pbkdf2$' + iter + '$' + salt + '$' + hash;
}
function gateCheckPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iter = parseInt(parts[1], 10);
  if (!(iter > 1000)) return false;
  const want = Buffer.from(parts[3], 'hex');
  const got = crypto.pbkdf2Sync(String(password), Buffer.from(parts[2], 'hex'), iter, 32, 'sha256');
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
// للـAPI: لو البوابة متظبطة ومفيش كوكي صحيح، ارفض
async function gateBlocksApi(req) {
  if (!(await gateConfigured())) return false;
  return !gateCookieOk(req);
}

// المصدر الوحيد لحدود الرسائل: الكروت في الصفحة بتقرأ من هنا عن طريق /api/plan?action=limits،
// والعدّاد بيحسب من هنا كمان — فمستحيل يختلفوا. الشهري والسنوي ليهم أرقام مختلفة،
// ومفيش "غير محدود" في أي باقة.
const PLAN_LIMITS = {
  free: { monthly: 20, yearly: 20 },
  // السنوي = نفس الحد اليومي بتاع الشهري (كان ٤٠٠/٦٠٨ في السنة وده كان أقل من الشهري)
  go: { monthly: 50, yearly: 50 },
  pro: { monthly: 150, yearly: 150 },
  ultra: { monthly: 400, yearly: null } // null = مفيش حد يومي خالص (مش رقم كبير)
};
function limitFor(plan, period) {
  const p = String(plan || '').toLowerCase();
  const row = PLAN_LIMITS[p];
  if (!row) return null;
  const v = (period === 'yearly') ? row.yearly : row.monthly;
  return (v === null) ? null : v;
}
// الباقة دي مفتوحة (مفيش حد يومي) ولا لأ
function isUnlimited(plan, period) {
  const p = String(plan || '').toLowerCase();
  const row = PLAN_LIMITS[p];
  if (!row) return false;
  return ((period === 'yearly') ? row.yearly : row.monthly) === null;
}
function limitsMap() {
  const out = {};
  Object.keys(PLAN_LIMITS).forEach(k => { out[k.toUpperCase()] = { monthly: PLAN_LIMITS[k].monthly, yearly: PLAN_LIMITS[k].yearly }; });
  return out;
}

async function getPlanLimit(userId, userAuth) {
  // الباقة الفعلية هي اللي في yovia_subscriptions (نفس اللي شاشة الباقات بتقراه)،
  // ولما تنتهي بترجع FREE. عمود profiles.plan مش بيتحدّث عند التفعيل، فبيبقى FREE
  // لكل الناس — وده اللي كان بيخلي حساب GO يتحسبله حد FREE.
  // بنقرأ الباقة بمفتاح السيرفر الأول (نفس اللي شاشة الباقات بتستخدمه)، ولو مش متاح
  // بنقرأ بتوكن المستخدم — عشان RLS ما ترجّعش صف فاضي فنحسبه FREE غلط
  let sub = await getJsonStatus('yovia_subscriptions?select=plan,expires_at,period,activated_at&user_id=eq.' + encodeURIComponent(userId) + '&limit=1');
  if (!(Array.isArray(sub.body) && sub.body.length) && userAuth) {
    const subU = await getJsonStatus('yovia_subscriptions?select=plan,expires_at,period,activated_at&user_id=eq.' + encodeURIComponent(userId) + '&limit=1', userAuth);
    if (Array.isArray(subU.body) && subU.body.length) sub = subU;
  }
  const subRow = (Array.isArray(sub.body) && sub.body[0]) ? sub.body[0] : null;
  const prof = await getJsonStatus('profiles?select=plan&id=eq.' + encodeURIComponent(userId) + '&limit=1', userAuth);
  const profPlan = (Array.isArray(prof.body) && prof.body[0] && prof.body[0].plan) ? String(prof.body[0].plan) : '';
  let plan = '';
  let planSource = 'none';
  let expiresAt = null;
  if (subRow && subRow.plan) {
    expiresAt = subRow.expires_at || null;
    const live = !expiresAt || new Date(expiresAt) > new Date();
    plan = live ? String(subRow.plan) : 'free';
    planSource = live ? 'subscription' : 'subscription-expired';
  } else if (profPlan) {
    plan = profPlan;
    planSource = 'profile';
  }
  if (!plan) plan = 'free';
  const pl = await getJsonStatus('plans?select=daily_messages&code=eq.' + encodeURIComponent(plan) + '&limit=1', userAuth);
  const fromTable = (Array.isArray(pl.body) && pl.body[0] && pl.body[0].daily_messages) ? Number(pl.body[0].daily_messages) : null;
  // الفترة من صف الباقة: العمود period، ولو مش موجود بنستنتجها من طول المدة المدفوعة
  let period = (subRow && subRow.period === 'yearly') ? 'yearly' : 'monthly';
  // صف VIP (تاريخ انتهاء 2099) بيحتفظ بالفترة اللي اختارها هو، مش بنستنتجها من طول المدة
  const vipRow = !!(subRow && subRow.expires_at && new Date(subRow.expires_at).getUTCFullYear() >= 2090);
  if (!vipRow && subRow && subRow.activated_at && subRow.expires_at) {
    const span = (new Date(subRow.expires_at).getTime() - new Date(subRow.activated_at).getTime()) / 86400000;
    if (span > 200) period = 'yearly';
  }
  const unlimited = isUnlimited(plan, period);
  const fromMap = limitFor(plan, period);
  // أرقام الكروت هي المصدر: الرقم المنشور هو اللي المستخدم شايفه وبيتحسب عليه.
  // جدول الباقات بيتقرأ للتشخيص بس (table_says) عشان أي اختلاف يبان بدل ما يفضل مستخبي.
  // رسايل إضافية من دعوات الأصدقاء: رصيد بيتجمع في user_memory (sys_bonus_messages)
  // وبيتضاف على الحد اليومي. لو الرصيد صفر مفيش أي فرق.
  let bonus = 0;
  try {
    const b = await getJsonStatus('user_memory?user_id=eq.' + encodeURIComponent(userId) + '&key=eq.sys_bonus_messages&select=key,value&limit=1');
    const br = (Array.isArray(b.body) && b.body[0]) ? b.body[0] : null;
    // لازم نتأكد إن الصف هو صف المكافأة نفسه، مش أي صف رجع من الاستعلام
    bonus = (br && String(br.key || '') === 'sys_bonus_messages') ? (parseInt(String(br.value || '0'), 10) || 0) : 0;
  } catch (e) { bonus = 0; }
  const baseLim = unlimited ? null : (fromMap || FALLBACK_LIM);
  const lim = (baseLim == null) ? null : (baseLim + bonus);
  const source = unlimited ? 'code-map-unlimited' : (fromMap ? 'code-map' : 'fallback');
  return {
    plan: String(plan).toUpperCase(), lim: lim, source: source, period: period, unlimited: unlimited,
    plan_source: planSource, expires_at: vipRow ? null : expiresAt,
    table_says: (isFinite(fromTable) && fromTable > 0) ? fromTable : null,
    read_status: { profiles: prof.status, plans: pl.status, subscriptions: sub.status }
  };
}

async function readState(userId) {
  const rows = (await getJsonStatus('user_memory?select=key,value&user_id=eq.' + encodeURIComponent(userId) +
    '&key=in.(' + KEY_DAY + ',' + KEY_USED + ',' + KEY_MONTH + ',' + KEY_MONTH_USED + ')&limit=8')).body;
  const out = { day: '', used: 0, month: '', monthUsed: 0 };
  (Array.isArray(rows) ? rows : []).forEach(r => {
    if (r.key === KEY_DAY) out.day = String(r.value || '');
    if (r.key === KEY_USED) out.used = parseInt(String(r.value || '0'), 10) || 0;
    if (r.key === KEY_MONTH) out.month = String(r.value || '');
    if (r.key === KEY_MONTH_USED) out.monthUsed = parseInt(String(r.value || '0'), 10) || 0;
  });
  return out;
}

async function writeState(userId, day, used, month, monthUsed) {
  try {
    const now = new Date().toISOString();
    const rows = [
      { user_id: userId, key: KEY_DAY, value: day, updated_at: now },
      { user_id: userId, key: KEY_USED, value: String(used), updated_at: now }
    ];
    if (month) {
      rows.push({ user_id: userId, key: KEY_MONTH, value: month, updated_at: now });
      rows.push({ user_id: userId, key: KEY_MONTH_USED, value: String(monthUsed || 0), updated_at: now });
    }
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
      method: 'POST',
      headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(rows)
    });
    return r.ok;
  } catch (e) { return false; }
}

// بيقرأ العدّاد ويخصم رسالة لو مسموح. بيرجع دايماً reset_at عشان الشات يعرض وقت التجديد.
async function checkQuota(userId, userAuth) {
  const resetAt = cairoNextMidnight();
  if (!SUPABASE_URL || !SERVICE_KEY || !userId) {
    return { ok: true, plan: 'FREE', lim: FALLBACK_LIM, remaining: FALLBACK_LIM, used: 0, reset_at: resetAt, degraded: true };
  }
  const pl = await getPlanLimit(userId, userAuth);
  const plan = pl.plan, lim = pl.lim;
  const today = cairoDay();
  const month = cairoMonth();
  const st = await readState(userId);
  let used = (st.day === today) ? st.used : 0; // يوم جديد = عدّاد جديد، ده التجديد نفسه
  let monthUsed = (st.month === month) ? st.monthUsed : 0; // شهر جديد = عدّاد شهر جديد
  if (monthUsed < used) monthUsed = used; // عدّاد الشهر بدأ بعد اليومي: منعرضش رقم أقل من النهارده
  const unlimited = !!pl.unlimited;
  if (!unlimited && used >= lim) {
    return { ok: false, plan: plan, lim: lim, lim_set: true, unlimited: false, remaining: 0, used: used, month: month, month_used: monthUsed, month_limit: null, reset_at: resetAt, limit_source: pl.source, period: pl.period, plan_source: pl.plan_source, expires_at: pl.expires_at, table_says: pl.table_says };
  }
  used += 1;
  monthUsed += 1;
  const saved = await writeState(userId, today, used, month, monthUsed);
  if (!saved) {
    // لو الحفظ فشل منسمحش بالرسالة: من غير عدّاد مش عارفين نحسب
    return { ok: false, plan: plan, lim: lim, remaining: 0, used: used, reset_at: resetAt, error: 'quota store failed' };
  }
  return { ok: true, plan: plan, lim: unlimited ? null : lim, lim_set: !unlimited, unlimited: unlimited, remaining: unlimited ? null : Math.max(0, lim - used), used: used, month: month, month_used: monthUsed, month_limit: null, reset_at: resetAt, limit_source: pl.source, period: pl.period, plan_source: pl.plan_source, expires_at: pl.expires_at, table_says: pl.table_says };
}

// رجوع خطوة لورا: بنستخدمها لما الطلب يفشل بعد الخصم (مش منطقي يتحسب على المستخدم)
async function refundQuota(userId) {
  if (!SUPABASE_URL || !SERVICE_KEY || !userId) return false;
  try {
    const today = cairoDay();
    const month = cairoMonth();
    const st = await readState(userId);
    if (st.day !== today) return true; // عدّاد يوم تاني، مفيش حاجة نرجّعها
    const used = Math.max(0, st.used - 1);
    const monthUsed = Math.max(0, st.monthUsed - 1);
    return await writeState(userId, today, used, month, monthUsed);
  } catch (e) { return false; }
}

// للقراءة بس، من غير خصم (شاشة الحالة / فتح المحادثة من جديد)
async function peekQuota(userId, userAuth) {
  const resetAt = cairoNextMidnight();
  if (!SUPABASE_URL || !SERVICE_KEY || !userId) {
    return { ok: true, plan: 'FREE', lim: FALLBACK_LIM, remaining: FALLBACK_LIM, used: 0, reset_at: resetAt, degraded: true };
  }
  const pl = await getPlanLimit(userId, userAuth);
  const plan = pl.plan, lim = pl.lim;
  const today = cairoDay();
  const month = cairoMonth();
  const st = await readState(userId);
  const used = (st.day === today) ? st.used : 0;
  const monthUsed = Math.max((st.month === month) ? st.monthUsed : 0, used);
  const unlimited = !!pl.unlimited;
  return {
    ok: unlimited ? true : (used < lim), plan: plan, lim: unlimited ? null : lim, lim_set: !unlimited, unlimited: unlimited,
    remaining: unlimited ? null : Math.max(0, lim - used), used: used,
    month: month, month_used: monthUsed, month_limit: null,
    reset_at: resetAt, limit_source: pl.source, period: pl.period, plan_source: pl.plan_source, expires_at: pl.expires_at,
    table_says: pl.table_says, read_status: pl.read_status
  };
}

// '١٢:٠٠ ص' بتوقيت القاهرة
function resetLabel(iso) {
  try {
    return new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  } catch (e) { return ''; }
}

// رسالة الحد: بتقول نوع الحد ووقت التجديد بالظبط (مش 'بكرة' ومش 'بعد منتصف الليل')
function limitMessage(q) {
  const when = resetLabel(q.reset_at);
  const head = (String(q.plan).toUpperCase() === 'FREE')
    ? 'خلص حدك اليومي المجاني (' + q.lim + ' رسالة).'
    : 'خلص حد رسايلك اليومي على باقة ' + String(q.plan).toUpperCase() + ' (' + q.lim + ' رسالة).';
  return head + ' هيرجع تلقائيًا الساعة ' + when + ' بتوقيت القاهرة، والمحادثة دي هتشتغل تاني لوحدها. تقدر تشترك دلوقتي أو تبدأ محادثة جديدة.';
}

// ============================================================
// مواقع المستخدمين المنشورة (/s/<slug>)
// كل موقع صف واحد في user_memory بمفتاح sys_site_<slug>، والقيمة JSON:
// {slug,title,prompt,html,created,updated}
// الصفحة العامة بتقرا الصف ده بمفتاح السيرفر وبترجع HTML بس — من غير أي بيانات
// عن صاحب الموقع ولا أي حاجة تانية من حسابه. البادئة sys_ مقصودة عشان قائمة
// ذاكرة المستخدم في الشات بتستثني مفاتيح sys_ فمش هتتلخبط.
// الكود هنا في نفس الملف مش في ملف جديد: خطة Vercel المجانية محدودة بعدد دوال api/.
// ============================================================
const crypto = require('crypto');
const SITE_KEY_PREFIX = 'sys_site_';
const SITE_SLUG_RE = /^[a-z0-9]{8}$/;
const SITE_MAX_HTML = 400000;
// مزايا كل باقة (التوزيع اللي صاحب المنتج وافق عليه بالحرف، 18 ديسمبر):
// FREE: ٢٠ رسالة + شات عادي، من غير مواقع ومن غير تذكيرات.
// GO: ملفات PDF/Word/Excel + ٣ مواقع + تذكيرات.
// PRO: ١٠ مواقع + ذاكرة يوفيا + مهام مجدولة.
// ULTRA: مواقع غير محدودة + كل المميزات + الرد بالصوت.
// المميزات دي كلها مبنية ومفروضة على السيرفر. أي ميزة مش مبنية مبتتحطشش هنا
// (زي «أولوية في الرد» و«أقوى موديل») — مفيش إعلان عن حاجة مش موجودة.
const PLAN_FEATURES = {
  FREE:  { sites: 0,    files: false, reminders: false, schedules: false, memory: false, voice: false },
  GO:    { sites: 3,    files: true,  reminders: true,  schedules: false, memory: false, voice: false },
  PRO:   { sites: 10,   files: true,  reminders: true,  schedules: true,  memory: true,  voice: false },
  ULTRA: { sites: null, files: true,  reminders: true,  schedules: true,  memory: true,  voice: true }
};
function featureFor(plan) {
  const p = String(plan || 'FREE').toUpperCase();
  return PLAN_FEATURES[p] || PLAN_FEATURES.FREE;
}
// ذاكرة يوفيا ميزة مدفوعة: مصدر واحد للحقيقة هو PLAN_FEATURES (PRO و ULTRA بس)
function memoryAllowed(plan) { return featureFor(plan).memory === true; }
// حدود عدد المواقع لكل باقة. null = بلا حد.
const SITE_LIMITS = { FREE: 0, GO: 3, PRO: 10, ULTRA: null };
// رسالة الترقية: جملة واحدة تطلع للمستخدم زي ما هي (مش تعليمات للموديل،
// عشان الموديل ما يلزقهاش في الرد حرفيًا)
function upgradeNote(feature, plan) {
  const F = featureFor(plan);
  if (F[feature] === null || F[feature] === true) return '';
  if (F[feature]) return '';
  const where = { sites: 'GO أو أعلى (٣ مواقع)', files: 'GO أو أعلى', reminders: 'GO أو أعلى', schedules: 'PRO أو أعلى', memory: 'PRO أو أعلى', voice: 'ULTRA' };
  const name = { sites: 'المواقع', files: 'ملفات PDF وWord وExcel', reminders: 'التذكيرات', schedules: 'المهام المجدولة', memory: 'ذاكرة يوفيا', voice: 'الرد بالصوت' };
  return 'ميزة ' + (name[feature] || feature) + ' مش متاحة في باقة ' + String(plan || 'FREE').toUpperCase()
    + '. بتبدأ من باقة ' + (where[feature] || 'أعلى')
    + '، وتقدر تترقّى من «الاشتراكات والباقات» في القائمة الجانبية.';
}

function siteLimitFor(plan) {
  const p = String(plan || 'FREE').toUpperCase();
  return Object.prototype.hasOwnProperty.call(SITE_LIMITS, p) ? SITE_LIMITS[p] : SITE_LIMITS.FREE;
}
// حد المواقع الحقيقي جاي من مزايا الباقة، عشان مصدر واحد
function siteLimitForPlan(plan) { return featureFor(plan).sites; }

// الصفحة لازم تكون كاملة: بداية HTML ونهاية </html>. الكود المقطوع (حد التوكنز)
// بيترفض بدل ما يتنشر ويطلع للمستخدم لينك بصفحة ناقصة.
// فحص جودة الصفحة المولّدة: مش بننشر صفحة ناقصة أو فيها زرار بلا وظيفة.
// بيرجع ليستة بالناقص (بالعربي) عشان الموديل يبنيها تاني، أو [] لو الصفحة كاملة.
// الفورم اللي مالوش باك-إند حقيقي: بنكتب جنبه بصراحة إنه مش بيجمع طلبات،
// عشان محدش يفكر إن رسالة وصلت لحد. الكلام ده بيتحط تلقائي وقت النشر.
const FORM_HONEST_NOTE_RE = /(مش بيبعت|مش بيتبعت|مش بيجمع|لا يرسل|لا يتم الإرسال|للعرض فقط|نموذج توضيحي|demo only|does not send|not connected)/i;
const FORM_HONEST_NOTE_HTML = '<p style="margin:10px 0 0;font-size:13px;line-height:1.7;opacity:.72">' +
  'الفورم ده للعرض بس — مش بيبعت طلبات فعليًا لحد ما يتربط بخدمة استقبال. ' +
  'لو محتاج توصلك الرسايل بجد، ابعت على بيانات التواصل المكتوبة فوق.</p>';

function siteQualityProblems(html, opts) {
  const h = String(html || '');
  // صفحة تطبيق (لوجين/تسجيل/داشبورد/شات/حجز): مطلوب منها فورم شغال، مش ٣ أقسام ولينكات تمرير
  const appPage = !!(opts && opts.app);
  const low = h.toLowerCase();
  const missing = [];
  if (!/<meta[^>]+name=["']?viewport/i.test(h)) missing.push('وسم viewport للموبايل');
  if (!/<(header|nav)[\s>]/i.test(h)) missing.push('هيدر/ناف بار');
  if (!/<footer[\s>]/i.test(h)) missing.push('فوتر');
  if (!/<script[\s>]/i.test(h)) missing.push('جافاسكريبت حقيقي');
  // الأقسام بتتحسب بأكتر من شكل: <section> أو div/section بكلمة section في الكلاس،
  // عشان الصفحات الكويسة اللي بتستخدم div متترفضش غلط
  const sectionTags = (h.match(/<section[\s>]/gi) || []).length;
  const sectionClasses = (h.match(/class=["'][^"']*\b(section|sec)\b/gi) || []).length;
  const sections = Math.max(sectionTags, sectionClasses);
  if (sections < (appPage ? 1 : 3)) missing.push((appPage ? 'قسم واحد على الأقل' : '٣ أقسام على الأقل') + ' (عندك ' + sections + ')');
  if (!/@media/i.test(h)) missing.push('تصميم متجاوب (@media للموبايل)');
  if (/\[\s*ضع\s|ضع العنوان هنا|ضع رقم التواصل هنا|lorem ipsum|TODO/i.test(h)) missing.push('مفيش placeholders — لازم محتوى حقيقي');
  if (/<button/i.test(h) && !/(addEventListener|onclick\s*=|onchange\s*=)/i.test(h)) missing.push('الأزرار لازم يكون ليها وظيفة بجافاسكريبت');
  if (/<form/i.test(h) && !/(addEventListener|onsubmit\s*=|preventDefault)/i.test(h)) missing.push('الفورم لازم يشتغل (منع الإرسال + رسالة نجاح)');
  // الفورم من غير باك-إند حقيقي لازم يقول ده بصراحة، مش يعرض «تم الإرسال» وخلاص
  const formHasBackend = /<form[^>]+action=["']https?:/i.test(h) || /fetch\(\s*["'][^"']*\/api\//i.test(h);
  if (/<form/i.test(h) && !formHasBackend && !FORM_HONEST_NOTE_RE.test(h)) missing.push('الفورم لازم يوضّح إنه مش بيبعت طلبات فعليًا (أو يتشال)');
  if (!appPage && !/(<a[^>]+href=["']#|scroll-behavior|scrollIntoView)/i.test(h)) missing.push('روابط/تمرير شغال بين الأقسام');
  return missing;
}

function isCompletePage(html) {
  const h = String(html || '');
  return h.length >= 200 && /<(html|body)[\s>]/i.test(h) && /<\/html\s*>/i.test(h);
}

function parseSiteRow(row) {
  if (!row) return null;
  let v = null;
  try { v = JSON.parse(String(row.value || '')); } catch (e) { return null; }
  if (!v || !v.html) return null;
  return {
    slug: String(v.slug || String(row.key || '').replace(SITE_KEY_PREFIX, '')),
    title: String(v.title || 'موقع'),
    prompt: String(v.prompt || ''),
    html: String(v.html),
    created: String(v.created || ''),
    updated: String(v.updated || row.updated_at || '')
  };
}

async function listSites(userId) {
  if (!userId || !SUPABASE_URL || !SERVICE_KEY) return [];
  const r = await getJsonStatus('user_memory?user_id=eq.' + encodeURIComponent(userId) +
    '&key=like.' + SITE_KEY_PREFIX + '*&select=key,value,updated_at&order=updated_at.desc&limit=100');
  const rows = Array.isArray(r.body) ? r.body : [];
  return rows.map(parseSiteRow).filter(Boolean);
}

// للصفحة العامة: بالـ slug بس، من غير ما نعرف صاحب الموقع
async function getSite(slug) {
  slug = String(slug || '').toLowerCase();
  if (!SITE_SLUG_RE.test(slug) || !SUPABASE_URL || !SERVICE_KEY) return null;
  const r = await getJsonStatus('user_memory?key=eq.' + encodeURIComponent(SITE_KEY_PREFIX + slug) + '&select=key,value&limit=1');
  const rows = Array.isArray(r.body) ? r.body : [];
  return parseSiteRow(rows[0]);
}

async function siteSlugTaken(slug) {
  const r = await getJsonStatus('user_memory?key=eq.' + encodeURIComponent(SITE_KEY_PREFIX + slug) + '&select=user_id&limit=1');
  return Array.isArray(r.body) && r.body.length > 0;
}

async function newSiteSlug() {
  for (let i = 0; i < 6; i++) {
    const s = crypto.randomBytes(6).toString('hex').slice(0, 8);
    if (!(await siteSlugTaken(s))) return s;
  }
  return crypto.randomBytes(8).toString('hex').slice(0, 8);
}

async function writeSite(userId, site) {
  if (!userId || !SUPABASE_URL || !SERVICE_KEY) return false;
  const now = new Date().toISOString();
  const value = JSON.stringify({
    slug: site.slug,
    title: String(site.title || 'موقع').slice(0, 100),
    prompt: String(site.prompt || '').slice(0, 1000),
    html: String(site.html || ''),
    created: site.created || now,
    updated: now
  });
  if (value.length > SITE_MAX_HTML) return false;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
      method: 'POST',
      headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ user_id: userId, key: SITE_KEY_PREFIX + site.slug, value: value, updated_at: now })
    });
    return r.ok;
  } catch (e) { return false; }
}

async function deleteSite(userId, slug) {
  if (!userId || !SITE_SLUG_RE.test(String(slug || '')) || !SUPABASE_URL || !SERVICE_KEY) return false;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?user_id=eq.' + encodeURIComponent(userId) +
      '&key=eq.' + encodeURIComponent(SITE_KEY_PREFIX + slug), { method: 'DELETE', headers: sbHeaders({ Prefer: 'return=minimal' }) });
    return r.ok;
  } catch (e) { return false; }
}

function siteUrl(host, slug) {
  const h = String(host || '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  return 'https://' + h + '/s/' + slug;
}

// المستخدم بيكتب اسم الموقع أو اللينك أو جزء منه، مش لازم الـ slug بالظبط
function findSite(sites, needle) {
  const n = String(needle || '').trim().toLowerCase();
  if (!n) return null;
  const list = Array.isArray(sites) ? sites : [];
  const bySlug = list.find(s => s.slug === n);
  if (bySlug) return bySlug;
  const byUrl = list.find(s => n.indexOf(s.slug) !== -1);
  if (byUrl) return byUrl;
  const exactTitle = list.find(s => s.title.toLowerCase() === n);
  if (exactTitle) return exactTitle;
  return list.find(s => s.title.toLowerCase().indexOf(n) !== -1 || n.indexOf(s.title.toLowerCase()) !== -1) || null;
}

// الباقة الفعلية للمواقع: من yovia_subscriptions زي صفحة الباقات، والمنتهية = FREE
async function planFor(userId, authHeader) {
  if (!userId) return 'FREE';
  const q = 'yovia_subscriptions?select=plan,expires_at&user_id=eq.' + encodeURIComponent(userId) + '&limit=1';
  let r = await getJsonStatus(q);
  let rows = Array.isArray(r.body) ? r.body : [];
  if (!rows.length && authHeader) {
    r = await getJsonStatus(q, authHeader);
    rows = Array.isArray(r.body) ? r.body : [];
  }
  const row = rows[0];
  if (!row || !row.plan) return 'FREE';
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return 'FREE';
  return String(row.plan).toUpperCase();
}

// نشر موقع جديد: بيحترم حد الباقة. التعديل مش بيمر من هنا فمش بياخد مكان.
async function publishNew(userId, authHeader, opts) {
  const html = String((opts && opts.html) || '');
  if (!isCompletePage(html)) return { ok: false, reason: 'html' };
  const plan = await planFor(userId, authHeader);
  const lim = featureFor(plan).sites;
  const sites = await listSites(userId);
  if (lim !== null && sites.length >= lim) {
    return { ok: false, reason: 'limit', plan: plan, lim: lim, count: sites.length };
  }
  const slug = await newSiteSlug();
  const ok = await writeSite(userId, { slug: slug, title: opts && opts.title, prompt: opts && opts.prompt, html: html });
  if (!ok) return { ok: false, reason: 'save', plan: plan, lim: lim, count: sites.length };
  return { ok: true, slug: slug, plan: plan, lim: lim, count: sites.length + 1 };
}

// بديل التخزين: الصفحة بتتقدم في أوريجن معزول (sandbox)، فـ localStorage بيرمي خطأ
// وممكن يكسر كود الصفحة. بنحط بديل في الذاكرة قبل أي سكربت في الصفحة.
const SITE_STORAGE_SHIM =
  '<script>(function(){try{var m={};var s={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},' +
  'setItem:function(k,v){m[String(k)]=String(v)},removeItem:function(k){delete m[String(k)]},clear:function(){m={}},' +
  'key:function(i){var ks=Object.keys(m);return i<ks.length?ks[i]:null}};' +
  'try{Object.defineProperty(s,"length",{get:function(){return Object.keys(m).length}})}catch(e){}' +
  'try{Object.defineProperty(window,"localStorage",{configurable:true,get:function(){return s}})}catch(e){}' +
  'try{Object.defineProperty(window,"sessionStorage",{configurable:true,get:function(){return s}})}catch(e){}}catch(e){}})();</script>';

// فورم من غير باك-إند حقيقي: نكتب جنبه إنه مش بيبعت (لو الموديل مكتبهوش بنفسه).
// بتتطبق وقت النشر ووقت العرض، فالمواقع القديمة اللي اتنشرت قبل كده بتتصحح لوحدها.
function ensureFormHonestNote(html) {
  const out = String(html || '');
  if (!/<form/i.test(out)) return out;
  const hasBackend = /<form[^>]+action=["']https?:/i.test(out) || /fetch\(\s*["'][^"']*\/api\//i.test(out);
  if (hasBackend || FORM_HONEST_NOTE_RE.test(out)) return out;
  return out.replace(/<form[^>]*>/i, function (m) { return m + FORM_HONEST_NOTE_HTML; });
}

function prepareSiteHtml(html) {
  let out = String(html || '');
  if (!/<meta[^>]+charset/i.test(out.slice(0, 3000))) {
    if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, function (m) { return m + '<meta charset="utf-8">'; });
    else out = '<meta charset="utf-8">' + out;
  }
  if (!/<meta[^>]+name=["']?viewport/i.test(out.slice(0, 3000)) && /<head[^>]*>/i.test(out)) {
    out = out.replace(/<head[^>]*>/i, function (m) { return m + '<meta name="viewport" content="width=device-width,initial-scale=1">'; });
  }
  out = ensureFormHonestNote(out);
  if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, function (m) { return m + SITE_STORAGE_SHIM; });
  else if (/<html[^>]*>/i.test(out)) out = out.replace(/<html[^>]*>/i, function (m) { return m + '<head>' + SITE_STORAGE_SHIM + '</head>'; });
  else out = SITE_STORAGE_SHIM + out;
  return out;
}

function siteNotFoundHtml() {
  return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>الصفحة مش موجودة — Yovia</title><style>' +
    'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0f1116;color:#e8eaf0;' +
    'font-family:Cairo,system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;text-align:center;padding:24px}' +
    'h1{font-size:22px;margin:0 0 10px}p{opacity:.7;margin:0 0 18px;font-size:15px}' +
    'a{color:#7aa2ff;text-decoration:none;font-weight:600}</style></head><body><div>' +
    '<h1>الصفحة مش موجودة</h1><p>اللينك ده مش شغال، أو صاحبه مسح الموقع.</p>' +
    '<a href="/">افتح Yovia</a></div></body></html>';
}

// الصفحة العامة: بترجع {status, body} بس، والهيدرز بتتظبط في api/plan.js
async function publicSitePage(slug) {
  let site = null;
  try { site = await getSite(slug); } catch (e) { site = null; }
  if (!site) return { status: 404, body: siteNotFoundHtml() };
  return { status: 200, body: prepareSiteHtml(site.html) };
}

// ============================================================
// المهام المجدولة والتذكيرات (كلها في user_memory، مفتاح sys_job_<id>)
// {id, kind:'task'|'reminder', text, cadence:{type:'daily'|'weekly'|'once', hour, minute, weekday, at},
//  next_run, status:'active'|'paused', created, last_run, last_result, seen:bool}
// الرنر مش مربوط بمُشغّل معيّن: نفس الدالة بتتنادى من cron-job.org أو من cron فيرشل
// أو من التطبيق نفسه لما يفتح (catch-up)، فالتبديل بينهم إعدادات مش إعادة بناء.
// ============================================================
const JOB_KEY = 'sys_job_';
const JOB_MAX = 30;

function jobId() { return crypto.randomBytes(4).toString('hex'); }

function parseJob(row) {
  if (!row) return null;
  let v = null;
  try { v = JSON.parse(String(row.value || '')); } catch (e) { return null; }
  if (!v || !v.text) return null;
  return {
    id: String(v.id || String(row.key || '').replace(JOB_KEY, '')),
    kind: v.kind === 'reminder' ? 'reminder' : 'task',
    text: String(v.text),
    cadence: v.cadence || { type: 'once', at: v.next_run || '' },
    next_run: String(v.next_run || ''),
    status: (v.status === 'paused' || v.status === 'done') ? v.status : 'active',
    created: String(v.created || ''),
    last_run: String(v.last_run || ''),
    last_result: String(v.last_result || ''),
    seen: v.seen !== false
  };
}

async function listJobs(userId) {
  if (!userId || !SUPABASE_URL || !SERVICE_KEY) return [];
  const r = await getJsonStatus('user_memory?user_id=eq.' + encodeURIComponent(userId) +
    '&key=like.' + JOB_KEY + '*&select=key,value&order=updated_at.desc&limit=' + JOB_MAX);
  const rows = Array.isArray(r.body) ? r.body : [];
  return rows.map(parseJob).filter(Boolean);
}

async function saveJob(userId, job) {
  if (!userId || !SUPABASE_URL || !SERVICE_KEY || !job || !job.id) return false;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
      method: 'POST',
      headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        user_id: userId, key: JOB_KEY + job.id, updated_at: new Date().toISOString(),
        value: JSON.stringify({
          id: job.id, kind: job.kind, text: job.text, cadence: job.cadence,
          next_run: job.next_run, status: job.status, created: job.created || new Date().toISOString(),
          last_run: job.last_run || '', last_result: job.last_result || '', seen: job.seen !== false
        })
      })
    });
    return r.ok;
  } catch (e) { return false; }
}

async function deleteJob(userId, id) {
  if (!userId || !/^[a-z0-9]{6,12}$/.test(String(id || '')) || !SUPABASE_URL || !SERVICE_KEY) return false;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?user_id=eq.' + encodeURIComponent(userId) +
      '&key=eq.' + encodeURIComponent(JOB_KEY + id), { method: 'DELETE', headers: sbHeaders({ Prefer: 'return=minimal' }) });
    return r.ok;
  } catch (e) { return false; }
}

// لحظة بتوقيت القاهرة كـ Date (مصر فيها توقيت صيفي فبنحسب الإزاحة كل مرة)
function cairoAt(y, m, d, hour, minute) {
  const naive = Date.UTC(y, m - 1, d, hour, minute, 0);
  let guess = new Date(naive - cairoOffsetMs(new Date(naive)));
  guess = new Date(naive - cairoOffsetMs(guess));
  return guess;
}
function cairoNowParts(d) {
  const p = {};
  new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Cairo', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', weekday: 'short'
  }).formatToParts(d || new Date()).forEach(x => { p[x.type] = x.value; });
  const dows = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), hh: Number(p.hour) % 24, mm: Number(p.minute), dow: dows[p.weekday] == null ? 0 : dows[p.weekday] };
}

// الحساب الجاي للمهمة (بتوقيت القاهرة). لو النوع once بيرجع نفس الوقت المحفوظ.
function nextRunFor(cadence, from) {
  const now = from ? new Date(from) : new Date();
  const c = cadence || {};
  if (c.type === 'once') {
    const at = new Date(String(c.at || ''));
    return isFinite(at.getTime()) ? at.toISOString() : '';
  }
  const hour = Math.max(0, Math.min(23, Number(c.hour == null ? 8 : c.hour)));
  const minute = Math.max(0, Math.min(59, Number(c.minute == null ? 0 : c.minute)));
  const nowP = cairoNowParts(now);
  for (let add = 0; add < 40; add++) {
    const base = new Date(Date.UTC(nowP.y, nowP.m - 1, nowP.d + add));
    const y = base.getUTCFullYear(), m = base.getUTCMonth() + 1, d = base.getUTCDate();
    const cand = cairoAt(y, m, d, hour, minute);
    if (cand.getTime() <= now.getTime()) continue;
    if (c.type === 'weekly') {
      const wd = cairoNowParts(cand).dow;
      if (wd !== Number(c.weekday == null ? 6 : c.weekday)) continue;
    }
    if (c.type === 'monthly') {
      const md = Number(c.monthday == null ? 1 : c.monthday);
      if (cairoNowParts(cand).d !== md) continue;
    }
    return cand.toISOString();
  }
  return '';
}

// المهام اللي وقتها جه. userId فاضي = كل المستخدمين (للرنر بمفتاح السر)
async function dueJobs(userId, nowIso, limit) {
  const now = nowIso ? new Date(nowIso) : new Date();
  let rows = [];
  if (userId) {
    const r = await getJsonStatus('user_memory?user_id=eq.' + encodeURIComponent(userId) + '&key=like.' + JOB_KEY + '*&select=user_id,key,value&limit=' + JOB_MAX);
    rows = Array.isArray(r.body) ? r.body : [];
  } else {
    if (!SUPABASE_URL || !SERVICE_KEY) return [];
    const r = await getJsonStatus('user_memory?key=like.' + JOB_KEY + '*&select=user_id,key,value&limit=200');
    rows = Array.isArray(r.body) ? r.body : [];
  }
  const out = [];
  for (const row of rows) {
    const job = parseJob(row);
    if (!job || job.status !== 'active') continue;
    const at = new Date(job.next_run).getTime();
    if (!isFinite(at) || at > now.getTime()) continue;
    out.push(Object.assign({ user_id: row.user_id }, job));
    if (out.length >= (limit || 20)) break;
  }
  return out;
}

module.exports = { checkQuota, peekQuota, refundQuota, ensureFormHonestNote, gateCookieOk, gateCookieHeader, gateConfigured, gateStoredHash, gateHashPassword, gateCheckPassword, gateBlocksApi, GATE_MAX_AGE, FORM_HONEST_NOTE_HTML, limitsMap, limitFor, isUnlimited, cairoDay, cairoMonth, cairoNextMidnight, cairoOffsetMs, resetLabel, limitMessage, KEY_DAY, KEY_USED, KEY_MONTH, KEY_MONTH_USED,
  // مواقع المستخدمين
  // المهام المجدولة
  siteQualityProblems,
  PLAN_FEATURES, featureFor, upgradeNote, memoryAllowed, siteLimitForPlan,
  JOB_KEY, jobId, parseJob, listJobs, saveJob, deleteJob, nextRunFor, dueJobs, cairoNowParts,
  SITE_LIMITS, siteLimitFor, isCompletePage, parseSiteRow, listSites, getSite, writeSite, deleteSite, siteUrl, findSite, planFor, publishNew, prepareSiteHtml, publicSitePage };
