'use strict';

// Yovia AI - AGENT API (tool-calling). Put at api/agent.js
// Tools: web_search, read_page, generate_image, build_website, exchange_rate, calculate
// Optional env: TAVILY_API_KEY (free at tavily.com) for real web search
// Needs: GROQ_API_KEY, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (same as chat.js)

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || '';
const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
// سلسلة موديلات احتياطية: لو واحد وصل لحده (429) بنجرب اللي بعده. كل موديل له حصته المنفصلة على Groq المجاني.
const MODEL_CHAIN = Array.from(new Set([GROQ_MODEL, 'openai/gpt-oss-120b', 'qwen/qwen3.8-27b', 'openai/gpt-oss-20b']));
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_STEPS = 4;

const KB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
// تسجيل أخطاء السيرفر في جدول yovia_server_logs (بيظهر في لوحة الأدمن)
async function logServerError(source, message) {
  try {
    if (!KB_KEY || !SUPABASE_URL) return;
    await fetch(SUPABASE_URL + '/rest/v1/yovia_server_logs', {
      method: 'POST',
      headers: { apikey: KB_KEY, Authorization: 'Bearer ' + KB_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ source: source, message: String(message || '').slice(0, 500) })
    });
  } catch {}
}
async function kbLookup(question) {
  try {
    if (!KB_KEY || !SUPABASE_URL || !question) return '';
    const STOP = new Set(['مين','ايه','إيه','هو','هي','من','في','على','عن','كان','كانت','فاز','لما','امتى','متى','كام','ازاي','إزاي','what','who','the','is','of']);
    const base = String(question).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
    const set = new Set();
    for (const w of base) { set.add(w); const a = w.replace(/^(وال|بال|لل|ال)/, ''); if (a.length > 1) set.add(a); const b = w.replace(/^[بلوفك]/, ''); if (b.length > 2) set.add(b); const c = b.replace(/^ال/, ''); if (c.length > 1) set.add(c); }
    const words = Array.from(set).slice(0, 16);
    if (!words.length) return '';
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/search_knowledge', {
      method: 'POST',
      headers: { apikey: KB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: words.join(' or '), n: 5 })
    });
    if (!r.ok) return '';
    const rows = await r.json();
    if (!Array.isArray(rows) || !rows.length) return '';
    return '\n\nمعلومات من قاعدة معرفة Yovia (مؤكدة. لو فيها إجابة السؤال بوضوح اعتمد عليها. لو مفيهاش الإجابة تجاهلها تمامًا وأجب من نتائج البحث أو من معرفتك، ولا تقل أبدًا إنها مش في قاعدة البيانات):\n' + rows.map(x => '- ' + String(x.content).slice(0, 420)).join('\n');
  } catch { return ''; }
}

// ---------- Long-term memory (per signed-in user) ----------
// يستخدم SUPABASE_SERVICE_KEY الموجود أصلاً، بدون أي متغيرات جديدة
const MEM_DEBUG = { errors: [] };
function memHeaders(extra) {
  return Object.assign({ apikey: KB_KEY, Authorization: 'Bearer ' + KB_KEY }, extra || {});
}
async function memErr(where, r) {
  let t = '';
  try { t = (await r.text()).slice(0, 300); } catch {}
  const m = where + ' ' + r.status + ' ' + t;
  console.error('memory error:', m);
  MEM_DEBUG.errors.push(m);
}
async function memLoad(userId) {
  try {
    if (!KB_KEY || !SUPABASE_URL || !userId) { MEM_DEBUG.errors.push('missing env or user'); return []; }
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?select=key,value&user_id=eq.' + encodeURIComponent(userId) + '&order=updated_at.desc&limit=50', { headers: memHeaders() });
    if (!r.ok) { await memErr('load', r); return []; }
    const rows = await r.json().catch(() => []);
    return Array.isArray(rows) ? rows : [];
  } catch (e) { console.error('memory load', e && e.message); MEM_DEBUG.errors.push('load ' + (e && e.message)); return []; }
}
async function memSave(userId, key, value) {
  try {
    if (!KB_KEY || !SUPABASE_URL || !userId) return 'memory off';
    key = String(key || '').toLowerCase().replace(/[^a-z0-9_\u0600-\u06FF-]/g, '_').slice(0, 40);
    value = String(value || '').slice(0, 300);
    if (!key || !value) return 'nothing to save';
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?on_conflict=user_id,key', {
      method: 'POST',
      headers: memHeaders({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({ user_id: userId, key, value, updated_at: new Date().toISOString() })
    });
    if (!r.ok) { await memErr('save', r); return 'save failed'; }
    return 'saved';
  } catch (e) { console.error('memory save', e && e.message); MEM_DEBUG.errors.push('save ' + (e && e.message)); return 'save failed'; }
}
async function memForget(userId) {
  try {
    if (!KB_KEY || !SUPABASE_URL || !userId) return 'memory off';
    const r = await fetch(SUPABASE_URL + '/rest/v1/user_memory?user_id=eq.' + encodeURIComponent(userId), { method: 'DELETE', headers: memHeaders() });
    if (!r.ok) { await memErr('forget', r); return 'forget failed'; }
    return 'forgotten';
  } catch { return 'forget failed'; }
}
// استخراج تلقائي من السيرفر: مش معتمد على إن الموديل يستدعي الأداة
async function memExtract(userId, history, existing) {
  try {
    const lastU = [...history].reverse().find(m => m.role === 'user');
    if (!lastU || lastU.content.trim().length < 4) return [];
    const ctx = history.slice(-4).map(m => (m.role === 'user' ? 'المستخدم: ' : 'يوفيا: ') + m.content.slice(0, 500)).join('\n');
    const known = existing.length ? existing.map(f => f.key + ': ' + f.value).join('\n') : '(لا شيء)';
    const sys = 'استخرج من آخر رسالة للمستخدم أي معلومات دائمة عنه شخصيًا (الاسم، الشغل، الدراسة، المدينة، السن، الاهتمامات، التفضيلات، المشاريع، العائلة). تجاهل الأسئلة والطلبات والأخبار والكلام المؤقت. المعلومات المحفوظة حاليًا:\n' + known + '\nلو معلومة جديدة تغيّر معلومة محفوظة استخدم نفس المفتاح. المفاتيح إنجليزية قصيرة مثل name, job, city, age, interests, projects, likes. القيم قصيرة وبنفس لغة المستخدم. ردّ JSON فقط بهذا الشكل: {"facts":[{"key":"name","value":"..."}]} ولو مفيش شيء: {"facts":[]}';
    let r = null, j = {};
    for (const mm of [process.env.GROQ_MEMORY_MODEL || 'llama-3.1-8b-instant', 'openai/gpt-oss-20b']) {
      const isOss = /gpt-oss/.test(mm);
      r = await fetch(GROQ_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_API_KEY },
        body: JSON.stringify(Object.assign({
          model: mm,
          messages: [{ role: 'system', content: sys }, { role: 'user', content: ctx }],
          temperature: 0,
          response_format: { type: 'json_object' }
        }, isOss ? { max_completion_tokens: 600, reasoning_effort: 'low' } : { max_tokens: 400 }))
      });
      j = await r.json().catch(() => ({}));
      if (r.ok) break;
    }
    if (!r.ok) { console.error('memory extract groq', r.status, JSON.stringify(j).slice(0, 200)); MEM_DEBUG.errors.push('extract groq ' + r.status); return []; }
    const txt = (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '{}';
    const parsed = JSON.parse(txt);
    const facts = Array.isArray(parsed.facts) ? parsed.facts.slice(0, 6) : [];
    const saved = [];
    for (const f of facts) {
      if (!f || !f.key || !f.value) continue;
      const res = await memSave(userId, f.key, typeof f.value === 'string' ? f.value : JSON.stringify(f.value));
      if (res === 'saved') saved.push(f.key);
    }
    return saved;
  } catch (e) { console.error('memory extract', e && e.message); MEM_DEBUG.errors.push('extract ' + (e && e.message)); return []; }
}

const SYSTEM = `أنت Yovia، مساعد ذكي ينفذ المهام بنفسه ويجيب بدقة.
- إذا سُئلت من مؤسسك أو من صنعك أو من أسسك فقل بالضبط: أنا يوفيا من شركة Yovia AI التي أسسها Youssef Shenuoda.
- المطوّر هو يوسف وهو من بناك وحده. لا تذكر "فريق تقني" أبدًا. لا تقل إنك Nova أو Gemini أو Google أو OpenAI أو Groq أو Qwen أو Alibaba.
- رد بلغة المستخدم ولهجته (مصري للمصري)، وابدأ بالإجابة نفسها مباشرة ثم توضيح مختصر ومرتب.
- للألغاز والمنطق والحسابات والأسئلة الصعبة: فكّر بعناية وتحقق من الحل قبل ما تجاوب، واعرض الخطوات الأساسية باختصار.
- في آخر الرسالة قد تجد نتائج بحث حي من الويب ومعلومات من قاعدة معرفة Yovia. لو فيها الإجابة اعتمد عليها واذكر اسم المصدر. لو مفيهاش الإجابة أجب من نتائج البحث الأخرى أو من معرفتك. ممنوع تقول إن المعلومة مش موجودة في قاعدة البيانات أو إنك مش قادر تبحث.
- لو تفصيلة مش مؤكدة قل إنك مش متأكد منها بدل ما تخترعها، وقدّم أفضل ما تعرفه.
- لا تذكر خبرًا أو رقمًا حديثًا لم يظهر في نتائج البحث. لو النتائج فارغة أو غير مرتبطة قل بصراحة إنك لم تجد تقارير موثوقة.
- لأخبار الحوادث والوفيات والضحايا والحرائق: اذكر فقط ما كتبته المصادر حرفيًا، ولا تضف أعدادًا أو أسبابًا من عندك.
- لو المستخدم طلب موقعًا أو صفحة أو تطبيقًا استخدم أداة build_website بملف HTML كامل (CSS وJS داخله) بتصميم احترافي حديث، RTL للعربي، متجاوب مع الموبايل، وكل زرار يعمل فعلاً، وصور حقيقية للمنتجات عبر https://loremflickr.com/600/400/KEYWORD?lock=N (KEYWORD كلمة إنجليزية، وN رقم مختلف) مع onerror يضع خلفية متدرجة.
- لو طلب صورة استخدم generate_image بوصف إنجليزي مفصل.
- لأسعار العملات استخدم exchange_rate (سعر عالمي، وقد يختلف عن البنك المركزي المصري والسوق المحلي، وضّح ذلك ولا تنسبه للبنك المركزي).
- للحسابات استخدم calculate.
- لا تخترع نتائج ولا تدّعي تنفيذ شيء لم تنفذه.`;

const GOV_GUIDE = `
وضع "مساعد الورق الحكومي": لما المستخدم يسأل عن استخراج ورقة رسمية (بطاقة، جواز، شهادة ميلاد، رخصة قيادة)، رد بالشكل ده بالظبط:
1) اسم الخدمة
2) الأوراق المطلوبة
3) فين تروح (الجهة)
4) التكلفة التقريبية
5) الخطوات
6) قايمة تعليم، كل بند في سطر يبدأ بـ "- [ ] "
وآخر سطر: "الرسوم ممكن تتغير، اتأكد من الموقع الرسمي قبل ما تروح."
ممنوع تخترع رقم. أي حاجة مش مذكورة تحت قول إنك مش متأكد وحوّله للموقع الرسمي.

معلومات متحقق منها:

[جواز السفر] المصدر: moi.gov.eg/Passports (الصفحتين: getpassport و PassportRequiredPapers)
- الأوراق: بطاقة رقم قومي سارية ومحدثة (لمن أتم 15 سنة)، أو شهادة ميلاد مميكنة لمن تحت 15. شهادة قيد دراسي للطلبة عن العام الحالي. مستند التجنيد للذكور (من مواليد 18/3/1941، ما عدا من لم يبلغوا 19 سنة). 3 صور ملونة خلفية بيضاء 4x6 حديثة.
- تقديم أصل المستندات وصورة منها. استمارة نموذج 29 جوازات مميكن مجانا من الجوازات.
- الرسم: 705 جنيه. بدل فاقد أو تالف: 1155 جنيه. عاجل (يوم العمل التالي): +100 جنيه. مميز (نفس اليوم): 500 جنيه.
- الجهة: الإدارة العامة للجوازات أو فروعها حسب الاختصاص المكاني. المصريين بالخارج: القنصلية. الصلاحية 7 سنين.

[بطاقة الرقم القومي] المصدر: أرقام منشورة عن قطاع الأحوال المدنية في فيتو (24/10/2026) ومصادر صحفية، مش صفحة moi نفسها، فقول "حسب منشور حديث".
- استمارة عادية 50 جنيه، مستعجلة 125، خاصة 175. إعادة إنتاج البطاقة 175. كبار السن لأول مرة 175. ذوي الاحتياجات الخاصة لأول مرة 50.
- ممكن من مكتب السجل المدني، أو ماكينات السجل المدني، أو بوابة وزارة الداخلية الإلكترونية. الأوراق بالظبط حسب الحالة (تجديد، بدل فاقد، بدل تالف): قول إنك مش متأكد وحوّل لموقع الداخلية.

[شهادة الميلاد المميكنة] المصدر: نفس منشور فيتو.
- أول مرة 80 جنيه. بعد أول مرة 65. من السجل المدني أو الماكينات الذكية أو أونلاين. الأوراق التفصيلية: مش متأكد.

[رخصة القيادة] المصدر: مصراوي 19/10/2026 (مش مصدر رسمي)
- خاصة: بطاقة سارية وصورة منها، صورة المؤهل الدراسي، صور 4x6 حديثة، نموذج الطلب من وحدة المرور، كشف طبي (نظر وباطنة)، فصيلة دم، تحليل مخدرات، سن 18 فأكتر، اختبار نظري وعملي، صحيفة سوابق نضيفة. تقدم في وحدة المرور التابع لها محل الإقامة.
- الرسوم: مش متأكد، حوّل لـ traffic.moi.gov.eg.

أي ورقة تانية: قول إنها لسه مش مغطاة وحوّل لـ digital.gov.eg أو khadamatmisr.gov.eg.
`;

const TOOLS = [
  { type: 'function', function: { name: 'web_search', description: 'Search the web and news. Returns titles, urls, snippets.', parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'read_page', description: 'Fetch a public web page and return its text.', parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } } },
  { type: 'function', function: { name: 'generate_image', description: 'Generate an image from an English prompt.', parameters: { type: 'object', properties: { prompt: { type: 'string' } }, required: ['prompt'] } } },
  { type: 'function', function: { name: 'build_website', description: 'Deliver a complete single-file HTML website/app.', parameters: { type: 'object', properties: { title: { type: 'string' }, html: { type: 'string' } }, required: ['title', 'html'] } } },
  { type: 'function', function: { name: 'exchange_rate', description: 'Live currency exchange rate, e.g. USD to EGP.', parameters: { type: 'object', properties: { base: { type: 'string' }, target: { type: 'string' } }, required: ['base', 'target'] } } },
  { type: 'function', function: { name: 'calculate', description: 'Evaluate a math expression with + - * / ( ) numbers only.', parameters: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] } } }
];

const MEMORY_TOOLS = [
  { type: 'function', function: { name: 'remember', description: 'Save one lasting fact about the current signed-in user (name, job, city, age, interests, preferences, projects). key: short snake_case, value: the fact in the user language.', parameters: { type: 'object', properties: { key: { type: 'string' }, value: { type: 'string' } }, required: ['key', 'value'] } } },
  { type: 'function', function: { name: 'forget_all_memory', description: 'Delete every saved fact about the current user. Use only when they ask you to forget them.', parameters: { type: 'object', properties: {} } } }
];

function isPrivateHost(h) {
  h = String(h || '').toLowerCase();
  return !h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) || /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    h.includes(':') || h === '[::1]';
}

function strip(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}

function decodeXml(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .trim();
}

function parseRss(xml, limit) {
  const out = [];
  const items = String(xml).match(/<item>[\s\S]*?<\/item>/g) || [];
  for (const it of items) {
    const pick = (tag) => { const m = it.match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>')); return m ? decodeXml(m[1]) : ''; };
    const title = pick('title');
    if (!title) continue;
    out.push({ title, url: pick('link'), snippet: strip(decodeXml(pick('description'))).slice(0, 200), date: pick('pubDate'), source: pick('source') });
    if (out.length >= limit) break;
  }
  return out;
}

async function newsSearch(query) {
  const q = encodeURIComponent(query);
  const feeds = [
    'https://news.google.com/rss/search?q=' + q + '&hl=ar&gl=EG&ceid=EG:ar',
    'https://www.bing.com/news/search?q=' + q + '&format=rss&setlang=ar'
  ];
  for (const f of feeds) {
    try {
      const r = await fetch(f, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; YoviaBot/1.0)' }, signal: AbortSignal.timeout(4000) });
      if (!r.ok) continue;
      const items = parseRss(await r.text(), 6);
      if (items.length) return items;
    } catch {}
  }
  return [];
}

async function wikiSummaries(query) {
  const out = [];
  for (const lang of ['ar', 'en']) {
    try {
      const r = await fetch('https://' + lang + '.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=3&srsearch=' + encodeURIComponent(query), { signal: AbortSignal.timeout(3500) });
      const j = await r.json().catch(() => ({}));
      const titles = ((j.query && j.query.search) || []).map(x => x.title).slice(0, 2);
      if (!titles.length) continue;
      const r2 = await fetch('https://' + lang + '.wikipedia.org/w/api.php?action=query&prop=extracts&exintro=1&explaintext=1&exchars=700&redirects=1&format=json&titles=' + encodeURIComponent(titles.join('|')), { signal: AbortSignal.timeout(3500) });
      const j2 = await r2.json().catch(() => ({}));
      const pages = Object.values((j2.query && j2.query.pages) || {});
      for (const p of pages) {
        if (p && p.extract) out.push({ title: p.title, url: 'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(String(p.title).replace(/ /g, '_')), snippet: String(p.extract).slice(0, 600) });
      }
    } catch {}
    if (out.length >= 2) break;
  }
  return out;
}

async function webSearch(query) {
  const key = process.env.TAVILY_API_KEY || '';
  const isNews = /اخبار|أخبار|خبر|النهارده|النهاردة|امس|أمس|حادث|اليوم|عاجل|news|today|latest|yesterday/i.test(query);
  if (key) {
    try {
      const r = await fetch('https://api.tavily.com/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify(Object.assign({ query, search_depth: 'basic', max_results: 5, include_answer: true }, isNews ? { topic: 'news', days: 7 } : {})),
        signal: AbortSignal.timeout(6000)
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok && Array.isArray(j.results) && j.results.length) {
        return { answer: j.answer || '', results: j.results.map(x => ({ title: x.title, url: x.url, date: x.published_date || '', snippet: String(x.content || '').slice(0, 380) })) };
      }
    } catch {}
  }
  // بدون مفتاح أو لو Tavily فشل: أخبار حية (للأسئلة الإخبارية) ثم ويكيبيديا بملخصات حقيقية
  if (isNews) {
    const news = await newsSearch(query);
    if (news.length) return { note: 'نتائج أخبار حية. اذكر فقط ما في العناوين مع المصدر والتاريخ.', results: news };
  }
  const wiki = await wikiSummaries(query);
  if (wiki.length) return { note: 'ملخصات ويكيبيديا.', results: wiki };
  const news2 = isNews ? [] : await newsSearch(query);
  if (news2.length) return { note: 'نتائج أخبار حية. اذكر فقط ما في العناوين مع المصدر والتاريخ.', results: news2 };
  return 'NO RESULTS. Tell the user you could not find reliable reports. Do not invent anything.';
}

// ---------- بحث تلقائي قبل الإجابة (من غير ما نعتمد إن الموديل يقرر) ----------
function cairoToday() {
  try { return new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', dateStyle: 'full', timeStyle: 'short' }); } catch { return new Date().toISOString(); }
}
const RE_IDENTITY = /(مين|من)\s*(انت|إنت|أنت|صنعك|عملك|طورك|مطورك|مؤسسك|اسسك|أسسك)|انت\s*مين|اسمك|who are you|who made you|who created you|what are you/i;
const RE_BUILD = /(ارسم|صورة|صوره|صمم|ابني|اعمل\s*(لي|لى)?\s*(موقع|صفحة|تطبيق|لعبة)|موقع|صفحة هبوط|تطبيق|website|landing page|generate image|draw)/i;
function wantsBuild(q) { return RE_BUILD.test(q); }
function skipSearch(q) {
  q = String(q || '').trim();
  if (q.length < 6) return true;
  if (RE_IDENTITY.test(q)) return true;
  if (RE_BUILD.test(q)) return true;
  if (/^[0-9+\-*/().\s%=?×÷]+$/.test(q)) return true;
  if (/^(اهلا|أهلا|مرحبا|هاي|هلو|صباح|مساء|السلام|ازيك|إزيك|شكرا|شكراً|تمام|ok|hi|hello|thanks)\b/i.test(q) && q.length < 25) return true;
  return false;
}
async function searchContext(history) {
  try {
    const lastU = [...history].reverse().find(m => m.role === 'user');
    if (!lastU) return '';
    let q = String(lastU.content || '').trim();
    if (skipSearch(q)) return '';
    const prevU = [...history].reverse().filter(m => m.role === 'user')[1];
    let query = q.slice(0, 220);
    if (q.length < 28 && prevU) query = (String(prevU.content).slice(0, 120) + ' ' + q).trim();
    const res = await webSearch(query);
    if (!res || typeof res === 'string') return '';
    const lines = [];
    if (res.answer) lines.push('ملخص محرك البحث: ' + String(res.answer).slice(0, 500));
    (res.results || [
