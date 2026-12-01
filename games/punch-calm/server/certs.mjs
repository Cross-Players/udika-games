// CHỨNG CHỈ HTTPS CHO MẠNG LAN — tự tạo, KHÔNG cần Internet, KHÔNG cần mkcert/openssl.
// Trình duyệt chỉ cho bật camera trên HTTPS (hoặc localhost). Trong LAN offline không có chứng chỉ công khai, nên:
//   1) Máy chủ tạo MỘT "CA nội bộ PUNCH CALM" (lưu trong thư mục dữ liệu, dùng lại mãi).
//   2) Mỗi lần khởi động (hoặc khi IP đổi) tạo chứng chỉ máy chủ cho localhost + mọi IP LAN hiện tại, ký bằng CA đó.
//   3) Mỗi thiết bị cài & tin cậy CA nội bộ MỘT lần (trang /ket-noi hướng dẫn, có QR) → https://<IP>:8443 hợp lệ, bật được camera.
// Không yêu cầu tắt bảo mật trình duyệt. Khoá riêng của CA không bao giờ rời máy chủ.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------- DER tối giản
const len = (n) => {
  if (n < 0x80) return Buffer.from([n]);
  const b = [];
  while (n > 0) {
    b.unshift(n & 0xff);
    n >>= 8;
  }
  return Buffer.from([0x80 | b.length, ...b]);
};
const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), len(body.length), body]);
};
const seq = (...p) => tlv(0x30, ...p);
const set = (...p) => tlv(0x31, ...p);
const int = (buf) => {
  let b = Buffer.from(buf);
  while (b.length > 1 && b[0] === 0 && !(b[1] & 0x80)) b = b.subarray(1);
  if (b[0] & 0x80) b = Buffer.concat([Buffer.from([0]), b]);
  return tlv(0x02, b);
};
const intN = (n) => int(Buffer.from(n.toString(16).padStart(2, "0").replace(/^(.(..)*)$/, "0$1"), "hex"));
const oid = (s) => {
  const p = s.split(".").map(Number);
  const out = [40 * p[0] + p[1]];
  for (const v of p.slice(2)) {
    const b = [v & 0x7f];
    let x = v >> 7;
    while (x > 0) {
      b.unshift((x & 0x7f) | 0x80);
      x >>= 7;
    }
    out.push(...b);
  }
  return tlv(0x06, Buffer.from(out));
};
const utf8 = (s) => tlv(0x0c, Buffer.from(s, "utf8"));
const bool = (v) => tlv(0x01, Buffer.from([v ? 0xff : 0]));
const octet = (b) => tlv(0x04, b);
const bitstr = (b) => tlv(0x03, Buffer.concat([Buffer.from([0]), b]));
const time = (d) => {
  // UTCTime đến 2049, GeneralizedTime từ 2050
  const y = d.getUTCFullYear();
  const p = (n) => String(n).padStart(2, "0");
  const core = `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  return y < 2050 ? tlv(0x17, Buffer.from(String(y).slice(2) + core)) : tlv(0x18, Buffer.from(String(y) + core));
};
const name = (cn, org = "PUNCH CALM (UDIKA) - LAN") => seq(set(seq(oid("2.5.4.10"), utf8(org))), set(seq(oid("2.5.4.3"), utf8(cn))));
const ext = (id, critical, value) => seq(oid(id), ...(critical ? [bool(true)] : []), octet(value));
const SHA256_RSA = seq(oid("1.2.840.113549.1.1.11"), tlv(0x05));

function spki(pub) {
  return pub.export({ type: "spki", format: "der" });
}
function keyId(pub) {
  // SubjectKeyIdentifier = SHA-1 của khoá công khai (RFC 5280 §4.2.1.2 cách 1, tính trên toàn SPKI — đủ duy nhất)
  return crypto.createHash("sha1").update(spki(pub)).digest();
}

function build({ subjectCN, issuerCN, pub, signKey, issuerPub, ca, sans = [], days }) {
  const now = new Date(Date.now() - 60_000);
  const until = new Date(now.getTime() + days * 86400_000);
  const exts = [
    ext("2.5.29.19", true, ca ? seq(bool(true), intN(0)) : seq()), // basicConstraints
    ext("2.5.29.15", true, bitstr(Buffer.from([ca ? 0x06 : 0xa0]))), // keyUsage: CA → keyCertSign+cRLSign; máy chủ → digitalSignature+keyEncipherment
    ext("2.5.29.14", false, octet(keyId(pub))), // subjectKeyIdentifier
    ext("2.5.29.35", false, seq(tlv(0x80, keyId(issuerPub)))), // authorityKeyIdentifier
  ];
  if (!ca) {
    exts.push(ext("2.5.29.37", false, seq(oid("1.3.6.1.5.5.7.3.1")))); // extKeyUsage: serverAuth
    const alt = sans.map((s) => (/^\d+\.\d+\.\d+\.\d+$/.test(s) ? tlv(0x87, Buffer.from(s.split(".").map(Number))) : tlv(0x82, Buffer.from(s))));
    exts.push(ext("2.5.29.17", false, seq(...alt))); // subjectAltName
  }
  const tbs = seq(
    tlv(0xa0, intN(2)), // v3
    int(Buffer.concat([Buffer.from([0x01]), crypto.randomBytes(15)])),
    SHA256_RSA,
    name(issuerCN),
    seq(time(now), time(until)),
    name(subjectCN),
    spki(pub),
    tlv(0xa3, seq(...exts)),
  );
  const sig = crypto.sign("sha256", tbs, signKey);
  return seq(tbs, SHA256_RSA, bitstr(sig));
}

const pem = (der, label) => `-----BEGIN ${label}-----\n${der.toString("base64").replace(/(.{64})/g, "$1\n").replace(/\n$/, "")}\n-----END ${label}-----\n`;

/** CA nội bộ: tạo một lần, lưu lại (khoá CA chỉ đọc bởi người chạy máy chủ) */
export function loadOrCreateCA(dir) {
  const keyP = path.join(dir, "punchcalm-ca.key.pem");
  const crtP = path.join(dir, "punchcalm-ca.crt.pem");
  if (fs.existsSync(keyP) && fs.existsSync(crtP)) {
    const key = crypto.createPrivateKey(fs.readFileSync(keyP));
    const certPem = fs.readFileSync(crtP, "utf8");
    return { key, pub: crypto.createPublicKey(key), certPem, der: Buffer.from(certPem.replace(/-----[^-]+-----|\s/g, ""), "base64"), created: false };
  }
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const cn = `PUNCH CALM LAN CA ${new Date().toISOString().slice(0, 10)} ${crypto.randomBytes(3).toString("hex")}`;
  const der = build({ subjectCN: cn, issuerCN: cn, pub: publicKey, signKey: privateKey, issuerPub: publicKey, ca: true, days: 3650 });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(keyP, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });
  fs.writeFileSync(crtP, pem(der, "CERTIFICATE"));
  fs.writeFileSync(path.join(dir, "punchcalm-ca.crt"), der); // bản DER để điện thoại / Windows cài
  return { key: privateKey, pub: publicKey, certPem: pem(der, "CERTIFICATE"), der, created: true, cn };
}

/** chứng chỉ máy chủ cho localhost + IP LAN hiện tại (≤ 397 ngày — giới hạn của Safari/iOS) */
export function issueServerCert(ca, sans) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const caCN = new crypto.X509Certificate(ca.certPem).subject.match(/CN=([^\n]+)/)?.[1] ?? "PUNCH CALM LAN CA";
  const der = build({ subjectCN: sans.find((s) => !/^\d/.test(s)) ?? sans[0], issuerCN: caCN, pub: publicKey, signKey: ca.key, issuerPub: ca.pub, ca: false, sans, days: 397 });
  return { key: privateKey.export({ type: "pkcs8", format: "pem" }), cert: pem(der, "CERTIFICATE") + ca.certPem };
}

/** hồ sơ cấu hình iOS/iPadOS (.mobileconfig) chứa CA — Safari mở là cài được (sau đó bật "tin cậy hoàn toàn") */
export function mobileconfig(ca) {
  const uuid = () => crypto.randomUUID().toUpperCase();
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>PayloadContent</key><array><dict>
<key>PayloadCertificateFileName</key><string>punchcalm-ca.crt</string>
<key>PayloadContent</key><data>${ca.der.toString("base64")}</data>
<key>PayloadDescription</key><string>Chứng chỉ mạng LAN của PUNCH CALM</string>
<key>PayloadDisplayName</key><string>PUNCH CALM LAN CA</string>
<key>PayloadIdentifier</key><string>vn.udika.punchcalm.ca</string>
<key>PayloadType</key><string>com.apple.security.root</string>
<key>PayloadUUID</key><string>${uuid()}</string>
<key>PayloadVersion</key><integer>1</integer>
</dict></array>
<key>PayloadDisplayName</key><string>PUNCH CALM – kết nối LAN</string>
<key>PayloadIdentifier</key><string>vn.udika.punchcalm</string>
<key>PayloadRemovalDisallowed</key><false/>
<key>PayloadType</key><string>Configuration</string>
<key>PayloadUUID</key><string>${uuid()}</string>
<key>PayloadVersion</key><integer>1</integer>
</dict></plist>
`;
}
