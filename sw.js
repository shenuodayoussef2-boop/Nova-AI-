
const CACHE_NAME = "yovia-ai-pwa-v9";
const SW_VERSION = "yovia-sw-9";

const APP_SHELL = [
  "/manifest.webmanifest"
];

// Install
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL.map((url) => cache.add(url))
      );
    })
  );

  self.skipWaiting();
});

// Activate
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(
        keys
          .filter(
            (key) =>
              (key.startsWith("nova-ai-pwa-") ||
               key.startsWith("yovia-ai-pwa-")) &&
              key !== CACHE_NAME
          )
          .map((key) => caches.delete(key))
      );

      await self.clients.claim();
    })
  );
});

// Message: skip waiting on demand (زر «حدّث» في التطبيق)
self.addEventListener("message", (event) => {
  if (event && event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

// Fetch
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;

  // Never cache API or authentication requests
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.includes("auth") ||
    url.pathname.includes("supabase")
  ) {
    return;
  }

  // Network-first for page navigation
  // «no-store» عشان التطبيق المثبت ما يفضلش شايل نسخة HTML قديمة من كاش المتصفح
  // (زر «المطور» كان لسه ظاهر في PWA على الموبايل بعد ما اتشال من الكود).
  const isHtmlNav = request.mode === "navigate" || url.pathname === "/" || url.pathname === "/index.html";
  if (isHtmlNav) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => { cache.put(request, copy); }).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          // أوفلاين: بنعرض آخر نسخة اتخزنت من الصفحة، ولو مفيش بنقول للمستخدم
          const cached = await caches.match(request).catch(() => null);
          if (cached) return cached;
          const shell = await caches.match("/index.html").catch(() => null);
          if (shell) return shell;
          return new Response(
            "أنت غير متصل بالإنترنت. اتصل بالشبكة لاستخدام YOVIA AI.",
            { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }
          );
        })
    );

    return;
  }

  // Network-first for manifest
  if (url.pathname === "/manifest.webmanifest") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();

            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, copy);
            });
          }

          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);

          return cached || Response.error();
        })
    );
  }
});

// إشعار «يوفيا خلصت الرد»: الضغط عليه بيرجّع المستخدم للمحادثة اللي هي فيها
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil((async () => {
    try {
      const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const c of list) {
        if (c.url.indexOf(self.location.origin) === 0) {
          try { await c.focus(); } catch (e) {}
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    } catch (e) {}
  })());
});

// ===== إشعارات الموبايل (Web Push) =====
// الإشعار بيوصل هنا حتى لو الصفحة مقفولة، وبيتعرض بأعلى أهمية ممكنة:
// requireInteraction بيسيبه ظاهر، وvibrate بيخلّي الموبايل يهز،
// والصوت بيرجع لإعدادات إشعارات التطبيق في الموبايل نفسه (زي أي تطبيق).
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = {}; }
  const title = String(d.title || "يوفيا");
  const body = String(d.body || "");
  const url = String(d.url || "/");
  const tag = String(d.tag || "yovia");
  event.waitUntil(
    self.registration.showNotification(title, {
      body: body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      dir: "rtl",
      lang: "ar",
      tag: tag,
      renotify: !!d.renotify,
      requireInteraction: true,
      vibrate: [200, 100, 200, 100, 400],
      silent: false,
      data: { url: url }
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (c.url && c.url.indexOf(self.location.origin) === 0) {
        try { await c.focus(); return; } catch (e) { }
      }
    }
    try { await self.clients.openWindow(url); } catch (e) { }
  })());
});

// الإصدار: الصفحة بتسأل عليه عشان نعرف الـservice worker اللي شغال فعلاً هو الجديد ولا قديم متخزن
self.addEventListener("message", (event) => {
  if (event && event.data && event.data.type === "VERSION" && event.source) {
    try { event.source.postMessage({ type: "VERSION", version: SW_VERSION }); } catch (e) { }
  }
});
