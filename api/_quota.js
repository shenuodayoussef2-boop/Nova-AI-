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

// المصدر الوحيد لحدود الرسائل: الكروت في الصفحة بتقرأ من هنا عن طريق /api/plan?action=limits،
// والعدّاد بيحسب من هنا كمان — فمستحيل يختلفوا. الشهري والسنوي ليهم أرقام مختلفة،
// ومفيش "غير محدود" في أي باقة.
const PLAN_LIMITS = {
  free: { monthly: 20, yearly: 20 },
  go: { monthly: 50, yearly: 400 },
  pro: { monthly: 150, yearly: 608 },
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
  if (subRow && subRow.activated_at && subRow.expires_at) {
    const span = (new Date(subRow.expires_at).getTime() - new Date(subRow.activated_at).getTime()) / 86400000;
    if (span > 200) period = 'yearly';
  }
  const unlimited = isUnlimited(plan, period);
  const fromMap = limitFor(plan, period);
  // أرقام الكروت هي المصدر: الرقم المنشور هو اللي المستخدم شايفه وبيتحسب عليه.
  // جدول الباقات بيتقرأ للتشخيص بس (table_says) عشان أي اختلاف يبان بدل ما يفضل مستخبي.
  const lim = unlimited ? null : (fromMap || FALLBACK_LIM);
  const source = unlimited ? 'code-map-unlimited' : (fromMap ? 'code-map' : 'fallback');
  return {
    plan: String(plan).toUpperCase(), lim: lim, source: source, period: period, unlimited: unlimited,
    plan_source: planSource, expires_at: expiresAt,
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

module.exports = { checkQuota, peekQuota, limitsMap, limitFor, isUnlimited, cairoDay, cairoMonth, cairoNextMidnight, cairoOffsetMs, resetLabel, limitMessage, KEY_DAY, KEY_USED, KEY_MONTH, KEY_MONTH_USED };
