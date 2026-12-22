// Só para os testes de ponta a ponta: uma Stripe FALSA dentro do processo do «next start».
// Carrega-se com NODE_OPTIONS="--import ./tests/apoio/stripe-falsa.mjs" e só actua com STRIPE_FALSA=1.
// Responde a customers, checkout/sessions (criar, listar, ler); nada sai para a api.stripe.com.
if (process.env.STRIPE_FALSA === "1") {
  const original = globalThis.fetch;
  const sessoes = [];
  let n = 0;
  const resp = (status, j) => new Response(JSON.stringify(j), { status, headers: { "Content-Type": "application/json" } });
  globalThis.fetch = async function (entrada, init = {}) {
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    if (!String(url).startsWith("https://api.stripe.com/")) return original(entrada, init);
    if (Number(process.env.STRIPE_FALSA_MS) > 0) await new Promise((r) => setTimeout(r, Number(process.env.STRIPE_FALSA_MS))); // medições: a demora de cada pedido
    const metodo = String(init.method || "GET").toUpperCase();
    if (url.endsWith("/v1/customers") && metodo === "POST") return resp(200, { id: "cus_falso_" + ++n });
    if (url.endsWith("/v1/checkout/sessions") && metodo === "POST") {
      const f = new URLSearchParams(String(init.body || "")), meta = {};
      for (const [k, v] of f) { const m = /^metadata\[(.+)\]$/.exec(k); if (m) meta[m[1]] = v; }
      const s = { id: "cs_test_falso_" + ++n, url: "https://checkout.stripe.com/c/pay/cs_test_falso_" + n, status: "open", payment_status: "unpaid",
        expires_at: Number(f.get("expires_at")), amount_total: Number(f.get("line_items[0][price_data][unit_amount]")), metadata: meta, locale: f.get("locale") };
      sessoes.unshift(s);
      return resp(200, s);
    }
    if (/\/v1\/checkout\/sessions\?/.test(url)) return resp(200, { data: sessoes, has_more: false });
    const m = /\/v1\/checkout\/sessions\/(cs_[A-Za-z0-9_]+)$/.exec(url);
    if (m) { const s = sessoes.find((x) => x.id === m[1]); return s ? resp(200, s) : resp(404, {}); }
    return resp(404, { error: { message: "stripe falsa: " + url } });
  };
}
