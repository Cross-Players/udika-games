// Giải nén MỘT tệp từ .zip / .tar.gz — không cần thư viện, không cần unzip/tar trên máy build.
import * as zlibAll from "node:zlib";
const { inflateRawSync, gunzipSync } = zlibAll;

/** lấy một tệp trong .zip (đọc thư mục trung tâm) */
export function unzipOne(buf, name) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error("zip hỏng");
  let p = buf.readUInt32LE(eocd + 16);
  const n = buf.readUInt16LE(eocd + 10);
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const fname = buf.toString("utf8", p + 46, p + 46 + nlen);
    if (fname === name) {
      const lh = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
      const data = buf.subarray(lh, lh + csize);
      return method === 0 ? Buffer.from(data) : inflateRawSync(data);
    }
    p += 46 + nlen + xlen + clen;
  }
  throw new Error(`không thấy ${name} trong zip`);
}
/** lấy một tệp trong .tar.gz */
export function untarOne(gz, name) {
  const t = gunzipSync(gz);
  let longName = null;
  for (let p = 0; p + 512 <= t.length; ) {
    const hdr = t.subarray(p, p + 512);
    if (hdr.every((b) => b === 0)) break;
    let fname = longName ?? hdr.toString("utf8", 0, 100).replace(/\0.*$/s, "");
    const prefix = hdr.toString("utf8", 345, 500).replace(/\0.*$/s, "");
    if (!longName && prefix) fname = `${prefix}/${fname}`;
    longName = null;
    const size = parseInt(hdr.toString("utf8", 124, 136).replace(/\0.*$/s, "").trim() || "0", 8);
    const type = String.fromCharCode(hdr[156]);
    const body = t.subarray(p + 512, p + 512 + size);
    if (type === "L") longName = body.toString("utf8").replace(/\0.*$/s, "");
    else if (fname === name) return Buffer.from(body);
    p += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`không thấy ${name} trong tar`);
}


/** tạo .zip (deflate) từ danh sách tệp — để giao gói sự kiện một tệp duy nhất. files: [{ name, data, mode? }] */
export function zipFiles(files) {
  const { deflateRawSync, crc32 } = zlibAll;
  const local = [];
  const central = [];
  let off = 0;
  const dosTime = (() => {
    const d = new Date();
    return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
  })();
  for (const f of files) {
    const name = Buffer.from(f.name.replace(/\\/g, "/"), "utf8");
    const raw = f.data;
    const comp = deflateRawSync(raw, { level: 9 });
    const useStore = comp.length >= raw.length;
    const body = useStore ? raw : comp;
    const crc = crc32(raw) >>> 0;
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0x0800, 6); // tên UTF-8
    h.writeUInt16LE(useStore ? 0 : 8, 8);
    h.writeUInt16LE(dosTime.time, 10);
    h.writeUInt16LE(dosTime.date, 12);
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(body.length, 18);
    h.writeUInt32LE(raw.length, 22);
    h.writeUInt16LE(name.length, 26);
    local.push(h, name, body);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE((3 << 8) | 20, 4); // tạo trên Unix → giữ quyền chạy (mac .command)
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(useStore ? 0 : 8, 10);
    c.writeUInt16LE(dosTime.time, 12);
    c.writeUInt16LE(dosTime.date, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(body.length, 20);
    c.writeUInt32LE(raw.length, 24);
    c.writeUInt16LE(name.length, 28);
    c.writeUInt32LE(((0o100000 | (f.mode ?? 0o644)) & 0xffff) * 65536, 38);
    c.writeUInt32LE(off, 42);
    central.push(c, name);
    off += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(files.length, 8);
  e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(cd.length, 12);
  e.writeUInt32LE(off, 16);
  return Buffer.concat([...local, cd, e]);
}
