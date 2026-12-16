'use strict';
// مواقع المستخدمين المنشورة.
// كل موقع صف واحد في user_memory بمفتاح sys_site_<slug>، والقيمة JSON:
// {slug,title,prompt,html,created,updated}
// اللينك العام /s/<slug> بيقرا الصف ده بمفتاح السيرفر وبيرجع HTML الصفحة بس —
// من غير أي بيانات عن صاحب الموقع ولا أي حاجة تانية من حسابه.
// البادئة sys_ مقصودة: قائمة ذاكرة المستخدم في الشات بتستثني مفاتيح sys_ فمش هتتلخبط.

const crypto = require('crypto');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || '';

const KEY_PREFIX = 'sys_site_';
const SLUG_RE = /^[a-z0-9]{8}$/;
const MAX_HTML = 400000;
// حدود عدد المواقع لكل باقة (الأرقام دي من صاحب المنتج). null = بلا حد.
const SITE_LIMITS = { FREE: 3, GO: 10, PRO: 30, ULTRA: null };

function ready() { return !!(SUPABASE_URL && SERVICE_KEY); }

function sbHeaders(extra) {
  return Object.assign({ apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY }, extra || {});
}

// الصفحة لازم تكون كاملة: بداية HTML ونهاية </html>. الكود المقطوع (حد التوكنز)
// بيترفض بدل ما يتنشر على لينك عام ويطلع للمستخدم صفحة ناقصة.
function isCompletePage(html) {
  const h = String(html || '');
  return h.length >= 200 && /<(html|body)[\s>]/i.test(h) && /<\/html\s*>/i.test(h);
}

function siteLimitFor(plan) {
  const p = String(plan || 'FREE').toUpperCase();
  return Object.prototype.hasOwnProperty.call(SITE_LIMITS, p) ? SITE_LIMITS[p] : SITE_LIMITS.FREE;
}

async function getJson(path, authHeader) {
  if (!ready()) return [];
  const headers = authHeader
    ? { apikey: PUBLISHABLE_KEY, Authorization: authHeader }
    : sbHeaders();
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/' + path, { headers });
    if (!r.ok) return [];
    const j = await r.json().catch(() => []);
    return Array.isArray(j) ? j : [];
  } catch (e) {
    return [];
  }
}

// الباقة الفعلية من yovia_subscriptions (نفس مصدر صفحة الباقات)، ولو مش موجودة أو منتهية = FREE
async function planFor(userId, authHeader) {
  if (!userId) return 'FREE';
  const q = 'yovia_subscriptions?select=plan,expires_at&user_id=eq.' + encodeURIComponent(userId) + '&limit=1';
  let rows = await getJson(q);
  if (!rows.length && authHeader) rows = await getJson(q, authHeader);
  const row = rows[0];
  if (!row || !row.plan) return 'FREE';
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) return 'FREE';
  return String(row.plan).toUpperCase();
}

function parseSite(row) {
  if (!row) return null;
  let v = null;
  try { v = JSON.parse(String(row.value || '')); } catch (e) { return null; }
  if (!v || !v.html) return null;
  return {
    slug: String(v.slug || String(row.key || '').replace(KEY_PREFIX, '')),
    title: String(v.title || 'موقع'),
    prompt: String(v.prompt || ''),
    html: String(v.html),
    created: String(v.created || ''),
    updated: String(v.updated || row.updated_at || '')
  };
}

async function listSites(userId) {
  if (!userId || !ready()) return [];
  const rows = await getJson('user_memory?user_id=eq.' + encodeURIComponent(userId) +
    '&key=like.' + KEY_PREFIX + '*&select=key,value,updated_at&order=updated_at.desc&limit=100');
  return rows.map(parseSite).filter(Boolean);
}

// للصفحة العامة: بالـ slug بس، من غير ما نعرف صاحب الموقع
async function getSite(slug) {
  slug = String(slug || '').toLowerCase();
  if (!SLUG_RE.test(slug) || !ready()) return null;
  const rows = await getJson('user_memory?key=eq.' + encodeURIComponent(KEY_PREFIX + slug) + '&select=key,value&limit=1');
  return parseSite(rows[0]);
}

async function slugTaken(slug) {
  const rows = await getJson('user_memory?key=eq.' + encodeURIComponent(KEY_PREFIX + slug) + '&select=user_id&limit=1');
  return rows.length > 0;
}

async function newSlug() {
  for (let i = 0; i < 6; i++) {
    const s = crypto.randomBytes(6).toString('hex').slice(0, 8);
    if (!(await slugTaken(s))) return s;
  }
  return crypto.randomBytes(8).toString('hex').slice(0, 8);
}

async function writeSite(userId, site) {
  if (!userId || !ready()) return false;
  const now = new Date().toISOString();
  const value = JSON.stringify({
    slug: site.slug,
    title: String(site.title || 'موقع').slice(0, 100),
    prompt: String(site.prompt || '').slice(0, 1000),
    html: String(site.html || ''),
    created: site.created || now,
    updated: now
  });
  if (value.length > MAX_HTML) return false;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
      method: 'POST',
      headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ user_id: userId, key: KEY_PREFIX + site.slug, value: value, updated_at: now })
    });
    return r.ok;
  } catch (e) {
    return false;
  }
}

async function deleteSite(userId, slug) {
  if (!userId || !ready() || !SLUG_RE.test(String(slug || ''))) return false;
  try {
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?user_id=eq.' + encodeURIComponent(userId) +
      '&key=eq.' + encodeURIComponent(KEY_PREFIX + slug), { method: 'DELETE', headers: sbHeaders({ Prefer: 'return=minimal' }) });
    return r.ok;
  } catch (e) {
    return false;
  }
}

function siteUrl(host, slug) {
  const h = String(host || '').replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/\/$/, '');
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

// نشر موقع جديد: بيحترم حد الباقة. التعديل مش بيمر من هنا فمش بياخد مكان.
async function publishNew(userId, authHeader, opts) {
  const html = String((opts && opts.html) || '');
  if (!html || html.length < 200) return { ok: false, reason: 'html' };
  const plan = await planFor(userId, authHeader);
  const lim = siteLimitFor(plan);
  const sites = await listSites(userId);
  if (lim !== null && sites.length >= lim) {
    return { ok: false, reason: 'limit', plan: plan, lim: lim, count: sites.length };
  }
  const slug = await newSlug();
  const ok = await writeSite(userId, { slug: slug, title: opts.title, prompt: opts.prompt, html: html });
  if (!ok) return { ok: false, reason: 'save', plan: plan, lim: lim, count: sites.length };
  return { ok: true, slug: slug, plan: plan, lim: lim, count: sites.length + 1 };
}

module.exports = {
  KEY_PREFIX, SLUG_RE, SITE_LIMITS, MAX_HTML,
  ready, isCompletePage, siteLimitFor, planFor, parseSite, listSites, getSite, writeSite, deleteSite,
  siteUrl, findSite, publishNew
};
