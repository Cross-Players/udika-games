/**
 * Chặn yêu cầu mạng ra ngoài không mong muốn (rc.7).
 * - MediaPipe tasks-vision tự gửi số liệu sử dụng (telemetry) tới odml.pa.googleapis.com mỗi 60 s và khi đóng mô hình.
 *   Không chứa hình ảnh, nhưng PUNCH CALM cam kết không gửi dữ liệu ra ngoài → luôn chặn, ở mọi bản build.
 * - Bản sự kiện OFFLINE: chỉ cho phép địa chỉ trong mạng nội bộ (cùng máy chủ, localhost, IP LAN riêng, *.local).
 * Chặn = trả lỗi ngay (không treo chờ mạng), đếm số lần để hiện trong chẩn đoán / kiểm thử.
 */
export const ALWAYS_BLOCK = [/(^|\.)odml\.pa\.googleapis\.com$/i];

export function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h === "::1") return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return /^(fe80|fc|fd)[0-9a-f]*:/i.test(h);
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
}

/** true = được phép đi. `base` = địa chỉ trang hiện tại. */
export function allowUrl(raw: string, base: string, offlineOnly: boolean): boolean {
  let u: URL;
  try {
    u = new URL(raw, base);
  } catch {
    return true; // để trình duyệt tự báo lỗi URL sai
  }
  if (u.protocol === "data:" || u.protocol === "blob:") return true;
  if (ALWAYS_BLOCK.some((re) => re.test(u.hostname))) return false;
  if (!offlineOnly) return true;
  let origin = "";
  try {
    origin = new URL(base).origin;
  } catch {
    /* base lạ */
  }
  return u.origin === origin || isPrivateHost(u.hostname);
}

export const netGuardStats = { blocked: 0, last: "" };

export function installNetGuard(offlineOnly: boolean, w: typeof globalThis = globalThis): void {
  const g = w as typeof globalThis & { __pcNetGuard?: boolean };
  if (g.__pcNetGuard) return;
  g.__pcNetGuard = true;
  const base = () => (typeof location !== "undefined" ? location.href : "http://localhost/");
  const deny = (url: string) => {
    netGuardStats.blocked++;
    netGuardStats.last = url.replace(/[?#].*$/, "");
  };
  if (typeof g.fetch === "function") {
    const orig = g.fetch.bind(g);
    g.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
      if (!allowUrl(url, base(), offlineOnly)) {
        deny(url);
        return Promise.reject(new TypeError("PUNCH CALM: chặn yêu cầu ra Internet (bản offline / telemetry)"));
      }
      return orig(input, init);
    }) as typeof fetch;
  }
  const X = (g as unknown as { XMLHttpRequest?: typeof XMLHttpRequest }).XMLHttpRequest;
  if (X) {
    const open = X.prototype.open;
    X.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
      const s = String(url);
      if (!allowUrl(s, base(), offlineOnly)) {
        deny(s);
        throw new TypeError("PUNCH CALM: chặn yêu cầu ra Internet (bản offline / telemetry)");
      }
      return (open as (...a: unknown[]) => void).call(this, method, url, ...rest);
    } as typeof X.prototype.open;
  }
  const nav = (g as unknown as { navigator?: Navigator }).navigator;
  if (nav && typeof nav.sendBeacon === "function") {
    const sb = nav.sendBeacon.bind(nav);
    nav.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      if (!allowUrl(String(url), base(), offlineOnly)) {
        deny(String(url));
        return false;
      }
      return sb(url, data);
    };
  }
}
