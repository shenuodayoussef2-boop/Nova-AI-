/* غلاف fetch: مهلة زمنية + إعادة محاولة + قراءة JSON آمنة + رسائل خطأ بالعربي */
async function yvApi(url, opts) {
  opts = opts || {};
  const tries = opts.tries || 2;
  const ms = opts.timeout || 12000;
  let lastErr;
  for (let i = 0; i < tries; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, ms);
    try {
      const r = await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
      clearTimeout(timer);
      const text = await r.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
      if (!r.ok) {
        const msg = (data && (data.error || data.message)) || ('خطأ ' + r.status);
        const err = new Error(msg);
        err.status = r.status;
        throw err;
      }
      return data;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (e.name === 'AbortError') lastErr = new Error('الطلب خد وقت أطول من اللازم');
      if (e.status && e.status < 500) break; // 4xx مش هيتصلح بإعادة المحاولة
      if (i < tries - 1) await new Promise(function (r) { setTimeout(r, 700 * (i + 1)); });
    }
  }
  throw lastErr;
}
