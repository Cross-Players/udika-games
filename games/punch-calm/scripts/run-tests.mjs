// Chạy toàn bộ test (node:test) mà KHÔNG dựa vào việc shell mở rộng "*.test.mjs" — cmd.exe/PowerShell trên Windows không làm việc này.
// Tự liệt kê tệp trong tests/, chạy bằng chính node đang dùng, trả mã lỗi ≠ 0 nếu có test hỏng.
import { readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "tests");
const files = readdirSync(dir).filter((f) => /\.test\.(cjs|mjs)$/.test(f)).sort().map((f) => join(dir, f));
if (!files.length) { console.error("✗ Không tìm thấy tệp test nào trong tests/"); process.exit(2); }
const r = spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" });
process.exit(r.status ?? 1);
