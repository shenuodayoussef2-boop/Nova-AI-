'use strict';
// ============================================================
// إشعارات الموبايل (Web Push) — مجانية بالكامل
// مفيش أي خدمة مدفوعة: بنوقّع التوكن بأنفسنا (VAPID) وبنشفّر
// الحِمل بـ WebCrypto/Node crypto على السيرفر، والمتصفح بيستقبله
// من الـservice worker حتى لو الصفحة مقفولة.
// الاشتراكات بتتخزن في user_memory بمفتاح sys_push_subs (مفيش جدول جديد).
// ============================================================
const crypto = require('crypto');

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const PUB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const SUBS_KEY = 'sys_push_subs';
const MAX_SUBS = 5;

function json(res, code, obj) { res.status(code).json(obj); }

function b64u(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64uDec(s) {
  const t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(t, 'base64');
}

/* ---------------- مفاتيح VAPID ---------------- */
// المفتاح بيتولد من سر السيرفر الموجود أصلاً، فمفيش متغيرات جديدة لازم تتضاف في فيرشل.
// لو حبيت مفتاح مستقل: حط VAPID_PRIVATE_KEY في فيرشل (base64url لـ ٣٢ بايت) وهو بياخد الأولوية.
let VAPID = null;
function vapid() {
  if (VAPID) return VAPID;
  const raw = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  let d = null;
  if (/^[A-Za-z0-9_-]{40,}$/.test(raw)) {
    const buf = b64uDec(raw);
    if (buf.length === 32) d = buf;
  }
  if (!d) {
    const seed = SB_KEY || 'yovia-push';
    for (let i = 0; i < 8; i++) {
      const cand = crypto.createHmac('sha256', seed).update('yovia-vapid-v1:' + i).digest();
      try {
        const t = crypto.createECDH('prime256v1');
        t.setPrivateKey(cand);
        d = cand;
        break;
      } catch (e) { /* مش مفتاح صالح، جرّب اللي بعده */ }
    }
  }
  if (!d) return null;
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(d);
  const pub = ecdh.getPublicKey(); // 65 بايت غير مضغوط
  VAPID = {
    d: d,
    pub: pub,
    pubB64: b64u(pub),
    key: crypto.createPrivateKey({
      key: { kty: 'EC', crv: 'P-256', d: b64u(d), x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33, 65)) },
      format: 'jwk'
    })
  };
  return VAPID;
}

function vapidHeader(endpoint) {
  const v = vapid();
  if (!v) return '';
  const aud = new URL(endpoint).origin;
  const sub = String(process.env.VAPID_SUBJECT || 'mailto:support@yovia.ai');
  const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: sub }));
  const input = head + '.' + body;
  const sig = crypto.sign('sha256', Buffer.from(input), { key: v.key, dsaEncoding: 'ieee-p1363' });
  return 'vapid t=' + input + '.' + b64u(sig) + ', k=' + v.pubB64;
}

/* ---------------- تشفير الحِمل (RFC 8291 / aes128gcm) ---------------- */
function hkdfExpand(prk, info, len) {
  let t = Buffer.alloc(0);
  let out = Buffer.alloc(0);
  let i = 1;
  while (out.length < len) {
    const h = crypto.createHmac('sha256', prk);
    h.update(t); h.update(info); h.update(Buffer.from([i]));
    t = h.digest();
    out = Buffer.concat([out, t]);
    i++;
  }
  return out.slice(0, len);
}

function encryptPayload(payload, p256dh, auth) {
  const uaPublic = b64uDec(p256dh);
  const authSecret = b64uDec(auth);
  if (uaPublic.length !== 65) throw new Error('bad p256dh');
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const salt = crypto.randomBytes(16);
  const prk = crypto.createHmac('sha256', authSecret).update(shared).digest();
  const cek = hkdfExpand(prk, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0'), 12);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const enc = Buffer.concat([cipher.update(Buffer.from(payload, 'utf8')), cipher.final(), cipher.getAuthTag()]);
  const head = Buffer.alloc(16 + 4 + 1 + 65);
  salt.copy(head, 0);
  head.writeUInt32BE(4096, 16);
  head.writeUInt8(65, 20);
  asPublic.copy(head, 21);
  return Buffer.concat([head, enc]);
}

/* ---------------- الاشتراكات ---------------- */
function sbHeaders(extra) {
  return Object.assign({ apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }, extra || {});
}
async function readSubs(userId) {
  try {
    const r = await fetch(SB_URL + '/rest/v1/user_memory?user_id=eq.' + encodeURIComponent(userId) + '&key=eq.' + SUBS_KEY + '&select=key,value&limit=1', { headers: sbHeaders() });
    const rows = await r.json().catch(() => []);
    const row = Array.isArray(rows) && rows[0];
    if (!row || String(row.key) !== SUBS_KEY) return [];
    const arr = JSON.parse(String(row.value || '[]'));
    return Array.isArray(arr) ? arr.filter(x => x && x.endpoint) : [];
  } catch (e) { return []; }
}
async function writeSubs(userId, arr) {
  const body = JSON.stringify([{ user_id: userId, key: SUBS_KEY, value: JSON.stringify(arr.slice(0, MAX_SUBS)), updated_at: new Date().toISOString() }]);
  const r = await fetch(SB_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
    method: 'POST',
    headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: body
  });
  return r.ok;
}

/* ---------------- الإرسال ---------------- */
async function sendOne(sub, payload) {
  const v = vapid();
  if (!v) return { ok: false, gone: false, reason: 'no-keys' };
  let body;
  try {
    body = encryptPayload(JSON.stringify(payload), sub.p256dh, sub.auth);
  } catch (e) { return { ok: false, gone: false, reason: 'encrypt' }; }
  try {
    const r = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Encoding': 'aes128gcm',
        'TTL': '86400',
        'Urgency': 'high',
        'Authorization': vapidHeader(sub.endpoint)
      },
      body: body
    });
    let txt = '';
    try { txt = (await r.text()).slice(0, 300); } catch (e) { }
    if (r.status === 201 || r.status === 200) return { ok: true, gone: false, status: r.status };
    if (r.status === 404 || r.status === 410) return { ok: false, gone: true, status: r.status, reason: 'gone', detail: txt };
    return { ok: false, gone: false, status: r.status, reason: 'http-' + r.status, detail: txt };
  } catch (e) {
    return { ok: false, gone: false, reason: 'network', detail: String((e && e.message) || e).slice(0, 200) };
  }
}

async function sendToUser(userId, payload) {
  if (!userId || !SB_URL || !SB_KEY) return { sent: 0, total: 0 };
  const subs = await readSubs(userId);
  if (!subs.length) return { sent: 0, total: 0 };
  let sent = 0;
  const keep = [];
  const results = [];
  for (const s of subs) {
    const out = await sendOne(s, payload);
    results.push({ endpoint: String(s.endpoint || '').slice(0, 90), ua: s.ua || '', at: s.at || '', ok: !!out.ok, status: out.status || 0, reason: out.reason || '', detail: out.detail || '' });
    if (out.ok) { sent++; keep.push(s); }
    else if (!out.gone) keep.push(s); // فشل مؤقت: بنسيب الاشتراك
  }
  if (keep.length !== subs.length) { try { await writeSubs(userId, keep); } catch (e) { } }
  return { sent: sent, total: subs.length, results: results };
}

// تذكير/مهمة خلصت: إشعار واحد واضح لكل مستخدم
async function pushDue(userId, jobs) {
  const list = Array.isArray(jobs) ? jobs.filter(Boolean) : [];
  if (!userId || !list.length) return { sent: 0 };
  const first = list[0];
  const title = list.length > 1
    ? (list.length + ' مهام/تذكيرات في يوفيا')
    : ('⏰ ' + String(first.text || first.title || 'تذكير من يوفيا').slice(0, 90));
  const body = list.length > 1
    ? list.map(j => '• ' + String(j.text || j.title || '').slice(0, 60)).slice(0, 3).join('\n')
    : String(first.result || 'حان الوقت — افتح يوفيا تشوف التفاصيل.').replace(/\s+/g, ' ').slice(0, 160);
  return await sendToUser(userId, {
    title: title,
    body: body,
    url: '/',
    tag: 'yovia-due',
    renotify: true,
    kind: 'reminder'
  });
}

async function adminOk(req) {
  try {
    const q = require('./_quota');
    const key = String(req.headers['x-admin-key'] || '');
    if (key) {
      if (process.env.ADMIN_PASSWORD && key === process.env.ADMIN_PASSWORD) return true;
      if (process.env.SITE_PASSWORD && key === process.env.SITE_PASSWORD) return true;
      const stored = await q.gateStoredHash();
      if (stored && q.gateCheckPassword(key, stored)) return true;
      return false;
    }
    return await q.gateCookieOk(req);
  } catch (e) { return false; }
}

/* ---------------- هوية المستخدم من التوكن ---------------- */
async function userFromAuth(auth) {
  const token = String(auth || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return '';
  try {
    const r = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: PUB_KEY || SB_KEY, Authorization: 'Bearer ' + token } });
    if (!r.ok) return '';
    const u = await r.json().catch(() => null);
    return (u && u.id) ? String(u.id) : '';
  } catch (e) { return ''; }
}

module.exports = async function handler(req, res) {
  let action = String((req.query && req.query.action) || '').trim();
  if (action.indexOf('push_') === 0) action = action.slice(5); // بينادى من /api/plan?action=push_*
  const body = req.body || {};
  if (action === 'key') {
    const v = vapid();
    if (!v) return json(res, 200, { ok: false, key: '', error: 'الإشعارات مش متفعلة على السيرفر' });
    return json(res, 200, { ok: true, key: v.pubB64 });
  }
  if (action === 'diag') {
    // للأدمن بس: يقول الاشتراكات الموجودة فعلاً ونتيجة الإرسال بكود الحالة
    if (!(await adminOk(req))) return json(res, 401, { ok: false, error: 'unauthorized' });
    const email = String(body.email || '').trim().toLowerCase();
    const q = String(body.q || '').trim().toLowerCase();
    const ur = await fetch(SB_URL + '/auth/v1/admin/users?per_page=1000', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY } });
    const uj = await ur.json().catch(() => ({}));
    if (q && !email) {
      const list = (uj.users || []).filter(u => String(u.email || '').toLowerCase().indexOf(q) !== -1).map(u => ({ email: u.email, id: u.id, at: u.created_at }));
      return json(res, 200, { ok: true, matches: list.slice(0, 15), total: list.length });
    }
    if (body.all) {
      const rr = await fetch(SB_URL + '/rest/v1/user_memory?key=eq.' + SUBS_KEY + '&select=user_id,value,updated_at&limit=50', { headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY } });
      const rows = await rr.json().catch(() => []);
      const list = (Array.isArray(rows) ? rows : []).map(r => {
        let n = 0; try { n = JSON.parse(String(r.value || '[]')).length; } catch (e) { n = -1; }
        return { user_id: r.user_id, subs: n, at: r.updated_at };
      });
      return json(res, 200, { ok: true, rows: list, total: list.length });
    }
    if (body.id) {
      const u = (uj.users || []).filter(x => String(x.id) === String(body.id))[0];
      return json(res, 200, { ok: true, found: u ? { email: u.email, id: u.id, at: u.created_at } : null });
    }
    if (!email) return json(res, 400, { ok: false, error: 'email مطلوب' });
    const target = (uj.users || []).filter(u => String(u.email || '').toLowerCase() === email)[0];
    if (!target) return json(res, 404, { ok: false, error: 'الحساب مش موجود' });
    try {
      const subs = await readSubs(target.id);
      const out = subs.length
        ? await sendToUser(target.id, { title: '🔔 اختبار إشعارات يوفيا', body: 'لو الإشعار ده وصلك، الإشعارات شغالة على الجهاز ده.', url: '/', tag: 'yovia-test', renotify: true })
        : { sent: 0, total: 0, results: [] };
      return json(res, 200, { ok: true, user_id: target.id, email: email, subs: subs.length, keys_ready: !!vapid(), sent: out.sent, results: out.results });
    } catch (e) {
      return json(res, 200, { ok: false, error: String((e && e.stack) || e).slice(0, 500), user_id: target.id, email: email });
    }
  }

  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'POST only' });
  const userId = await userFromAuth(req.headers.authorization || '');
  if (!userId) return json(res, 401, { ok: false, error: 'unauthorized' });

  if (action === 'subscribe') {
    const logFail = async (why) => {
      try {
        await fetch(SB_URL + '/rest/v1/yovia_server_logs', {
          method: 'POST',
          headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ source: 'push:subscribe_failed', message: String(why).slice(0, 300) + ' user=' + userId })
        });
      } catch (e) { }
    };
    const sub = body.subscription || body;
    const endpoint = String((sub && sub.endpoint) || '');
    const keys = (sub && sub.keys) || {};
    if (!/^https:\/\//.test(endpoint) || !keys.p256dh || !keys.auth) { await logFail('invalid subscription'); return json(res, 400, { ok: false, error: 'اشتراك غير صالح' }); }
    const list = await readSubs(userId);
    const item = { endpoint: endpoint, p256dh: String(keys.p256dh), auth: String(keys.auth), ua: String(body.ua || '').slice(0, 160), at: new Date().toISOString() };
    const next = list.filter(x => x.endpoint !== endpoint);
    next.unshift(item);
    const ok = await writeSubs(userId, next);
    if (!ok) await logFail('store failed');
    return json(res, ok ? 200 : 500, { ok: ok, count: Math.min(next.length, MAX_SUBS) });
  }

  if (action === 'unsubscribe') {
    const endpoint = String(body.endpoint || '');
    const list = await readSubs(userId);
    const ok = await writeSubs(userId, list.filter(x => x.endpoint !== endpoint));
    return json(res, ok ? 200 : 500, { ok: ok });
  }

  if (action === 'test') {
    const out = await sendToUser(userId, {
      title: '🔔 إشعارات يوفيا شغالة',
      body: 'ده إشعار تجريبي. لو وصلك والتطبيق مقفول، يبقى كل حاجة مظبوطة.',
      url: '/', tag: 'yovia-test', renotify: true, kind: 'test'
    });
    return json(res, 200, { ok: out.sent > 0, sent: out.sent, total: out.total });
  }

  return json(res, 400, { ok: false, error: 'action غير معروف' });
};

module.exports.sendToUser = sendToUser;
module.exports.pushDue = pushDue;
module.exports.vapidPublicKey = () => { const v = vapid(); return v ? v.pubB64 : ''; };
module.exports._encrypt = encryptPayload; // للاختبار المحلي بس
