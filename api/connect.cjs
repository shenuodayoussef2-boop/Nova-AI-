// api/_connect.cjs  (helper, starts with _ so it does NOT count as a Vercel function)
const crypto = require('crypto');
const SB = () => process.env.SUPABASE_URL;
const KEY = () => process.env.SUPABASE_SERVICE_KEY;
const sbh = () => ({ apikey: KEY(), Authorization: 'Bearer ' + KEY(), 'Content-Type': 'application/json' });
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const SITES = ['vercel', 'github', 'supabase', 'facebook', 'other']; // add more later
function encKey() {
  const k = Buffer.from(process.env.CONNECT_KEY || '', 'hex');
  if (k.length !== 32) throw new Error('CONNECT_KEY must be 64 hex chars');
  return k;
}
function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey(), iv);
  const d = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64');
}
// used later by server-side code only. Never send the result to the browser or the model.
function decrypt(b64) {
  const b = Buffer.from(b64, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', encKey(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
async function getUser(req) {
  const jwt = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return null;
  const r = await fetch(SB() + '/auth/v1/user', { headers: { apikey: KEY(), Authorization: 'Bearer ' + jwt } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && u.id ? u : null;
}
async function sb(path, opt) {
  const r = await fetch(SB() + '/rest/v1/' + path, { headers: { ...sbh(), Prefer: 'return=representation' }, ...opt });
  const t = await r.text();
  if (!r.ok) throw new Error(t);
  return t ? JSON.parse(t) : [];
}
async function handle(req, res, action) {
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    if (action === 'connect_link') {            // called from Yovia chat, user signed in
      const u = await getUser(req);
      if (!u) return res.status(401).json({ error: 'سجل دخول الأول' });
      const token = crypto.randomBytes(32).toString('hex');
      await sb('yovia_connect_tokens', { method: 'POST', body: JSON.stringify({
        token_hash: sha(token), user_id: u.id, expires_at: new Date(Date.now() + 10 * 60000).toISOString() }) });
      return res.status(200).json({ url: '/connect.html?t=' + token, expires_in_minutes: 10 });
    }
    if (action === 'connect_save') {            // called from connect.html
      const { t, site, username, secret } = body;
      if (!t || !SITES.includes(site) || !secret || String(secret).length > 2000) return res.status(400).json({ error: 'بيانات ناقصة' });
      const rows = await sb('yovia_connect_tokens?token_hash=eq.' + sha(t) + '&used=eq.false&select=user_id,expires_at');
      if (!rows.length || new Date(rows[0].expires_at) < new Date()) return res.status(410).json({ error: 'اللينك خلص أو اتستخدم، اطلب لينك جديد من يوفيا' });
      // burn the token first (one use only)
      const burned = await sb('yovia_connect_tokens?token_hash=eq.' + sha(t) + '&used=eq.false', { method: 'PATCH', body: JSON.stringify({ used: true }) });
      if (!burned.length) return res.status(410).json({ error: 'اللينك اتستخدم' });
      await fetch(SB() + '/rest/v1/yovia_connections?on_conflict=user_id,site', { method: 'POST',
        headers: { ...sbh(), Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify({ user_id: rows[0].user_id, site, username: String(username || '').slice(0, 200), secret_enc: encrypt(String(secret)) }) })
        .then(async r => { if (!r.ok) throw new Error(await r.text()); });
      return res.status(200).json({ ok: true });
    }
    if (action === 'connect_list' || action === 'connect_delete') {   // never returns secrets
      const u = await getUser(req);
      if (!u) return res.status(401).json({ error: 'سجل دخول الأول' });
      if (action === 'connect_delete') {
        if (!SITES.includes(body.site)) return res.status(400).json({ error: 'site' });
        await sb('yovia_connections?user_id=eq.' + u.id + '&site=eq.' + body.site, { method: 'DELETE' });
        return res.status(200).json({ ok: true });
      }
      const list = await sb('yovia_connections?user_id=eq.' + u.id + '&select=site,username,created_at');
      return res.status(200).json({ connections: list });
    }
    return res.status(400).json({ error: 'unknown action' });
  } catch (e) {
    return res.status(500).json({ error: 'خطأ في السيرفر' });
  }
}
module.exports = { handle, decrypt };
