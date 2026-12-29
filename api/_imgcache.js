'use strict';

// مكتبة الصور بتاعة يوفيا — ملف مساعد (مش دالة سيرفرلس، عشان حد الدوال في الخطة المجانية).
// الفكرة: كل صورة يوفيا بتولّدها بتتحفظ (الوصف + الكلمات المفتاحية + الصورة نفسها) في Supabase،
// والطلب اللي بيطابق صورة محفوظة بيرجعها فورًا من غير توليد جديد.
// ده بيحل حد Pollinations المجاني (صورة كل ٤٥ ثانية لكل شبكة) لأن التكرار مبقاش بيولّد تاني.
//
// التخزين: صفوف في user_memory بمفتاح img_<sha1 للوصف المنظّف> (زي ما share_ و xpert_ شغالين)،
// والصورة نفسها في bucket عام اسمه yovia-images على Supabase Storage عشان تتحمّل من عندنا
// ومتحسبش على حد Pollinations خالص.

const crypto = require('crypto');
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const BUCKET = 'yovia-images';
const KEY_PREFIX = 'img_';
const MATCH_AT = 0.8; // نسبة تطابق الوصف (تقاطع/اتحاد الكلمات) اللي بعدها نعتبرها نفس الطلب

// مهلة للنداءات: AbortSignal.timeout مش مضمون في كل نسخة Node على فيرشل
function sig(ms) {
  try { return (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') ? AbortSignal.timeout(ms) : undefined; }
  catch (e) { return undefined; }
}

function H(extra) {
  return Object.assign({ apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }, extra || {});
}

// تنظيف الوصف: توحيد الحروف العربية + شيل التشكيل والعلامات
function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}

// كلمات بتتكرر في كل طلب صورة ومش بتفرق بين صورة وصورة
const STOP = new Set(('a an the of in on at with and or for to from by is are be ' +
  'image images picture pictures photo photos pic draw make create generate render art ' +
  'صورة صوره صور ارسم اعمل اعملي لي من في على علي مع او و اللي ال اللي عايز عاوز').split(/\s+/));

function tokens(s) {
  return Array.from(new Set(norm(s).split(' ').filter(w => w && w.length > 1 && !STOP.has(w))));
}

function score(a, b) {
  const A = tokens(a), B = tokens(b);
  if (!A.length || !B.length) return 0;
  const bs = new Set(B);
  let inter = 0;
  A.forEach(w => { if (bs.has(w)) inter++; });
  const uni = new Set(A.concat(B)).size;
  return uni ? inter / uni : 0;
}

function keyFor(prompt) {
  return KEY_PREFIX + crypto.createHash('sha1').update(norm(prompt)).digest('hex').slice(0, 20);
}

// البحث في المكتبة: مفتاح مطابق بالظبط، أو أعلى تطابق فوق الحد.
// بنطابق على كلام المستخدم نفسه (الطلب) لأن الموديل بيكتب وصف إنجليزي مختلف كل مرة،
// وبنطابق كمان على وصف التوليد لو الوصف نفسه اتكرر.
async function find(prompt, requestText) {
  if (!SB_URL || !SB_KEY) return null;
  const req = String(requestText || '').trim() || String(prompt || '');
  const n = norm(req);
  if (!n) return null;
  const exact = KEY_PREFIX + crypto.createHash('sha1').update(n).digest('hex').slice(0, 20);
  try {
    const r = await fetch(SB_URL + '/rest/v1/user_memory?key=like.' + KEY_PREFIX + '*&select=key,value&limit=500', {
      headers: H(), signal: sig(6000)
    });
    if (!r.ok) return null;
    const rows = await r.json();
    if (!Array.isArray(rows) || !rows.length) return null;
    let best = null, bestScore = 0;
    for (const row of rows) {
      let v = null;
      try { v = JSON.parse(String(row.value || '{}')); } catch (e) { continue; }
      if (!v || !v.u) continue;
      let s = 0;
      if (row.key === exact) s = 1;
      else {
        s = Math.max(score(req, v.q || v.p), score(prompt, v.p) * 0.95);
      }
      if (s > bestScore) { bestScore = s; best = { url: String(v.u), prompt: String(v.p || ''), key: row.key }; }
    }
    if (best && bestScore >= MATCH_AT) return best;
    return null;
  } catch (e) { return null; }
}

let bucketReady = false;
async function ensureBucket() {
  if (bucketReady) return true;
  if (!SB_URL || !SB_KEY) return false;
  try {
    const r = await fetch(SB_URL + '/storage/v1/bucket', {
      method: 'POST', headers: H({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }), signal: sig(6000)
    });
    // 400/409 = موجود بالفعل
    bucketReady = r.ok || r.status === 400 || r.status === 409;
    return bucketReady;
  } catch (e) { return false; }
}

async function upload(name, buf, mime) {
  if (!(await ensureBucket())) return '';
  try {
    const r = await fetch(SB_URL + '/storage/v1/object/' + BUCKET + '/' + name, {
      method: 'POST',
      headers: H({ 'Content-Type': mime || 'image/jpeg', 'x-upsert': 'true', 'cache-control': '31536000' }),
      body: buf, signal: sig(12000)
    });
    if (!r.ok) return '';
    const pub = SB_URL + '/storage/v1/object/public/' + BUCKET + '/' + name;
    try {
      const chk = await fetch(pub, { method: 'HEAD', signal: sig(5000) });
      if (!chk.ok) return '';
    } catch (e) { return ''; }
    return pub;
  } catch (e) { return ''; }
}

async function save(userId, prompt, url, requestText) {
  if (!SB_URL || !SB_KEY || !userId || !url) return false;
  const req = String(requestText || '').trim() || String(prompt || '');
  const value = JSON.stringify({
    p: String(prompt || '').slice(0, 500),
    q: String(req).slice(0, 500),
    kw: tokens(req).slice(0, 24),
    u: String(url).slice(0, 600),
    at: new Date().toISOString()
  });
  try {
    const r = await fetch(SB_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
      method: 'POST',
      headers: H({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ user_id: userId, key: keyFor(req), value: value }),
      signal: sig(6000)
    });
    return r.ok;
  } catch (e) { return false; }
}

// العلامة المائية: Pollinations بتحرق شعارها في الشريط اللي تحت الصورة،
// وبنقص الشريط ده قبل الحفظ عشان المكتبة تفضل نضيفة. لو المكتبة مش موجودة، بنحفظ زي ما هو.
function loadJpeg() { try { return require('jpeg-js'); } catch (e) { return null; } }
function stripWatermark(buf) {
  const J = loadJpeg();
  if (!J) return buf;
  try {
    const d = J.decode(buf, { useTArray: true });
    if (!d || !d.width || !d.height) return buf;
    const cut = Math.round(d.height * 0.045); // حوالي 34 بكسل في صورة 768
    const nh = d.height - cut;
    if (nh < 32) return buf;
    const rowBytes = d.width * 4;
    const src = Buffer.from(d.data.buffer, d.data.byteOffset, d.data.length);
    const outData = Buffer.alloc(rowBytes * nh);
    src.copy(outData, 0, 0, rowBytes * nh);
    const enc = J.encode({ data: outData, width: d.width, height: nh }, 92);
    if (!enc || !enc.data) return buf;
    return Buffer.from(enc.data);
  } catch (e) { return buf; }
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// مسارين: بالمفتاح (gen.pollinations.ai — من غير علامة مائية ومن غير حد ال٤٥ ثانية)
// ومسار المجاني القديم (image.pollinations.ai) كاحتياطي لو المفتاح مش موجود أو وقع.
const POLL_KEY = process.env.POLLINATIONS_API_KEY || '';
const GEN_URL = 'https://gen.pollinations.ai/image/';
const CLASSIC_URL = 'https://image.pollinations.ai/prompt/';
const GEN_MODEL = 'z-image-turbo'; // موديل مجاني (مش مدفوع) على Pollinations

// Cloudflare Workers AI: بديل مجاني (١٠ آلاف neuron في اليوم، من غير كارت).
// بيتفعّل لما يبقى فيه CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN في البيئة.
const CF_ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID || '';
const CF_TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';
const CF_BASE = 'https://api.cloudflare.com/client/v4/accounts/' + CF_ACCOUNT + '/ai/run/';
const CF_ON = !!(CF_ACCOUNT && CF_TOKEN);

async function cfRun(model, body, form) {
  if (!CF_ON) return null;
  try {
    const opts = { method: 'POST', headers: { Authorization: 'Bearer ' + CF_TOKEN }, signal: sig(50000) };
    if (form) opts.body = body;
    else { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const r = await fetch(CF_BASE + model, opts);
    if (!r.ok) { const t = await r.text(); return { error: r.status + ' ' + String(t).slice(0, 160) }; }
    const j = await r.json();
    if (!j || j.success === false) return { error: 'cf fail ' + String((j && j.errors && j.errors[0] && j.errors[0].message) || '').slice(0, 120) };
    return j;
  } catch (e) { return { error: String((e && e.message) || e).slice(0, 120) }; }
}

function b64Of(dataUrl) { return String(dataUrl || '').replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, ''); }

// تعديل صورة على Cloudflare: flux-2-klein-4b (تعديل) وبعده SD1.5 img2img كاحتياطي
async function cfEdit(prompt, imageDataUrl) {
  if (!CF_ON) return '';
  const b64 = b64Of(imageDataUrl);
  if (!b64) return '';
  // ١) klein: multipart بصورة مدخلة
  try {
    const fd = new FormData();
    fd.append('prompt', prompt);
    fd.append('input_image', new Blob([Buffer.from(b64, 'base64')], { type: 'image/jpeg' }), 'photo.jpg');
    const j = await cfRun('@cf/black-forest-labs/flux-2-klein-4b', fd, true);
    if (j && j.result && j.result.image) return Buffer.from(j.result.image, 'base64');
  } catch (e) {}
  // ٢) SD1.5 img2img
  try {
    const j = await cfRun('@cf/runwayml/stable-diffusion-v1-5-img2img', { prompt: prompt, image_b64: b64, strength: 0.72, num_steps: 20, guidance: 7 });
    if (j && j.result && j.result.image) return Buffer.from(j.result.image, 'base64');
  } catch (e) {}
  return '';
}

// توليد صورة على Cloudflare (flux-1-schnell) — نضيفة من غير علامة مائية
async function cfGenerate(prompt, seed) {
  if (!CF_ON) return '';
  const j = await cfRun('@cf/black-forest-labs/flux-1-schnell', { prompt: prompt, steps: 4, seed: (seed % 1000000) });
  if (j && j.result && j.result.image) return Buffer.from(j.result.image, 'base64');
  return '';
}


async function fetchImage(url, key) {
  const opts = { signal: sig(25000) };
  if (key) opts.headers = { Authorization: 'Bearer ' + key };
  try { return await fetch(url, opts); } catch (e) { return null; }
}

// التوليد: المكتبة الأول، وبعدها التوليد، مع احتياطي مجاني لو النداء بالمفتاح فشل
async function generate(prompt, userId, requestText) {
  const p = String(prompt || '').slice(0, 500);
  if (!p.trim()) return { url: '', error: 'empty' };

  const hit = await find(p, requestText);
  if (hit) return { url: hit.url, cached: true };

  const seed = Math.floor(Math.random() * 1e6);
  const classic = CLASSIC_URL + encodeURIComponent(p) + '?width=1024&height=1024&nologo=true&seed=' + seed;
  const keyed = POLL_KEY ? (GEN_URL + encodeURIComponent(p) + '?width=768&height=768&model=' + GEN_MODEL + '&seed=' + seed) : '';

  let retryAfter = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    let r = null, usedKey = false;
    if (attempt === 0 && CF_ON) {
      try {
        const cfBuf = await cfGenerate(p, seed);
        if (cfBuf && cfBuf.length) {
          const cfName = crypto.createHash('sha1').update(norm(p) + '|cf|' + seed).digest('hex').slice(0, 20) + '.jpg';
          const cfHosted = await upload(cfName, cfBuf, 'image/jpeg');
          if (cfHosted) { await save(userId, p, cfHosted, requestText); return { url: cfHosted, cached: false, stored: true, via: 'cloudflare' }; }
        }
      } catch (e) {}
    }
    if (keyed && attempt === 0) {
      r = await fetchImage(keyed, POLL_KEY);
      usedKey = !!(r && r.ok);
    }
    if (!usedKey) r = await fetchImage(classic, '');
    if (r && r.ok) {
      const raw = Buffer.from(await r.arrayBuffer());
      // العلامة المائية بتيجي من مسار المجاني بس؛ النداء بالمفتاح بيرجع صورة نضيفة
      const buf = usedKey ? raw : stripWatermark(raw);
      const name = crypto.createHash('sha1').update(norm(p) + '|' + seed).digest('hex').slice(0, 20) + '.jpg';
      const hosted = await upload(name, buf, r.headers.get('content-type') || 'image/jpeg');
      const url = hosted || classic;
      await save(userId, p, url, requestText);
      return { url: url, cached: false, stored: !!hosted, keyed: usedKey };
    }
    if (r && r.status === 402 && !keyed) {
      retryAfter = Number(r.headers.get('retry-after')) || 45;
      if (attempt === 0 && retryAfter <= 20) { await sleep((retryAfter + 1) * 1000); continue; }
      return { url: '', error: 'limit', retryAfter: retryAfter };
    }
    if (attempt === 0) { await sleep(1500); continue; }
    return { url: '', error: 'failed' };
  }
  return { url: '', error: 'failed' };
}

// تعديل صورة المستخدم نفسه (هدوم/خلفية) مع الحفاظ على الوش: kontext الأول وklein احتياطي
const EDIT_MODELS = ['black-forest-labs/flux.1-kontext-pro', 'black-forest-labs/flux.2-klein-4b'];

async function edit(prompt, imageDataUrl) {
  if (!POLL_KEY) return { url: '', error: 'nokey' };
  const img = String(imageDataUrl || '');
  if (img.indexOf('data:image/') !== 0) return { url: '', error: 'noimage' };
  const p = "Keep the person's face exactly the same - same identity, same facial features, same skin tone, same hair, no beautification. Only change: " + String(prompt || '').slice(0, 400);
  for (let i = 0; i < EDIT_MODELS.length; i++) {
    const model = EDIT_MODELS[i];
    try {
      const r = await fetch('https://gen.pollinations.ai/v1/images/edits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + POLL_KEY },
        body: JSON.stringify({ model: model, prompt: p, image: [{ image_url: img }] }),
        signal: sig(45000)
      });
      if (!r.ok) continue;
      const j = await r.json();
      const b64 = j && j.data && j.data[0] && j.data[0].b64_json;
      if (!b64) continue;
      const buf = Buffer.from(b64, 'base64');
      const name = 'edit_' + crypto.createHash('sha1').update(b64.slice(0, 200) + Date.now()).digest('hex').slice(0, 20) + '.jpg';
      const hosted = await upload(name, buf, 'image/jpeg');
      if (hosted) return { url: hosted, model: model, edited: true };
    } catch (e) {}
  }
  // ٣) Cloudflare (مجاني) لو Pollinations رفض أو الرصيد خلص
  try {
    const cfBuf = await cfEdit(p, img);
    if (cfBuf && cfBuf.length) {
      const cfName = 'edit_' + crypto.createHash('sha1').update(cfBuf.slice(0, 200) + Date.now()).digest('hex').slice(0, 20) + '.jpg';
      const cfHosted = await upload(cfName, cfBuf, 'image/jpeg');
      if (cfHosted) return { url: cfHosted, model: 'cloudflare/flux-2-klein-4b', edited: true };
    }
  } catch (e) {}
  return { url: '', error: 'failed' };
}

module.exports = { generate: generate, edit: edit, find: find, save: save, norm: norm, tokens: tokens, score: score, stripWatermark: stripWatermark };
