
const CACHE_NAME = "yovia-ai-pwa-v4";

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
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(
          "أنت غير متصل بالإنترنت. اتصل بالشبكة لاستخدام YOVIA AI.",
          {
            status: 503,
            headers: {
              "Content-Type": "text/plain; charset=utf-8"
            }
          }
        )
      )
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

// رد جاي من السيرفر (web push) لو التاب اتقفل: بنعرضه بنفس الشكل
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  const title = data.title || "يوفيا";
  const body = data.body || "رد يوفيا جاهز";
  event.waitUntil(self.registration.showNotification(title, {
    body: String(body).slice(0, 140),
    tag: "yovia-reply",
    dir: "rtl",
    lang: "ar",
    icon: "https://i.postimg.cc/1z4xZHLd/file-00000000088481f49e95910bcfdca5e0.png",
    data: { url: data.url || "/" }
  }));
});
