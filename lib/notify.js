import "server-only";

/**
 * Notification emails to the owner, sent with Resend's HTTP API.
 *
 *   RESEND_API_KEY          Resend → API Keys (server only)
 *   TRIP_REQUEST_NOTIFY_TO  where trip requests go, e.g. jimmy@wandervest.world
 *   NOTIFY_FROM             a sender on a domain verified in Resend,
 *                           e.g. "Three Keys <members@wandervest.world>"
 *
 * Plain text only, so nothing a member types is ever rendered as HTML.
 * Throws on any failure; callers decide what that means.
 */
export async function sendOwnerEmail({ to, subject, text, replyTo }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.NOTIFY_FROM;
  if (!key || !from || !to) throw new Error("Email not configured (RESEND_API_KEY, NOTIFY_FROM, recipient)");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject: subject.replace(/[\r\n]+/g, " ").slice(0, 200),
      text,
      ...(replyTo ? { reply_to: replyTo } : {}),
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}
