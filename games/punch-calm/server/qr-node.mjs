// SINH TỰ ĐỘNG từ src/mp/qr.ts (scripts/gen-qr-node.mjs) — mã QR offline cho trang /ket-noi của máy chủ.
/**
 * Mã QR tự viết (không thư viện, chạy offline) — chế độ byte, mức sửa lỗi M, phiên bản 1–10 (tối đa 213 byte).
 * Theo chuẩn ISO/IEC 18004. Dùng cho đường dẫn THAM GIA PHÒNG thật (không phải mã giả).
 * Đã đối chiếu bằng bộ giải mã OpenCV trong kiểm thử (MP-QR).
 */
const ECC_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const bit = (x, i) => ((x >>> i) & 1) !== 0;
function rawModules(ver) {
    let r = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
        const n = Math.floor(ver / 7) + 2;
        r -= (25 * n - 10) * n - 55;
        if (ver >= 7)
            r -= 36;
    }
    return r;
}
const dataCodewords = (ver) => Math.floor(rawModules(ver) / 8) - ECC_M[ver] * BLOCKS_M[ver];
function gmul(x, y) {
    let z = 0;
    for (let i = 7; i >= 0; i--) {
        z = (z << 1) ^ ((z >>> 7) * 0x11d);
        z ^= ((y >>> i) & 1) * x;
    }
    return z & 0xff;
}
function rsDivisor(deg) {
    const r = new Array(deg).fill(0);
    r[deg - 1] = 1;
    let root = 1;
    for (let i = 0; i < deg; i++) {
        for (let j = 0; j < r.length; j++) {
            r[j] = gmul(r[j], root);
            if (j + 1 < r.length)
                r[j] ^= r[j + 1];
        }
        root = gmul(root, 0x02);
    }
    return r;
}
function rsRemainder(data, div) {
    const r = new Array(div.length).fill(0);
    for (const b of data) {
        const f = b ^ r.shift();
        r.push(0);
        div.forEach((c, i) => (r[i] ^= gmul(c, f)));
    }
    return r;
}
export function qrMatrix(text) {
    const bytes = [...new TextEncoder().encode(text)];
    let ver = 1;
    for (; ver <= 10; ver++) {
        const ccBits = ver <= 9 ? 8 : 16;
        if (4 + ccBits + bytes.length * 8 <= dataCodewords(ver) * 8)
            break;
    }
    if (ver > 10)
        throw new Error("QR: đường dẫn quá dài");
    // --- dòng bit dữ liệu
    const bits = [];
    const put = (v, n) => {
        for (let i = n - 1; i >= 0; i--)
            bits.push((v >>> i) & 1);
    };
    put(0b0100, 4);
    put(bytes.length, ver <= 9 ? 8 : 16);
    for (const b of bytes)
        put(b, 8);
    const cap = dataCodewords(ver) * 8;
    put(0, Math.min(4, cap - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    for (let p = 0xec; bits.length < cap; p ^= 0xec ^ 0x11)
        put(p, 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8)
        data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    // --- khối + mã sửa lỗi + xen kẽ
    const nBlocks = BLOCKS_M[ver];
    const eccLen = ECC_M[ver];
    const raw = Math.floor(rawModules(ver) / 8);
    const nShort = nBlocks - (raw % nBlocks);
    const shortLen = Math.floor(raw / nBlocks);
    const div = rsDivisor(eccLen);
    const blocks = [];
    for (let i = 0, k = 0; i < nBlocks; i++) {
        const len = shortLen - eccLen + (i < nShort ? 0 : 1);
        const dat = data.slice(k, k + len);
        k += len;
        const ecc = rsRemainder(dat, div);
        if (i < nShort)
            dat.push(0);
        blocks.push(dat.concat(ecc));
    }
    const all = [];
    for (let i = 0; i < blocks[0].length; i++)
        blocks.forEach((b, j) => {
            if (i !== shortLen - eccLen || j >= nShort)
                all.push(b[i]);
        });
    // --- vẽ
    const size = ver * 4 + 17;
    const mod = Array.from({ length: size }, () => new Array(size).fill(false));
    const fn = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (x, y, d) => {
        mod[y][x] = d;
        fn[y][x] = true;
    };
    for (let i = 0; i < size; i++) {
        set(6, i, i % 2 === 0);
        set(i, 6, i % 2 === 0);
    }
    const finder = (cx, cy) => {
        for (let dy = -4; dy <= 4; dy++)
            for (let dx = -4; dx <= 4; dx++) {
                const d = Math.max(Math.abs(dx), Math.abs(dy));
                const x = cx + dx;
                const y = cy + dy;
                if (x >= 0 && x < size && y >= 0 && y < size)
                    set(x, y, d !== 2 && d !== 4);
            }
    };
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);
    if (ver > 1) {
        const n = Math.floor(ver / 7) + 2;
        const step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
        const pos = [6];
        for (let p = size - 7; pos.length < n; p -= step)
            pos.splice(1, 0, p);
        for (let i = 0; i < n; i++)
            for (let j = 0; j < n; j++) {
                if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0))
                    continue;
                for (let dy = -2; dy <= 2; dy++)
                    for (let dx = -2; dx <= 2; dx++)
                        set(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
            }
    }
    const format = (mask) => {
        const d = (0 << 3) | mask; // mức M = 00
        let rem = d;
        for (let i = 0; i < 10; i++)
            rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        const b = ((d << 10) | rem) ^ 0x5412;
        for (let i = 0; i <= 5; i++)
            set(8, i, bit(b, i));
        set(8, 7, bit(b, 6));
        set(8, 8, bit(b, 7));
        set(7, 8, bit(b, 8));
        for (let i = 9; i < 15; i++)
            set(14 - i, 8, bit(b, i));
        for (let i = 0; i < 8; i++)
            set(size - 1 - i, 8, bit(b, i));
        for (let i = 8; i < 15; i++)
            set(8, size - 15 + i, bit(b, i));
        set(8, size - 8, true);
    };
    format(0);
    if (ver >= 7) {
        let rem = ver;
        for (let i = 0; i < 12; i++)
            rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
        const b = (ver << 12) | rem;
        for (let i = 0; i < 18; i++) {
            const a = size - 11 + (i % 3);
            const c = Math.floor(i / 3);
            set(a, c, bit(b, i));
            set(c, a, bit(b, i));
        }
    }
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6)
            right = 5;
        for (let v = 0; v < size; v++)
            for (let j = 0; j < 2; j++) {
                const x = right - j;
                const y = ((right + 1) & 2) === 0 ? size - 1 - v : v;
                if (!fn[y][x] && i < all.length * 8) {
                    mod[y][x] = bit(all[i >>> 3], 7 - (i & 7));
                    i++;
                }
            }
    }
    const maskFn = [
        (x, y) => (x + y) % 2 === 0,
        (_x, y) => y % 2 === 0,
        (x) => x % 3 === 0,
        (x, y) => (x + y) % 3 === 0,
        (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
        (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
        (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
        (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ];
    const apply = (m) => {
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++)
                if (!fn[y][x] && maskFn[m](x, y))
                    mod[y][x] = !mod[y][x];
    };
    let best = 0;
    let bestPen = Infinity;
    for (let m = 0; m < 8; m++) {
        apply(m);
        format(m);
        const p = penalty(mod);
        if (p < bestPen)
            [best, bestPen] = [m, p];
        apply(m);
    }
    apply(best);
    format(best);
    return mod;
}
function penalty(m) {
    const n = m.length;
    let p = 0;
    let dark = 0;
    const line = (get) => {
        let run = 1;
        for (let i = 1; i <= n; i++) {
            if (i < n && get(i) === get(i - 1))
                run++;
            else {
                if (run >= 5)
                    p += 3 + run - 5;
                run = 1;
            }
        }
    };
    for (let y = 0; y < n; y++)
        line((i) => m[y][i]);
    for (let x = 0; x < n; x++)
        line((i) => m[i][x]);
    for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
            if (m[y][x])
                dark++;
            if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1])
                p += 3;
        }
    const pat = [true, false, true, true, true, false, true];
    for (let y = 0; y < n; y++)
        for (let x = 0; x + 7 <= n; x++) {
            let okR = true;
            let okC = true;
            for (let k = 0; k < 7; k++) {
                if (m[y][x + k] !== pat[k])
                    okR = false;
                if (m[x + k][y] !== pat[k])
                    okC = false;
            }
            const lightR = (a, b) => {
                for (let k = a; k < b; k++)
                    if (k >= 0 && k < n && m[y][k])
                        return false;
                return true;
            };
            const lightC = (a, b) => {
                for (let k = a; k < b; k++)
                    if (k >= 0 && k < n && m[k][y])
                        return false;
                return true;
            };
            if (okR && (lightR(x - 4, x) || lightR(x + 7, x + 11)))
                p += 40;
            if (okC && (lightC(x - 4, x) || lightC(x + 7, x + 11)))
                p += 40;
        }
    const total = n * n;
    p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return p;
}
/** SVG (nền trắng, viền trống 4 ô theo chuẩn) — sắc nét ở mọi kích thước, kể cả màn LED */
export function qrSvg(text, dark = "#111") {
    const m = qrMatrix(text);
    const n = m.length + 8;
    let d = "";
    m.forEach((row, y) => row.forEach((on, x) => on && (d += `M${x + 4} ${y + 4}h1v1h-1z`)));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="${dark}"/></svg>`;
}
export const qrSvgServer = (t) => qrSvg(t, "#111");
