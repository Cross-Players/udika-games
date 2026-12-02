/* PUNCH CALM — Service Worker (Phần 55: PWA offline-first).
 *
 * Danh sách tài nguyên (self.__PRECACHE) và mã phiên bản (self.__VERSION) do scripts/build-sw.mjs
 * chèn vào đầu file lúc build: đủ mã game, CSS, phông, AI model + WASM, chú hề, âm thanh, biểu tượng.
 *
 * Nguyên tắc an toàn:
 * - Cài phiên bản mới = tải TOÀN BỘ danh sách vào cache mới. Thiếu một file → cài thất bại, phiên bản
 *   cũ vẫn chạy nguyên vẹn (không bao giờ xoá cache đang dùng khi bản mới chưa hoàn chỉnh).
 * - KHÔNG tự skipWaiting: bản mới chỉ kích hoạt khi trang gửi "SKIP_WAITING" (người dùng bấm Cập nhật,
 *   ngoài lúc đang chơi). Không bao giờ tự tải lại giữa ván.
 * - Dữ liệu người dùng (sự kiện, ảnh, kết quả) nằm trong IndexedDB — service worker không đụng tới,
 *   nên cài đặt / cập nhật không làm mất dữ liệu.
 */
const VERSION = self.__VERSION || "dev";
// rc.8: chạy được ở gốc tên miền ("/") hoặc thư mục con ("/punch-calm/") — mọi đường dẫn tính theo phạm vi của SW
const SCOPE = new URL(self.registration ? self.registration.scope : "./", self.location.href);
const BASE = SCOPE.pathname; // VD "/" hoặc "/punch-calm/"
const abs = (p) => new URL(String(p).replace(/^\/+/, ""), SCOPE).href;
const PRECACHE = (self.__PRECACHE || []).map(abs);
const CACHE = `punchcalm-app-${VERSION}`;
const RUNTIME = "punchcalm-runtime";

async function broadcast(msg) {
  const list = await self.clients.matchAll({ includeUncontrolled: true, type: "window" });
  for (const c of list) c.postMessage(msg);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      let done = 0;
      const total = PRECACHE.length;
      // tải song song từng nhóm nhỏ, báo tiến trình thật cho trang
      const queue = [...PRECACHE];
      const worker = async () => {
        while (queue.length) {
          const url = queue.shift();
          const hit = await cache.match(url);
          if (!hit) {
            // cache: "reload" — bỏ qua cache HTTP, lấy bản đúng của phiên bản này
            const res = await fetch(new Request(url, { cache: "reload" }));
            if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
            await cache.put(url, res);
          }
          done++;
          if (done % 3 === 0 || done === total) void broadcast({ type: "precache-progress", done, total, version: VERSION });
        }
      };
      try {
        await Promise.all([worker(), worker(), worker(), worker()]);
      } catch (e) {
        // bản mới không đầy đủ → xoá cache dở dang, giữ nguyên bản cũ
        await caches.delete(CACHE);
        void broadcast({ type: "precache-error", message: String(e && e.message || e), version: VERSION });
        throw e;
      }
      void broadcast({ type: "precache-done", total, version: VERSION });
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // chỉ xoá cache của các phiên bản CŨ khi bản này đã cài đủ và được kích hoạt
      for (const key of await caches.keys()) {
        if (key.startsWith("punchcalm-app-") && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "SKIP_WAITING") self.skipWaiting();
  else if (d.type === "STATUS") {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE);
        const missing = [];
        for (const url of PRECACHE) if (!(await cache.match(url))) missing.push(url);
        event.source?.postMessage({ type: "status", version: VERSION, total: PRECACHE.length, missing });
      })(),
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Arena: dữ liệu trực tiếp (bảng xếp hạng, CSV) — KHÔNG bao giờ lấy từ bộ nhớ đệm
  if (url.origin === location.origin && (url.pathname.startsWith("/arena/") || url.pathname.startsWith("/show/") || url.pathname.startsWith(BASE + "arena/") || url.pathname.startsWith(BASE + "show/"))) return;
  // Trang chính: luôn trả bản đã lưu (mở offline không bị trang trắng); online thì vẫn là bản của phiên bản này
  if (req.mode === "navigate" && url.origin === location.origin) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        // mỗi trang HTML trả đúng bản của nó (trước đây admin.html / led.html bị trả nhầm index.html khi offline)
        const own = ["feedback.html", "admin.html", "led.html", "control.html", "display.html", "referee.html"].find((f) => url.pathname.endsWith("/" + f) || url.pathname.endsWith("/" + f.replace(".html", "")));
        const page = abs(own ? own : "index.html");
        const hit = await cache.match(page);
        if (hit) return hit;
        try {
          return await fetch(req);
        } catch {
          return new Response("<h1>Punch Calm chưa được chuẩn bị offline</h1><p>Hãy mở lại khi có Internet và bấm “Chuẩn bị chơi offline”.</p>", {
            status: 503,
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }
  if (url.origin === location.origin) {
    // tài nguyên của game: bộ cache phiên bản trước, mạng sau
    event.respondWith(
      (async () => {
        const hit = await caches.match(req, { ignoreSearch: url.pathname.startsWith(BASE + "assets/") });
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok && res.type === "basic") {
          const rt = await caches.open(RUNTIME);
          void rt.put(req, res.clone());
        }
        return res;
      })(),
    );
    return;
  }
  // Ngoài site (chỉ bản web thường mới dùng CDN dự phòng cho AI): mạng trước, lưu lại để lần sau offline
  if (/cdn\.jsdelivr\.net|storage\.googleapis\.com/.test(url.hostname)) {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) void (await caches.open(RUNTIME)).put(req, res.clone());
          return res;
        } catch {
          const hit = await caches.match(req);
          if (hit) return hit;
          throw new Error("offline");
        }
      })(),
    );
  }
});
