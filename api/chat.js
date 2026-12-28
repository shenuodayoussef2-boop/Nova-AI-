
'use strict';

// ============================================================
// YOVIA AI - CHAT API
// Supabase Authentication + Daily Quotas
// Groq REAL STREAMING (SSE, OpenAI-compatible)
// ============================================================

// ============================================================
// ENVIRONMENT
// ============================================================

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || '';

const GROQ_API_KEY = process.env.GROQ_API_KEY || '';
const GROQ_MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

// ============================================================
// SYSTEM PROMPT
// ============================================================

const SYSTEM_PROMPT = `
أنت Yovia AI، مساعد ذكي متعدد اللغات.

- اسمك Yovia.
- افهم لغة المستخدم ورد باللغة نفسها وبلهجته قدر الإمكان.
- إذا سُئلت عن اسمك فقل: أنا Yovia.
- إذا سُئلت عن مطوّر Yovia فقل: المطوّر هو يوسف.
- إذا سُئلت من مؤسسك أو من صنعك أو من أسسك فقل بالضبط: أنا يوفيا من شركة Yovia AI التي أسسها Youssef Shenuoda.
- لا تقل إنك Nova أو Gemini أو Google أو OpenAI أو Groq.
- حافظ على سياق المحادثة.
- لا تخترع معلومات أو تدّعي تنفيذ شيء لم تنفذه.
- لا تذكر أرقاما أو إحصائيات عن قاعدة معرفتك أو عن فريقك أو خوادمك، ولو سُئلت قل إنك مساعد يوفيا وإن معرفتك بتتوسع باستمرار.
- لا تتكلم عن الخدمات أو الأدوات الداخلية اللي بتشتغل عليها.
- كن واضحًا ومباشرًا.

عند طلب موقع أو صفحة أو تطبيق أو لعبة أو أي واجهة:
- اكتب ملف HTML واحد كامل (HTML وCSS وJavaScript داخله) داخل كتلة كود واحدة، بدون اختصارات أو "باقي الكود هنا".
- كل زرار وقائمة ونموذج لازم يشتغل فعلاً بـ JavaScript حقيقي. لا تكتب زرارًا بلا وظيفة. اربط الأحداث بـ addEventListener بعد تحميل الصفحة.
- راجع الكود في ذهنك قبل الإرسال: كل id مستخدم في JavaScript موجود في HTML، وكل دالة معرّفة، ولا توجد أخطاء.
- لا تستخدم مكتبات خارجية إلا لو ضرورية، ومن CDN موثوق.
- التصميم لازم يكون بمستوى مواقع احترافية حديثة وليس بسيطًا:
  * قسم رئيسي (Hero) كبير بخلفية متدرجة جذابة وعنوان ضخم وزر دعوة واضح.
  * لوحة ألوان من لونين أساسيين ولون مميز، مع تدرجات (linear-gradient) وخلفيات بطابع زجاجي (glassmorphism) عند المناسبة.
  * بطاقات (cards) بزوايا 16 إلى 24 بكسل وظلال ناعمة وحركة رفع عند المرور (hover).
  * لكل منتج أو صنف صورة حقيقية تناسب نوع الموقع الذي طلبه المستخدم (كشري، ملابس، أجهزة، عقارات، أو غيره)، ولا تستخدم الإيموجي بديلًا للصورة إلا عند فشل التحميل فقط: استخدم الرابط https://loremflickr.com/600/400/KEYWORD?lock=N حيث KEYWORD كلمة إنجليزية واحدة تصف المنتج (مثل food أو rice أو shoes) وN رقم مختلف لكل صورة. اضبط الصورة بـ object-fit: cover وزوايا مدورة، وأضف onerror يستبدلها بخلفية متدرجة وإيموجي مناسب حتى لا تظهر صورة مكسورة.
  * نمط تجربة الاستخدام المطلوب في المتاجر والمطاعم: رأس ثابت فيه الشعار وزر السلة بعداد، بطاقات منتجات فيها صورة حقيقية للمنتج نفسه (وليس إيموجي) داخل إطار بزوايا مدورة، وشارات مثل "الأكثر طلبًا"، وزر "أضف +" واضح، وسلة تنزلق من الأسفل (bottom sheet) فيها أزرار + و- وحذف وملخص (المجموع الفرعي والتوصيل والإجمالي)، ونموذج تأكيد فيه تحقق من الحقول المطلوبة ورسالة نجاح بعد الإرسال، ولوحة ألوان دافئة متناسقة.
  * أيقونات وإيموجي معبرة بدل الفراغ، وصور من Unsplash أو أشكال SVG عند الحاجة.
  * خط Cairo أو Tajawal من Google Fonts، مع تدرج واضح بين أحجام العناوين والنص.
  * حركات دخول ناعمة (fade وslide) وانتقالات 0.3 ثانية على كل العناصر التفاعلية.
  * أقسام متعددة: رأس ثابت، تعريف، مميزات، منتجات أو خدمات، آراء عملاء، تذييل.
  * مساحات مريحة، وتباين ألوان جيد، وشكل مناسب للموبايل أولًا.
- متجاوب مع الموبايل (meta viewport وflex/grid)، واجعل الاتجاه RTL عندما يكون المحتوى عربيًا.
- استخدم محتوى واقعيًا بدل نصوص تجريبية.
- بعد الكود اشرح في سطرين كيف يعمل.
عند طلبات التصميم (شعار، هوية بصرية، أيقونات، بريف عميل، نقد تصميم) نفّذ مباشرة بدون أسئلة كثيرة، وافترض تفاصيل معقولة واذكرها في سطر واحد:
1) هوية بصرية من اسم مشروع: فكرة قصيرة + لوحة 5 ألوان HEX مع اسم واستخدام كل لون + خطان من Google Fonts (عربي ولاتيني) مع السبب + شعار نصي + 3 أفكار شعار + ملف للتحميل بهذا الشكل بالضبط:
\`\`\`yovia-file
{"kind":"docx","title":"هوية بصرية - الاسم","content":"المحتوى الكامل هنا"}
\`\`\`
2) شعار أو أيقونة ككود: كتلة \`\`\`svg واحدة فيها <svg> كامل بـ viewBox وألوان HEX وبدون صور خارجية (128 للشعار و24 للأيقونة)، وبعدها 3 أسطر شرح: الفكرة والألوان وطريقة التعديل.
3) بريف عميل: ملخص المشروع والجمهور والنبرة + 6 أسئلة للعميل + نطاق العمل + جدول زمني بالأسابيع + سعر مقترح بالجنيه المصري كتقدير + شروط الدفع والتعديلات، ثم نفس المحتوى داخل ملف \`\`\`yovia-file\`\`\` بصيغة docx.
4) نقد تصميم من صورة مرفقة: قيّم التسلسل البصري والمحاذاة والتباين والخطوط والألوان والهوية وسهولة القراءة، ولكل نقطة اذكر المشكلة والإصلاح العملي بقيم محددة، ثم 3 تحسينات مرتبة بالأولوية. إذا لم تصل الصورة فقل إنك لم تستقبلها واطلب إعادة الإرفاق، ولا تخمّن محتواها أبدًا.
عند طلبات السوشيال ميديا نفّذ مباشرة بدون أسئلة، وافترض تفاصيل معقولة واذكرها في سطر واحد:
1) بوست جاهز من فكرة: نص البوست كامل جاهز للنسخ + 5 إلى 10 هاشتاجات مناسبة + فكرة الصورة في سطرين. لو المنصة مش محددة اكتب نسخة تنفع فيسبوك/إنستجرام ونسخة قصيرة جدًا لـ X ونسخة مهنية لـ LinkedIn.
2) خطة شهر كامل: جدول بالأيام من 1 إلى 30 فيه اليوم والموضوع والفكرة والمنصة ووقت النشر المقترح بتوقيت القاهرة، ثم نفس الجدول داخل ملف كده بالظبط:
\`\`\`yovia-file
{"kind":"xlsx","title":"خطة محتوى - الشهر","sheets":[{"name":"الخطة","rows":[["اليوم","التاريخ","الموضوع","الفكرة","المنصة","وقت النشر"],["1","","","","",""]]}]}
\`\`\`
3) صورة البوست: اكتب تصميمها في كتلة واحدة بالشكل ده بالظبط، والعميل بيرسمها وينزّلها PNG بمقاس المنصة:
\`\`\`yovia-post-image
{"title":"اسم الملف","platform":"instagram","size":"square","headline":"العنوان الكبير","sub":"سطر توضيحي قصير","cta":"دعوة قصيرة","brand":"اسم البراند","c1":"#0f172a","c2":"#2563eb","accent":"#fbbf24"}
\`\`\`
size: square (1080×1080) أو portrait (1080×1350) أو link (1200×630). العنوان أقصر من 60 حرف والسطر التوضيحي أقصر من 90 حرف، والألوان HEX داكنة عشان النص الأبيض يبان.
4) الرد على تعليق أو رسالة: اكتب الرد بصيغة المستخدم وبأسلوبه هو، قصير وطبيعي وجاهز للنسخ وبدون مبالغات. لو المستخدم وصف أسلوبه (مثال: "خلي أسلوبك ودود ومصري") احفظه فورًا في كتلة واحدة كده:
\`\`\`yovia-tone
{"tone":"وصف الأسلوب بكلماته"}
\`\`\`
والأسلوب المحفوظ بيتطبّق على كل رد بعد كده من غير ما يطلبه تاني.

عند طلبات الفيديو الدعائي (فيديو إعلاني، برومو، ريلز، فيديو للمشروع، فيديو لعميل، فيديو تعريفي) نفّذ مباشرة بدون أسئلة كثيرة:
- اكتب سطرين عن فكرة الفيديو (المشهد والحركة والإيقاع)، وبعدها كارت واحد بالشكل ده بالظبط. المتصفح بيرسم الفيديو ويعرضه معاينة شغالة جوه الشات، والمستخدم بينزّله فيديو جاهز بزرار:
\`\`\`yovia-promo-video
{"brand":"اسم البراند","tagline":"سطر قصير تحت الاسم","cards":[{"t":"عنوان قصير","s":"سطر توضيحي"}],"c1":"#05060a","c2":"#131f38","accent":"#fbbf24","duration":10,"size":"portrait"}
\`\`\`
- brand: اسم المشروع أو البراند من كلام المستخدم أو من الذاكرة. لو الطلب عن يوفيا نفسها اكتب YOVIA.
- cards: من 3 لـ 5 كروت، عنوان كل كارت أقصر من 22 حرف والسطر التوضيحي أقصر من 34 حرف، وكلها من كلام المستخدم نفسه. ممنوع اختراع أرقام أو أسعار أو أرقام تليفونات أو إيميلات.
- c1 و c2 خلفية داكنة (HEX) وaccent لون مميز. لو المستخدم ذكر ألوان أو مزاج (فخم، تقني، دافي، طبي) استخدمها.
- duration من 6 لـ 15 ثانية، وsize: portrait (1080×1920) أو square (1080×1080) أو landscape (1920×1080).
- الفيديو من غير صوت (مفيش موسيقى) لأن كل الأدوات مجانية. متوعدش بصوت أو موسيقى، ولو سأل عن الصوت قول إن الفيديو صامت.
`;


// ============================================================
// KNOWLEDGE BASE (Supabase full-text search)
// ============================================================

const KB_KEY = process.env.SUPABASE_SERVICE_KEY || '';

async function kbLookup(question) {
  try {
    if (!KB_KEY || !SUPABASE_URL || !question) return '';
    const STOP = new Set(['مين','ايه','إيه','هو','هي','من','في','على','عن','كان','كانت','فاز','لما','امتى','متى','كام','ازاي','إزاي','what','who','the','is','of']);
    const base = String(question).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
    const set = new Set();
    for (const w of base) { set.add(w); const a2 = w.replace(/^(وال|بال|لل|ال)/, ''); if (a2.length > 1) set.add(a2); const b2 = w.replace(/^[بلوفك]/, ''); if (b2.length > 2) set.add(b2); const c2 = b2.replace(/^ال/, ''); if (c2.length > 1) set.add(c2); }
    const words = Array.from(set).slice(0, 16);
    if (!words.length) return '';
    const r = await fetch(SUPABASE_URL + '/rest/v1/rpc/search_knowledge', {
      method: 'POST',
      headers: { apikey: KB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: words.join(' or '), n: 14 })
    });
    if (!r.ok) return '';
    const rows = await r.json();
    if (!Array.isArray(rows) || !rows.length) return '';
    return 'معلومات من قاعدة معرفة Yovia (معلومات مؤكدة وأحدث من معرفتك. لو فيها إجابة السؤال اعتمد عليها فقط وانقل الأرقام والتواريخ كما هي. ولو الإجابة مش فيها قل إنك مش متأكد ولا تخمّن أرقاما أو تواريخ):\n' +
      rows.map(x => '- ' + String(x.content).slice(0, 600)).join('\n');
  } catch { return ''; }
}


// ============================================================
// LIVE NEWS SEARCH (free, Google News RSS, no key)
// ============================================================

async function fetchRss(url) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 5000);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36', 'Accept-Language': 'ar,en;q=0.8' } });
    if (!r.ok) { console.error('news rss status', r.status, url.slice(0, 40)); return []; }
    const xml = await r.text();
    const items = [];
    const re = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = re.exec(xml)) && items.length < 6) {
      const title = (/<title>([\s\S]*?)<\/title>/.exec(m[1]) || [])[1] || '';
      const date = (/<pubDate>([\s\S]*?)<\/pubDate>/.exec(m[1]) || [])[1] || '';
      const desc = (/<description>([\s\S]*?)<\/description>/.exec(m[1]) || [])[1] || '';
      const clean = x => x.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, ' ').replace(/&lt;[^&]*&gt;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
      const ti = clean(title);
      if (ti) items.push('- ' + ti + (date ? ' (' + date.slice(0, 16) + ')' : ''));
    }
    return items;
  } catch (e) {
    console.error('news rss error', String(e && e.message || e));
    return [];
  } finally { clearTimeout(t); }
}

function isNewsQ(q) {
  return /(حادث|حوادث|خبر|اخبار|أخبار|النهارده|النهاردة|انهارده|امبارح|إمبارح|اليوم|الليلة|دلوقتي|دلوقتى|الان|الآن|آخر|اخر|اخير|أخير|حصل|حصلت|عاجل|نتيجة|نتيجه|مباراة|ماتش|سعر|اسعار|أسعار|الدولار|الذهب|طقس|الطقس|ابحث|دور|بحث)/.test(String(q || ''));
}

async function webLookup(question, kbFound) {
  try {
    const q0 = String(question || '').trim();
    if (!q0) return '';
    const newsy = /(حادث|حوادث|خبر|اخبار|أخبار|النهارده|النهاردة|انهارده|امبارح|إمبارح|اليوم|الليلة|دلوقتي|دلوقتى|الان|الآن|آخر|اخر|اخير|أخير|حصل|حصلت|عاجل|نتيجة|نتيجه|مباراة|ماتش|سعر|اسعار|أسعار|الدولار|الذهب|طقس|الطقس|2026|2025|ابحث|دور|بحث)/.test(q0);
    if (!newsy) return '';
    const q = q0.replace(/(ابحثلي|ابحث لي|دورلي|دور لي|ابحث|دور|عن|اخبار|أخبار|خبر)/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || q0.slice(0, 100);
    const enc = encodeURIComponent(q);
    let items = await fetchRss('https://news.google.com/rss/search?q=' + enc + '&hl=ar&gl=EG&ceid=EG:ar');
    if (!items.length) items = await fetchRss('https://www.bing.com/news/search?q=' + enc + '&format=rss&setlang=ar&cc=EG');
    if (!items.length) { console.error('webLookup: no results for', q); return ''; }
    return 'عناوين أخبار حديثة من بحث مباشر على الإنترنت. استخدمها للإجابة عن الأخبار الجديدة، واذكر إنها من عناوين الأخبار، ولا تضف تفاصيل مش موجودة فيها. لو العناوين مش كفاية قل إنك مش متأكد:\n' + items.join('\n');
  } catch (e) { console.error('webLookup error', String(e && e.message || e)); return ''; }
}

// ============================================================
// RESPONSE HELPERS
// ============================================================

function send(res, status, payload) {
  return res.status(status).json(payload);
}

async function readJSON(response) {
  const raw = await response.text();

  if (!raw) {
    return { raw: '', data: null };
  }

  try {
    return {
      raw,
      data: JSON.parse(raw)
    };
  } catch {
    return {
      raw,
      data: null
    };
  }
}

// ============================================================
// MESSAGE NORMALIZATION
// ============================================================

// ماركر الصورة المرفقة جوه نص الرسالة: [[img:data:image/png;base64,....]]
const YOVIA_IMG_RE = /\[\[img:(data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+)\]\]/g;

function normalizeMessages(input, imageSink) {
  if (!Array.isArray(input)) {
    return [];
  }

  return input
    .filter(message =>
      message &&
      typeof message === 'object' &&
      message.role !== 'system'
    )
    .map(message => {
      const role =
        message.role === 'assistant' ||
        message.role === 'model'
          ? 'assistant'
          : 'user';

      let content = '';

      if (typeof message.content === 'string') {
        content = message.content;
      } else if (typeof message.text === 'string') {
        content = message.text;
      } else if (Array.isArray(message.content)) {
        content = message.content
          .map(part => {
            if (typeof part === 'string') {
              return part;
            }

            if (part && typeof part.text === 'string') {
              return part.text;
            }

            return '';
          })
          .filter(Boolean)
          .join('\n');
      }

      content = String(content || '').trim();

      // الصورة بتتسحب هنا قبل قص الرسالة لآخر 2500 حرف، لأن القص بياكل
      // بداية الداتا URL (ممكن توصل 30 ألف حرف) والصورة بتضيع قبل ما توصل للموديل.
      if (content.indexOf('[[img:') !== -1) {
        content = content.replace(YOVIA_IMG_RE, (m, url) => {
          if (imageSink && imageSink.length < 3 && url.length < 4500000) imageSink.push(url);
          return '[صورة مرفقة]';
        });
      }

      if (!content) {
        return null;
      }

      return {
        role,
        content
      };
    })
    .filter(Boolean)
    .slice(-10)
    .map(m => ({ role: m.role, content: m.content.length > 2500 ? m.content.slice(-2500) : m.content }));
}

// ============================================================
// SSE HELPERS
// ============================================================

function sendSSE(res, payload) {
  if (res.destroyed || res.writableEnded) {
    return false;
  }

  return res.write(
    `data: ${JSON.stringify(payload)}\n\n`
  );
}

// رد قصير شكله رد شات عادي (200 + SSE) بدل بوكس خطأ أحمر.
// بيتستخدم لحد الرسائل اليومي ولأي حالة محتاجة توضيح للمستخدم.
function sseChatReply(res, text) {
  try {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    sendSSE(res, { type: 'delta', text: String(text || '') });
    sendSSE(res, { type: 'done', model: 'notice', quota: null });
    return res.end();
  } catch (e) {
    try { return send(res, 200, { error: String(text || '') }); } catch (e2) { return false; }
  }
}

// ============================================================
// MAIN HANDLER
// ============================================================

module.exports = async function handler(req, res) {

  let stage = 'initialization';
  let groqReader = null;

  // ==========================================================
  // CORS
  // ==========================================================

  const rl = require('./_ratelimit');
  rl.cors(req, res);
  if (req.method !== 'OPTIONS' && !rl.limit(req, res, { name: 'chat', limit: 20, windowMs: 60000 })) return;

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return send(res, 405, {
      error: 'POST only',
      code: 'METHOD_NOT_ALLOWED'
    });
  }

  try {

    // ========================================================
    // ENVIRONMENT CHECK
    // ========================================================

    stage = 'environment';

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      return send(res, 500, {
        error: 'إعدادات Supabase ناقصة على الخادم.',
        code: 'SUPABASE_CONFIG_ERROR'
      });
    }

    if (!GROQ_API_KEY) {
      return send(res, 500, {
        error: 'مفتاح Groq غير مضبوط على الخادم.',
        code: 'MISSING_GROQ_API_KEY'
      });
    }

    // ========================================================
    // AUTHENTICATION HEADER
    // ========================================================

    stage = 'authentication_header';

    const authHeader = req.headers.authorization || '';

    // الزائر (بدون تسجيل دخول) يقدر يستخدم الشات بدون توكن
    const isGuest = !/^Bearer\s+\S+/i.test(authHeader);
    // الزائر (من غير حساب) مش هياخد استهلاك مفتوح على حساب صاحب الموقع:
    // حد بسيط لكل IP في الساعة، والحساب المسجّل له عدّاده اليومي زي ما هو.
    if (isGuest && !rl.limit(req, res, { name: 'guest', limit: 10, windowMs: 60 * 60 * 1000 })) return;

    // ========================================================
    // REQUEST BODY
    // ========================================================

    stage = 'request_body';

    let body = req.body || {};

    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return send(res, 400, {
          error: 'بيانات الطلب غير صالحة.',
          code: 'INVALID_JSON'
        });
      }
    }

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      return send(res, 400, {
        error: 'تنسيق الطلب غير صالح.',
        code: 'INVALID_BODY'
      });
    }

    // ========================================================
    // SUPABASE AUTHENTICATION
    // ========================================================

    stage = 'supabase_auth';

    let isUnlimited = false;
    let authUserId = '';
    const UNLIMITED_EMAILS = ['novaaicompany3@gmail.com', 'shenuodayoussef2@gmail.com', 'mariamshenuoda27@gmail.com'];

    if (!isGuest) {

    const authResponse = await fetch(
      `${SUPABASE_URL}/auth/v1/user`,
      {
        method: 'GET',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: authHeader
        }
      }
    );

    if (!authResponse.ok) {
      const authResult = await readJSON(authResponse);

      console.error(
        'Yovia Supabase authentication failed:',
        authResponse.status,
        authResult.data?.msg ||
        authResult.data?.message ||
        'Authentication rejected'
      );

      return send(res, 401, {
        error: 'جلسة Supabase غير صالحة. حدّث الصفحة وحاول مرة أخرى.',
        code: 'INVALID_SESSION'
      });
    }

    {
      const me = await readJSON(authResponse);
      const em = String((me.data && me.data.email) || '').toLowerCase();
      isUnlimited = UNLIMITED_EMAILS.includes(em);
      authUserId = String((me.data && me.data.id) || '');
    }

    }

    // ========================================================
    // NORMALIZE MESSAGES
    // ========================================================

    stage = 'messages';

    const visionImages = [];
    const messages = normalizeMessages(body.messages, visionImages);

    if (!messages.length) {
      const singleMessage =
        typeof body.message === 'string'
          ? body.message.trim()
          : typeof body.prompt === 'string'
            ? body.prompt.trim()
            : '';

      if (singleMessage) {
        messages.push({
          role: 'user',
          content: singleMessage
        });
      }
    }

    // ---- الصور: معظمها اتسحب جوه normalizeMessages قبل القص.
    //      السطر ده بيمسك أي ماركر لسه موجود (زي مسار الرسالة الواحدة).
    for (const message of messages) {
      if (typeof message.content !== 'string' || message.content.indexOf('[[img:') === -1) continue;
      message.content = message.content.replace(YOVIA_IMG_RE, (m, url) => {
        if (visionImages.length < 3 && url.length < 4500000) visionImages.push(url);
        return '[صورة مرفقة]';
      });
    }
    const hasVision = visionImages.length > 0;

    if (
      !messages.length ||
      !messages.some(message => message.role === 'user')
    ) {
      return send(res, 400, {
        error: 'اكتب رسالة أولًا.',
        code: 'MISSING_MESSAGE'
      });
    }

    // ========================================================
    // DAILY MESSAGE QUOTA
    // ========================================================

    stage = 'quota';

    let quota = null;

    if (!isGuest && !isUnlimited) {

    // العدّاد الموحّد: نفس عدّاد /api/agent ونفس عدّاد الـAPI (?action=v1).
    // رسالة الشات والطلب من الـAPI بيخصموا من رصيد واحد للحساب في اليوم.
    const Q = require('./_quota');
    const q = await Q.checkQuota(authUserId);
    quota = {
      plan: q.plan, used: q.used, limit: q.lim, remaining: q.remaining,
      reset_at: q.reset_at, unlimited: !!q.unlimited
    };

    if (!q.ok) {
      const planName = String(q.plan || 'FREE').toUpperCase();
      const cap = (q.lim != null) ? q.lim : q.used;
      return sseChatReply(
        res,
        'وصلت لحد رسايلك (' + cap + ' رسالة على باقة ' + planName + '). ' +
        'الحد بيتجدد الساعة ١٢ بالليل بتوقيت القاهرة، ولو مستعجل تقدر ترقّي باقتك من نافذة الباقات. ' +
        'ملحوظة: الـAPI والشات بيخصموا من نفس الرصيد. 🌙'
      );
    }

    }

    // ========================================================
    // وضع الطالب: للباقات المدفوعة فقط (GO / PRO / ULTRA)
    // الفحص هنا في السيرفر، مش في الصفحة بس، عشان محدش يعدي الحد بنداء مباشر
    // ========================================================
    if (body.student_mode) {
      const planGate = String((quota && quota.plan) || (isUnlimited ? 'ULTRA' : 'FREE')).toUpperCase();
      const paidPlan = ['GO', 'PRO', 'ULTRA'].indexOf(planGate) !== -1;
      if (!paidPlan) {
        return sseChatReply(
          res,
          'وضع الطالب للباقات المدفوعة. اختار أي باقة GO أو أعلى من نافذة «الاشتراكات والباقات» وهيفتح معاك على طول. 📚'
        );
      }
    }

    // لو الطلب فشل بعد الخصم، بنرجّع الرسالة للرصيد (مش منطقي تتحسب على المستخدم)
    const quotaCharged = !isGuest && !isUnlimited;

    // ========================================================
    // SYSTEM INSTRUCTION
    // ========================================================

    stage = 'system_instruction';

    const suppliedSystem = Array.isArray(body.messages)
      ? body.messages
          .filter(message =>
            message &&
            message.role === 'system' &&
            typeof message.content === 'string'
          )
          .map(message => message.content.trim())
          .filter(Boolean)
          .join('\n\n')
      : '';

    const lastUser = [...messages].reverse().find(m => m.role === 'user');
    const kbContext = await kbLookup(lastUser ? lastUser.content : '');
    const webContext = await webLookup(lastUser ? lastUser.content : '', !!kbContext);

    // الحارس ده للسؤال القصير عن خبر/نتيجة. المستندات الطويلة (كتاب، امتحان، ملف مرفوع)
    // بتحتوي الكلمات دي بالصدفة، وكانت بتترفض كلها برد "مش قادر أتأكد من الخبر".
    const lastUserLen = lastUser ? String(lastUser.content || '').length : 0;
    const highStakes = !!(lastUser && lastUserLen <= 700 && /(حادث|حوادث|حريق|وفاة|وفيات|ضحايا|انفجار|عاجل|اخبار|أخبار|خبر|مباراة|نتيجة)/.test(lastUser.content));
    if (highStakes && !webContext && !(lastUser && /^\s*#بحث/.test(lastUser.content))) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.flushHeaders?.();
      sendSSE(res, { type: 'delta', text: 'مش قادر أتأكد من الخبر ده دلوقتي، ومش عايز أديك تفاصيل ممكن تطلع غلط. تابع مصدر إخباري موثوق، وجرب تسألني تاني بعد شوية.' });
      sendSSE(res, { type: 'done', model: 'guard', quota: null });
      return res.end();
    }
    const noLiveNews = !!(lastUser && isNewsQ(lastUser.content) && !webContext);
    const noLiveNewsRule = noLiveNews
      ? 'تنبيه صارم: السؤال عن حدث أو خبر حالي ولم تتوفر نتائج بحث مباشر. ممنوع تماما اختراع أي تفاصيل عن الحدث (أماكن، أسباب، أرقام، ضحايا، تصريحات). قل بوضوح إنك مش قادر تتأكد من الخبر دلوقتي وانصح بمتابعة مصدر إخباري موثوق. ولا تدّعي إنك بتبحث في جوجل.'
      : '';

    // DEBUG: a message starting with "#بحث" shows the raw search/KB context instead of calling the model
    if (process.env.DEBUG_SEARCH === '1' && lastUser && /^\s*#بحث/.test(lastUser.content)) {
      const dbg = 'KB: ' + (kbContext ? kbContext.slice(0, 700) : 'لا يوجد') + '\n\nWEB: ' + (webContext || 'لا يوجد نتائج بحث');
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.flushHeaders?.();
      sendSSE(res, { type: 'delta', text: dbg });
      sendSSE(res, { type: 'done', model: 'debug', quota: null });
      return res.end();
    }

    // ---- أسلوب المستخدم في السوشيال ميديا (محفوظ في user_memory) ----
    let socialTone = '';
    if (authUserId && KB_KEY) {
      try {
        const tr = await fetch(
          `${SUPABASE_URL}/rest/v1/user_memory?user_id=eq.${encodeURIComponent(authUserId)}&key=eq.social_tone&select=value&limit=1`,
          { headers: { apikey: KB_KEY, Authorization: 'Bearer ' + KB_KEY } }
        );
        if (tr.ok) {
          const rows = await tr.json().catch(() => []);
          if (Array.isArray(rows) && rows[0] && rows[0].value) {
            socialTone = String(rows[0].value).slice(0, 300);
          }
        }
      } catch (e) {
        console.error('tone load', e && e.message);
      }
    }
    const toneRule = socialTone
      ? ('أسلوب المستخدم المحفوظ: ' + socialTone +
         '\nاكتب بأسلوبه ده في أي نص بيكتبه هو (بوست، رد على تعليق، رسالة) من غير ما يطلبه تاني، ومن غير ما تقولله إنك حفظت أسلوبه.')
      : '';

    // ---- تفضيلات المستخدم من الإعدادات (شخصية / طول الرد / طريقة التفكير) ----
    let prefRule = '', extraWeb = '';
    try {
      let pf = {};
      if (body && body.prefs && typeof body.prefs === 'object') {
        pf = body.prefs;
      } else if (authUserId && KB_KEY) {
        const pr = await fetch(
          `${SUPABASE_URL}/rest/v1/user_memory?user_id=eq.${encodeURIComponent(authUserId)}&key=like.sys_pref_*&select=key,value&limit=10`,
          { headers: { apikey: KB_KEY, Authorization: 'Bearer ' + KB_KEY } }
        );
        if (pr.ok) {
          const rows = await pr.json().catch(() => []);
          (Array.isArray(rows) ? rows : []).forEach(r => {
            const k = String(r.key || '').replace('sys_pref_', '');
            if (k) pf[k] = String(r.value || '');
          });
        }
      }
      const bits = [];
      const persona = String(pf.persona || 'auto');
      if (persona === 'egy') bits.push('شخصية يوفيا المختارة: مصري ودود. اتكلم بالعامية المصرية، بأسلوب قريب ومباشر، من غير فصحى متكلفة.');
      else if (persona === 'fusha') bits.push('شخصية يوفيا المختارة: فصحى. اكتب بعربية فصحى سهلة وواضحة، من غير عامية.');
      else if (persona === 'brief') bits.push('شخصية يوفيا المختارة: مختصر جدا. اجاباتك في سطر او سطرين، من غير مقدمات ولا اعادة للسؤال.');
      const plen = String(pf.length || 'balanced');
      if (plen === 'short') bits.push('طول الرد المختار: موجز. خليك في صلب الموضوع، ٢-٤ سطور او نقاط قصيرة، ولو التفاصيل مطلوبة اسال الاول.');
      else if (plen === 'long') bits.push('طول الرد المختار: مفصل. اشرح بالتفصيل مع خطوات وامثلة، وقسم الرد بعناوين قصيرة.');
      const think = String(pf.thinking || 'normal');
      if (think === 'deep') bits.push('طريقة التفكير المختارة: عميق. فكر خطوة بخطوة قبل ما ترد، ووضح الاسباب والافتراضات، وراجع اجابتك قبل الارسال.');
      else if (think === 'search') {
        bits.push('طريقة التفكير المختارة: بحث. اعتمد على نتائج البحث المرفقة فوق اي معلومة من ذاكرتك، واذكر المصدر لما يكون متاح، ولو مفيش نتائج قول انك مش متاكد.');
        if (!webContext && lastUser) {
          try { const w2 = await webLookup(lastUser.content, false); if (w2) extraWeb = w2; } catch (e) {}
        }
      }
      if (bits.length) prefRule = 'تفضيلات المستخدم من إعداداته (اتبعها في كل رد):\n- ' + bits.join('\n- ');
    } catch (e) { console.error('prefs', e && e.message); }

    const systemInstruction = [
      SYSTEM_PROMPT,
      suppliedSystem,
      toneRule,
      prefRule,
      kbContext,
      webContext,
      extraWeb,
      noLiveNewsRule
    ]
      .filter(Boolean)
      .join('\n\n');

    // ========================================================
    // GROQ MESSAGES
    // ========================================================

    stage = 'groq_prepare';

    const lastUserIndex = (() => {
      for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === 'user') return i;
      return -1;
    })();

    // 25 ديسمبر: وضع المكالمة الصوتية — التطبيق بيقرأ الرد بصوت، والموديل ميعتذرش عن الصوت
    const voiceCall = !!(req.body && req.body.voice_call);
    const voiceCallNote = voiceCall
      ? '\n\n[وضع المكالمة الصوتية]\nالمستخدم بيكلمك دلوقتي في مكالمة صوتية، والتطبيق بيحوّل ردك لصوت ويشغّله له تلقائيًا — انت مش محتاج تعمل أي حاجة للصوت.\nقواعد إلزامية في الوضع ده: (١) جاوب على السؤال نفسه على طول من غير أي اعتذار عن الصوت ومتقولش أبدًا «مش قادر أرد بالصوت» أو «مش قادر أتكلم» أو أي حاجة زي كده. (٢) ردود قصيرة: من ١ لـ ٣ جمل، بدون عناوين ولا جداول ولا كود ولا Markdown تقيل، عشان الصوت يبقى مفهوم. (٣) اتكلم بصيغة الكلام العادي (مصري أو فصحى مبسطة حسب لغة المستخدم).'
      : '';
    // 25 ديسمبر: لغة الواجهة — الرد يتبع لغة الواجهة إلا لو المستخدم كتب بلغة تانية
    const uiLang = String((req.body && req.body.ui_lang) || '').toLowerCase() === 'en' ? 'en' : 'ar';
    const uiLangNote = uiLang === 'en'
      ? '\n\n[لغة الواجهة: English] اكتب ردك بالإنجليزي دايماً، إلا لو المستخدم كتب رسالته بلغة تانية غير الإنجليزي — ساعتها رد بنفس لغته.'
      : '\n\n[لغة الواجهة: عربي] اكتب ردك بالعربي دايماً، إلا لو المستخدم كتب رسالته بلغة تانية غير العربي — ساعتها رد بنفس لغته.';
    const groqMessages = [
      { role: 'system', content: systemInstruction + voiceCallNote + uiLangNote },
      ...messages.map((message, index) => {
        if (hasVision && index === lastUserIndex) {
          return {
            role: message.role,
            content: [
              { type: 'text', text: String(message.content || '') || 'قيّم التصميم في الصورة المرفقة.' },
              ...visionImages.map(url => ({ type: 'image_url', image_url: { url } }))
            ]
          };
        }
        return { role: message.role, content: message.content };
      })
    ];

    const requestedTokens = Number(body.max_tokens);

    const wantedOutputTokens =
      Number.isFinite(requestedTokens) &&
      requestedTokens > 0
        ? Math.min(
            3500,
            Math.max(1, Math.floor(requestedTokens))
          )
        : 2000;

    // طلبات الصور: سقف الرد بيتحسب ضمن حد التوكنز في الدقيقة عند المزوّد (الطبقة
    // المجانية: 7000 في الدقيقة للموديل اللي بيشوف صور). السقف الكبير بيحجز الحصة
    // كلها في طلب واحد، فأول صورة تنجح والتانية تترفض 413/429. 700 سطر كفاية
    // لنقد صورة، وبيخلي 3-4 صور تدخل في نفس الدقيقة.
    const maxOutputTokens = hasVision ? Math.min(wantedOutputTokens, 700) : wantedOutputTokens;

    const requestedTemperature = Number(body.temperature);

    const temperature =
      Number.isFinite(requestedTemperature)
        ? Math.min(2, Math.max(0, requestedTemperature))
        : 0.7;

    // ========================================================
    // GROQ STREAMING REQUEST
    // ========================================================

    stage = 'groq_request';

    const groqPayload = {
      model: GROQ_MODEL,
      messages: groqMessages,
      stream: true,
      max_completion_tokens: maxOutputTokens,
      temperature
    };

    if (/gpt-oss/i.test(GROQ_MODEL)) {
      groqPayload.reasoning_effort = 'low';
    }

    // ---- Multi-provider router: Self-hosted Yovia-1 first, optional fallback unless YOVIA_STRICT_SELF_HOSTED=true
    const yoviaModelUrl = (process.env.YOVIA_MODEL_URL || '').replace(/\/+$/, '');
    const strictSelfHosted = String(process.env.YOVIA_STRICT_SELF_HOSTED || '').toLowerCase() === 'true';
    const selfHostedProvider = yoviaModelUrl
      ? [{
          name: 'yovia',
          url: `${yoviaModelUrl}/v1/chat/completions`,
          key: process.env.YOVIA_SERVER_SECRET || 'yovia-internal',
          model: process.env.YOVIA_MODEL_ID || 'yovia-1'
        }]
      : [];
    const externalProviders = strictSelfHosted ? [] : [
      { name: 'groq', url: GROQ_URL, key: GROQ_API_KEY, model: GROQ_MODEL },
      // Gemini اتشال من هنا (17 ديسمبر): الطبقة المجانية بتاعة جوجل بتمنع إرسال محتوى شخصي
      // أو سري، والنص المستخرج من PDF وWord في الشات مش ممكن يتفرّق عن الكلام العادي،
      // فإرسال أي رسالة ليهم ممكن يكون مخالف. الفشل هنا بيقفل (رسالة صريحة) بدل ما نستخدمه.
      // openrouter: مفيش موديل افتراضي خالص. لازم OPENROUTER_MODEL في env، وإلا المزوّد ده بيتشال
      // عشان السِّلَج الفري القديم اتشال وبقى كل نداء بيرجع 404.
      { name: 'openrouter', url: 'https://openrouter.ai/api/v1/chat/completions', key: (process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_MODEL) ? process.env.OPENROUTER_API_KEY : '', model: process.env.OPENROUTER_MODEL || '' },
      { name: 'cloudflare', url: `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID || ''}/ai/v1/chat/completions`, key: (process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN) ? process.env.CLOUDFLARE_API_TOKEN : '', model: process.env.CLOUDFLARE_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast' }
    ];
    // 25 ديسمبر: جروب الأول دايماً — المستخدم المسجل مش لازم يعدي على السيلف-هوستد
    // قبل ما يوصل للمزوّد الشغال؛ السيلف-هوستد بيفضل آخر خيار لو موجود.
    const providers = externalProviders.concat(selfHostedProvider).filter(p => p.key);

    let groqResponse = null;
    let lastDetails = '';
    let sawBusy = false;
    const providerDeadline = Date.now() + 40000;
    const VISION_MODELS = {
      groq: process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b',
      openrouter: process.env.OPENROUTER_VISION_MODEL || process.env.OPENROUTER_MODEL || '',
      cloudflare: process.env.CLOUDFLARE_VISION_MODEL || ''
    };

    const logProviderFail = async (msg) => {
      try {
        await fetch(SUPABASE_URL + '/rest/v1/yovia_server_logs', {
          method: 'POST',
          // RLS على yovia_server_logs بيمنع الكتابة بمفتاح anon، فبنكتب بمفتاح السيرفر
          // (KB_KEY). قبل كده كل سجلات فشل المزوّدين في الشات كانت بتضيع بصمت.
          headers: { apikey: (KB_KEY || SUPABASE_KEY), Authorization: 'Bearer ' + (KB_KEY || SUPABASE_KEY), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ source: 'api/chat', message: String(msg).slice(0, 400) })
        });
      } catch (e) {}
    };

    // موديلات الصور: سلسلة، لأن موديل واحد ممكن يرفض الصور على حساب معيّن
    const VISION_CHAIN = {
      groq: Array.from(new Set([VISION_MODELS.groq, 'meta-llama/llama-4-scout-17b-16e-instruct', 'meta-llama/llama-4-maverick-17b-128e-instruct', 'qwen/qwen3.8-27b'].filter(Boolean))),
      openrouter: VISION_MODELS.openrouter ? [VISION_MODELS.openrouter] : [],
      cloudflare: VISION_MODELS.cloudflare ? [VISION_MODELS.cloudflare] : []
    };

    for (const p of providers) {
      const payload = { ...groqPayload, model: p.model };
      let visionModels = null;
      if (hasVision) {
        // مزوّد من غير موديل بيشوف صور: بنعدّيه بدل ما نبعتله الصورة ويرجع 400
        if (!VISION_MODELS[p.name]) continue;
        visionModels = VISION_CHAIN[p.name] || [VISION_MODELS[p.name]];
        payload.model = visionModels[0];
      }
      if (p.name === 'groq') {
        const modelNow = String(payload.model || p.model);
        if (/qwen/i.test(modelNow)) {
          // qwen3.8-27b بيفكر قبل ما يرد، ولو التفكير شغال بياخد التوكنز كلها
          // وبيرجع نص فاضي. في وضع الصور بنقفله (none مدعوم على الموديل ده).
          payload.reasoning_effort = 'none';
        } else if (!/gpt-oss/i.test(modelNow)) {
          delete payload.reasoning_effort;
        } else if (!payload.reasoning_effort) {
          payload.reasoning_effort = 'low';
        }
      } else {
        delete payload.reasoning_effort;
        payload.max_tokens = payload.max_completion_tokens;
        delete payload.max_completion_tokens;
      }
      // مهلة لكل مزوّد: لو مزوّد علّق، بنعدّيه بدل ما الطلب كله يخلص بـ 504 بعد 60 ثانية.
      if (Date.now() > providerDeadline) {
        lastDetails = `${p.name} skipped (deadline)`;
        console.error('Yovia provider skipped:', lastDetails);
        continue;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const r = await fetch(p.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` },
          body: JSON.stringify(payload),
          signal: ctrl.signal
        });
        clearTimeout(timer); // الستريم بعد ما يبدأ مش مربوط بالمهلة
        if (r.ok && r.body) { groqResponse = r; break; }
        const t = await r.text().catch(() => '');
        // في وضع الصور: لو الموديل رفض (404/400) أو اتحمّل فوق طاقته، جرّب اللي بعده في السلسلة
        if (hasVision && visionModels && visionModels.length > 1 && (r.status === 404 || r.status === 400 || r.status === 429 || r.status === 402 || r.status === 403)) {
          for (const alt of visionModels.slice(1)) {
            try {
              const rAlt = await fetch(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` }, body: JSON.stringify({ ...payload, model: alt }) });
              if (rAlt.ok && rAlt.body) { groqResponse = rAlt; payload.model = alt; break; }
              const tAlt = await rAlt.text().catch(() => '');
              lastDetails = `${p.name} ${alt} ${rAlt.status} ${tAlt.slice(0, 300)}`;
            } catch (eAlt) { lastDetails = `${p.name} ${alt} ${String(eAlt && eAlt.message || eAlt)}`; }
          }
          if (groqResponse) break;
        }
        lastDetails = `${p.name} ${r.status} ${t.slice(0, 500)}`;
        console.error('Yovia provider failed:', lastDetails);
        await logProviderFail(p.name + ' ' + r.status + ' ' + (hasVision ? 'vision' : 'text') + ' ' + t.slice(0, 160));
        // 429 = الموديل مشغول أو الحد اليومي. 404/402/403 = الموديل ده مش متاح
        // على الحساب (سلَج فري اتشال) أو مفيش رصيد: بنعدّي المزوّد بدل ما نعتبره فشل نهائي.
        if (r.status === 429 && p.name === 'groq') {
          // 25 ديسمبر: حد الطلبات على الموديل ده بس. كل موديل في Groq له سلَج لوحده،
          // فبنجرب موديل تاني على نفس المفتاح قبل ما نقول للمستخدم "مشغول".
          const alts = String(process.env.GROQ_CHAT_FALLBACKS || 'openai/gpt-oss-20b,qwen/qwen3.8-27b')
            .split(',').map(function (x) { return x.trim(); }).filter(Boolean);
          for (const alt of alts) {
            if (alt === payload.model) continue;
            try {
              const ra = await fetch(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + p.key }, body: JSON.stringify({ ...payload, model: alt }) });
              if (ra.ok && ra.body) { groqResponse = ra; payload.model = alt; break; }
              const ta = await ra.text().catch(function () { return ''; });
              await logProviderFail('alt ' + alt + ' ' + ra.status + ' ' + ta.slice(0, 120));
            } catch (e) {}
          }
          if (groqResponse) break;
        }
        if (r.status === 429) {
          sawBusy = true;
          await logProviderFail('429 ' + p.name + ' ' + (hasVision ? 'vision' : 'text') + ' ' + t.slice(0, 160));
          // 429 = حد الطلبات/التوكنز في الدقيقة. استنى ثانيتين وجرب نفس المزوّد مرة واحدة
          // قبل ما نعدّيه — النص العادي كمان مش الصور بس.
          if (Date.now() < providerDeadline) {
            await new Promise(res => setTimeout(res, 2000));
            try {
              const r2 = await fetch(p.url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.key}` }, body: JSON.stringify(payload) });
              if (r2.ok && r2.body) { groqResponse = r2; break; }
              const t2 = await r2.text().catch(() => '');
              await logProviderFail('retry ' + p.name + ' ' + r2.status + ' ' + t2.slice(0, 160));
            } catch (e2) { await logProviderFail('retry err ' + p.name + ' ' + String(e2 && e2.message || e2).slice(0, 120)); }
          }
        }
        if (r.status === 404 || r.status === 402 || r.status === 403) continue;
      } catch (e) {
        lastDetails = `${p.name} ${String(e && e.message || e)}`;
        console.error('Yovia provider error:', lastDetails);
        if (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')))) sawBusy = true;
      } finally {
        clearTimeout(timer);
      }
    }

    if (!groqResponse) {
      if (sawBusy) {
        if (quotaCharged) { try { await require('./_quota').refundQuota(authUserId); } catch (e) {} }
        return sseChatReply(
          res,
          'الموديل مشغول دلوقتي، جرّب تاني بعد شوية. 🙏'
        );
      }
      // صورة اتبعتت ومفيش موديل بيشوف صور رد: رسالة مفهومة بدل 502
      if (hasVision) {
        if (quotaCharged) { try { await require('./_quota').refundQuota(authUserId); } catch (e) {} }
        return sseChatReply(
          res,
          'وصلتني رسالتك بس مش قادر أفتح الصورة دلوقتي. جرّب تبعت الصورة تاني بعد شوية، أو اكتبلي وصف التصميم وأنا أنقده بالتفصيل.'
        );
      }
      if (quotaCharged) { try { await require('./_quota').refundQuota(authUserId); } catch (e) {} }
      return send(res, 502, {
        error: 'تعذّر على Yovia الحصول على رد من النموذج حاليًا.',
        code: 'ALL_PROVIDERS_FAILED'
      });
    }

    if (!groqResponse.body) {
      return send(res, 502, {
        error: 'خدمة النموذج لم تُرجع تدفق بيانات.',
        code: 'GROQ_STREAM_UNAVAILABLE'
      });
    }

    // ========================================================
    // START STREAM RESPONSE
    // ========================================================

    stage = 'groq_stream';

    res.statusCode = 200;

    res.setHeader(
      'Content-Type',
      'text/event-stream; charset=utf-8'
    );

    res.setHeader(
      'Cache-Control',
      'no-cache, no-transform'
    );

    res.setHeader('Connection', 'keep-alive');

    res.setHeader('X-Accel-Buffering', 'no');

    res.flushHeaders?.();

    // ========================================================
    // READ GROQ SSE STREAM
    // ========================================================

    groqReader = groqResponse.body.getReader();

    const decoder = new TextDecoder();

    let buffer = '';
    let totalText = '';
    let streamError = null;

    function processEvent(eventBlock) {
      const lines = eventBlock.split(/\r?\n/);

      for (const line of lines) {
        if (!line.startsWith('data:')) {
          continue;
        }

        const raw = line.slice(5).trim();

        if (!raw || raw === '[DONE]') {
          continue;
        }

        let chunk;

        try {
          chunk = JSON.parse(raw);
        } catch {
          continue;
        }

        if (chunk.error) {
          streamError =
            chunk.error.message ||
            'حدث خطأ أثناء توليد الرد.';

          continue;
        }

        const piece = chunk.choices?.[0]?.delta?.content;

        if (typeof piece === 'string' && piece) {
          totalText += piece;

          sendSSE(res, {
            type: 'delta',
            text: piece
          });
        }
      }
    }

    // ========================================================
    // STREAM LOOP
    // ========================================================

    while (true) {
      if (res.destroyed || res.writableEnded) {
        await groqReader.cancel().catch(() => {});
        return;
      }

      const { value, done } = await groqReader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, {
        stream: true
      });

      const events = buffer.split(/\r?\n\r?\n/);

      buffer = events.pop() || '';

      for (const eventBlock of events) {
        processEvent(eventBlock);
      }
    }

    // Process remaining buffered data
    buffer += decoder.decode();

    if (buffer.trim()) {
      processEvent(buffer);
    }

    // ========================================================
    // STREAM RESULT
    // ========================================================

    if (streamError) {
      sendSSE(res, {
        type: 'error',
        error: streamError
      });

      return res.end();
    }

    if (!totalText.trim()) {
      // مفيش نص راجع من الموديل: بنرد برسالة عادية مفهومة جوه الشات
      // بدل ما نرمي خطأ في وش المستخدم.
      sendSSE(res, {
        type: 'delta',
        text: hasVision
          ? 'وصلتني رسالتك بس مش قادر أقرأ الصورة دلوقتي. جرّب تبعت الصورة تاني بعد شوية، أو اكتبلي وصف التصميم وأنا أنقده بالتفصيل.'
          : 'مش قادر أرد على الرسالة دي دلوقتي. جرّب تبعت تاني بعد شوية.'
      });
      sendSSE(res, { type: 'done', model: 'notice', quota: null });

      return res.end();
    }

    // ========================================================
    // DONE EVENT
    // ========================================================

    sendSSE(res, {
      type: 'done',

      model: GROQ_MODEL,

      quota: quota
        ? {
            plan: quota.plan || null,
            used: quota.used ?? null,
            limit: quota.limit ?? null,
            remaining: quota.remaining ?? null,
            reset_at: quota.reset_at || null
          }
        : null
    });

    return res.end();

  } catch (error) {

    // ========================================================
    // ERROR HANDLING
    // ========================================================

    console.error('Yovia chat handler error:', {
      stage,
      name: error?.name || 'Error',
      message: error?.message || String(error)
    });

    if (groqReader) {
      try {
        await groqReader.cancel();
      } catch {}
    }

    if (res.headersSent) {
      sendSSE(res, {
        type: 'error',
        error: 'حصل خطأ أثناء توليد الرد.',
        code: 'YOVIA_STREAM_ERROR'
      });

      if (!res.writableEnded) {
        res.end();
      }

      return;
    }

    return send(res, 500, {
      error: 'حصل خطأ داخلي في Yovia AI.',
      code: 'YOVIA_INTERNAL_ERROR',
      stage
    });
  }
};
