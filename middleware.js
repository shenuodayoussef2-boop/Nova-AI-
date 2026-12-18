// middleware.js — بوابة باسورد على كل صفحات الموقع.
// بتشتغل على Vercel Edge قبل أي صفحة، وبتتحقق من كوكي جلسة موقّع (HMAC) من غير أي قراءة من الداتابيز.
// التحقق من الباسورد نفسه في api/plan.js (action=gate_login) بمقارنة ثابتة الزمن مع متغير البيئة GATE_PASSWORD.
// لو GATE_PASSWORD أو GATE_SECRET مش متظبطين في البيئة، البوابة بتقف مفتوحة عشان الموقع مايتقفلش بالغلط.
export const config = {
  matcher: ['/((?!api/).*)']
};

const COOKIE = 'yovia_gate';

function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sign(secret, payload) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return b64url(new Uint8Array(mac));
}

function getCookie(req, name) {
  const raw = req.headers.get('cookie') || '';
  const parts = raw.split(';');
  for (const p of parts) {
    const i = p.indexOf('=');
    if (i === -1) continue;
    if (p.slice(0, i).trim() === name) return p.slice(i + 1).trim();
  }
  return '';
}

// الصفحات بس هي اللي بتتحقق. الملفات الثابتة (js/css/صور) بتعدي عشان الصفحة تشتغل.
function isPageRequest(req) {
  const url = new URL(req.url);
  const p = url.pathname;
  if (p === '/gate.html') return false;
  if (p.startsWith('/api/')) return false;             // مسارات التطبيق مستثناة (حماية مضاعفة غير الـmatcher)
  if (p === '/' || p === '') return true;
  const last = p.split('/').pop() || '';
  if (last.indexOf('.') === -1) return true;          // مسار من غير امتداد = صفحة
  if (/\.html?$/i.test(last)) return true;            // صفحة HTML
  return false;
}

export default async function middleware(req) {
  const secret = process.env.GATE_SECRET || '';
  const password = process.env.GATE_PASSWORD || '';
  if (!secret || !password) return;                    // البوابة مش مفعّلة

  if (!isPageRequest(req)) return;

  const cookie = getCookie(req, COOKIE);
  let ok = false;
  if (cookie) {
    const dot = cookie.lastIndexOf('.');
    if (dot > 0) {
      const exp = cookie.slice(0, dot);
      const sig = cookie.slice(dot + 1);
      const expNum = parseInt(exp, 10);
      if (isFinite(expNum) && expNum > Date.now()) {
        const want = await sign(secret, exp);
        if (want === sig) ok = true;
      }
    }
  }
  if (ok) return;

  const url = new URL('/gate.html', req.url);
  url.searchParams.set('next', new URL(req.url).pathname);
  return new Response(null, {
    status: 307,
    headers: { Location: url.toString(), 'Cache-Control': 'no-store' }
  });
}
