'use strict';

// أدوات يوفيا الخمسة — ملف مساعد (مش دالة سيرفرلس، عشان حد ١٢ دالة في الخطة المجانية).
// بيتنادى من api/agent.js: أي action يبدأ بـ t5_ بيوصل هنا.
// كل حاجة بتشتغل بمفتاح الخدمة على السيرفر، والتحقق من المستخدم بيحصل في agent.js قبل كده.
// الجداول: yovia_files / yovia_projects / yovia_project_items / yovia_job_runs / yovia_decisions

const crypto = require('crypto');
const SITES = require('./_quota');

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const PUB_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const BUCKET = 'yovia-files';
const MAX_FILE_BYTES = 3500000; // حد Vercel للجسم ٤.٥ ميجا، فبنقف عند ٣.٥

function json(res, code, obj) { res.status(code).json(obj); }
let USER_JWT = '';
function storageHeaders(extra) {
  return Object.assign({ apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }, extra || {});
}
function sbHeaders(extra) {
  // مع جلسة المستخدم بنبعت المفتاح العام في apikey (زي _quota.js) — مفتاح السر مع JWT بيرجّع 404
  const useUser = !!USER_JWT;
  return Object.assign({ apikey: useUser ? (PUB_KEY || SB_KEY) : SB_KEY, Authorization: useUser ? USER_JWT : ('Bearer ' + SB_KEY) }, extra || {});
}
async function sbService(path, opts) {
  opts = opts || {};
  const r = await fetch(SB_URL + '/rest/v1/' + path, {
    method: opts.method || 'GET',
    headers: storageHeaders(Object.assign({ 'Content-Type': 'application/json', Prefer: 'return=representation' }, opts.headers || {})),
    body: opts.body
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  return { ok: r.ok, status: r.status, data: data };
}
async function sb(path, opts) {
  opts = opts || {};
  const r = await fetch(SB_URL + '/rest/v1/' + path, {
    method: opts.method || 'GET',
    headers: sbHeaders(Object.assign({ 'Content-Type': 'application/json', Prefer: 'return=representation' }, opts.headers || {})),
    body: opts.body
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  return { ok: r.ok, status: r.status, data: data };
}
function clip(s, n) { return String(s == null ? '' : s).slice(0, n); }
function safeName(n) {
  const base = String(n || 'file').replace(/[^\w\u0600-\u06FF.\- ]+/g, '_').trim().slice(0, 90) || 'file';
  return base;
}
function kindOf(name, mime) {
  const n = String(name || '').toLowerCase();
  const m = String(mime || '').toLowerCase();
  if (m.indexOf('pdf') >= 0 || /\.pdf$/.test(n)) return 'pdf';
  if (m.indexOf('word') >= 0 || /\.docx?$/.test(n)) return 'docx';
  if (m.indexOf('sheet') >= 0 || m.indexOf('excel') >= 0 || /\.xlsx?$/.test(n)) return 'xlsx';
  if (m.indexOf('presentation') >= 0 || /\.pptx?$/.test(n)) return 'pptx';
  if (m.indexOf('image/') === 0 || /\.(png|jpe?g|gif|webp|heic)$/.test(n)) return 'image';
  if (m.indexOf('video/') === 0 || /\.(mp4|mov|webm)$/.test(n)) return 'video';
  if (m.indexOf('audio/') === 0 || /\.(mp3|wav|ogg|m4a)$/.test(n)) return 'audio';
  if (/\.(txt|md|csv)$/.test(n) || m.indexOf('text/') === 0) return 'text';
  if (/\.(js|ts|jsx|tsx|py|html|css|json|sql|php|c|cpp|java|dart|kt|swift|sh|xml|yml|yaml)$/.test(n)) return 'code';
  if (/\.(zip|rar|7z|tar|gz)$/.test(n)) return 'archive';
  return 'other';
}

/* ============================ ملفي ============================ */

async function filesList(userId, q) {
  let path = 'yovia_files?user_id=eq.' + encodeURIComponent(userId) + '&select=*&order=created_at.desc&limit=300';
  if (q && q.project_id) path += '&project_id=eq.' + encodeURIComponent(q.project_id);
  const r = await sb(path);
  let rows = Array.isArray(r.data) ? r.data : [];
  const needle = String((q && q.q) || '').trim().toLowerCase();
  if (needle) rows = rows.filter(f => String(f.name || '').toLowerCase().indexOf(needle) >= 0);
  return rows;
}

async function filesSave(userId, body) {
  const name = safeName(body.name);
  const b64 = String(body.data || '').replace(/^data:[^,]*,/, '');
  if (!b64) throw new Error('الملف فاضي.');
  let bytes;
  try { bytes = Buffer.from(b64, 'base64'); } catch (e) { throw new Error('الملف مش مقروء.'); }
  if (!bytes.length) throw new Error('الملف فاضي.');
  if (bytes.length > MAX_FILE_BYTES) throw new Error('الملف أكبر من ٣.٥ ميجا، مش هينفع يتحفظ في ملفي.');
  const id = crypto.randomUUID();
  const mime = clip(body.mime, 120) || 'application/octet-stream';
  // مسار التخزين لازم يكون ASCII (التخزين بيرفض الحروف العربية في المفتاح)
  const ext = (String(name).match(/\.([A-Za-z0-9]{1,8})$/) || [])[1] || '';
  const path = userId + '/' + id + (ext ? '.' + ext.toLowerCase() : '');
  const up = await fetch(SB_URL + '/storage/v1/object/' + BUCKET + '/' + encodeURIComponent(path).replace(/%2F/g, '/'), {
    method: 'POST',
    headers: storageHeaders({ 'Content-Type': mime, 'x-upsert': 'true', 'cache-control': '3600' }),
    body: bytes
  });
  if (!up.ok) {
    const t = await up.text().catch(() => '');
    throw new Error('مقدرتش أرفع الملف للتخزين (' + up.status + ') ' + clip(t, 120));
  }
  const row = {
    id: id, user_id: userId, name: name, kind: kindOf(name, mime), mime: mime,
    size_bytes: bytes.length, source: body.source === 'generated' ? 'generated' : 'upload',
    storage_path: path, project_id: body.project_id || null
  };
  const ins = await sb('yovia_files', { method: 'POST', body: JSON.stringify(row) });
  if (!ins.ok) throw new Error('اترفع الملف بس سجله ما اتحفظش. [' + ins.status + '] ' + clip(JSON.stringify(ins.data), 200));
  return (Array.isArray(ins.data) && ins.data[0]) || row;
}

async function fileOwned(userId, id) {
  const r = await sb('yovia_files?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(userId) + '&select=*&limit=1');
  const row = Array.isArray(r.data) ? r.data[0] : null;
  if (!row) throw new Error('الملف مش موجود.');
  return row;
}

async function fileUrl(userId, id) {
  const row = await fileOwned(userId, id);
  if (!row.storage_path) throw new Error('الملف ده ملوش نسخة متخزنة.');
  const r = await fetch(SB_URL + '/storage/v1/object/sign/' + BUCKET + '/' + encodeURIComponent(row.storage_path).replace(/%2F/g, '/'), {
    method: 'POST', headers: storageHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ expiresIn: 600 })
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.signedURL) throw new Error('مقدرتش أجهّز لينك التحميل.');
  return { url: SB_URL + '/storage/v1' + j.signedURL, name: row.name };
}

async function fileDelete(userId, id) {
  const row = await fileOwned(userId, id);
  if (row.storage_path) {
    await fetch(SB_URL + '/storage/v1/object/' + BUCKET + '/' + encodeURIComponent(row.storage_path).replace(/%2F/g, '/'), {
      method: 'DELETE', headers: storageHeaders()
    }).catch(() => null);
  }
  const r = await sb('yovia_files?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(userId), { method: 'DELETE' });
  if (!r.ok) throw new Error('مقدرتش أمسح الملف.');
  return { ok: true };
}

/* ============================ المشاريع ============================ */

async function projList(userId) {
  const r = await sb('yovia_projects?user_id=eq.' + encodeURIComponent(userId) + '&select=*&order=created_at.desc&limit=100');
  const projects = Array.isArray(r.data) ? r.data : [];
  if (!projects.length) return [];
  const ids = projects.map(p => p.id).join(',');
  const [items, files] = await Promise.all([
    sb('yovia_project_items?user_id=eq.' + encodeURIComponent(userId) + '&project_id=in.(' + ids + ')&select=project_id,kind'),
    sb('yovia_files?user_id=eq.' + encodeURIComponent(userId) + '&project_id=in.(' + ids + ')&select=project_id')
  ]);
  const counts = {};
  (Array.isArray(items.data) ? items.data : []).forEach(it => {
    counts[it.project_id] = counts[it.project_id] || { items: 0, files: 0 };
    counts[it.project_id].items++;
  });
  (Array.isArray(files.data) ? files.data : []).forEach(f => {
    counts[f.project_id] = counts[f.project_id] || { items: 0, files: 0 };
    counts[f.project_id].files++;
  });
  return projects.map(p => Object.assign({}, p, { counts: counts[p.id] || { items: 0, files: 0 } }));
}

async function projCreate(userId, body) {
  const name = clip(body.name, 120).trim();
  if (name.length < 2) throw new Error('اكتب اسم المشروع.');
  const r = await sb('yovia_projects', {
    method: 'POST', body: JSON.stringify({
      user_id: userId, name: name, description: clip(body.description, 600),
      color: /^#[0-9a-fA-F]{6}$/.test(String(body.color || '')) ? body.color : '#e0b25a'
    })
  });
  if (!r.ok) throw new Error('مقدرتش أعمل المشروع.');
  return (Array.isArray(r.data) && r.data[0]) || null;
}

async function projUpdate(userId, body) {
  const patch = { updated_at: new Date().toISOString() };
  if (body.name != null) {
    const n = clip(body.name, 120).trim();
    if (n.length < 2) throw new Error('اكتب اسم المشروع.');
    patch.name = n;
  }
  if (body.description != null) patch.description = clip(body.description, 600);
  if (body.status != null) patch.status = body.status === 'archived' ? 'archived' : 'active';
  const r = await sb('yovia_projects?id=eq.' + encodeURIComponent(body.id) + '&user_id=eq.' + encodeURIComponent(userId), { method: 'PATCH', body: JSON.stringify(patch) });
  if (!r.ok) throw new Error('مقدرتش أعدّل المشروع.');
  return (Array.isArray(r.data) && r.data[0]) || { ok: true };
}

async function projDelete(userId, id) {
  const r = await sb('yovia_projects?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(userId), { method: 'DELETE' });
  if (!r.ok) throw new Error('مقدرتش أمسح المشروع.');
  await sb('yovia_files?project_id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(userId), {
    method: 'PATCH', body: JSON.stringify({ project_id: null })
  });
  return { ok: true };
}

async function projItems(userId, id) {
  const [items, files] = await Promise.all([
    sb('yovia_project_items?project_id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(userId) + '&select=*&order=created_at.desc&limit=200'),
    sb('yovia_files?project_id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(userId) + '&select=*&order=created_at.desc&limit=200')
  ]);
  return {
    items: Array.isArray(items.data) ? items.data : [],
    files: Array.isArray(files.data) ? files.data : []
  };
}

async function projAddItem(userId, body) {
  const kind = ['chat', 'task', 'note', 'link'].indexOf(String(body.kind)) >= 0 ? String(body.kind) : 'note';
  const r = await sb('yovia_project_items', {
    method: 'POST', body: JSON.stringify({
      user_id: userId, project_id: body.project_id, kind: kind,
      ref_id: clip(body.ref_id, 120), title: clip(body.title, 200), url: clip(body.url, 500)
    })
  });
  if (!r.ok) throw new Error('مقدرتش أضيف العنصر للمشروع.');
  return (Array.isArray(r.data) && r.data[0]) || null;
}

async function projDelItem(userId, id) {
  const r = await sb('yovia_project_items?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(userId), { method: 'DELETE' });
  if (!r.ok) throw new Error('مقدرتش أمسح العنصر.');
  return { ok: true };
}

/* ============================ المهام المجدولة ============================ */

function cadenceFromBody(b) {
  const kind = String(b.kind || 'daily');
  const hour = Math.max(0, Math.min(23, Number(b.hour == null ? 8 : b.hour)));
  const minute = Math.max(0, Math.min(59, Number(b.minute == null ? 0 : b.minute)));
  if (kind === 'once') {
    const at = new Date(String(b.once_at || ''));
    if (!isFinite(at.getTime())) throw new Error('اختار ميعاد المهمة.');
    return { type: 'once', at: at.toISOString() };
  }
  if (kind === 'weekly') {
    const wd = Number(b.weekday == null ? 6 : b.weekday);
    return { type: 'weekly', weekday: Math.max(0, Math.min(6, wd)), hour: hour, minute: minute };
  }
  if (kind === 'monthly') {
    const md = Number(b.monthday == null ? 1 : b.monthday);
    return { type: 'monthly', monthday: Math.max(1, Math.min(28, md)), hour: hour, minute: minute };
  }
  return { type: 'daily', hour: hour, minute: minute };
}

async function jobAdd(userId, body) {
  const text = clip(body.text, 600).trim();
  if (text.length < 4) throw new Error('اكتب المهمة بالعربي الأول.');
  const title = clip(body.title, 120).trim() || text.slice(0, 60);
  const cadence = cadenceFromBody(body);
  const existing = await SITES.listJobs(userId);
  if (existing.length >= 30) throw new Error('وصلت لحد ٣٠ مهمة. امسح واحدة الأول.');
  const id = SITES.jobId();
  const now = new Date().toISOString();
  const next = SITES.nextRunFor(cadence);
  const ok = await SITES.saveJob(userId, {
    id: id, kind: 'task', text: text, title: title, cadence: cadence,
    next_run: next, status: 'active', created: now
  });
  if (!ok) throw new Error('مقدرتش أحفظ المهمة.');
  return { id: id, next_run: next };
}

async function jobRuns(userId, jobId) {
  let path = 'yovia_job_runs?user_id=eq.' + encodeURIComponent(userId) + '&select=*&order=ran_at.desc&limit=60';
  if (jobId) path += '&job_id=eq.' + encodeURIComponent(jobId);
  const r = await sb(path);
  return Array.isArray(r.data) ? r.data : [];
}

async function logRuns(userId, ran) {
  if (!ran || !ran.length) return;
  const rows = ran.map(x => ({
    user_id: userId, job_id: String(x.id), job_title: clip(x.text, 120),
    status: /ماشتغلتش|فشل/.test(String(x.result || '')) ? 'error' : 'ok',
    result: clip(x.result, 4000)
  }));
  await sb('yovia_job_runs', { method: 'POST', body: JSON.stringify(rows) }).catch(() => null);
}

function runner() {
  try { return require('./agent').__test.runDueJobs; } catch (e) { return null; }
}

async function jobRunNow(userId, jobId) {
  const jobs = await SITES.listJobs(userId);
  const job = jobs.find(j => j.id === jobId);
  if (!job) throw new Error('المهمة مش موجودة.');
  // نخليها مستحقة دلوقتي ونشغّل الرنر
  job.next_run = new Date(Date.now() - 1000).toISOString();
  job.status = 'active';
  await SITES.saveJob(userId, job);
  const run = runner();
  if (!run) throw new Error('الرنر مش جاهز.');
  const ran = await run(userId, 5);
  await logRuns(userId, ran);
  const mine = (ran || []).filter(x => String(x.id) === String(jobId))[0] || null;
  const after = (await SITES.listJobs(userId)).find(j => j.id === jobId) || null;
  return { ran: !!mine, result: mine ? mine.result : '', job: after };
}

async function jobTick(userId) {
  const run = runner();
  if (!run) throw new Error('الرنر مش جاهز.');
  const before = {};
  if (userId) {
    (await SITES.listJobs(userId)).forEach(j => { before[j.id] = j.last_run || ''; });
  }
  const ran = await run(userId || null, userId ? 5 : 20);
  if (userId) await logRuns(userId, ran);
  // إشعار موبايل حقيقي لما تذكير أو مهمة تستحق (حتى لو الصفحة مقفولة)
  if (userId && Array.isArray(ran) && ran.length) {
    try { await require('./push').pushDue(userId, ran); } catch (e) { console.error('push due', e && e.message); }
  }
  else {
    // رنر لكل المستخدمين: بنسجّل لكل مستخدم على حدة
    const jobs = await SITES.dueJobs(null, new Date().toISOString(), 50).catch(() => []);
    const byUser = {};
    (jobs || []).forEach(j => { byUser[j.user_id] = 1; });
    for (const uid of Object.keys(byUser)) {
      const list = await SITES.listJobs(uid);
      const justRan = list.filter(j => j.last_run && new Date(j.last_run).getTime() > Date.now() - 120000);
      await logRuns(uid, justRan.map(j => ({ id: j.id, text: j.title || j.text, result: j.last_result })));
      if (justRan.length) {
        try { await require('./push').pushDue(uid, justRan.map(j => ({ id: j.id, text: j.title || j.text, result: j.last_result }))); } catch (e) { console.error('push due', e && e.message); }
      }
    }
  }
  return { ran: (ran || []).length, results: ran || [] };
}

/* ============================ سجل القرارات ============================ */

const OUTCOMES = ['pending', 'success', 'partial', 'failed'];

async function decList(userId) {
  const r = await sb('yovia_decisions?user_id=eq.' + encodeURIComponent(userId) + '&select=*&order=decided_at.desc&limit=200');
  return Array.isArray(r.data) ? r.data : [];
}

function decOptions(v) {
  let arr = v;
  if (typeof arr === 'string') { try { arr = JSON.parse(arr); } catch (e) { arr = []; } }
  if (!Array.isArray(arr)) arr = [];
  return arr.map(x => clip(typeof x === 'string' ? x : (x && (x.text || x.label)) || '', 200)).filter(Boolean).slice(0, 12);
}

async function decSave(userId, body) {
  const title = clip(body.title, 200).trim();
  if (title.length < 3) throw new Error('اكتب القرار الأول.');
  const row = {
    user_id: userId, title: title, context: clip(body.context, 2000),
    options: JSON.stringify(decOptions(body.options)),
    chosen: clip(body.chosen, 200), reason: clip(body.reason, 1000)
  };
  if (body.id) {
    const r = await sb('yovia_decisions?id=eq.' + encodeURIComponent(body.id) + '&user_id=eq.' + encodeURIComponent(userId), {
      method: 'PATCH', body: JSON.stringify(row)
    });
    if (!r.ok) throw new Error('مقدرتش أحفظ التعديل.');
    return (Array.isArray(r.data) && r.data[0]) || { ok: true };
  }
  const r = await sb('yovia_decisions', { method: 'POST', body: JSON.stringify(row) });
  if (!r.ok) throw new Error('مقدرتش أحفظ القرار.');
  return (Array.isArray(r.data) && r.data[0]) || null;
}

async function decOutcome(userId, body) {
  const outcome = OUTCOMES.indexOf(String(body.outcome)) >= 0 ? String(body.outcome) : 'pending';
  const r = await sb('yovia_decisions?id=eq.' + encodeURIComponent(body.id) + '&user_id=eq.' + encodeURIComponent(userId), {
    method: 'PATCH',
    body: JSON.stringify({ outcome: outcome, outcome_note: clip(body.note, 1000), outcome_at: outcome === 'pending' ? null : new Date().toISOString() })
  });
  if (!r.ok) throw new Error('مقدرتش أسجّل النتيجة.');
  return (Array.isArray(r.data) && r.data[0]) || { ok: true };
}

async function decDelete(userId, id) {
  const r = await sb('yovia_decisions?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(userId), { method: 'DELETE' });
  if (!r.ok) throw new Error('مقدرتش أمسح القرار.');
  return { ok: true };
}


/* ============================ الذاكرة ============================ */

const MEM_OFF = 'sys_memory_off';

async function memList(userId) {
  const r = await sbService('user_memory?user_id=eq.' + encodeURIComponent(userId) + '&select=key,value,source,updated_at&order=updated_at.desc&limit=200');
  const rows = (Array.isArray(r.data) ? r.data : []).filter(function (x) {
    const k = String(x.key || '');
    return k.indexOf('sys_') !== 0 && k.indexOf('feedback_') !== 0 && k.indexOf('share_') !== 0;
  });
  let off = false;
  const offRow = await sbService('user_memory?user_id=eq.' + encodeURIComponent(userId) + '&key=eq.' + MEM_OFF + '&select=value&limit=1');
  if (Array.isArray(offRow.data) && offRow.data[0]) off = String(offRow.data[0].value) === '1';
  return { fields: rows, off: off };
}

async function memSet(userId, body) {
  const key = String(body.key || '').trim();
  if (!/^[a-zA-Z0-9_\u0600-\u06FF-]{1,40}$/.test(key)) throw new Error('المفتاح مش صالح.');
  const val = clip(body.value, 1500).trim();
  if (!val) throw new Error('اكتب القيمة الأول.');
  const r = await sbService('user_memory?on_conflict=user_id,key', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: userId, key: key, value: val, source: 'user', updated_at: new Date().toISOString() })
  });
  if (!r.ok) throw new Error('مقدرتش أحفظ التعديل.');
  return { ok: true, key: key, value: val };
}

async function memDel(userId, key) {
  const k = String(key || '');
  if (!k || k.indexOf('sys_') === 0) throw new Error('العنصر ده مش قابل للمسح من هنا.');
  const r = await sbService('user_memory?user_id=eq.' + encodeURIComponent(userId) + '&key=eq.' + encodeURIComponent(k), { method: 'DELETE' });
  if (!r.ok) throw new Error('مقدرتش أمسح العنصر.');
  return { ok: true };
}

async function memWipe(userId) {
  const r = await sbService('user_memory?user_id=eq.' + encodeURIComponent(userId) + '&key=not.like.sys_*&key=not.like.share_*&key=not.like.feedback_*', { method: 'DELETE' });
  if (!r.ok) throw new Error('مقدرتش أمسح الذاكرة.');
  return { ok: true };
}

async function memOff(userId, off) {
  const r = await sbService('user_memory?on_conflict=user_id,key', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: userId, key: MEM_OFF, value: off ? '1' : '0', source: 'sys', updated_at: new Date().toISOString() })
  });
  if (!r.ok) throw new Error('مقدرتش أغيّر إعداد الذاكرة.');
  return { ok: true, off: !!off };
}

/* ============================ الراوتر ============================ */

async function handle(req, res, action, userId, body) {
  try {
    USER_JWT = String(req.headers.authorization || '');
    if (!userId) return json(res, 401, { error: 'سجّل الدخول الأول.', need_login: true });
    if (!SB_URL || !SB_KEY) return json(res, 500, { error: 'إعدادات السيرفر ناقصة.' });
    body = body || {};


    /* --- ملفي --- */
    if (action === 't5_files_list') return json(res, 200, { ok: true, files: await filesList(userId, body) });
    if (action === 't5_files_save') return json(res, 200, { ok: true, file: await filesSave(userId, body) });
    if (action === 't5_files_url') return json(res, 200, Object.assign({ ok: true }, await fileUrl(userId, body.id)));
    if (action === 't5_files_delete') return json(res, 200, await fileDelete(userId, body.id));
    if (action === 't5_files_link') {
      const r = await sb('yovia_files?id=eq.' + encodeURIComponent(body.id) + '&user_id=eq.' + encodeURIComponent(userId), {
        method: 'PATCH', body: JSON.stringify({ project_id: body.project_id || null })
      });
      if (!r.ok) throw new Error('مقدرتش أضيف الملف للمشروع.');
      return json(res, 200, { ok: true });
    }

    /* --- المشاريع --- */
    if (action === 't5_proj_list') return json(res, 200, { ok: true, projects: await projList(userId) });
    if (action === 't5_proj_create') return json(res, 200, { ok: true, project: await projCreate(userId, body) });
    if (action === 't5_proj_update') return json(res, 200, { ok: true, project: await projUpdate(userId, body) });
    if (action === 't5_proj_delete') return json(res, 200, await projDelete(userId, body.id));
    if (action === 't5_proj_items') return json(res, 200, Object.assign({ ok: true }, await projItems(userId, body.id)));
    if (action === 't5_proj_add_item') return json(res, 200, { ok: true, item: await projAddItem(userId, body) });
    if (action === 't5_proj_del_item') return json(res, 200, await projDelItem(userId, body.id));

    /* --- المهام المجدولة --- */
    if (action === 't5_jobs_list') {
      const jobs = await SITES.listJobs(userId);
      return json(res, 200, { ok: true, jobs: jobs, limit: 30 });
    }
    if (action === 't5_jobs_add') return json(res, 200, Object.assign({ ok: true }, await jobAdd(userId, body)));
    if (action === 't5_jobs_set') {
      const jobs = await SITES.listJobs(userId);
      const job = jobs.find(j => j.id === String(body.id || ''));
      if (!job) throw new Error('المهمة مش موجودة.');
      if (body.op === 'delete') {
        const ok = await SITES.deleteJob(userId, job.id);
        if (!ok) throw new Error('مقدرتش أمسح المهمة.');
        return json(res, 200, { ok: true });
      }
      if (body.op === 'pause') { job.status = 'paused'; }
      else if (body.op === 'resume') {
        job.status = 'active';
        if (!job.next_run || new Date(job.next_run).getTime() <= Date.now()) job.next_run = SITES.nextRunFor(job.cadence) || job.next_run;
      } else if (body.op === 'edit') {
        if (body.text != null) job.text = clip(body.text, 600);
        if (body.title != null) job.title = clip(body.title, 120);
        if (body.kind) job.cadence = cadenceFromBody(body);
        if (body.kind) job.next_run = SITES.nextRunFor(job.cadence) || job.next_run;
        job.status = 'active';
      } else throw new Error('عملية غير معروفة.');
      const ok = await SITES.saveJob(userId, job);
      if (!ok) throw new Error('مقدرتش أحفظ التغيير.');
      return json(res, 200, { ok: true, job: job });
    }
    if (action === 't5_jobs_run_now') return json(res, 200, Object.assign({ ok: true }, await jobRunNow(userId, String(body.id || ''))));
    if (action === 't5_jobs_runs') return json(res, 200, { ok: true, runs: await jobRuns(userId, body.id ? String(body.id) : '') });
    if (action === 't5_jobs_tick') return json(res, 200, Object.assign({ ok: true }, await jobTick(userId)));

    /* --- الذاكرة --- */
    if (action === 't5_mem_list') return json(res, 200, Object.assign({ ok: true }, await memList(userId)));
    if (action === 't5_mem_set') return json(res, 200, await memSet(userId, body));
    if (action === 't5_mem_del') return json(res, 200, await memDel(userId, body.key));
    if (action === 't5_mem_wipe') return json(res, 200, await memWipe(userId));
    if (action === 't5_mem_off') return json(res, 200, await memOff(userId, !!body.off));

    /* --- سجل القرارات --- */
    if (action === 't5_dec_list') return json(res, 200, { ok: true, decisions: await decList(userId) });
    if (action === 't5_dec_save') return json(res, 200, { ok: true, decision: await decSave(userId, body) });
    if (action === 't5_dec_outcome') return json(res, 200, { ok: true, decision: await decOutcome(userId, body) });
    if (action === 't5_dec_delete') return json(res, 200, await decDelete(userId, body.id));

    return json(res, 404, { error: 'أداة غير معروفة: ' + clip(action, 40) });
  } catch (e) {
    return json(res, 400, { error: String((e && e.message) || 'حصل خطأ. جرّب تاني.') });
  }
}

module.exports = { handle, kindOf, BUCKET, tickAll: () => jobTick(null) };
