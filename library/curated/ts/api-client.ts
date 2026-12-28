// عميل API بـ TypeScript: أنواع للاستجابة + مهلة + أخطاء واضحة
type ApiError = { status: number; message: string };

export async function apiGet<T>(url: string, timeoutMs = 12000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const err: ApiError = {
        status: res.status,
        message: (data && (data.error || data.message)) || `خطأ ${res.status}`,
      };
      throw err;
    }
    return data as T;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") {
      throw { status: 0, message: "الطلب خد وقت أطول من اللازم" } satisfies ApiError;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiPost<T, B = unknown>(url: string, body: B): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw { status: res.status, message: `فشل الحفظ (${res.status})` } satisfies ApiError;
  return (await res.json()) as T;
}
