'use strict';
// فحص إثبات التحويل. القاعدة: القرار النهائي للمالك في تيليجرام، والصورة بتوصل له هناك.
// خصوصية (16 ديسمبر): صورة التحويل فيها اسم المحوّل ورقم المستلم والمبلغ والتاريخ.
// ممنوع تطلع على أي طبقة مجانية من Gemini: شروط جوجل للطبقة المجانية بتمنع البيانات
// الشخصية، والمحتوى المُرسل ممكن يُستخدم لتحسين المنتج ويتراجع بشريًا.
// الفحص التلقائي بيشتغل بس لو المالك فعّل طبقة مدفوعة صريح: RECEIPT_VISION=paid
// و GEMINI_PAID_API_KEY موجود. غير كده مفيش أي صورة بتطلع برة التطبيق، والطلب بيروح
// للمالك بصورته في تيليجرام للمراجعة اليدوية زي ما هو.
const crypto = require('crypto');

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const PAID_KEY = process.env.GEMINI_PAID_API_KEY || '';
// مفتاح مدفوع + تفعيل صريح، وإلا مفيش أي نداء خارجي
const VISION_ON = String(process.env.RECEIPT_VISION || '').toLowerCase() === 'paid' && !!PAID_KEY;
// نفس الرقم اللي في صفحة الباقات
const TRANSFER_NUMBER = process.env.TRANSFER_NUMBER || '01229010082';
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-lite-latest', 'gemini-flash-latest'];
const MAX_AGE_HOURS = 48;

const PROMPT = [
  'أنت فاحص إيصالات تحويل محافظ موبايل مصرية (فودافون كاش، أورنج كاش، إي آند موني، إنستاباي).',
  'بص على الصورة وحدد: هل دي صورة إيصال تحويل ناجح؟ واستخرج البيانات اللي شايفها.',
  'أعد JSON فقط بدون أي كلام تاني بالشكل ده:',
  '{"is_receipt": true, "wallet": "", "amount": null, "currency": "EGP", "date": "", "time": "", "from": "", "to": "", "confidence": "high"}',
  'is_receipt: true بس لو الصورة نفسها إيصال تحويل أو رسالة تأكيد تحويل. أي صورة تانية (صورة شخص، منظر، سكرين شوت لتطبيق تاني) تبقى false.',
  'amount: رقم المبلغ بس بدون كلام. date: YYYY-MM-DD. time: HH:MM (24 ساعة). from/to: أرقام المحافظ زي ما هي في الصورة.',
  'confidence: high لو الأرقام والتاريخ واضحة، low لو الصورة مغبشة أو ناقصة أو مش متأكد من قراءة رقم.',
  'لو مش شايف حاجة من الحقول سيبها فاضية أو null. ممنوع تخترع رقم مش مكتوب في الصورة.'
].join('\n');

function digits(s) { return String(s == null ? '' : s).replace(/[^\d]/g, ''); }
function normNumber(s) {
  const d = digits(s);
  if (!d) return '';
  if (d.length === 12 && d.indexOf('20') === 0) return '0' + d.slice(2);
  if (d.length === 13 && d.indexOf('0020') === 0) return '0' + d.slice(4);
  return d;
}
function hashOf(buf) { return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 40); }
function sbHeaders(extra) {
  return Object.assign({ apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY }, extra || {});
}

async function extractWithGemini(buf, mime) {
  if (!VISION_ON || !PAID_KEY) return null;
  const body = {
    contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime || 'image/jpeg', data: buf.toString('base64') } }] }],
    generationConfig: { temperature: 0.1, maxOutputTokens: 400, responseMimeType: 'application/json' }
  };
  for (const model of GEMINI_MODELS) {
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(PAID_KEY), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000)
      });
      if (!r.ok) continue;
      const j = await r.json().catch(() => null);
      const text = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts
        ? j.candidates[0].content.parts.map(p => p.text || '').join('') : '';
      const m = String(text || '').match(/\{[\s\S]*\}/);
      if (!m) continue;
      const o = JSON.parse(m[0]);
      if (o && typeof o === 'object') return o;
    } catch (e) { /* الموديل ده مش متاح أو اتأخر: بنجرب اللي بعده */ }
  }
  return null;
}

async function seenBefore(hash) {
  try {
    const r = await fetch(SB_URL + '/rest/v1/user_memory?key=eq.' + encodeURIComponent('sys_receipt_' + hash) + '&select=user_id&limit=1', { headers: sbHeaders() });
    if (!r.ok) return false;
    const rows = await r.json().catch(() => []);
    return Array.isArray(rows) && rows.length > 0;
  } catch (e) { return false; }
}
async function remember(hash, userId) {
  try {
    await fetch(SB_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
      method: 'POST',
      headers: sbHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ user_id: userId, key: 'sys_receipt_' + hash, value: new Date().toISOString(), updated_at: new Date().toISOString() })
    });
  } catch (e) {}
}

function parseWhen(dateStr, timeStr) {
  const d = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = String(timeStr || '').trim();
  const hhmm = /^(\d{1,2}):(\d{2})/.exec(t);
  const iso = d + 'T' + (hhmm ? (String(hhmm[1]).padStart(2, '0') + ':' + hhmm[2]) : '00:00') + ':00+02:00';
  const ms = new Date(iso).getTime();
  return isFinite(ms) ? ms : null;
}

// بيرجع { ok, reason, checked, uncertain, fields, note }
async function judge(opts) {
  const buffer = opts.buffer;
  const price = (opts.price == null || !isFinite(Number(opts.price))) ? null : Number(opts.price);
  const userId = opts.userId || '';
  const hash = hashOf(buffer);

  if (await seenBefore(hash)) {
    return { ok: false, reason: 'الصورة دي اتبعتت قبل كده في طلب تحويل تاني. ارفع صورة التحويل الجديدة.', checked: true };
  }

  // من غير طبقة مدفوعة مفعّلة: مفيش أي قراءة تلقائية للصورة، والطلب بيكمّل للمراجعة اليدوية
  if (!VISION_ON) {
    return { ok: true, checked: false, uncertain: true, manual: true, note: 'الفحص التلقائي مقفول (خصوصية الصورة) — راجع صورة التحويل بنفسك قبل الموافقة.' };
  }
  const data = await extractWithGemini(buffer, opts.mime);
  if (!data) {
    return { ok: true, checked: false, uncertain: true, manual: true, note: 'الفحص التلقائي للصورة مامشاش دلوقتي — راجع الصورة بنفسك.' };
  }

  const confidence = String(data.confidence || '').toLowerCase() === 'high' ? 'high' : 'low';
  const isReceipt = data.is_receipt === true;
  const amount = (data.amount == null) ? null : Number(String(data.amount).replace(/[^\d.]/g, ''));
  const to = normNumber(data.to);
  const when = parseWhen(data.date, data.time);

  if (!isReceipt && confidence === 'high') {
    return { ok: false, reason: 'الصورة دي مش صورة تحويل محفظة. ارفع سكرين شوت التحويل نفسه من المحفظة.', checked: true };
  }
  if (amount != null && isFinite(amount) && price != null && amount < price) {
    return { ok: false, reason: 'المبلغ في الصورة ' + amount + ' جنيه، وسعر الباقة ' + price + ' جنيه. حوّل المبلغ كامل وارفع صورة التحويل.', checked: true };
  }
  if (to && to !== TRANSFER_NUMBER) {
    return { ok: false, reason: 'الرقم اللي اتحوّل عليه في الصورة مش رقم التحويل بتاع يوفيا. راجع الرقم في صفحة الباقات وحوّل عليه.', checked: true };
  }
  if (when != null && (Date.now() - when) > MAX_AGE_HOURS * 3600 * 1000) {
    return { ok: false, reason: 'تاريخ التحويل في الصورة قديم (أكتر من 48 ساعة). ارفع صورة تحويل حديثة.', checked: true };
  }
  if (when != null && when > Date.now() + 6 * 3600 * 1000) {
    return { ok: false, reason: 'تاريخ التحويل في الصورة في المستقبل. راجع الصورة.', checked: true };
  }

  const fields = {
    wallet: String(data.wallet || '').slice(0, 40),
    amount: (amount != null && isFinite(amount)) ? amount : null,
    date: String(data.date || '').slice(0, 20),
    time: String(data.time || '').slice(0, 10),
    from: normNumber(data.from),
    to: to
  };
  const missing = [];
  if (fields.amount == null) missing.push('المبلغ');
  if (!fields.date) missing.push('التاريخ');
  if (!fields.to) missing.push('الرقم المستلم');
  if (!fields.from) missing.push('رقم المحوّل');
  const uncertain = confidence === 'low' || missing.length > 0;

  if (uncertain) {
    return { ok: true, checked: true, uncertain: true, fields: fields, note: 'مش متأكد من كل بيانات الصورة' + (missing.length ? ' (ناقص: ' + missing.join('، ') + ')' : '') + ' — راجعها بنفسك.' };
  }
  await remember(hash, userId);
  return { ok: true, checked: true, uncertain: false, fields: fields, note: 'البيانات المستخرجة من الصورة واضحة.' };
}

module.exports = { judge, hashOf, normNumber, TRANSFER_NUMBER, visionEnabled: function () { return VISION_ON; } };
