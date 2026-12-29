'use strict';
// Quadix site backend: admin + employee auth, permissions, projects, password resets.
// Reached as /api/health?company=quadix-<route>.
const crypto = require('crypto');
const { sendMail } = require('./_smtp');

const REPO = process.env.QUADIX_GH_REPO || 'shenuodayoussef2-boop/Quadix';
const BRANCH = 'main';
const EMP_PATH = 'data/employees.json';
const PROJ_PATH = 'data/projects.json';
const MSG_PATH = process.env.QUADIX_MESSAGES_PATH || 'data/messages.json';
const MSG_REPO = process.env.QUADIX_MESSAGES_REPO || 'shenuodayoussef2-boop/Company-Yovia';
const MAIL_TO = process.env.COMPANY_MAIL_TO || 'yoviaaicompany3@gmail.com';
const SECRET = process.env.QUADIX_ADMIN_SECRET || '';
const ADMIN_HASH = process.env.QUADIX_ADMIN_HASH || '';
const SITE = 'https://quadix.vercel.app';
const PANEL = SITE + '/admin.html';
const PERMS = ['inquiries', 'projects', 'employees'];

function json(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    let raw = '';
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 4 * 1024 * 1024) { reject(new Error('too large')); req.destroy(); return; }
      raw += c;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}
function clean(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max || 200);
}
function isEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
const buckets = new Map();
function allow(key, limit, windowMs) {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) { buckets.set(key, hits); return false; }
  hits.push(now); buckets.set(key, hits);
  if (buckets.size > 5000) buckets.clear();
  return true;
}
function clientIp(req) { return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'; }
function bearer(req) { const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || ''); return m ? m[1].trim() : ''; }

// ---------- password hashing ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(pw), salt, 32, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return 'scrypt$16384$8$1$' + salt.toString('base64') + '$' + h.toString('base64');
}
function checkPassword(pw, stored) {
  const p = String(stored || '').split('$');
  if (p.length !== 6 || p[0] !== 'scrypt') return false;
  const N = Number(p[1]), r = Number(p[2]), pp = Number(p[3]);
  if (!N || !r || !pp) return false;
  const salt = Buffer.from(p[4], 'base64');
  const want = Buffer.from(p[5], 'base64');
  if (!want.length) return false;
  let got;
  try { got = crypto.scryptSync(String(pw == null ? '' : pw), salt, want.length, { N, r, p: pp, maxmem: 64 * 1024 * 1024 }); }
  catch (e) { return false; }
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// ---------- tokens ----------
function b64url(buf) { return Buffer.from(buf).toString('base64url'); }
function sign(part) { return crypto.createHmac('sha256', SECRET).update(part).digest('base64url'); }
function issue(kind, id) {
  const payload = { k: kind, id: id || '', exp: Date.now() + 12 * 60 * 60 * 1000 };
  const part = b64url(JSON.stringify(payload));
  return part + '.' + sign(part);
}
function verify(token) {
  if (!token || !SECRET) return null;
  const i = token.lastIndexOf('.');
  if (i < 0) return null;
  const part = token.slice(0, i), sig = token.slice(i + 1);
  const good = sign(part);
  if (sig.length !== good.length) return null;
  try { if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null; } catch (e) { return null; }
  let payload;
  try { payload = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); } catch (e) { return null; }
  if (!payload || !payload.exp || payload.exp < Date.now()) return null;
  return payload;
}

// ---------- GitHub store ----------
function ghHeaders() {
  const token = process.env.QUADIX_GH_TOKEN || process.env.COMPANY_GH_TOKEN;
  if (!token) throw new Error('github token missing');
  return {
    Authorization: 'Bearer ' + token,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'quadix-site',
    'Content-Type': 'application/json'
  };
}
async function readJson(repo, path, fallback) {
  const url = 'https://api.github.com/repos/' + repo + '/contents/' + path + '?ref=' + BRANCH;
  const r = await fetch(url, { headers: ghHeaders() });
  if (r.status === 404) return { data: fallback, sha: null };
  if (!r.ok) throw new Error('github get ' + path + ' ' + r.status);
  const j = await r.json();
  try { return { data: JSON.parse(Buffer.from(j.content || '', 'base64').toString('utf8')), sha: j.sha }; }
  catch (e) { return { data: fallback, sha: j.sha }; }
}
async function updateJson(repo, path, fallback, mutate, message) {
  let last = null;
  for (let i = 0; i < 3; i++) {
    const { data, sha } = await readJson(repo, path, fallback);
    const next = mutate(data) || data;
    const body = { message, content: Buffer.from(JSON.stringify(next, null, 2) + '\n', 'utf8').toString('base64'), branch: BRANCH };
    if (sha) body.sha = sha;
    const r = await fetch('https://api.github.com/repos/' + repo + '/contents/' + path, { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) });
    if (r.ok) return next;
    last = new Error('github put ' + path + ' ' + r.status + ': ' + (await r.text()).slice(0, 150));
    await new Promise((res) => setTimeout(res, 300 + i * 500));
  }
  throw last;
}
const employees = () => readJson(REPO, EMP_PATH, []);
const projects = () => readJson(REPO, PROJ_PATH, []);

// ---------- misc ----------
function cleanDomain(v) {
  let s = clean(v, 300).toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, '').replace(/^\/+/, '');
  s = s.split(/[/?#]/)[0];
  s = s.split('@').pop();
  s = s.replace(/^www\./, '').replace(/\.$/, '');
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s) ? s : '';
}
function isImage(v) {
  if (typeof v !== 'string') return false;
  if (/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 300000) return true;
  return /^https?:\/\/[^\s]+$/i.test(v) && v.length <= 500;
}
function publicEmployee(e) {
  return { id: e.id, email: e.email, name: e.name || '', perms: e.perms || {}, createdAt: e.createdAt || '' };
}
function normPerms(input) {
  const p = {};
  PERMS.forEach((k) => { p[k] = !!(input && input[k]); });
  return p;
}
function resetToken() { return crypto.randomBytes(24).toString('hex'); }
async function mail(opts) {
  return sendMail({ to: opts.to, fromName: opts.fromName || 'Quadix', replyTo: opts.replyTo, subject: opts.subject, text: opts.text });
}

// ---------- auth ----------
async function who(req) {
  const p = verify(bearer(req));
  if (!p) return null;
  if (p.k === 'a') return { kind: 'admin', perms: { inquiries: true, projects: true, employees: true } };
  if (p.k === 'e') {
    const { data } = await employees();
    const e = (Array.isArray(data) ? data : []).find((x) => x.id === p.id);
    if (!e) return null;
    return { kind: 'employee', id: e.id, email: e.email, perms: normPerms(e.perms) };
  }
  return null;
}
const can = (me, perm) => !!(me && (me.kind === 'admin' || (me.perms && me.perms[perm])));

async function login(req, res) {
  if (!ADMIN_HASH || !SECRET) return json(res, 500, { ok: false, error: 'admin not configured' });
  if (!allow('ql:' + clientIp(req), 8, 15 * 60 * 1000)) return json(res, 429, { ok: false, error: 'Too many attempts, try again shortly' });
  const b = await readBody(req);
  if (!checkPassword(b.password, ADMIN_HASH)) {
    await new Promise((r) => setTimeout(r, 400));
    return json(res, 401, { ok: false, error: 'Wrong password' });
  }
  return json(res, 200, { ok: true, token: issue('a'), role: 'admin', perms: { inquiries: true, projects: true, employees: true } });
}

async function employeeLogin(req, res) {
  if (!allow('qel:' + clientIp(req), 10, 15 * 60 * 1000)) return json(res, 429, { ok: false, error: 'Too many attempts, try again shortly' });
  const b = await readBody(req);
  const email = clean(b.email, 160).toLowerCase();
  if (!isEmail(email)) return json(res, 400, { ok: false, error: 'Enter a valid email' });
  let list = [];
  try { list = (await employees()).data || []; } catch (e) { return json(res, 502, { ok: false, error: 'store unavailable' }); }
  const e = (Array.isArray(list) ? list : []).find((x) => String(x.email || '').toLowerCase() === email);
  if (!e || !checkPassword(b.password, e.hash)) {
    await new Promise((r) => setTimeout(r, 400));
    return json(res, 401, { ok: false, error: 'Email or password is wrong' });
  }
  return json(res, 200, { ok: true, token: issue('e', e.id), role: 'employee', email: e.email, perms: normPerms(e.perms) });
}

async function me(req, res) {
  const u = await who(req);
  if (!u) return json(res, 401, { ok: false, error: 'unauthorized' });
  return json(res, 200, { ok: true, role: u.kind, email: u.email || '', perms: u.perms });
}

async function inquiries(req, res) {
  const u = await who(req);
  if (!can(u, 'inquiries')) return json(res, 401, { ok: false, error: 'unauthorized' });
  try {
    const { data } = await readJson(MSG_REPO, MSG_PATH, []);
    const list = (Array.isArray(data) ? data : []).filter((m) => m && m.site === 'quadix').slice(0, 100);
    return json(res, 200, { ok: true, count: list.length, messages: list });
  } catch (e) {
    return json(res, 502, { ok: false, error: 'inbox unavailable' });
  }
}

async function projectsRoute(req, res, method) {
  if (method === 'GET') {
    try {
      const { data } = await projects();
      return json(res, 200, { ok: true, projects: Array.isArray(data) ? data : [] });
    } catch (e) {
      return json(res, 502, { ok: false, error: 'projects unavailable' });
    }
  }
  const u = await who(req);
  if (!can(u, 'projects')) return json(res, 401, { ok: false, error: 'unauthorized' });
  const b = await readBody(req);
  const action = clean(b.action, 20) || 'add';
  const p = b.project || {};
  if (action === 'delete') {
    const id = clean(p.id, 60);
    if (!id) return json(res, 400, { ok: false, error: 'missing project' });
    await updateJson(REPO, PROJ_PATH, [], (d) => (Array.isArray(d) ? d : []).filter((x) => x.id !== id), 'حذف مشروع من لوحة Quadix');
    return json(res, 200, { ok: true });
  }
  const name = clean(p.name, 120);
  const description = clean(p.description, 800);
  const domain = cleanDomain(p.domain);
  const image = p.image ? String(p.image) : '';
  if (name.length < 2) return json(res, 400, { ok: false, error: 'Enter the project name' });
  if (p.domain && !domain) return json(res, 400, { ok: false, error: 'That domain does not look right' });
  if (image && !isImage(image)) return json(res, 400, { ok: false, error: 'Image is too large or not an image' });
  const record = { name, description, domain, image };
  if (action === 'update') {
    const id = clean(p.id, 60);
    if (!id) return json(res, 400, { ok: false, error: 'missing project' });
    const next = await updateJson(REPO, PROJ_PATH, [], (d) => (Array.isArray(d) ? d : []).map((x) => (x.id === id ? Object.assign({}, x, record) : x)), 'تعديل مشروع من لوحة Quadix');
    return json(res, 200, { ok: true, projects: next });
  }
  const created = Object.assign({ id: crypto.randomUUID(), createdAt: new Date().toISOString() }, record);
  const next = await updateJson(REPO, PROJ_PATH, [], (d) => { const l = Array.isArray(d) ? d : []; l.unshift(created); return l; }, 'إضافة مشروع من لوحة Quadix');
  return json(res, 200, { ok: true, project: created, projects: next });
}

async function employeesRoute(req, res, method) {
  const u = await who(req);
  if (!u || u.kind !== 'admin') return json(res, 401, { ok: false, error: 'unauthorized' });
  if (method === 'GET') {
    try {
      const { data } = await employees();
      const list = (Array.isArray(data) ? data : []).map(publicEmployee);
      return json(res, 200, { ok: true, employees: list, perms: PERMS });
    } catch (e) {
      return json(res, 502, { ok: false, error: 'employees unavailable' });
    }
  }
  if (!allow('qemp:' + clientIp(req), 30, 60 * 60 * 1000)) return json(res, 429, { ok: false, error: 'Too many changes, slow down' });
  const b = await readBody(req);
  const action = clean(b.action, 20) || 'add';
  const e = b.employee || {};

  if (action === 'delete') {
    const id = clean(e.id, 60);
    if (!id) return json(res, 400, { ok: false, error: 'missing employee' });
    await updateJson(REPO, EMP_PATH, [], (d) => (Array.isArray(d) ? d : []).filter((x) => x.id !== id), 'حذف موظف من لوحة Quadix');
    return json(res, 200, { ok: true });
  }

  if (action === 'perms') {
    const id = clean(e.id, 60);
    if (!id) return json(res, 400, { ok: false, error: 'missing employee' });
    const perms = normPerms(e.perms);
    const next = await updateJson(REPO, EMP_PATH, [], (d) => (Array.isArray(d) ? d : []).map((x) => (x.id === id ? Object.assign({}, x, { perms }) : x)), 'تعديل صلاحيات موظف في Quadix');
    return json(res, 200, { ok: true, employees: next.map(publicEmployee) });
  }

  if (action === 'reset') {
    const id = clean(e.id, 60);
    let target = null;
    const list = (await employees()).data;
    target = (Array.isArray(list) ? list : []).find((x) => x.id === id);
    if (!target) return json(res, 404, { ok: false, error: 'employee not found' });
    const token = resetToken();
    const exp = Date.now() + 60 * 60 * 1000;
    await updateJson(REPO, EMP_PATH, [], (d) => (Array.isArray(d) ? d : []).map((x) => (x.id === id ? Object.assign({}, x, { reset: { token, exp } }) : x)), 'إعادة تعيين باسورد موظف Quadix');
    let mailed = true;
    try {
      await mail({
        to: target.email,
        subject: 'Reset your Quadix panel password',
        text: 'Hello,\n\nA new password was requested for your Quadix panel account.\n\nSet it here (valid for 60 minutes):\n' + PANEL + '?reset=' + token + '\n\nIf this was not you, ignore this email.\n'
      });
    } catch (err) { mailed = false; }
    return json(res, 200, { ok: true, mailed });
  }

  // add
  const email = clean(e.email, 160).toLowerCase();
  const password = String(e.password == null ? '' : e.password);
  const perms = normPerms(e.perms);
  if (!isEmail(email)) return json(res, 400, { ok: false, error: 'Enter a valid email' });
  if (password.length < 8) return json(res, 400, { ok: false, error: 'The password must be at least 8 characters' });
  const existing = (await employees()).data;
  const list = Array.isArray(existing) ? existing : [];
  if (list.some((x) => String(x.email || '').toLowerCase() === email)) return json(res, 409, { ok: false, error: 'That email is already on the team' });
  const record = { id: crypto.randomUUID(), email, name: clean(e.name, 80), hash: hashPassword(password), perms, createdAt: new Date().toISOString() };
  const next = await updateJson(REPO, EMP_PATH, [], (d) => { const l = Array.isArray(d) ? d : []; l.push(record); return l; }, 'إضافة موظف من لوحة Quadix');
  let mailed = true;
  try {
    await mail({
      to: email,
      subject: 'You were added to the Quadix team site',
      text: 'Hello,\n\nYou have been added to the Quadix team site.\n\nSign in here:\n' + PANEL + '\n\nUse the password your studio admin gave you. If you need a new one, open the sign-in page and choose "Forgot password".\n'
    });
  } catch (err) { mailed = false; }
  return json(res, 200, { ok: true, employee: publicEmployee(record), employees: next.map(publicEmployee), mailed });
}

async function resetRequest(req, res) {
  if (!allow('qrr:' + clientIp(req), 5, 60 * 60 * 1000)) return json(res, 429, { ok: false, error: 'Too many requests, try later' });
  const b = await readBody(req);
  const email = clean(b.email, 160).toLowerCase();
  if (!isEmail(email)) return json(res, 400, { ok: false, error: 'Enter a valid email' });
  try {
    const { data } = await employees();
    const list = Array.isArray(data) ? data : [];
    const target = list.find((x) => String(x.email || '').toLowerCase() === email);
    if (target) {
      const token = resetToken();
      const exp = Date.now() + 60 * 60 * 1000;
      await updateJson(REPO, EMP_PATH, [], (d) => (Array.isArray(d) ? d : []).map((x) => (x.id === target.id ? Object.assign({}, x, { reset: { token, exp } }) : x)), 'طلب إعادة تعيين باسورد Quadix');
      await mail({
        to: target.email,
        subject: 'Reset your Quadix panel password',
        text: 'Hello,\n\nSet a new password for your Quadix panel account here (valid for 60 minutes):\n' + PANEL + '?reset=' + token + '\n\nIf you did not ask for this, ignore this email.\n'
      }).catch(() => {});
    }
  } catch (e) {
    console.error('quadix reset-request:', e.message);
  }
  return json(res, 200, { ok: true });
}

async function resetPassword(req, res) {
  if (!allow('qrp:' + clientIp(req), 10, 60 * 60 * 1000)) return json(res, 429, { ok: false, error: 'Too many attempts, try later' });
  const b = await readBody(req);
  const token = clean(b.token, 120);
  const password = String(b.password == null ? '' : b.password);
  if (password.length < 8) return json(res, 400, { ok: false, error: 'The password must be at least 8 characters' });
  const list = (await employees()).data;
  const target = (Array.isArray(list) ? list : []).find((x) => x.reset && x.reset.token === token && Number(x.reset.exp) > Date.now());
  if (!target) return json(res, 400, { ok: false, error: 'This reset link is invalid or has expired' });
  await updateJson(REPO, EMP_PATH, [], (d) => (Array.isArray(d) ? d : []).map((x) => (x.id === target.id ? Object.assign({}, x, { hash: hashPassword(password), reset: null }) : x)), 'تغيير باسورد موظف Quadix');
  return json(res, 200, { ok: true });
}

module.exports = async function quadix(req, res, route) {
  const method = (req.method || 'GET').toUpperCase();
  try {
    if (route === 'quadix-login' && method === 'POST') return await login(req, res);
    if (route === 'quadix-employee-login' && method === 'POST') return await employeeLogin(req, res);
    if (route === 'quadix-me' && method === 'GET') return await me(req, res);
    if (route === 'quadix-inquiries' && method === 'GET') return await inquiries(req, res);
    if (route === 'quadix-projects') return await projectsRoute(req, res, method);
    if (route === 'quadix-employees') return await employeesRoute(req, res, method);
    if (route === 'quadix-reset-request' && method === 'POST') return await resetRequest(req, res);
    if (route === 'quadix-reset' && method === 'POST') return await resetPassword(req, res);
    return json(res, 404, { ok: false, error: 'not found' });
  } catch (e) {
    console.error('quadix ' + route + ':', e.message);
    return json(res, 500, { ok: false, error: 'server error' });
  }
};
