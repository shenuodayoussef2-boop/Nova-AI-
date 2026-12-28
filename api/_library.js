'use strict';

// مكتبة الأكواد والقوالب بتاعة يوفيا — ملف مساعد (مش دالة سيرفرلس، عشان حد الدوال في الخطة المجانية).
// الفكرة: يوفيا قبل ما تكتب أي كود أو صفحة أو نظام، تدوّر هنا الأول وتستخدم اللي تلاقيه،
// بدل ما تخترع الصفحة من الصفر كل مرة.
//
// الجدول: yovia_library (Supabase) + دالة بحث yovia_library_search + دالة قراءة yovia_library_read.
// كل عنصر = قطعة صغيرة (snippet / component / layout / template / pattern / site) مش موقع كامل متزحف،
// ومعاه source_url و license عشان المصدر يفضل معروف.

const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const RPC_TIMEOUT = 4500;

// كلمات الطلب اللي مش بتوصف المطلوب — بنشيلها من نص البحث عشان المطابقة تبقى على الجوهر
const AR_STOP = new Set(['اعمل','اعملي','اعمللى','اعمليلى','اعملولي','صمم','صممي','ابني','ابنلي','انشئ','أنشئ','سوي','سوّي','عايز','عاوز','محتاج','ممكن','من','فضلك','لي','لى','لو','سمحت','عندي','عايزة','محتاجة','مطلوب','ابعت','هات','جهز','حضّر','حضر','وريني','شوف','قولي','مش','مش عايز','يكون','فيها','فيه','اللي','عشان','كده','زي','زى','بالظبط','حاجة','حاجه','برضو','كمان','دلوقتي','النهاردة']);
const EN_STOP = new Set(['a','an','the','for','me','my','please','make','build','create','design','new','i','want','need','can','you','some','of','with','page','site','website','app','and','to','in','on','it','that','like','similar','one']);

function cleanQuery(q) {
  const raw = String(q || '').replace(/\s+/g, ' ').trim().slice(0, 400);
  const words = raw.split(/[\s،,.:;!?()\[\]{}"'«»]+/).filter(Boolean);
  const keep = words.filter(function (w) {
    const low = w.toLowerCase();
    if (AR_STOP.has(w) || EN_STOP.has(low)) return false;
    return w.length > 1;
  });
  // لو شيلنا كل حاجة، نرجّع النص الأصلي بدل استعلام فاضي
  return (keep.length ? keep.join(' ') : raw).slice(0, 240);
}

// نية كود/بناء: أي طلب فيه كود أو صفحة أو نظام أو تطبيق أو قالب
const RE_CODE_INTENT = /(موقع|صفحة|صفحه|لاندنج|لاندينج|هبوط|تطبيق|ابلكيشن|نظام|سيستم|داشبورد|لوحة\s*تحكم|متجر|سلة|عربة|لوجين|تسجيل\s*دخول|تسجيل\s*الدخول|انشاء\s*حساب|إنشاء\s*حساب|فورم|فورمة|كود|برمجة|سكربت|API|واجهة|يو\s*اي|يوآي|\bUI\b|\bUX\b|\bhtml\b|\bcss\b|\bjavascript\b|\bjs\b|\bphp\b|\breact\b|\bnext\.?js\b|\bpython\b|\btailwind\b|\bbootstrap\b|\blanding\b|\bwebsite\b|\bweb\s*site\b|\bwebpage\b|\bweb\s*page\b|\bapp\b|\bdashboard\b|\blogin\b|\bsign\s*-?\s*up\b|\bsignup\b|\btemplate\b|\bcomponent\b|\bsnippet\b|\bcrud\b|\badmin\b|\bstore\b|\becommerce\b|\bportfolio\b|\bblog\b|\bapi\b)/i;

function isCodeIntent(text) {
  const t = String(text || '');
  if (!t) return false;
  if (RE_CODE_INTENT.test(t)) return true;
  // «حاجة زي موقع كذا» أو اسم قالب معروف
  return /(قالب|مكتبة|library|theme|boilerplate)/i.test(t);
}

// لغة الكود المطلوبة من نص المستخدم — عشان طلب «سلايدر جافاسكريبت» يرجع JS مش صفحة جاهزة
const LANG_HINTS = [
  ['typescript', /(typescript|\bts\b|رياكت|react|next\.?js|tsx)/i],
  ['javascript', /(javascript|\bjs\b|جافا\s*سكريبت|سكربت|node\.?js|jquery|فانيلا)/i],
  ['csharp', /(c#|csharp|c\s*sharp|دوت\s*نت|\.net|asp\.?net)/i],
  ['cpp', /(c\+\+|cpp|سي\s*\+\+)/i],
  ['python', /(python|بايثون|بايثون|django|flask|fastapi|pandas)/i],
  ['java', /(java(?!script)|جافا(?!\s*سكريبت))/i],
  ['php', /(php|لارافيل|laravel|ووردبريس|wordpress)/i],
  ['sql', /(sql|قاعدة\s*بيانات|استعلام|postgres|mysql|supabase|جدول\s*بيانات)/i],
  ['css', /(css|ستايل\s*شيت|تنسيق|sass|scss|tailwind)/i],
  ['html', /(html|صفحة|موقع|لاندنج|template|قالب|section|قسم)/i]
];

function langFor(text) {
  const t = String(text || '');
  for (let i = 0; i < LANG_HINTS.length; i++) {
    if (LANG_HINTS[i][1].test(t)) return LANG_HINTS[i][0];
  }
  return '';
}

async function rpc(fn, body) {
  if (!SB_URL || !SB_KEY) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(function () { ctrl.abort(); }, RPC_TIMEOUT);
  try {
    const r = await fetch(SB_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST',
      headers: {
        apikey: SB_KEY,
        Authorization: 'Bearer ' + SB_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body || {}),
      signal: ctrl.signal
    });
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
    if (!r.ok) {
      console.error('library rpc ' + fn, r.status, String(text || '').slice(0, 200));
      return null;
    }
    return data;
  } catch (e) {
    console.error('library rpc ' + fn, e && e.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function search(q, k, lang) {
  const query = cleanQuery(q);
  if (!query) return [];
  const limit = Math.max(1, Math.min(Number(k) || 4, 8));
  const want = String(lang || langFor(q) || '');
  let rows = await rpc('yovia_library_search', { q: query, k: limit, p_lang: want || null });
  if (!Array.isArray(rows)) rows = [];
  // لو فلتر اللغة رجّع فاضي (مفيش كود باللغة دي للموضوع)، بنبحث من غير فلتر بدل ما نرجّع ولا حاجة
  if (!rows.length && want) rows = await rpc('yovia_library_search', { q: query, k: limit, p_lang: null });
  if (!Array.isArray(rows)) return [];
  return rows.filter(function (r) { return Number(r.score || 0) >= 0.35; });
}

async function read(slug) {
  const s = String(slug || '').trim();
  if (!s) return null;
  const rows = await rpc('yovia_library_read', { p_slug: s });
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

function clip(s, n) {
  const t = String(s || '');
  return t.length > n ? t.slice(0, n) + '\n…(الباقي اتقص)' : t;
}

function metaLine(r) {
  const bits = [];
  if (r.kind) bits.push(r.kind);
  if (r.category) bits.push(r.category);
  if (r.lang) bits.push(r.lang);
  return bits.join(' · ');
}

function sourceLine(r) {
  const bits = [];
  if (r.author) bits.push('المصدر: ' + r.author);
  else if (r.source_url) bits.push('المصدر: ' + r.source_url);
  if (r.source_url && r.author) bits.push(r.source_url);
  if (r.license) bits.push('الترخيص: ' + r.license);
  return bits.join(' — ');
}

// بلوك جاهز يتحقن في سياق الموديل: نتايج البحث + أول جزء من كود أقرب عنصر
async function brief(query, opts) {
  opts = opts || {};
  const k = opts.k || 3;
  const codeChars = opts.codeChars || 2200;
  let rows = [];
  try { rows = await search(query, k, opts.lang); } catch (e) { rows = []; }
  if (!rows.length) {
    return '\n\n[مكتبة يوفيا — مفيش نتيجة مطابقة]\nبحثت في المكتبة قبل ما أكتب، ومفيش عنصر مطابق للطلب ده. اكتب من معرفتك بقواعد التصميم العادية، وخلّي الشكل زي هوية يوفيا (أبيض/أسود، بسيط، متجاوب).';
  }
  const lines = ['\n\n[مكتبة يوفيا — نتائج بحث تلقائي قبل الكتابة]',
    'دي عناصر حقيقية من مكتبة الأكواد (مش من راسك). القاعدة: ابنِ على أقرب عنصر، متبدأش من الصفر، وكمّل الناقص بدل ما تعيد كتابة كل حاجة. غيّر المحتوى والأسماء والألوان اللي المستخدم طلبها، وسيب التركيب والستايل.'];
  rows.forEach(function (r, i) {
    lines.push('');
    lines.push((i + 1) + ') ' + (r.title_ar || r.title) + ' [slug: ' + r.slug + '] — ' + metaLine(r));
    if (r.use_when) lines.push('   امتى تستخدمه: ' + clip(r.use_when, 220));
    else if (r.description) lines.push('   ' + clip(r.description, 220));
    const src = sourceLine(r);
    if (src) lines.push('   ' + src);
    const preview = r.code_preview || '';
    if (preview) {
      lines.push('   أول جزء من الكود:');
      lines.push('   ```' + (r.lang || 'html'));
      lines.push('   ' + clip(preview, i === 0 ? codeChars : 500).split('\n').join('\n   '));
      lines.push('   ```');
    }
  });
  lines.push('');
  lines.push('لو محتاج الكود الكامل لأي عنصر من دول، نادي أداة library_read بالـ slug بتاعه. متقولش للمستخدم إنك بتدوّر في مكتبة؛ دي خطوة داخلية.');
  return lines.join('\n');
}

// أقرب عنصر واحد بكوده الكامل (للبناء على مرحلتين: الصفحة بتتبني على قالب حقيقي)
async function baseFor(query, maxChars, optsLang) {
  let rows = [];
  try { rows = await search(query, 2, optsLang); } catch (e) { rows = []; }
  if (!rows.length) return null;
  const top = rows[0];
  if (Number(top.score || 0) < 0.9) return null; // مطابقة ضعيفة مش أساس
  let full = null;
  try { full = await read(top.slug); } catch (e) { full = null; }
  const code = String((full && full.code) || top.code_preview || '');
  if (!code || code.length < 120) return null;
  return {
    slug: top.slug,
    title: top.title_ar || top.title,
    kind: top.kind,
    code: clip(code, Math.max(1200, Number(maxChars) || 6000)),
    source: sourceLine(full || top)
  };
}

function toolResultText(rows) {
  if (!rows.length) return 'مفيش نتائج في المكتبة للطلب ده. اكتب من معرفتك، والتزم بهوية يوفيا البسيطة.';
  return rows.map(function (r, i) {
    const lines = [
      (i + 1) + ') ' + (r.title_ar || r.title),
      'slug: ' + r.slug,
      'النوع: ' + metaLine(r),
      'الوصف: ' + clip(r.description || r.use_when || '', 260),
      'المصدر/الترخيص: ' + (sourceLine(r) || 'غير محدد'),
      'كود مختصر:\n```' + (r.lang || 'html') + '\n' + clip(r.code_preview || '', 900) + '\n```'
    ];
    return lines.join('\n');
  }).join('\n\n---\n\n') + '\n\n(لو عايز الكود الكامل لعنصر: library_read بالـ slug.)';
}

module.exports = { langFor: langFor, search: search, read: read, brief: brief, baseFor: baseFor, cleanQuery: cleanQuery, isCodeIntent: isCodeIntent, toolResultText: toolResultText };
