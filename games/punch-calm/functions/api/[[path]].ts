// Pages Function: mọi /api/* (trừ /api/plays có file riêng) → API phân quyền đa doanh nghiệp (src/server/app.ts).
// Cần binding D1 tên "DB" (wrangler.jsonc) và secret BOOTSTRAP_TOKEN (chỉ để tạo Super Admin đầu tiên).
import { handle, type Env } from "../../src/server/app";

export const onRequest = ({ request, env }: { request: Request; env: Env }) => handle(request, env);
