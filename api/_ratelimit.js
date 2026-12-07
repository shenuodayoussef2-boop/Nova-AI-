// api/_ratelimit.js
// حماية مشتركة: حد أقصى للطلبات لكل IP في نافذة زمنية + كورس مقفول على موقع يوفيا.
// الملف بيبدأ بـ _ عشان Vercel ما يعتبرهوش دالة serverless (فضلنا على حد 12 دالة).
const buckets = new Map();

function clientIp(req) {
  const h = (req && req.headers) || {};
  const xf = String(h['x-forwarded-for'] || '').split(',')[0].trim();
  if (xf) return xf;
  if (h['x-real-ip']) return String(h['x-real-ip']);
  if (req && req.socket && req.socket.remoteAddress) return req.socket.remoteAddress;
  return 'unknown';
}

function hit(key, limit, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now - b.start > windowMs) {
    b = { start: now, count: 0 };
    buckets.set(key, b);
  }
  b.count += 1;
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
  }
  return { ok: b.count <= limit, retryAfter: Math.max(1, Math.ceil((windowMs - (now - b.start)) / 1000)) };
}

// بيرجع true لو الطلب مسموح، ولو لأ بيرد 429 ويكتب السبب
function limit(req, res, opts) {
  const o = opts || {};
  const name = o.name || 'default';
  const max = o.limit || 20;
  const win = o.windowMs || 60000;
  const r = hit(name + ':' + clientIp(req), max, win);
  if (!r.ok) {
    try { res.setHeader('Retry-After', String(r.retryAfter)); } catch (e) {}
    res.status(429).json({ error: 'عدد الطلبات كتير في وقت قصير. استنى شوية وجرّب تاني.' });
    return false;
  }
  return true;
}

const ALLOWED_ORIGINS = [
  'https://yovia-ai-one-cyan.vercel.app',
  'https://yovia.ai',
  'https://www.yovia.ai'
];

function originAllowed(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.indexOf(origin) !== -1) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function cors(req, res) {
  const origin = String((req && req.headers && req.headers.origin) || '');
  if (originAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-key, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}

module.exports = { clientIp, limit, cors, originAllowed };
