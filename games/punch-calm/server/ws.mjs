// WebSocket tối giản theo RFC 6455 cho máy chủ điều phối PUNCH CALM ARENA — KHÔNG phụ thuộc thư viện ngoài
// (máy sự kiện chỉ cần Node ≥ 18). Chỉ hỗ trợ khung văn bản (JSON), ping/pong, close. Giới hạn kích thước khung.
import crypto from "node:crypto";

const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

export class WsConn {
  constructor(socket, { maxPayload = 64 * 1024 } = {}) {
    this.socket = socket;
    this.maxPayload = maxPayload;
    this.buf = Buffer.alloc(0);
    this.frag = null; // [opcode, chunks[]]
    this.open = true;
    this.onmessage = null;
    this.onclose = null;
    socket.setNoDelay?.(true);
    socket.on("data", (d) => this.#feed(d));
    socket.on("close", () => this.#closed());
    socket.on("error", () => this.#closed());
  }
  #closed() {
    if (!this.open) return;
    this.open = false;
    this.onclose?.();
  }
  #feed(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    for (;;) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0;
      const op = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(this.maxPayload)) return this.close(1009, "too big");
        len = Number(big);
        off = 10;
      }
      if (len > this.maxPayload) return this.close(1009, "too big");
      if (!masked) return this.close(1002, "unmasked"); // khung từ trình duyệt bắt buộc có mặt nạ
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.subarray(off, off + 4);
      const data = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(off + 4 + len);
      if (op === 0x8) return this.close(1000, "");
      if (op === 0x9) {
        this.#send(0xa, data);
        continue;
      }
      if (op === 0xa) continue;
      if (op === 0x1 || op === 0x2) {
        if (fin) this.#deliver(op, data);
        else this.frag = [op, [data]];
      } else if (op === 0x0 && this.frag) {
        this.frag[1].push(data);
        const total = this.frag[1].reduce((a, b) => a + b.length, 0);
        if (total > this.maxPayload) return this.close(1009, "too big");
        if (fin) {
          const [o, parts] = this.frag;
          this.frag = null;
          this.#deliver(o, Buffer.concat(parts));
        }
      } else return this.close(1002, "bad opcode");
    }
  }
  #deliver(op, data) {
    if (op !== 0x1) return; // chỉ nhận JSON văn bản
    try {
      this.onmessage?.(data.toString("utf8"));
    } catch (e) {
      console.error("[ws] handler error", e);
    }
  }
  #send(op, payload) {
    if (!this.open) return false;
    const len = payload.length;
    let head;
    if (len < 126) head = Buffer.from([0x80 | op, len]);
    else if (len < 65536) {
      head = Buffer.alloc(4);
      head[0] = 0x80 | op;
      head[1] = 126;
      head.writeUInt16BE(len, 2);
    } else {
      head = Buffer.alloc(10);
      head[0] = 0x80 | op;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(len), 2);
    }
    try {
      this.socket.write(Buffer.concat([head, payload]));
      return true;
    } catch {
      return false;
    }
  }
  send(text) {
    return this.#send(0x1, Buffer.from(text, "utf8"));
  }
  /** byte đang chờ gửi — dùng để bỏ cập nhật cho máy quá chậm (Wi-Fi quá tải) thay vì dồn bộ nhớ */
  get backlog() {
    return this.socket.writableLength ?? 0;
  }
  close(code = 1000, reason = "") {
    if (!this.open) return;
    const r = Buffer.from(reason, "utf8").subarray(0, 120);
    const p = Buffer.alloc(2 + r.length);
    p.writeUInt16BE(code, 0);
    r.copy(p, 2);
    this.#send(0x8, p);
    this.open = false;
    try {
      this.socket.end();
    } catch {
      /* bỏ qua */
    }
    setTimeout(() => this.socket.destroy(), 1000).unref?.();
    this.onclose?.();
  }
}

/** Nâng cấp kết nối HTTP → WebSocket. Trả về WsConn hoặc null (đã trả lỗi). */
export function acceptUpgrade(req, socket, opts) {
  const key = req.headers["sec-websocket-key"];
  if (!key || (req.headers.upgrade || "").toLowerCase() !== "websocket") {
    socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
    return null;
  }
  const accept = crypto.createHash("sha1").update(key + GUID).digest("base64");
  socket.write(["HTTP/1.1 101 Switching Protocols", "Upgrade: websocket", "Connection: Upgrade", `Sec-WebSocket-Accept: ${accept}`, "", ""].join("\r\n"));
  return new WsConn(socket, opts);
}
