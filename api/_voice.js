// api/_voice.js — يوفيا على تليجرام: تسمع الرسايل الصوتية وترد صوت (من غير أي مكتبة خارجية)
// 1) رسالة صوتية → تنزيل من تليجرام → تفريغ بـ Groq Whisper → رد يوفيا
// 2) الرد → صوت عربي MP3 → يتبعت رسالة صوتية/أوديو في نفس الشات
// بيستخدم نفس مفاتيح البيئة الموجودة: TELEGRAM_BOT_TOKEN و GROQ_API_KEY
const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const GROQ_KEY = process.env.GROQ_API_KEY || '';
const GROQ_BASE = 'https://api.groq.com/openai/v1';

// نفس سلسلة الموديلات اللي في /api/agent و /api/plan: لو واحد وقع أو وصل لحده بنجرب اللي بعده
const MODELS = Array.from(new Set([
  process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b'
]));
const STT_MODELS = ['whisper-large-v3-turbo', 'whisper-large-v3'];

// صوت جيميني العصبي (نفس اللي على بوت تليجرام التاني): Gemini 3.8 TTS بصوت Achird
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const GEMINI_TTS_MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
const GEMINI_TTS_VOICE = process.env.GEMINI_TTS_VOICE || 'Achird';
let _lame = null;
function lameLib() {
  if (_lame === null) {
    try { _lame = require('./_lame.js'); } catch (e) { _lame = false; }
  }
  return _lame || null;
}

function wavToPcm(wav) {
  if (!wav || wav.length < 44) return null;
  let off = 12;
  let rate = 24000;
  while (off + 8 <= wav.length) {
    const id = wav.toString('ascii', off, off + 4);
    const size = wav.readUInt32LE(off + 4);
    if (id === 'fmt ') rate = wav.readUInt32LE(off + 12) || 24000;
    else if (id === 'data') return { pcm: wav.subarray(off + 8, Math.min(off + 8 + size, wav.length)), rate: rate };
    off += 8 + size + (size % 2);
  }
  return null;
}

function pcmToMp3(pcm, rate) {
  const lame = lameLib();
  if (!lame) return null;
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 2));
  const enc = new lame.Mp3Encoder(1, rate || 24000, 48);
  const parts = [];
  let total = 0;
  for (let i = 0; i < samples.length; i += 1152) {
    const b = enc.encodeBuffer(samples.subarray(i, i + 1152));
    if (b.length) { parts.push(Buffer.from(b)); total += b.length; }
  }
  const end = enc.flush();
  if (end.length) { parts.push(Buffer.from(end)); total += end.length; }
  return Buffer.concat(parts, total);
}

let _ttsErr = '';
async function geminiSpeak(text) {
  if (!GEMINI_KEY || !text) { _ttsErr = 'no key'; return null; }
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_TTS_MODEL + ':generateContent', {
      method: 'POST',
      headers: { 'x-goog-api-key': GEMINI_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: String(text).slice(0, 3000) }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: GEMINI_TTS_VOICE } } }
        }
      }),
      signal: AbortSignal.timeout(25000)
    });
    if (!r.ok) {
      try { const j = await r.json(); _ttsErr = 'http ' + r.status + ' ' + JSON.stringify(j).slice(0, 240); }
      catch (e) { _ttsErr = 'http ' + r.status; }
      return null;
    }
    const d = await r.json().catch(() => null);
    const parts = d && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts;
    const part = Array.isArray(parts) ? parts.find(x => x && x.inlineData && x.inlineData.data) : null;
    if (!part) return null;
    const raw = Buffer.from(part.inlineData.data, 'base64');
    const mime = String(part.inlineData.mimeType || '');
    let pcm = raw, rate = 24000;
    if (raw.length > 4 && raw.toString('ascii', 0, 4) === 'RIFF') {
      const parsed = wavToPcm(raw);
      if (!parsed) return null;
      pcm = parsed.pcm; rate = parsed.rate;
    } else {
      const m = /rate=(\d+)/.exec(mime);
      if (m) rate = Number(m[1]);
    }
    const mp3 = pcmToMp3(pcm, rate);
    return mp3 && mp3.length > 2000 ? mp3 : null;
  } catch (e) { _ttsErr = 'exception ' + String(e && e.message || e); return null; }
}

// هوية يوفيا على التليجرام (نفس هوية الموقع)
const SYSTEM = [
  'أنت يوفيا (Yovia)، مساعد ذكاء اصطناعي مصري من تطوير يوسف شنوده في شركة Yovia AI.',
  'اسمك يوفيا فقط. لو حد سألك انت مين أو مين عملك، قول إنك يوفيا وإن يوسف شنوده هو اللي عملك وطورك في Yovia AI.',
  'ممنوع تنسب نفسك لأي نموذج أو شركة تانية.',
  'رد بالعامية المصرية الواضحة والمختصرة (٣ لـ ٦ جمل) إلا لو المستخدم طلب تفاصيل أو كود.',
  'ردك بيتقرأ بصوت عالي، فخلي الجمل قصيرة وسهلة النطق.',
  'إنت شغال جوه بوت يوفيا الرسمي على تليجرام (@YoviaAssistantBot)، وكل رد بيروح للمستخدم هنا بيتبعت مكتوب وكمان رسالة صوتية بيه. فمتقولش أبدًا إنك مش بتقدر تبعت فويس أو رسالة صوتية — إنت بتبعت فويس فعلاً في نفس الرد.',
  'لو حد طلب منك تبعتله حاجة على تليجرام، هو أصلاً بيكلمك على تليجرام، فمتقولش إنك مش بتقدر تبعت على تليجرام ولا توجّهه لبوت تاني.',
  'من غير إيموجي كتير، ومن غير جداول.'
].join('\n');

// ---------- حدود بسيطة لكل شات (الحصة المجانية مشتركة بين كل الناس) ----------
const RL = new Map();      // chatId -> [timestamps]
const RL_MAX = 25;         // رسالة في الساعة للشات الواحد
const RL_WINDOW = 60 * 60 * 1000;
function allowed(chatId) {
  const now = Date.now();
  const arr = (RL.get(chatId) || []).filter(t => now - t < RL_WINDOW);
  if (arr.length >= RL_MAX) { RL.set(chatId, arr); return false; }
  arr.push(now);
  RL.set(chatId, arr);
  return true;
}

// ذاكرة المحادثة (آخر ٨ رسايل لكل شات) — في الرام، بترجع من الأول لو الدالة بردت
const HIST = new Map();    // chatId -> { at, msgs: [] }
function history(chatId) {
  const h = HIST.get(chatId);
  if (!h || Date.now() - h.at > 45 * 60 * 1000) {
    const fresh = { at: Date.now(), msgs: [] };
    HIST.set(chatId, fresh);
    return fresh;
  }
  return h;
}

// ---------- تليجرام ----------
async function tgCall(method, payload) {
  if (!TG_TOKEN) return { ok: false, error: 'NO_TOKEN' };
  try {
    const r = await fetch('https://api.telegram.org/bot' + TG_TOKEN + '/' + method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {})
    });
    const d = await r.json().catch(() => null);
    if (d && d.ok) return { ok: true, result: d.result };
    return { ok: false, error: (d && (d.error_code + ' ' + d.description)) || ('HTTP ' + r.status) };
  } catch (e) {
    return { ok: false, error: 'NETWORK ' + String(e && e.message || e) };
  }
}

async function tgSendText(chatId, text, replyTo) {
  const payload = { chat_id: chatId, text: String(text).slice(0, 4000) };
  if (replyTo) payload.reply_to_message_id = replyTo;
  return tgCall('sendMessage', payload);
}

async function tgChatAction(chatId, action) {
  return tgCall('sendChatAction', { chat_id: chatId, action: action || 'typing' });
}

// تنزيل أي ملف من تليجرام (فويس/أوديو/فيديو) بالـ file_id
async function tgGetFile(fileId) {
  const info = await tgCall('getFile', { file_id: fileId });
  if (!info.ok || !info.result || !info.result.file_path) return null;
  try {
    const r = await fetch('https://api.telegram.org/file/bot' + TG_TOKEN + '/' + info.result.file_path);
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length ? buf : null;
  } catch (e) { return null; }
}

// رفع صوت: بنجرب رسالة صوتية الأول، ولو تليجرام رفض الصيغة بنبعتها أوديو عادي (MP3)
async function tgSendAudio(chatId, mp3) {
  if (typeof FormData !== 'function' || typeof Blob !== 'function') return { ok: false, error: 'NO_FORMDATA' };
  const tryUpload = async (method, field, extra) => {
    try {
      const fd = new FormData();
      fd.append('chat_id', String(chatId));
      for (const k of Object.keys(extra || {})) fd.append(k, String(extra[k]));
      fd.append(field, new Blob([mp3], { type: 'audio/mpeg' }), 'yovia.mp3');
      const r = await fetch('https://api.telegram.org/bot' + TG_TOKEN + '/' + method, { method: 'POST', body: fd });
      const d = await r.json().catch(() => null);
      if (d && d.ok) return { ok: true, result: d.result, method: method };
      return { ok: false, error: (d && (d.error_code + ' ' + d.description)) || ('HTTP ' + r.status) };
    } catch (e) { return { ok: false, error: 'NETWORK ' + String(e && e.message || e) }; }
  };
  const v = await tryUpload('sendVoice', 'voice', {});
  if (v.ok) return { ok: true, kind: 'voice', result: v.result };
  const a = await tryUpload('sendAudio', 'audio', { title: 'Yovia', performer: 'يوفيا' });
  if (a.ok) return { ok: true, kind: 'audio', result: a.result, voiceError: v.error };
  return { ok: false, error: a.error, voiceError: v.error };
}

// ---------- تفريغ الصوت (Groq Whisper) ----------
async function transcribe(buf, mime) {
  const m = String(mime || '');
  const ext = m.indexOf('mp4') !== -1 ? 'mp4' : (m.indexOf('mpeg') !== -1 ? 'mp3' : (m.indexOf('wav') !== -1 ? 'wav' : 'ogg'));
  for (const model of STT_MODELS) {
    try {
      const fd = new FormData();
      fd.append('file', new Blob([buf], { type: m || 'audio/ogg' }), 'voice.' + ext);
      fd.append('model', model);
      fd.append('response_format', 'json');
      const r = await fetch(GROQ_BASE + '/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + GROQ_KEY },
        body: fd
      });
      const d = await r.json().catch(() => null);
      if (r.ok && d && typeof d.text === 'string' && d.text.trim()) return d.text.trim();
    } catch (e) { /* جرّب الموديل اللي بعده */ }
  }
  return '';
}

// ---------- الرد من يوفيا ----------
async function askYovia(chatId, question) {
  const h = history(chatId);
  const messages = [{ role: 'system', content: SYSTEM }].concat(h.msgs).concat([{ role: 'user', content: String(question) }]);
  for (const model of MODELS) {
    let r;
    try {
      r = await fetch(GROQ_BASE + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
        body: JSON.stringify({ model: model, messages: messages, max_tokens: 700, temperature: 0.6 })
      });
    } catch (e) { continue; }
    if (r.status === 429) continue;                      // الضغط عالي → الموديل اللي بعده
    const d = await r.json().catch(() => null);
    const txt = d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
    if (r.ok && typeof txt === 'string' && txt.trim()) {
      const clean = txt.trim();
      h.msgs.push({ role: 'user', content: String(question) }, { role: 'assistant', content: clean });
      if (h.msgs.length > 8) h.msgs = h.msgs.slice(-8);
      h.at = Date.now();
      return clean;
    }
  }
  return null;
}

// ---------- الكلام اللي بيتقرأ بصوت (نضيف من الماركداون والكود) ----------
function speakable(text) {
  let t = String(text || '');
  t = t.replace(/```[\s\S]*?```/g, ' الكود مكتوب فوق. ');
  t = t.replace(/`([^`]*)`/g, '$1');
  t = t.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');
  t = t.replace(/https?:\/\/\S+/g, ' ');
  t = t.replace(/[*_#>|]/g, ' ');
  t = t.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  if (t.length > 700) {
    const cut = Math.max(t.lastIndexOf('.', 700), t.lastIndexOf('؟', 700), t.lastIndexOf('!', 700));
    t = (cut > 200 ? t.slice(0, cut + 1) : t.slice(0, 700)) + ' التفاصيل كاملة مكتوبة فوق.';
  }
  return t || 'تمام.';
}

// ---------- تحويل النص لصوت عربي MP3 (مجاني، من غير مفتاح) ----------
function hasArabic(s) { return /[\u0600-\u06FF]/.test(s); }

function chunks(text, max) {
  const out = [];
  let rest = String(text).replace(/\s+/g, ' ').trim();
  while (rest && out.length < 14) {
    if (rest.length <= max) { out.push(rest); break; }
    let cut = -1;
    for (const ch of ['. ', '؟ ', '! ', '، ', '; ', ' ']) {
      const i = rest.lastIndexOf(ch, max);
      if (i > cut) cut = i;
    }
    if (cut < 40) cut = max;
    out.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  return out.filter(Boolean);
}

async function googleTts(part) {
  const lang = hasArabic(part) ? 'ar' : 'en';
  const q = encodeURIComponent(part);
  const urls = [
    'https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=' + lang + '&q=' + q,
    'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=' + lang + '&q=' + q
  ];
  for (const u of urls) {
    for (let i = 0; i < 2; i++) {
      try {
        const r = await fetch(u, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36',
            'Referer': 'https://translate.google.com/'
          }
        });
        if (!r.ok) continue;
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length > 800) return buf;      // ملف MP3 حقيقي، مش صفحة خطأ
      } catch (e) { /* جرّب تاني */ }
    }
  }
  return null;
}

// بيقسّم النص لأجزاء ١٨٠ حرف (حد جوجل ٢٠٠) ويلزقهم ورا بعض كملف MP3 واحد
async function synthesize(text) {
  const natural = await geminiSpeak(text);
  if (natural) return natural;
  const parts = chunks(text, 180);
  if (!parts.length) return null;
  const buffers = [];
  for (const p of parts) {
    const b = await googleTts(p);
    if (!b) break;
    buffers.push(b);
  }
  if (!buffers.length) return null;
  return Buffer.concat(buffers);
}

// ---------- المسار الكامل لرسالة جاية من تليجرام ----------
// حماية قاطعة: ممنوع أي جملة تقول إن البوت مش بيقدر يبعت فويس، لأن الرد بيتبعت
// صوت فعلاً بعد النص. لو الموديل كتبها بنشيلها قبل الإرسال.
function stripVoiceDenial(t) {
  const s = String(t || '');
  if (!s) return s;
  const re = /(مش|مش ممكن|مابقدرش|مقدرش|لا أستطيع|مش قادر|مش هقدر)[^.!؟\n]{0,80}(فويس|صوت|رسالة صوتية|voice)/i;
  const parts = s.split(/(?<=[.!؟\n])/);
  const kept = parts.filter(x => !re.test(x));
  if (kept.length === parts.length) return s;
  const out = kept.join('').trim();
  return out || 'أهلاً بيك 👋 اكتب سؤالك وأنا أرد عليك نص وصوت.';
}

async function handleMessage(msg) {
  const chat = (msg && msg.chat) || {};
  const chatId = chat.id;
  const text = String((msg && msg.text) || '').trim();
  const media = (msg && (msg.voice || msg.audio || msg.video_note)) || null;
  if (!chatId || !GROQ_KEY) return { handled: false };
  if (!media && !text) return { handled: false };
  if (text && text.charAt(0) === '/' && !/^\/voice/i.test(text)) return { handled: false };
  if (!allowed(chatId)) {
    await tgSendText(chatId, 'استنى شوية 🙂 الرسايل كتير دلوقتي، جرب تاني بعد دقيقة.', msg.message_id);
    return { handled: true, limited: true };
  }

  let question = text;
  let heard = '';
  if (media) {
    await tgChatAction(chatId, 'typing');
    const buf = await tgGetFile(media.file_id);
    if (!buf) {
      await tgSendText(chatId, 'مقدرتش أحمّل الرسالة الصوتية، جرب تبعت تاني 🙏', msg.message_id);
      return { handled: true, error: 'download' };
    }
    heard = await transcribe(buf, media.mime_type);
    if (!heard) {
      await tgSendText(chatId, 'الرسالة الصوتية مش واضحة، جرب تبعت تاني أو اكتب سؤالك 🙏', msg.message_id);
      return { handled: true, error: 'transcribe' };
    }
    question = heard;
    await tgSendText(chatId, '🎧 سمعتك: «' + heard + '»', msg.message_id);
  }

  await tgChatAction(chatId, 'typing');
  const answer = stripVoiceDenial(await askYovia(chatId, question));
  if (!answer) {
    await tgSendText(chatId, 'الضغط عالي دلوقتي، جرب تاني بعد دقيقة 🙏', msg.message_id);
    return { handled: true, error: 'model' };
  }
  await tgSendText(chatId, answer, msg.message_id);

  await tgChatAction(chatId, 'record_voice');
  const mp3 = await synthesize(speakable(answer));
  let sent = null;
  if (mp3) sent = await tgSendAudio(chatId, mp3);
  return { handled: true, heard: heard, answer: answer, audioBytes: mp3 ? mp3.length : 0, voice: sent };
}

// ---------- فحص ذاتي (بيتشغّل مرة واحدة من المسار المؤقت) ----------
async function selfTest(chatId) {
  const out = { steps: [] };
  const sample = 'أهلاً بيك، أنا يوفيا، مساعدك الذكي على تليجرام. هسمع رسايلك الصوتية وأرد عليك بالصوت.';
  const mp3 = await synthesize(sample);
  out.tts = { ok: !!mp3, bytes: mp3 ? mp3.length : 0 };
  if (!mp3) return out;
  const sent = await tgSendAudio(chatId, mp3);
  out.send = { ok: !!sent.ok, kind: sent.kind || null, error: sent.error || null, voiceError: sent.voiceError || null };
  const res = sent.result || {};
  const fid = (res.voice && res.voice.file_id) || (res.audio && res.audio.file_id) || null;
  const mime = (res.voice && res.voice.mime_type) || (res.audio && res.audio.mime_type) || 'audio/mpeg';
  out.file_id = !!fid;
  if (fid) {
    const buf = await tgGetFile(fid);
    out.download = { ok: !!buf, bytes: buf ? buf.length : 0 };
    if (buf) {
      const t = await transcribe(buf, mime);
      out.transcribe = { ok: !!t, text: t };
    }
    // تجربة المسار الكامل زي ما لو المستخدم باعت فويس بنفسه
    const loop = await handleMessage({ chat: { id: chatId }, voice: { file_id: fid, mime_type: mime, duration: res.voice ? res.voice.duration : 0 } });
    out.fullLoop = { handled: !!loop.handled, heard: loop.heard || null, error: loop.error || null, audioBytes: loop.audioBytes || 0, kind: (loop.voice && loop.voice.kind) || null };
  }
  return out;
}

async function preview(text) {
  const t0 = Date.now();
  const natural = await geminiSpeak(text);
  if (natural) return { source: 'gemini:' + GEMINI_TTS_MODEL + '/' + GEMINI_TTS_VOICE, bytes: natural.length, ms: Date.now() - t0 };
  const g = await synthesize(text);
  return { source: 'google', bytes: g ? g.length : 0, ms: Date.now() - t0, geminiError: _ttsErr || null };
}

module.exports = { handleMessage, selfTest, synthesize, transcribe, speakable, preview, stripVoiceDenial };
