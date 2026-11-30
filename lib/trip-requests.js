/**
 * Date helpers for trip requests, shared by the member form (browser), the
 * server action, the admin page and the notification email.
 *
 * Dates travel as plain "YYYY-MM-DD" strings and months as "YYYY-MM". They
 * are calendar days, not instants, so nothing here goes through UTC: a
 * Date is only built from local year/month/day parts.
 */

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const pad = (n) => String(n).padStart(2, "0");

/** Date → "YYYY-MM-DD" using its local calendar day. */
export function toYmd(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "YYYY-MM-DD" → local Date, or null if it isn't a real calendar day. */
export function fromYmd(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

export function addDays(ymd, n) {
  const d = fromYmd(ymd);
  d.setDate(d.getDate() + n);
  return toYmd(d);
}

/** Nights between two "YYYY-MM-DD" days (departure − arrival). */
export function nightsBetween(arrives, departs) {
  const a = fromYmd(arrives), b = fromYmd(departs);
  if (!a || !b) return 0;
  return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) -
    Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000);
}

export const nightsLabel = (n) => `${n} night${n === 1 ? "" : "s"}`;

/** "YYYY-MM" → "March 2027". */
export function monthLabel(ym) {
  const m = /^(\d{4})-(\d{2})/.exec(ym ?? "");
  return m ? `${MONTHS[+m[2] - 1]} ${m[1]}` : "";
}

/** "12 Mar – 16 Mar 2027", with the year on both ends only when they differ. */
export function rangeLabel(arrives, departs) {
  const a = fromYmd(arrives), b = fromYmd(departs);
  if (!a || !b) return "";
  const day = (d, year) =>
    `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}${year ? ` ${d.getFullYear()}` : ""}`;
  const sameYear = a.getFullYear() === b.getFullYear();
  return `${day(a, !sameYear)} – ${day(b, true)}`;
}

/** Plain-text summary of a request: "12 Mar – 16 Mar 2027 (4 nights)" or "March 2027 (days not set)". */
export function requestSummary({ arrives_on, departs_on, travel_month }) {
  if (arrives_on && departs_on) {
    return `${rangeLabel(arrives_on, departs_on)} (${nightsLabel(nightsBetween(arrives_on, departs_on))})`;
  }
  return `${monthLabel(travel_month)} (days not set)`;
}

/**
 * Today in Costa Rica (UTC−6 all year, no daylight saving), as "YYYY-MM-DD".
 * The server checks against this minus one day, so a member west of Costa
 * Rica whose "today" is still yesterday there isn't refused.
 */
export function todayInCostaRica(now = new Date()) {
  const cr = new Date(now.getTime() - 6 * 3600 * 1000);
  return `${cr.getUTCFullYear()}-${pad(cr.getUTCMonth() + 1)}-${pad(cr.getUTCDate())}`;
}
