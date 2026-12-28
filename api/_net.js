'use strict';
// ============================================================
// الشبكة — مخزن مشترك على Supabase (من غير سيرفر جديد ولا تكلفة)
// كل سجل بيتخزن في user_memory بمفتاح يبدأ بـ net: والقيمة JSON،
// والقراءة بتتم بمفتاح الخدمة فالسجلات بتتشاف بين الحسابات.
// ============================================================
const crypto = require('crypto');

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const PUB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const PREFIX = 'net:';

function json(res, code, obj) { res.status(code).json(obj); }
function hdr(extra) { return Object.assign({ apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }, extra || {}); }
function rid() { return crypto.randomBytes(6).toString('hex'); }
function clean(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 120); }

async function userFromAuth(auth) {
  const token = String(auth || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  try {
    const r = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: PUB_KEY || SB_KEY, Authorization: 'Bearer ' + token } });
    if (!r.ok) return null;
    const u = await r.json().catch(() => null);
    if (!u || !u.id) return null;
    return { id: String(u.id), email: String(u.email || '').toLowerCase() };
  } catch (e) { return null; }
}

async function allRows() {
  const r = await fetch(SB_URL + '/rest/v1/user_memory?key=like.' + encodeURIComponent(PREFIX + '*') + '&select=user_id,key,value,updated_at&limit=2000', { headers: hdr() });
  const rows = await r.json().catch(() => []);
  return Array.isArray(rows) ? rows : [];
}
async function myRows(userId) {
  const r = await fetch(SB_URL + '/rest/v1/user_memory?user_id=eq.' + encodeURIComponent(userId) + '&key=like.' + encodeURIComponent(PREFIX + '*') + '&select=key,value,updated_at&limit=500', { headers: hdr() });
  const rows = await r.json().catch(() => []);
  return Array.isArray(rows) ? rows : [];
}
function parse(v) { try { return JSON.parse(String(v || '{}')); } catch (e) { return null; } }

async function put(userId, key, value) {
  const body = JSON.stringify([{ user_id: userId, key: PREFIX + key, value: JSON.stringify(value), updated_at: new Date().toISOString() }]);
  const r = await fetch(SB_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
    method: 'POST',
    headers: hdr({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: body
  });
  return r.ok;
}
async function drop(userId, key) {
  const r = await fetch(SB_URL + '/rest/v1/user_memory?user_id=eq.' + encodeURIComponent(userId) + '&key=eq.' + encodeURIComponent(PREFIX + key), { method: 'DELETE', headers: hdr({ Prefer: 'return=minimal' }) });
  return r.ok;
}


/* ---------------- إيميل الترحيب (مرة واحدة عند إنشاء الحساب) ---------------- */
const WELCOME_KEY = 'sys_welcome_sent';
function welcomeHtml(name) {
  const hi = name ? ('مرحباً ' + name + '،') : 'مرحباً،';
  return '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#f4f6fb;padding:28px 12px">' +
    '<div style="max-width:520px;margin:auto;background:#fff;border-radius:18px;padding:28px 24px;color:#111827;line-height:1.9">' +
    '<div style="font-weight:800;font-size:22px;color:#1f3a8a;margin-bottom:18px">يوفيا</div>' +
    '<p style="font-size:15px;margin:0 0 14px">' + hi + '</p>' +
    '<p style="font-size:15px;margin:0 0 18px">حسابك في يوفيا جاهز ✅</p>' +
    '<p style="font-size:15px;margin:0 0 10px">يوفيا مساعدك المصري:</p>' +
    '<div style="font-size:15px;margin:0 0 18px">' +
    '💬 بيرد على أسئلتك<br>✍️ بيكتب معاك<br>📄 بيجهزلك ملفات<br>🚀 وبيساعدك تخلّص شغلك أسرع' +
    '</div>' +
    '<p style="font-size:15px;margin:0 0 22px">أول خطوة: افتح يوفيا واكتب اللي محتاجه، وهتلاقي حد معاك.</p>' +
    '<p style="margin:0 0 26px"><a href="https://yovia-ai-one-cyan.vercel.app/" style="background:#1f3a8a;color:#fff;text-decoration:none;padding:13px 26px;border-radius:12px;font-size:15px;display:inline-block">ابدأ محادثة</a></p>' +
    '<p style="font-size:15px;margin:0;color:#374151">يوفيا ✨</p>' +
    '</div></div>';
}
async function sendWelcome(user, name) {
  try {
    const r = await fetch(SB_URL + '/rest/v1/user_memory?user_id=eq.' + encodeURIComponent(user.id) + '&key=eq.' + WELCOME_KEY + '&select=key&limit=1', { headers: hdr() });
    const rows = await r.json().catch(() => []);
    if (Array.isArray(rows) && rows.length) return { ok: true, skipped: 'already' };
  } catch (e) { }
  if (!mailReady()) return { ok: false, error: 'SMTP مش مظبوط على السيرفر', ready: false };
  const env = mailEnv();
  const to = String(user.email || '').toLowerCase();
  if (!to) return { ok: false, error: 'مفيش إيميل' };
  const sent = await smtpSend(env, to, 'أهلاً بيك في يوفيا 👋', '', welcomeHtml(name));
  if (!sent.ok) return { ok: false, error: 'فشل الإرسال', info: sent.info };
  try {
    await fetch(SB_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
      method: 'POST',
      headers: hdr({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify([{ user_id: user.id, key: WELCOME_KEY, value: new Date().toISOString(), updated_at: new Date().toISOString() }])
    });
  } catch (e) { }
  return { ok: true, sent: true };
}

/* ---------- الحالة الكاملة للمستخدم ---------- */
async function state(user) {
  let myPhone = '';
  try {
    const pr = await fetch(SB_URL + '/rest/v1/profiles?select=phone&id=eq.' + encodeURIComponent(user.id) + '&limit=1', { headers: hdr() });
    const pj = await pr.json().catch(() => []);
    myPhone = (Array.isArray(pj) && pj[0] && pj[0].phone) ? String(pj[0].phone).replace(/[^\d+]/g, '') : '';
  } catch (e) { myPhone = ''; }
  const mine = await myRows(user.id);
  const all = await allRows();
  const me = { name: '', bio: '', email: user.email };
  const people = [], companies = [], rfqs = [], invites = [];
  for (const row of mine) {
    const k = String(row.key || '').slice(PREFIX.length);
    const v = parse(row.value);
    if (!v) continue;
    if (k === 'me') { me.name = v.name || ''; me.bio = v.bio || ''; }
    else if (k.indexOf('p:') === 0) people.push(v);
    else if (k.indexOf('c:') === 0) companies.push(v);
    else if (k.indexOf('r:') === 0) rfqs.push(v);
    else if (k.indexOf('i:') === 0) invites.push(Object.assign({ dir: 'out' }, v));
  }
  // الدعوات الجاية: أي دعوة مكتوب عليها إيميلي أو الـid بتاعي
  for (const row of all) {
    const k = String(row.key || '').slice(PREFIX.length);
    if (k.indexOf('i:') !== 0) continue;
    if (String(row.user_id) === String(user.id)) continue;
    const v = parse(row.value);
    if (!v) continue;
    const to = String(v.toEmail || '').toLowerCase();
    const toId = String(v.toId || '');
    const toPh = String(v.toPhone || '').replace(/[^\d+]/g, '');
    if ((to && to === user.email) || (toId && toId === user.id) || (toPh && myPhone && toPh.slice(-9) === myPhone.slice(-9))) {
      invites.push(Object.assign({}, v, { dir: 'in', ownerId: row.user_id }));
    }
  }
  // طلبات عروض السعر: بتاعي + اللي جاية عليّا
  for (const row of all) {
    const k = String(row.key || '').slice(PREFIX.length);
    if (k.indexOf('r:') !== 0) continue;
    if (String(row.user_id) === String(user.id)) continue;
    const v = parse(row.value);
    if (!v) continue;
    const to = String(v.toEmail || '').toLowerCase();
    const toId = String(v.toId || '');
    const toPh = String(v.toPhone || '').replace(/[^\d+]/g, '');
    if ((to && to === user.email) || (toId && toId === user.id) || (toPh && myPhone && toPh.slice(-9) === myPhone.slice(-9))) {
      rfqs.push(Object.assign({}, v, { dir: 'in', ownerId: row.user_id }));
    }
  }
  people.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  companies.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  rfqs.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  invites.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  return { ok: true, me: me, people: people, companies: companies, rfqs: rfqs, invites: invites, server: true };
}

/* ---------- العمليات ---------- */
async function op(user, body) {
  const o = String(body.op || '');
  const d = body.data || {};

  if (o === 'me') {
    const v = { name: clean(d.name, 80), bio: clean(d.bio, 400), at: new Date().toISOString() };
    const ok = await put(user.id, 'me', v);
    return { ok: ok, me: v };
  }

  if (o === 'person_add') {
    const nm = clean(d.name, 80);
    if (!nm) return { ok: false, error: 'اكتب اسم الصاحب' };
    const v = { id: rid(), name: nm, company: clean(d.company, 80), handle: clean(d.handle, 120), blocked: false, at: new Date().toISOString() };
    const ok = await put(user.id, 'p:' + v.id, v);
    return { ok: ok, person: v };
  }
  if (o === 'person_block') {
    const rows = await myRows(user.id);
    const row = rows.filter(r => String(r.key) === PREFIX + 'p:' + String(d.id))[0];
    const v = row ? parse(row.value) : null;
    if (!v) return { ok: false, error: 'مش موجود' };
    v.blocked = !v.blocked;
    return { ok: await put(user.id, 'p:' + v.id, v), person: v };
  }
  if (o === 'person_del') return { ok: await drop(user.id, 'p:' + String(d.id)) };

  if (o === 'company_add') {
    const nm = clean(d.name, 80);
    if (!nm) return { ok: false, error: 'اكتب اسم الشركة' };
    const v = { id: rid(), name: nm, domain: clean(d.domain, 120).toLowerCase(), sector: clean(d.sector, 60), at: new Date().toISOString() };
    return { ok: await put(user.id, 'c:' + v.id, v), company: v };
  }
  if (o === 'company_del') return { ok: await drop(user.id, 'c:' + String(d.id)) };

  if (o === 'rfq_create') {
    const company = clean(d.company, 80);
    if (!company) return { ok: false, error: 'اختار الشركة' };
    const v = {
      id: rid(), company: company, what: clean(d.what, 200), amount: Number(d.amount) || 0,
      status: 'draft', log: [], ownerId: user.id, ownerEmail: user.email,
      toEmail: clean(d.toEmail, 120).toLowerCase(), toId: String(d.toId || ''), at: new Date().toISOString()
    };
    return { ok: await put(user.id, 'r:' + v.id, v), rfq: v };
  }
  if (o === 'rfq_status' || o === 'rfq_note') {
    const id = String(d.id || '');
    const owner = String(d.ownerId || '') || user.id;
    const rows = await myRows(owner === user.id ? user.id : owner);
    const row = rows.filter(r => String(r.key) === PREFIX + 'r:' + id)[0];
    const v = row ? parse(row.value) : null;
    if (!v) return { ok: false, error: 'الطلب مش موجود' };
    if (o === 'rfq_status') {
      const st = String(d.status || '');
      if (['draft', 'sent', 'accepted', 'declined'].indexOf(st) === -1) return { ok: false, error: 'حالة غلط' };
      v.status = st;
      v.log = Array.isArray(v.log) ? v.log : [];
      v.log.push((st === 'accepted' ? 'اتقبل' : st === 'declined' ? 'اعتذرنا عنه' : st === 'sent' ? 'اتعلّم كمتبعت' : 'مسودة') + ' — ' + new Date().toISOString().slice(0, 16).replace('T', ' '));
    } else {
      const note = clean(d.note, 200);
      if (!note) return { ok: false, error: 'اكتب الملاحظة' };
      v.log = Array.isArray(v.log) ? v.log : [];
      v.log.push(note + ' — ' + new Date().toISOString().slice(0, 16).replace('T', ' '));
    }
    return { ok: await put(owner, 'r:' + v.id, v), rfq: v };
  }
  if (o === 'rfq_del') return { ok: await drop(user.id, 'r:' + String(d.id)) };

  if (o === 'invite_send') {
    const who = clean(d.who, 80);
    const toEmail = clean(d.toEmail, 120).toLowerCase();
    const toPhone = String(d.toPhone || '').replace(/[^\d+]/g, '');
    if (!who && !toEmail && !toPhone) return { ok: false, error: 'اكتب اسم أو إيميل أو موبايل' };
    const v = {
      id: rid(), who: who || toEmail || toPhone, toEmail: toEmail, toPhone: toPhone,
      fromName: clean(d.fromName, 80) || user.email,
      fromEmail: user.email, fromId: user.id, status: 'pending', at: new Date().toISOString()
    };
    const stored = await put(user.id, 'i:' + v.id, v);
    // المسار ١: إيميل تلقائي على نفس الـSMTP بتاع يوفيا
    let mailed = false, mailInfo = '';
    if (stored && toEmail) {
      if (!mailReady()) { mailInfo = 'SMTP مش مظبوط على السيرفر'; }
      else {
        const host = String(process.env.PUBLIC_BASE_URL || 'https://yovia-ai-one-cyan.vercel.app').replace(/\/$/, '');
        const url = host + '/?invite=' + encodeURIComponent(v.id) + '&email=' + encodeURIComponent(toEmail);
        const r = await smtpSend(mailEnv(), toEmail, 'دعوة من ' + (v.fromName || 'يوفيا') + ' على يوفيا', '', inviteEmailHtml(v.fromName, url));
        mailed = !!r.ok;
        mailInfo = r.ok ? '250' : String(r.info || 'فشل');
        v.mailed = mailed;
        v.mailInfo = mailInfo;
        if (mailed) await put(user.id, 'i:' + v.id, v);
      }
    }
    return { ok: stored, invite: v, mailed: mailed, mailInfo: mailInfo, mailReady: mailReady() };
  }
  if (o === 'invite_answer') {
    const id = String(d.id || '');
    const st = String(d.status || '');
    if (['accepted', 'declined'].indexOf(st) === -1) return { ok: false, error: 'رد غلط' };
    const owner = String(d.ownerId || '');
    if (!owner) return { ok: false, error: 'الدعوة مش موجودة' };
    const rows = await myRows(owner);
    const row = rows.filter(r => String(r.key) === PREFIX + 'i:' + id)[0];
    const v = row ? parse(row.value) : null;
    if (!v) return { ok: false, error: 'الدعوة مش موجودة' };
    v.status = st;
    v.answeredAt = new Date().toISOString();
    v.answeredBy = user.email;
    return { ok: await put(owner, 'i:' + v.id, v), invite: v };
  }

  return { ok: false, error: 'عملية غير معروفة' };
}

module.exports = async function handler(req, res) {
  let action = String((req.query && req.query.action) || '').trim();
  if (action.indexOf('net_') === 0) action = action.slice(4);
  const body = req.body || {};
  const user = await userFromAuth(req.headers.authorization || '');
  if (!user) return json(res, 401, { ok: false, error: 'سجّل دخول الأول' });
  try {
    if (action === 'welcome') {
      let nm = '';
      try {
        nm = String((body && body.name) || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        if (!nm) {
          const ur = await fetch(SB_URL + '/auth/v1/user', { headers: { apikey: PUB_KEY || SB_KEY, Authorization: String(req.headers.authorization || '') } });
          const uj = await ur.json().catch(() => null);
          const md = (uj && uj.user_metadata) || {};
          nm = String(md.name || md.full_name || '').replace(/\s+/g, ' ').trim().slice(0, 40);
        }
      } catch (e) { nm = ''; }
      return json(res, 200, await sendWelcome(user, nm));
    }
    if (action === 'mailcheck') {
      const e = mailEnv();
      return json(res, 200, {
        ok: true, ready: mailReady(),
        have: { host: !!e.host, port: e.port || 0, user: !!e.user, pass: !!e.pass, from: !!e.from }
      });
    }
    if (action === 'state') return json(res, 200, await state(user));
    if (action === 'op') return json(res, 200, await op(user, body));
    return json(res, 400, { ok: false, error: 'action غير معروف' });
  } catch (e) {
    return json(res, 200, { ok: false, error: String((e && e.message) || e).slice(0, 200) });
  }
};
module.exports.state = state;

/* ---------------- إيميل الدعوة (SMTP موجود عندنا، من غير مكتبات) ---------------- */
const tls = require('tls');
const net = require('net');

function mailEnv() {
  return {
    host: String(process.env.SMTP_HOST || process.env.MAIL_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT || process.env.MAIL_PORT || 587),
    user: String(process.env.SMTP_USER || process.env.MAIL_USER || '').trim(),
    pass: String(process.env.SMTP_PASS || process.env.SMTP_PASSWORD || process.env.MAIL_PASS || '').trim(),
    from: String(process.env.MAIL_FROM || process.env.SMTP_FROM || process.env.SMTP_USER || '').trim()
  };
}
function mailReady() { const e = mailEnv(); return !!(e.host && e.user && e.pass && e.from); }

function smtpSend(env, rcpt, subject, text, html) {
  return new Promise((resolve) => {
    let sock = null;
    let buf = '';
    let step = 0;
    const done = (ok, info) => { try { sock && sock.end(); } catch (e) { } resolve({ ok: ok, info: info || '' }); };
    const timer = setTimeout(() => done(false, 'timeout'), 15000);
    const from = env.from.indexOf('@') !== -1 ? env.from : (env.user.indexOf('@') !== -1 ? env.user : env.user + '@gmail.com');
    const msg = [
      'From: Yovia <' + from + '>',
      'To: ' + rcpt,
      'Subject: =?UTF-8?B?' + Buffer.from(subject, 'utf8').toString('base64') + '?=',
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      Buffer.from(html, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n'),
      '.'
    ].join('\r\n');

    const onData = (chunk) => {
      buf += chunk.toString('utf8');
      let idx;
      while ((idx = buf.indexOf('\r\n')) !== -1) {
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        const code = parseInt(line.slice(0, 3), 10) || 0;
        if (line.charAt(3) === '-') continue;
        if (step === 0) { // greeting
          if (code !== 220) return done(false, 'greet ' + code);
          step = 1;
          if (env.port === 465) {
            sock.write('EHLO yovia.ai\r\n');
          } else {
            sock.write('EHLO yovia.ai\r\n');
          }
        } else if (step === 1) { // EHLO
          if (code !== 250) return done(false, 'ehlo ' + code);
          if (env.port !== 465 && sock.encrypted !== true) {
            step = 2;
            sock.write('STARTTLS\r\n');
          } else {
            step = 4;
            sock.write('AUTH LOGIN\r\n');
          }
        } else if (step === 2) { // STARTTLS
          if (code !== 220) return done(false, 'starttls ' + code);
          const plain = sock;
          sock = tls.connect({ socket: plain, servername: env.host }, () => {
            step = 3;
            sock.write('EHLO yovia.ai\r\n');
          });
          sock.on('data', onData);
          sock.on('error', (e) => done(false, 'tls ' + (e && e.message)));
          return;
        } else if (step === 3) { // EHLO after TLS
          if (code !== 250) return done(false, 'ehlo2 ' + code);
          step = 4;
          sock.write('AUTH LOGIN\r\n');
        } else if (step === 4) {
          if (code !== 334) return done(false, 'auth ' + code);
          step = 5;
          sock.write(Buffer.from(env.user, 'utf8').toString('base64') + '\r\n');
        } else if (step === 5) {
          if (code !== 334) return done(false, 'authuser ' + code);
          step = 6;
          sock.write(Buffer.from(env.pass, 'utf8').toString('base64') + '\r\n');
        } else if (step === 6) {
          if (code !== 235) return done(false, 'authpass ' + code);
          step = 7;
          sock.write('MAIL FROM:<' + from + '>\r\n');
        } else if (step === 7) {
          if (code !== 250) return done(false, 'mailfrom ' + code);
          step = 8;
          sock.write('RCPT TO:<' + rcpt + '>\r\n');
        } else if (step === 8) {
          if (code !== 250 && code !== 251) return done(false, 'rcpt ' + code);
          step = 9;
          sock.write('DATA\r\n');
        } else if (step === 9) {
          if (code !== 354) return done(false, 'data ' + code);
          step = 10;
          sock.write(msg + '\r\n');
        } else if (step === 10) {
          clearTimeout(timer);
          if (code !== 250) return done(false, 'sent ' + code);
          sock.write('QUIT\r\n');
          return done(true, '250');
        }
      }
    };

    const attach = (s) => {
      s.setEncoding('utf8');
      s.on('data', onData);
      s.on('error', (e) => { clearTimeout(timer); done(false, 'net ' + (e && e.message)); });
    };

    try {
      if (env.port === 465) {
        sock = tls.connect({ host: env.host, port: env.port, servername: env.host }, () => { });
        attach(sock);
      } else {
        sock = net.connect({ host: env.host, port: env.port }, () => { });
        attach(sock);
      }
    } catch (e) { clearTimeout(timer); return resolve({ ok: false, info: String(e && e.message) }); }
  });
}

function inviteEmailHtml(fromName, acceptUrl) {
  return '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#0b1020;padding:24px">' +
    '<div style="max-width:520px;margin:auto;background:#fff;border-radius:16px;padding:24px;color:#111">' +
    '<div style="font-weight:700;font-size:20px;color:#1f3a8a">يوفيا</div>' +
    '<h2 style="font-size:18px;margin:16px 0 8px">' + String(fromName || 'حد معارفك') + ' بعتلك دعوة على يوفيا</h2>' +
    '<p style="font-size:14px;line-height:1.9;color:#333">لو قبلت الدعوة، هتبقوا متصلين في الشبكة: تشوفوا شركات بعض وطلبات عروض السعر، وتقدروا تشتغلوا مع بعض من جوه يوفيا.</p>' +
    '<p style="margin:22px 0"><a href="' + acceptUrl + '" style="background:#1f3a8a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:14px;display:inline-block">افتح الدعوة في يوفيا</a></p>' +
    '<p style="font-size:12px;color:#777;line-height:1.8">الدعوة بتظهر كمان جوه حسابك في يوفيا ← الشبكة ← الدعوات. لو مش عايز، تجاهل الرسالة.</p>' +
    '</div></div>';
}
