// Pages Function cho /api/plays — dùng chung logic với worker.js
import worker from "../../worker.js";
export const onRequest = ({ request, env }) => worker.fetch(request, env);
