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
    return { ok: await put(user.id, 'i:' + v.id, v), invite: v };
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
    if (action === 'state') return json(res, 200, await state(user));
    if (action === 'op') return json(res, 200, await op(user, body));
    return json(res, 400, { ok: false, error: 'action غير معروف' });
  } catch (e) {
    return json(res, 200, { ok: false, error: String((e && e.message) || e).slice(0, 200) });
  }
};
module.exports.state = state;
