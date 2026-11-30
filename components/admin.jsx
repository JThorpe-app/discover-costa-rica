/**
 * Plain building blocks for the /admin pages. Server-rendered; no data
 * access here.
 */

export const input =
  // normal-case / tracking-normal: inputs sit inside <Label>, whose caps styling would otherwise leak in.
  "mt-1 block w-full rounded-lg border border-ink/20 bg-white px-3 py-2 text-[0.95rem] font-normal normal-case tracking-normal text-ink focus:border-green focus:outline-none";
export const button =
  "rounded-lg bg-navy px-4 py-2 text-[0.9rem] font-semibold text-white hover:bg-abyss disabled:opacity-50";
export const quietButton =
  "rounded-lg border border-ink/20 bg-white px-3 py-1.5 text-[0.85rem] font-semibold text-ink/80 hover:border-ink/40";

export function AdminPage({ title, children }) {
  return (
    <main className="mx-auto max-w-[82rem] px-6 py-8">
      <h1 className="mb-6 font-display text-[2rem] text-navy">{title}</h1>
      {children}
    </main>
  );
}

export function Label({ text, children, className = "" }) {
  return (
    <label className={`block text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-ink/55 ${className}`}>
      {text}
      {children}
    </label>
  );
}

/**
 * Feedback after an action. Actions redirect with ?ok=<code> or
 * ?error=<code>; only these fixed messages are ever shown, so a crafted
 * link cannot put arbitrary text on an admin page.
 */
const MESSAGES = {
  approved: ["ok", "Approved. The member was created and their invite email was sent."],
  declined: ["ok", "Application declined. No email was sent."],
  "member-created": ["ok", "Member created."],
  "member-saved": ["ok", "Member saved."],
  invited: ["ok", "Invite email sent."],
  "trip-saved": ["ok", "Trip saved."],
  "playbook-saved": ["ok", "Playbook and contact details saved."],
  "request-handled": ["ok", "Request marked handled."],
  "request-converted": ["ok", "Trip created from the request. Add a title and itinerary, then save."],
  "request-already-handled": ["error", "That request was already handled."],
  "invite-failed": ["error", "The member was saved, but the invite email failed. Use Resend invite on the member’s page; check Supabase’s email (SMTP) settings if it keeps failing."],
  "already-member": ["error", "That email already belongs to a member. Nothing was created."],
  "already-decided": ["error", "That application was already approved or declined."],
  "not-found": ["error", "That record no longer exists."],
  invalid: ["error", "Some fields weren’t valid. Nothing was saved."],
  failed: ["error", "That didn’t save. Please try again; the server log has the details."],
};

export function Flash({ searchParams }) {
  const code = searchParams?.ok ?? searchParams?.error;
  const entry = MESSAGES[code];
  if (!entry) return null;
  const [kind, text] = entry;
  return (
    <p role={kind === "ok" ? "status" : "alert"}
      className={`mb-6 rounded-lg px-4 py-3 text-[0.95rem] ${kind === "ok" ? "bg-green/15 text-[#2f4714]" : "bg-[#B3261E]/10 text-[#7D1A15]"}`}>
      {text}
    </p>
  );
}

export function fmtDate(d) {
  if (!d) return "—";
  return new Date(d.length === 10 ? `${d}T00:00:00Z` : d).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
}
