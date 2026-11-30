/**
 * lib/members.js — small helpers for /members. No database access here.
 */

/**
 * A WhatsApp value is shown only when it looks like a real number: phone
 * characters only and at least 7 digits. Placeholders such as
 * "[number coming]", or an empty value, return null so the line is hidden.
 */
export function whatsappContact(value) {
  const v = typeof value === "string" ? value.trim() : "";
  if (!/^[0-9 +().\-]+$/.test(v)) return null;
  const digits = v.replace(/\D/g, "");
  if (digits.length < 7) return null;
  return { display: v, href: `https://wa.me/${digits}` };
}

export function emailContact(value) {
  const v = typeof value === "string" ? value.trim() : "";
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : null;
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "UTC" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const full = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** "12 – 19 March 2027", "28 March – 4 April 2027", or one date, or null. */
export function tripDates(startsOn, endsOn) {
  const s = startsOn ? new Date(`${startsOn}T00:00:00Z`) : null;
  const e = endsOn ? new Date(`${endsOn}T00:00:00Z`) : null;
  if (s && e) {
    if (s.getTime() === e.getTime()) return full.format(s);
    const sameYear = s.getUTCFullYear() === e.getUTCFullYear();
    const sameMonth = sameYear && s.getUTCMonth() === e.getUTCMonth();
    if (sameMonth) return `${day.format(s)} – ${full.format(e)}`;
    if (sameYear) return `${dayMonth.format(s)} – ${full.format(e)}`;
    return `${full.format(s)} – ${full.format(e)}`;
  }
  if (s) return `From ${full.format(s)}`;
  if (e) return `Until ${full.format(e)}`;
  return null;
}

const ORDER = { confirmed: 0, planning: 1, past: 2 };

/** Upcoming trips first (soonest first), past trips last (most recent first). */
export function sortTrips(trips) {
  return [...trips].sort((a, b) => {
    const byStatus = (ORDER[a.status] ?? 1) - (ORDER[b.status] ?? 1);
    if (byStatus) return byStatus;
    const ad = a.starts_on ?? "9999-12-31";
    const bd = b.starts_on ?? "9999-12-31";
    return a.status === "past" ? bd.localeCompare(ad) : ad.localeCompare(bd);
  });
}

export const STATUS_LABEL = { planning: "Planning", confirmed: "Confirmed", past: "Past" };
