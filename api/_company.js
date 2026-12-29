'use strict';
// Company-site backend, served from Yovia's API host while the company-yovia
// Vercel project has no environment variables of its own.
// Reached as /api/health?company=<route>.
const crypto = require('crypto');
const { sendMail } = require('./_smtp');

const REPO = process.env.COMPANY_GH_REPO || 'shenuodayoussef2-boop/Company-Yovia';
const BRANCH = 'main';
const CONTENT_PATH = 'data/content.json';
const MESSAGES_PATH = 'data/messages.json';
const EMPTY_CONTENT = { employees: [], projects: [] };
const MAIL_TO = process.env.COMPANY_MAIL_TO || 'yoviaaicompany3@gmail.com';
const SECRET = process.env.COMPANY_SESSION_SECRET || '';
const ADMIN_PASSWORD = process.env.COMPANY_ADMIN_PASSWORD || '';
const QUADIX_HASH = process.env.QUADIX_ADMIN_HASH || '';
const QUADIX_SECRET = process.env.QUADIX_ADMIN_SECRET || '';
const ALLOWED = (process.env.COMPANY_ALLOWED_ORIGINS || 'https://company-yovia.vercel.app,https://quadix.vercel.app')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
// Origins that keep working even when COMPANY_ALLOWED_ORIGINS overrides the default.
const ALWAYS_ALLOWED = ['https://quadix.vercel.app'];

function cors(req, res) {
  const origin = req.headers.origin || '';
  if (ALLOWED.indexOf(origin) >= 0 || ALWAYS_ALLOWED.indexOf(origin) >= 0) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
}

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
      if (size > 3 * 1024 * 1024) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      raw += c;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

function clean(v, max) {
  return String(v == null ? '' : v)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .trim()
    .slice(0, max || 200);
}
function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}
function isDataImage(v, max) {
  return typeof v === 'string' && /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= max;
}
function isHttpUrl(v) {
  return /^https?:\/\/[^\s]+$/i.test(v);
}

const buckets = new Map();
function allow(key, limit, windowMs) {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) buckets.clear();
  return true;
}
function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
}

// ---------- session tokens ----------
function sign(exp) {
  return crypto.createHmac('sha256', SECRET).update(String(exp)).digest('base64url');
}
function issueToken() {
  const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
  return `${exp}.${sign(exp)}`;
}
function tokenOk(token) {
  if (!token || !SECRET) return false;
  const i = token.lastIndexOf('.');
  if (i < 0) return false;
  const exp = Number(token.slice(0, i));
  const sig = token.slice(i + 1);
  if (!exp || exp < Date.now()) return false;
  const good = sign(exp);
  if (sig.length !== good.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
  } catch (e) {
    return false;
  }
}
function authed(req) {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return !!(m && tokenOk(m[1].trim()));
}
function passwordOk(input) {
  if (!ADMIN_PASSWORD) return false;
  const a = crypto.createHash('sha256').update(String(input == null ? '' : input)).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}

// Quadix admin: the stored value is a scrypt hash (never the password itself).
function quadixPasswordOk(input) {
  const parts = String(QUADIX_HASH || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!N || !r || !p) return false;
  const salt = Buffer.from(parts[4], 'base64');
  const want = Buffer.from(parts[5], 'base64');
  if (!want.length) return false;
  let got;
  try {
    got = crypto.scryptSync(String(input == null ? '' : input), salt, want.length, { N, r, p, maxmem: 64 * 1024 * 1024 });
  } catch (e) {
    return false;
  }
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}
function quadixSign(exp) {
  return crypto.createHmac('sha256', QUADIX_SECRET).update('quadix:' + exp).digest('base64url');
}
function quadixIssue() {
  const exp = Date.now() + 12 * 60 * 60 * 1000;
  return exp + '.' + quadixSign(exp);
}
function quadixTokenOk(token) {
  if (!token || !QUADIX_SECRET) return false;
  const i = token.lastIndexOf('.');
  if (i < 0) return false;
  const exp = Number(token.slice(0, i));
  const sig = token.slice(i + 1);
  if (!exp || exp < Date.now()) return false;
  const good = quadixSign(exp);
  if (sig.length !== good.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
  } catch (e) {
    return false;
  }
}
function bearer(req) {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || '');
  return m ? m[1].trim() : '';
}

// ---------- GitHub storage ----------
function ghHeaders() {
  const token = process.env.COMPANY_GH_TOKEN;
  if (!token) throw new Error('github token missing');
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'yovia-company-site',
    'Content-Type': 'application/json'
  };
}
const ghApi = (p) => `https://api.github.com/repos/${REPO}/contents/${p}`;

async function ghGet(path) {
  const r = await fetch(`${ghApi(path)}?ref=${BRANCH}`, { headers: ghHeaders() });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`github get ${path} ${r.status}`);
  const j = await r.json();
  return { sha: j.sha, text: Buffer.from(j.content || '', 'base64').toString('utf8') };
}
async function ghPut(path, text, message, sha) {
  const body = { message, content: Buffer.from(text, 'utf8').toString('base64'), branch: BRANCH };
  if (sha) body.sha = sha;
  const r = await fetch(ghApi(path), { method: 'PUT', headers: ghHeaders(), body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`github put ${path} ${r.status}: ${(await r.text()).slice(0, 150)}`);
  return r.json();
}
async function readJson(path, fallback) {
  const f = await ghGet(path);
  if (!f) return { data: fallback, sha: null };
  try {
    return { data: JSON.parse(f.text), sha: f.sha };
  } catch (e) {
    return { data: fallback, sha: f.sha };
  }
}
async function updateJson(path, fallback, mutate, message) {
  let last = null;
  for (let i = 0; i < 3; i++) {
    const { data, sha } = await readJson(path, fallback);
    const next = mutate(data) || data;
    try {
      await ghPut(path, JSON.stringify(next, null, 2) + '\n', message, sha);
      return next;
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 300 + i * 500));
    }
  }
  throw last;
}

let cache = { at: 0, data: null };
async function getContent() {
  if (cache.data && Date.now() - cache.at < 20000) return cache.data;
  const { data } = await readJson(CONTENT_PATH, EMPTY_CONTENT);
  const norm = {
    employees: Array.isArray(data.employees) ? data.employees : [],
    projects: Array.isArray(data.projects) ? data.projects : []
  };
  cache = { at: Date.now(), data: norm };
  return norm;
}
function dropCache() {
  cache = { at: 0, data: null };
}
async function saveContent(mutate, message) {
  const next = await updateJson(CONTENT_PATH, EMPTY_CONTENT, (data) => {
    const norm = {
      employees: Array.isArray(data.employees) ? data.employees : [],
      projects: Array.isArray(data.projects) ? data.projects : []
    };
    return mutate(norm);
  }, message);
  dropCache();
  return next;
}

// ---------- routes ----------
async function contact(req, res) {
  const ip = clientIp(req);
  if (!allow('contact:' + ip, 6, 60 * 60 * 1000)) {
    return json(res, 429, { ok: false, error: 'بعتنالنا كتير، جرب بعد شوية' });
  }
  const b = await readBody(req);
  if (clean(b.website, 50)) return json(res, 200, { ok: true });

  // Which site sent this: the company site or the Quadix studio site.
  const origin = String(req.headers.origin || '').toLowerCase();
  const site = origin.indexOf('quadix.vercel.app') >= 0 ? 'quadix' : 'company';
  const siteName = site === 'quadix' ? 'Quadix' : 'يوفيا';
  const name = clean(b.name, 80);
  const email = clean(b.email, 120);
  const phone = clean(b.phone, 30);
  const company = clean(b.company, 120);
  const subjectLine = clean(b.subject, 160);
  const message = clean(b.message, 2000);
  if (name.length < 2) return json(res, 400, { ok: false, error: 'اكتب اسمك' });
  if (!isEmail(email)) return json(res, 400, { ok: false, error: 'الإيميل مش صح' });
  if (message.length < 5) return json(res, 400, { ok: false, error: 'اكتب رسالتك' });

  const at = new Date().toISOString();
  try {
    await updateJson(MESSAGES_PATH, [], (data) => {
      const list = Array.isArray(data) ? data : [];
      list.unshift({ id: crypto.randomUUID(), site, name, email, phone, company, subject: subjectLine, message, at, ip });
      return list.slice(0, 500);
    }, `رسالة جديدة من ${name}`);
  } catch (e) {
    console.error('company contact: store failed:', e.message);
  }

  const text = [
    'رسالة جديدة من فورم موقع ' + siteName,
    '',
    'الاسم: ' + name,
    'الإيميل: ' + email,
    'الموبايل: ' + (phone || '—'),
    company ? 'الشركة: ' + company : null,
    subjectLine ? 'محتاج إيه: ' + subjectLine : null,
    'الوقت: ' + at,
    '',
    'الرسالة:',
    message
  ].filter((line) => line !== null).join('\n');

  try {
    await sendMail({
      to: MAIL_TO,
      fromName: 'موقع ' + siteName,
      replyTo: email,
      subject: site === 'quadix'
        ? 'Quadix inquiry — ' + (subjectLine || name)
        : 'رسالة جديدة من موقع يوفيا — ' + name,
      text
    });
  } catch (e) {
    console.error('company contact: mail failed:', e.message);
    return json(res, 502, { ok: false, error: 'الإرسال اتأخر، جرب تاني' });
  }
  return json(res, 200, { ok: true });
}

function normaliseEmployee(item) {
  const name = clean(item.name, 80);
  const role = clean(item.role, 80);
  const photo = item.photo ? String(item.photo) : '';
  if (name.length < 2) throw new Error('اسم الموظف قصير');
  if (role.length < 2) throw new Error('اكتب وظيفة الموظف');
  if (photo && !isDataImage(photo, 400 * 1024)) throw new Error('الصورة كبيرة أو مش صورة');
  return { name, role, photo };
}
function normaliseProject(item) {
  const title = clean(item.title, 120);
  const client = clean(item.client, 80);
  const description = clean(item.description, 800);
  const link = clean(item.link, 300);
  const image = item.image ? String(item.image) : '';
  if (title.length < 2) throw new Error('اكتب اسم المشروع');
  if (image && !isDataImage(image, 600 * 1024)) throw new Error('الصورة كبيرة أو مش صورة');
  if (link && !isHttpUrl(link)) throw new Error('اللينك لازم يبدأ بـ http');
  return { title, client, description, link, image };
}

async function save(req, res, kind) {
  const b = await readBody(req);
  const action = clean(b.action, 20) || 'add';
  const item = b.item || {};
  const key = kind === 'employee' ? 'employees' : 'projects';
  const label = kind === 'employee' ? 'موظف' : 'مشروع';

  if (action === 'delete') {
    const id = clean(item.id, 60);
    if (!id) return json(res, 400, { ok: false, error: 'مفيش عنصر' });
    await saveContent((c) => {
      c[key] = c[key].filter((x) => x.id !== id);
      return c;
    }, `حذف ${label} من لوحة إدارة الموقع`);
    return json(res, 200, { ok: true });
  }

  let record;
  try {
    record = kind === 'employee' ? normaliseEmployee(item) : normaliseProject(item);
  } catch (e) {
    return json(res, 400, { ok: false, error: e.message });
  }

  const id = clean(item.id, 60);
  if (action === 'update' && id) {
    await saveContent((c) => {
      c[key] = c[key].map((x) => (x.id === id ? Object.assign({}, x, record, { id }) : x));
      return c;
    }, `تعديل ${label} من لوحة إدارة الموقع`);
    return json(res, 200, { ok: true });
  }

  const created = Object.assign({ id: crypto.randomUUID(), at: new Date().toISOString() }, record);
  await saveContent((c) => {
    c[key].unshift(created);
    return c;
  }, `إضافة ${label} جديد من لوحة إدارة الموقع`);
  return json(res, 200, { ok: true, item: created });
}

module.exports = async function company(req, res) {
  cors(req, res);
  if ((req.method || 'GET').toUpperCase() === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const route = String((req.query && req.query.company) || '').toLowerCase();
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (route === 'content' && method === 'GET') {
      const content = await getContent();
      res.setHeader('Cache-Control', 'public, max-age=15');
      return json(res, 200, content);
    }

    if (route === 'contact' && method === 'POST') return await contact(req, res);

    if (route === 'quadix-login' && method === 'POST') {
      if (!QUADIX_HASH || !QUADIX_SECRET) return json(res, 500, { ok: false, error: 'admin not configured' });
      if (!allow('qlogin:' + clientIp(req), 6, 15 * 60 * 1000)) {
        return json(res, 429, { ok: false, error: 'Too many attempts, try again in a few minutes' });
      }
      const b = await readBody(req);
      if (!quadixPasswordOk(b.password)) {
        await new Promise((r) => setTimeout(r, 400));
        return json(res, 401, { ok: false, error: 'Wrong password' });
      }
      return json(res, 200, { ok: true, token: quadixIssue() });
    }

    if (route === 'quadix-inquiries' && method === 'GET') {
      if (!quadixTokenOk(bearer(req))) return json(res, 401, { ok: false, error: 'unauthorized' });
      try {
        const { data } = await readJson(MESSAGES_PATH, []);
        const list = (Array.isArray(data) ? data : []).filter((m) => m && m.site === 'quadix').slice(0, 100);
        return json(res, 200, { ok: true, count: list.length, messages: list });
      } catch (e) {
        return json(res, 502, { ok: false, error: 'inbox unavailable' });
      }
    }

    if (route === 'login' && method === 'POST') {
      if (!allow('login:' + clientIp(req), 12, 15 * 60 * 1000)) {
        return json(res, 429, { ok: false, error: 'محاولات كتير، استنى شوية' });
      }
      const b = await readBody(req);
      if (!ADMIN_PASSWORD || !SECRET) return json(res, 500, { ok: false, error: 'إعدادات السيرفر ناقصة' });
      if (!passwordOk(b.password)) {
        await new Promise((r) => setTimeout(r, 400));
        return json(res, 401, { ok: false, error: 'الباسورد غلط' });
      }
      return json(res, 200, { ok: true, token: issueToken() });
    }

    if (route === 'me' && method === 'GET') {
      return authed(req) ? json(res, 200, { ok: true }) : json(res, 401, { ok: false, error: 'سجّل دخول الأول' });
    }

    if (route.indexOf('admin') === 0 || ['data', 'employee', 'project', 'message'].indexOf(route) >= 0) {
      if (!authed(req)) return json(res, 401, { ok: false, error: 'سجّل دخول الأول' });
      if (route === 'data' && method === 'GET') {
        const content = await getContent();
        let messages = [];
        try {
          const m = await readJson(MESSAGES_PATH, []);
          messages = Array.isArray(m.data) ? m.data : [];
        } catch (e) {
          console.error('company data: messages read failed:', e.message);
        }
        return json(res, 200, { ok: true, employees: content.employees, projects: content.projects, messages });
      }
      if (route === 'employee' && method === 'POST') return await save(req, res, 'employee');
      if (route === 'project' && method === 'POST') return await save(req, res, 'project');
      if (route === 'message' && method === 'POST') {
        const b = await readBody(req);
        const id = clean(b.id, 60);
        if (!id) return json(res, 400, { ok: false, error: 'مفيش رسالة' });
        await updateJson(MESSAGES_PATH, [], (data) => {
          const list = Array.isArray(data) ? data : [];
          return list.filter((x) => x.id !== id);
        }, 'حذف رسالة من لوحة الإدارة');
        return json(res, 200, { ok: true });
      }
    }

    return json(res, 404, { ok: false, error: 'مش موجود' });
  } catch (e) {
    console.error('company api error', route, e && e.message);
    return json(res, 500, { ok: false, error: 'حصل خطأ في السيرفر' });
  }
};
