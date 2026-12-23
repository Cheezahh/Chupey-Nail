import { site } from "@/data/site";

/**
 * Delivers a form submission to the business. Throws if it was not delivered,
 * so a customer is never told "received" for a request nobody will see.
 *
 * - With RESEND_API_KEY and NOTIFY_TO set (Railway → Variables), sends an email
 *   via Resend's REST API (no SDK dependency). NOTIFY_FROM must be on a domain
 *   verified in Resend.
 * - Without them, logs to the server console: enough for local dev, an error in production.
 *
 * Swap this one function to use any other provider.
 */
export async function notify(subject: string, lines: Record<string, unknown>) {
  const body = Object.entries(lines)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join("\n");

  const key = process.env.RESEND_API_KEY;
  const to = process.env.NOTIFY_TO; // no fallback: site.email is still a placeholder, mail there would vanish
  if (!key || !to) {
    console.log(`\n[notify] ${subject}\n${body}\n`);
    if (process.env.NODE_ENV === "production") throw new Error("RESEND_API_KEY or NOTIFY_TO is not set: submission logged above, not emailed");
    return;
  }

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.NOTIFY_FROM ?? `${site.name} <orders@${site.email.split("@")[1]}>`,
      to: [to],
      reply_to: typeof lines.email === "string" ? lines.email : undefined,
      subject,
      text: body,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`Email provider error ${r.status}`);
}

/** JSON form body as an object; malformed or non-object JSON becomes {} and fails validation. */
export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  return b && typeof b === "object" ? b : {};
}

/** Minimal shared validation. */
export const clean = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
