// جدول أسعار الباقات بوقت تحويل: قبل الوقت ده الأسعار القديمة، وبعده الجديدة.
// المصدر الوحيد للحقيقة — السيرفر والواجهة بيقروا من نفس الأرقام دي (الواجهة عندها نسخة مطابقة
// للعرض الأول، وبتتزامن مع السيرفر من action=limits).
const CUTOVER_AT = '2027-01-04T19:10:00+02:00';
const CUTOVER_MS = Date.parse(CUTOVER_AT);

const BEFORE = {
  FREE: { monthly: 0, yearly: 0 },
  GO: { monthly: 29, yearly: 300 },
  PRO: { monthly: 59, yearly: 600 },
  ULTRA: { monthly: 100, yearly: 1000 }
};
const AFTER = {
  FREE: { monthly: 0, yearly: 0 },
  GO: { monthly: 35, yearly: 350 },
  PRO: { monthly: 69, yearly: 700 },
  ULTRA: { monthly: 119, yearly: 1200 }
};

function nowMs(override) {
  return (typeof override === 'number' && isFinite(override)) ? override : Date.now();
}
function table(override) {
  return nowMs(override) >= CUTOVER_MS ? AFTER : BEFORE;
}
function priceFor(plan, period, override) {
  const row = table(override)[String(plan || '').toUpperCase()];
  if (!row) return null;
  return period === 'yearly' ? row.yearly : row.monthly;
}

module.exports = { CUTOVER_AT, CUTOVER_MS, BEFORE, AFTER, table, priceFor, nowMs };
