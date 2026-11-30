// api/plan.js — v4 (v3 + نظام الدعوات): باقة المستخدم + تفعيل بالكود + طلب تفعيل برقم المحفظة + ويب هوك تليجرام مؤمّن
// بيشتغل مكان plan.js القديم (امسح القديم وحط ده بنفس الاسم plan.js جوه فولدر api)
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_KEY;
const TG_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TG_CHAT = process.env.TELEGRAM_CHAT_ID;
const TG_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;

async function getUser(req) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return null;
  const userRes = await fetch(SB_URL + '/auth/v1/user', {
    headers: { apikey: SB_KEY, Authorization: 'Bearer ' + token }
  });
  if (!userRes.ok) return null;
  const user = await userRes.json();
  return user && user.id ? user : null;
}

async function sbRest(path, options) {
  options = options || {};
  const res = await fetch(SB_URL + '/rest/v1' + path, {
    method: options.method || 'GET',
    body: options.body,
    headers: Object.assign({
      apikey: SB_KEY,
      'Content-Type': 'application/json',
      Prefer: 'return=representation'
    }, options.headers || {})
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) {}
  return { ok: res.ok, status: res.status, data: data };
}

let tgLastError = '';

async function tgApi(method, payload) {
  tgLastError = '';
  if (!TG_TOKEN) { tgLastError = 'NO_TOKEN'; return null; }
  try {
    const r = await fetch('https://api.telegram.org/bot' + TG_TOKEN + '/' + method, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const d = await r.json().catch(() => null);
    if (d && d.ok) return d.result || true;
    tgLastError = 'TG_' + (d && d.error_code || 'UNKNOWN') + (d && d.description ? ' ' + d.description : '');
    return null;
  } catch (e) { tgLastError = 'TG_NETWORK'; return null; }
}

async function handleGet(req, res, user) {
  if (!user) return res.status(200).json({ plan: 'FREE' });
  const r = await sbRest('/yovia_subscriptions?user_id=eq.' + encodeURIComponent(user.id) + '&select=plan,expires_at');
  const row = Array.isArray(r.data) ? r.data[0] : null;
  if (!row) return res.status(200).json({ plan: 'FREE' });
  if (row.expires_at && new Date(row.expires_at) < new Date()) {
    return res.status(200).json({ plan: 'FREE', expired: true, expires_at: row.expires_at });
  }
  return res.status(200).json({ plan: row.plan, expires_at: row.expires_at });
}

// التفعيل بالكود (زي ما هو)
async function handlePost(req, res, user) {
  if (!user) return res.status(401).json({ error: 'سجّل دخولك الأول عشان تفعّل الباقة' });

  const code = String((req.body && req.body.code) || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: 'اكتب الكود الأول' });

  const found = await sbRest('/yovia_activation_codes?code=eq.' + encodeURIComponent(code) + '&select=code,plan,days,max_uses,uses');
  const row = found.data && found.data[0];
  if (!row) return res.status(404).json({ error: 'الكود ده غلط أو مش موجود' });
  if (row.uses >= row.max_uses) return res.status(409).json({ error: 'الكود ده اتستخدم قبل كده' });

  const claimed = await sbRest('/yovia_activation_codes?code=eq.' + encodeURIComponent(code) + '&uses=eq.' + row.uses, {
    method: 'PATCH',
    body: JSON.stringify({ uses: row.uses + 1 })
  });
  if (!claimed.ok || !claimed.data || !claimed.data[0]) return res.status(409).json({ error: 'الكود ده اتستخدم قبل كده' });

  const ok = await activatePlan(user.id, row.plan, row.days);
  if (!ok) return res.status(500).json({ error: 'حصل خطأ أثناء التفعيل، جرب تاني' });

  const expires = new Date(Date.now() + row.days * 86400000);
  return res.status(200).json({ plan: row.plan, expires_at: expires.toISOString() });
}

async function activatePlan(userId, plan, days) {
  const now = new Date();
  const expires = new Date(now.getTime() + (days || 30) * 86400000);
  const up = await sbRest('/yovia_subscriptions', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify({
      user_id: userId,
      plan: plan,
      activated_at: now.toISOString(),
      expires_at: expires.toISOString()
    })
  });
  return up.ok;
}

// المستخدم بيبعت طلب تفعيل بعد ما حوّل الفلوس
async function handleRequest(req, res, user) {
  if (!user) return res.status(401).json({ error: 'سجّل دخولك الأول عشان تفعّل الباقة' });

  const plan = String((req.body && req.body.plan) || '').toUpperCase();
  if (['GO', 'PRO', 'ULTRA'].indexOf(plan) === -1) return res.status(400).json({ error: 'اختار باقة صحيحة' });

  const wallet = String((req.body && req.body.wallet_number) || '').replace(/\s/g, '');
  if (!/^01\d{9}$/.test(wallet)) return res.status(400).json({ error: 'اكتب رقم المحفظة اللي حوّلت منها (11 رقم يبدأ بـ 01)' });

  let days = parseInt(req.body && req.body.days, 10);
  if (days !== 365) days = 30;

  const pending = await sbRest('/yovia_activation_requests?user_id=eq.' + encodeURIComponent(user.id) + '&status=eq.pending&select=id');
  if (pending.data && pending.data[0]) return res.status(409).json({ error: 'عندك طلب مستني المراجعة بالفعل، استنى شوية' });

  const cfg = await sbRest('/yovia_plans_cfg?id=eq.' + plan + '&select=monthly_price,yearly_price');
  const cfgRow = cfg.data && cfg.data[0];
  const amount = cfgRow ? (days === 365 ? cfgRow.yearly_price : cfgRow.monthly_price) : null;

  const ins = await sbRest('/yovia_activation_requests', {
    method: 'POST',
    body: JSON.stringify({ user_id: user.id, plan: plan, wallet_number: wallet, days: days, amount: amount })
  });
  const reqRow = ins.data && ins.data[0];
  if (!ins.ok || !reqRow) return res.status(500).json({ error: 'حصل خطأ، جرب تاني' });

  const text = '🛎️ طلب تفعيل جديد في يوفيا\n'
    + 'الباقة: ' + plan + ' (' + (days === 365 ? 'سنة' : 'شهر') + ')\n'
    + 'المبلغ المفروض يكون اتحوّل: ' + (amount != null ? amount + ' جنيه' : 'غير معروف') + '\n'
    + 'رقم المحفظة المحوّل منها: ' + wallet + '\n'
    + 'الإيميل: ' + (user.email || 'مش معروف');
  const sent = await tgApi('sendMessage', {
    chat_id: TG_CHAT,
    text: text,
    reply_markup: { inline_keyboard: [[
      { text: '✅ قبول', callback_data: 'a:' + reqRow.id },
      { text: '❌ رفض', callback_data: 'r:' + reqRow.id }
    ]] }
  });
  if (!sent) {
    await sbRest('/yovia_activation_requests?id=eq.' + reqRow.id, { method: 'DELETE' });
    return res.status(500).json({ error: 'مش قادر أوصل الطلب دلوقتي، جرب بعد شوية', code: tgLastError || 'TG_UNKNOWN' });
  }

  return res.status(200).json({ id: reqRow.id, status: 'pending' });
}

// المستخدم بيسأل عن حالة طلبه (الواجهة بتنده كل كام ثانية)
async function handleRequestStatus(req, res, user) {
  if (!user) return res.status(401).json({ error: 'سجّل دخولك الأول' });
  const id = String((req.query && req.query.id) || '');
  if (!id) return res.status(400).json({ error: 'id ناقص' });
  const r = await sbRest('/yovia_activation_requests?id=eq.' + encodeURIComponent(id) + '&user_id=eq.' + encodeURIComponent(user.id) + '&select=status,plan');
  const row = r.data && r.data[0];
  if (!row) return res.status(404).json({ error: 'الطلب مش موجود' });
  return res.status(200).json({ status: row.status, plan: row.plan });
}

// ردود تليجرام (زرار قبول/رفض) — وصلت هنا بعد التحقق من سر الويب هوك
async function handleTelegram(req, res) {
  const cq = req.body && req.body.callback_query;
  if (!cq) return res.status(200).json({ ok: true });

  // زيادة أمان فوق سر الويب هوك: الزرار لازم يتداس من حساب صاحب التطبيق نفسه
  if (String(cq.from && cq.from.id) !== String(TG_CHAT)) {
    await tgApi('answerCallbackQuery', { callback_query_id: cq.id, text: 'الزرار ده مش ليك' });
    return res.status(200).json({ ok: true });
  }

  const m = /^([ar]):([0-9a-fA-F-]{36})$/.exec(cq.data || '');
  if (!m) {
    await tgApi('answerCallbackQuery', { callback_query_id: cq.id });
    return res.status(200).json({ ok: true });
  }
  const approve = m[1] === 'a';
  const id = m[2];

  let note;
  if (approve) {
    // القبول كله في معاملة واحدة جوه قاعدة البيانات: تحديث الحالة + تفعيل الباقة، وميتحصلش مرتين
    const r = await sbRest('/rpc/approve_activation_request', {
      method: 'POST',
      body: JSON.stringify({ p_id: id })
    });
    const out = r.data;
    if (!r.ok || !out || !out.ok) {
      const msg = (out && out.error === 'not_pending') ? 'الطلب ده اتعامل معاه قبل كده' : 'حصل خطأ أثناء التفعيل، دوس قبول تاني';
      await tgApi('answerCallbackQuery', { callback_query_id: cq.id, text: msg });
      return res.status(200).json({ ok: true });
    }
    note = '✅ اتفعلت باقة ' + out.plan;
  } else {
    const rej = await sbRest('/yovia_activation_requests?id=eq.' + encodeURIComponent(id) + '&status=eq.pending', {
      method: 'PATCH',
      body: JSON.stringify({ status: 'rejected', decided_at: new Date().toISOString() })
    });
    if (!rej.ok || !rej.data || !rej.data[0]) {
      await tgApi('answerCallbackQuery', { callback_query_id: cq.id, text: 'الطلب ده اتعامل معاه قبل كده' });
      return res.status(200).json({ ok: true });
    }
    note = '❌ الطلب اترفض';
  }

  await tgApi('answerCallbackQuery', { callback_query_id: cq.id, text: note });
  if (cq.message) {
    await tgApi('editMessageText', {
      chat_id: cq.message.chat.id,
      message_id: cq.message.message_id,
      text: (cq.message.text || '') + '\n\n' + note
    });
  }
  return res.status(200).json({ ok: true });
}

function setupAuthorized(req) {
  return !!(TG_SECRET && req.query && req.query.secret === TG_SECRET);
}

// ربط تليجرام بالسيرفر: تتفتح مرة واحدة من المتصفح بعد ما تحط متغيرات البيئة
async function handleSetup(req, res) {
  if (!TG_TOKEN) return res.status(500).send('TELEGRAM_BOT_TOKEN مش متظبط في Vercel');
  if (!TG_CHAT) return res.status(500).send('TELEGRAM_CHAT_ID مش متظبط في Vercel');
  const url = 'https://' + req.headers.host + '/api/plan';
  const ok = await tgApi('setWebhook', { url: url, secret_token: TG_SECRET, drop_pending_updates: true });
  if (!ok) return res.status(500).send('setWebhook فشل: ' + (tgLastError || 'سبب غير معروف'));
  return res.status(200).send('تمام ✅ تليجرام اتربط بالسيرفر بشكل مؤمّن: ' + url);
}

// فحص إعدادات تليجرام: يتفتح من المتصفح ويقول فين المشكلة بالظبط
async function handleTgCheck(req, res) {
  if (!TG_TOKEN) return res.status(200).json({ ok: false, step: 'token', code: 'NO_TOKEN', hint: 'TELEGRAM_BOT_TOKEN مش موجود في Vercel، أو اتضاف بعد آخر deploy — اعمل Redeploy' });
  const me = await tgApi('getMe', {});
  if (!me) return res.status(200).json({ ok: false, step: 'getMe', code: tgLastError, hint: 'التوكن نفسه غلط أو اتلغى' });
  if (!TG_CHAT) return res.status(200).json({ ok: false, step: 'chat_id', code: 'NO_CHAT_ID', bot: me.username, hint: 'TELEGRAM_CHAT_ID مش موجود في Vercel، أو اتضاف بعد آخر deploy — اعمل Redeploy' });
  const sent = await tgApi('sendMessage', { chat_id: TG_CHAT, text: 'فحص يوفيا: إعدادات تليجرام سليمة ✅' });
  if (!sent) return res.status(200).json({ ok: false, step: 'sendMessage', code: tgLastError, bot: me.username });
  return res.status(200).json({ ok: true, bot: me.username });
}

// ===== نظام الدعوات =====
// المستخدم بيجيب كوده وعدد اللي دخلوا بيه
async function handleRefMe(req, res, user) {
  if (!user) return res.status(401).json({ error: 'سجّل دخولك الأول' });
  const r = await sbRest('/rpc/ref_me', { method: 'POST', body: JSON.stringify({ p_user: user.id }) });
  if (!r.ok || !r.data) return res.status(500).json({ error: 'حصل خطأ، جرب تاني' });
  return res.status(200).json(r.data);
}

// صاحب الدعوة الجديد بيستلم الكود بتاعه (بعد ما يسجل)
async function handleClaimRef(req, res, user) {
  if (!user) return res.status(401).json({ error: 'سجّل دخولك الأول' });
  const code = String((req.body && req.body.code) || '').trim().toUpperCase().slice(0, 12);
  if (!/^[A-Z0-9]{4,12}$/.test(code)) return res.status(400).json({ error: 'كود الدعوة غلط' });
  const r = await sbRest('/rpc/ref_claim', { method: 'POST', body: JSON.stringify({ p_user: user.id, p_code: code }) });
  if (!r.ok || !r.data) return res.status(500).json({ error: 'حصل خطأ، جرب تاني' });
  return res.status(200).json(r.data);
}

// إحصائيات كل الأكواد: لصاحب التطبيق بس (بنفس سر setup)
async function handleRefStats(req, res) {
  const r = await sbRest('/rpc/ref_stats', { method: 'POST', body: JSON.stringify({}) });
  if (!r.ok) return res.status(500).json({ error: 'حصل خطأ' });
  return res.status(200).json(r.data);
}

module.exports = async function handler(req, res) {
  try {
    if (!SB_URL || !SB_KEY) return res.status(500).json({ error: 'إعدادات السيرفر ناقصة' });

    // رسائل تليجرام: من غير السر الصح نقفل على طول قبل ما نلمس أي حاجة
    if (req.method === 'POST' && req.body && req.body.update_id !== undefined) {
      if (!TG_SECRET || req.headers['x-telegram-bot-api-secret-token'] !== TG_SECRET) {
        return res.status(401).json({ error: 'unauthorized' });
      }
      return await handleTelegram(req, res);
    }

    // setup وtgcheck محميين بالسر: لازم ?secret= في اللينك
    if (req.method === 'GET' && req.query && (req.query.action === 'setup' || req.query.action === 'tgcheck' || req.query.action === 'ref_stats')) {
      if (!setupAuthorized(req)) return res.status(401).send('غير مصرّح');
      if (req.query.action === 'setup') return await handleSetup(req, res);
      if (req.query.action === 'ref_stats') return await handleRefStats(req, res);
      return await handleTgCheck(req, res);
    }

    const user = await getUser(req);

    if (req.method === 'GET' && req.query && req.query.action === 'ref_me') return await handleRefMe(req, res, user);
    if (req.method === 'GET' && req.query && req.query.action === 'request_status') return await handleRequestStatus(req, res, user);
    if (req.method === 'GET') return await handleGet(req, res, user);
    if (req.method === 'POST') {
      if (req.body && req.body.action === 'request') return await handleRequest(req, res, user);
      if (req.body && req.body.action === 'claim_ref') return await handleClaimRef(req, res, user);
      return await handlePost(req, res, user);
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'حصل خطأ، جرب تاني' });
  }
};
