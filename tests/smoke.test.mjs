// Runs against the production build: `npm run build && npm test`.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { after, before, describe, test } from "node:test";

// Stands in for Resend, so the delivery path runs without sending email.
const fakeResend = `const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith("https://api.resend.com")) return real(url, init);
  console.log("RESEND " + init.body);
  return new Response("{}", { status: init.body.includes("reject@") ? 500 : 200 });
};`;

function serve(port, env) {
  const s = { base: `http://127.0.0.1:${port}`, out: "" };
  before(async () => {
    s.proc = spawn(
      process.execPath,
      ["--import", `data:text/javascript,${encodeURIComponent(fakeResend)}`, "node_modules/next/dist/bin/next", "start", "-p", String(port)],
      { env: { ...process.env, RESEND_API_KEY: "", NOTIFY_TO: "", RAILWAY_PUBLIC_DOMAIN: "example.test", ...env } },
    );
    for (const stream of [s.proc.stdout, s.proc.stderr]) stream.on("data", (d) => (s.out += d));
    for (let i = 0; i < 100; i++) {
      if (s.proc.exitCode !== null) break;
      if (await fetch(s.base).then((r) => r.ok, () => false)) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error(`Server did not start:\n${s.out}`);
  });
  after(() => s.proc.kill());
  s.post = (path, body) => fetch(s.base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return s;
}

const order = { name: "Test", email: "test@example.com", tier: "signature", design: "blue chrome" };

describe("without an email key", () => {
  const s = serve(3951, {});

  test("every page renders", async () => {
    for (const p of ["/", "/shop", "/how-it-works", "/book", "/about", "/order", "/opengraph-image.jpg", "/icon.png", "/sitemap.xml"])
      assert.equal((await fetch(s.base + p)).status, 200, p);
    assert.equal((await fetch(`${s.base}/nope`)).status, 404);
  });

  test("sends security headers", async () => {
    const { headers } = await fetch(s.base);
    assert.equal(headers.get("x-content-type-options"), "nosniff");
    assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
    assert.equal(headers.get("content-security-policy"), "frame-ancestors 'none'");
    assert.equal(headers.get("x-powered-by"), null);
  });

  // /order renders per request, so it picks up the domain set above without a rebuild.
  test("canonical and share-image URLs use the Railway domain", async () => {
    const html = await (await fetch(`${s.base}/order?tier=couture`)).text();
    assert.match(html, /rel="canonical" href="https:\/\/example\.test\/order"/);
    assert.match(html, /property="og:image" content="https:\/\/example\.test\/opengraph-image\.jpg/);
  });

  test("never claims an undelivered submission was received", async () => {
    assert.equal((await s.post("/api/order", order)).status, 500);
    assert.equal((await s.post("/api/waitlist", order)).status, 500);
  });
});

describe("with a key but no recipient", () => {
  const s = serve(3953, { RESEND_API_KEY: "test" });

  test("does not claim success", async () => {
    assert.equal((await s.post("/api/order", order)).status, 500);
  });
});

describe("with an email key", () => {
  const s = serve(3952, { RESEND_API_KEY: "test", NOTIFY_TO: "owner@example.com" });

  test("emails orders and waitlist signups", async () => {
    assert.equal((await s.post("/api/order", order)).status, 200);
    assert.match(s.out, /RESEND .*owner@example\.com.*test@example\.com.*New Signature order request/);
    assert.equal((await s.post("/api/waitlist", order)).status, 200);
    assert.match(s.out, /Waitlist signup/);
  });

  test("reports provider failures", async () => {
    assert.equal((await s.post("/api/order", { ...order, email: "reject@example.com" })).status, 500);
  });

  test("rejects bad input", async () => {
    for (const bad of [null, [], {}, { ...order, email: "nope" }, { ...order, tier: "gold" }, { ...order, design: " " }])
      assert.equal((await s.post("/api/order", bad)).status, 400, JSON.stringify(bad));
    assert.equal((await s.post("/api/waitlist", null)).status, 400);
  });

  test("drops honeypot submissions without emailing", async () => {
    for (const path of ["/api/order", "/api/waitlist"])
      assert.equal((await s.post(path, { ...order, name: "Spambot", leave_blank: "x" })).status, 200);
    assert.doesNotMatch(s.out, /Spambot/);
  });
});
