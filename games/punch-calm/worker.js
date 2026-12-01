const JSON_H = { "Content-Type": "application/json; charset=utf-8" };
const KEY = "punchcalm:plays";

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/plays") {
      let plays = parseInt((await env.QUOTA?.get(KEY)) || "0", 10);
      if (req.method === "POST" && env.QUOTA) await env.QUOTA.put(KEY, String(++plays));
      return new Response(JSON.stringify({ plays }), { headers: JSON_H });
    }
    return env.ASSETS ? env.ASSETS.fetch(req) : new Response("Not found", { status: 404 });
  },
};
