// Sinh migrations/0001_init.sql từ src/server/schema.sql.ts (một nguồn duy nhất). Dùng: node scripts/build-migrations.mjs
import { readFileSync, writeFileSync } from "node:fs";
const src = readFileSync(new URL("../src/server/schema.sql.ts", import.meta.url), "utf8");
const sql = src.slice(src.indexOf("`") + 1, src.lastIndexOf("`"));
writeFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "-- TỰ SINH từ src/server/schema.sql.ts\n" + sql.trim() + "\n");
console.log("✓ migrations/0001_init.sql");
