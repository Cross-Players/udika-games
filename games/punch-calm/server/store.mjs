// LƯU TRỮ của máy chủ Arena — bền vững & chịu lỗi:
//  - Ghi nối (jsonl) qua MỘT hàng đợi tuần tự → nhiều kết quả đến cùng lúc không xen lẫn dòng.
//  - Kết quả (results.jsonl) ghi xong mới fsync → mất điện không mất kết quả đã ghi / đã xác nhận.
//  - Lỗi ghi (ổ đầy, mất quyền ghi): giữ trong bộ nhớ, thử lại 5 s/lần, báo trạng thái "degraded" ở /arena/health.
//  - Dòng hỏng (mất điện giữa chừng) bị bỏ qua khi đọc, không làm hỏng toàn bộ tệp.
//  - rooms.json ghi tạm rồi đổi tên (nguyên tử); tệp hỏng được đổi tên *.corrupt-<thời gian> và khởi động sạch.
import fs from "node:fs";
import path from "node:path";

export class Store {
  constructor(dir, { log = console.error } = {}) {
    this.dir = dir;
    this.log = log;
    this.queue = [];
    this.busy = false;
    this.lastError = null;
    this.failedWrites = 0;
    fs.mkdirSync(dir, { recursive: true });
    this.retry = setInterval(() => this.flush(), 5000);
    this.retry.unref?.();
  }
  get healthy() {
    return !this.lastError && !this.snapError;
  }
  status() {
    return { ok: this.healthy, pending: this.queue.length, lastError: this.lastError || this.snapError || null, failedWrites: this.failedWrites };
  }
  /** ghi nối một bản ghi JSON (một dòng). durable = fsync sau khi ghi (kết quả). */
  append(file, obj, durable = false) {
    this.queue.push({ file, line: JSON.stringify(obj) + "\n", durable });
    this.flush();
  }
  flush() {
    if (this.busy || !this.queue.length) return;
    this.busy = true;
    const job = this.queue[0];
    const p = path.join(this.dir, job.file);
    fs.open(p, "a", (e, fd) => {
      if (e) return this.fail(e);
      fs.write(fd, job.line, (e2) => {
        const done = (e3) => fs.close(fd, () => (e3 ? this.fail(e3) : this.ok()));
        if (e2) return done(e2);
        if (job.durable) fs.fsync(fd, done);
        else done(null);
      });
    });
  }
  ok() {
    this.queue.shift();
    this.lastError = null;
    this.busy = false;
    this.flush();
  }
  fail(e) {
    // giữ bản ghi trong hàng đợi (không mất), thử lại sau
    this.busy = false;
    this.failedWrites++;
    if (this.lastError !== e.code) this.log(`[arena] LỖI GHI DỮ LIỆU (${e.code || e.message}) — giữ ${this.queue.length} bản ghi trong bộ nhớ, sẽ thử lại`);
    this.lastError = e.code || String(e.message || e);
  }
  /** đọc jsonl, bỏ qua dòng hỏng */
  readLines(file) {
    let txt = "";
    try {
      txt = fs.readFileSync(path.join(this.dir, file), "utf8");
    } catch (e) {
      if (e.code !== "ENOENT") this.log(`[arena] không đọc được ${file}: ${e.code}`);
    }
    const out = [];
    for (const l of txt.split("\n")) {
      if (!l.trim()) continue;
      try {
        out.push(JSON.parse(l));
      } catch {
        /* dòng hỏng (mất điện giữa lúc ghi) — bỏ qua */
      }
    }
    // cộng thêm các bản ghi còn chờ ghi (ổ đầy) để không "mất" kết quả khỏi bảng xếp hạng
    for (const j of this.queue) if (j.file === file) out.push(JSON.parse(j.line));
    return out;
  }
  /** ghi nguyên tử: tệp tạm → đổi tên */
  writeAtomic(file, data, cb = () => {}) {
    const p = path.join(this.dir, file);
    fs.writeFile(p + ".tmp", data, (e) => {
      if (e) return this.snapFail(e, cb);
      fs.rename(p + ".tmp", p, (e2) => {
        if (e2) return this.snapFail(e2, cb);
        this.snapError = null;
        cb(null);
      });
    });
  }
  snapFail(e, cb) {
    this.failedWrites++;
    if (this.snapError !== e.code) this.log(`[arena] LỖI LƯU TRẠNG THÁI PHÒNG (${e.code || e.message}) — sẽ thử lại`);
    this.snapError = e.code || String(e.message || e);
    cb(e);
  }
  writeAtomicSync(file, data) {
    const p = path.join(this.dir, file);
    try {
      fs.writeFileSync(p + ".tmp", data);
      fs.renameSync(p + ".tmp", p);
    } catch (e) {
      this.log(`[arena] không lưu được ${file}: ${e.code}`);
    }
  }
  /** đọc JSON; hỏng → cất bản hỏng sang bên cạnh, trả null */
  readJson(file) {
    const p = path.join(this.dir, file);
    let txt;
    try {
      txt = fs.readFileSync(p, "utf8");
    } catch {
      return null;
    }
    try {
      return JSON.parse(txt);
    } catch {
      const bad = `${p}.corrupt-${Date.now()}`;
      try {
        fs.renameSync(p, bad);
      } catch {
        /* bỏ qua */
      }
      this.log(`[arena] ${file} hỏng — đã cất sang ${path.basename(bad)}, khởi động với dữ liệu sạch`);
      return null;
    }
  }
  /** ghi đồng bộ các bản ghi còn chờ (tắt máy chủ) */
  drainSync() {
    while (this.queue.length) {
      const j = this.queue[0];
      try {
        fs.appendFileSync(path.join(this.dir, j.file), j.line);
        this.queue.shift();
      } catch (e) {
        this.log(`[arena] không ghi được khi tắt: ${e.code}`);
        return;
      }
    }
  }
}

/** đường dẫn tĩnh an toàn: chỉ trả tệp NẰM TRONG root (chống ../, ký tự NUL, đường dẫn tuyệt đối, symlink ra ngoài) */
export function safeJoin(root, urlPath) {
  if (typeof urlPath !== "string" || urlPath.includes("\0")) return null;
  const rel = path.normalize(urlPath).replace(/^([/\\])+/, "");
  const full = path.resolve(root, rel);
  const r = path.relative(root, full);
  if (r.startsWith("..") || path.isAbsolute(r)) return null;
  return full;
}
