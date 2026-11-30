import Link from "next/link";
import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash, fmtDate, button, quietButton } from "@/components/admin";
import { convertRequestToTrip, markRequestHandled } from "@/app/admin/actions";
import { monthLabel, nightsBetween, nightsLabel, rangeLabel } from "@/lib/trip-requests";

export const dynamic = "force-dynamic";
export const metadata = { title: "Requests | Admin" };

/** Trip dates members sent from /members ("Tell us when you're coming"). New first. */
export default async function RequestsPage({ searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null; // The admin layout shows the refusal.

  const { data: rows, error } = await admin.supabase
    .from("trip_requests")
    .select("id, created_at, arrives_on, departs_on, travel_month, notes, status, emailed_at, handled_at, trip_id, member:members(id, name, email, status)")
    .order("status", { ascending: false }) // "new" before "handled"
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) console.error("[admin] requests", error.code, error.message);

  return (
    <AdminPage title="Requests">
      <Flash searchParams={searchParams} />
      {error ? (
        <p role="alert" className="text-[#7D1A15]">Requests couldn’t be loaded. The server log has the details.</p>
      ) : !rows.length ? (
        <p className="text-ink/60">No trip requests yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-ink/10 bg-white">
          <table className="w-full min-w-[60rem] text-left text-[0.9rem]">
            <thead className="bg-sand text-[0.75rem] uppercase tracking-[0.08em] text-ink/55">
              <tr>
                <th className="p-3">Received</th><th className="p-3">Member</th><th className="p-3">When</th>
                <th className="p-3">Notes</th><th className="p-3">Email</th><th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-ink/10 align-top">
                  <td className="whitespace-nowrap p-3">{fmtDate(r.created_at)}</td>
                  <td className="p-3">
                    {r.member ? (
                      <>
                        <Link href={`/admin/members/${r.member.id}`} className="font-semibold text-navy hover:underline">{r.member.name}</Link>
                        <span className="block text-[0.8rem] text-ink/50">{r.member.email}</span>
                        {r.member.status === "lapsed" && <span className="block text-[0.8rem] text-[#7D1A15]">Lapsed</span>}
                      </>
                    ) : "—"}
                  </td>
                  <td className="whitespace-nowrap p-3">
                    {r.arrives_on ? (
                      <>
                        {rangeLabel(r.arrives_on, r.departs_on)}
                        <span className="block text-[0.8rem] text-ink/50">{nightsLabel(nightsBetween(r.arrives_on, r.departs_on))}</span>
                      </>
                    ) : (
                      <>
                        {monthLabel(r.travel_month)}
                        <span className="block text-[0.8rem] text-ink/50">Days not set</span>
                      </>
                    )}
                  </td>
                  <td className="max-w-[22rem] whitespace-pre-wrap p-3 text-ink/75">{r.notes ?? "—"}</td>
                  <td className="whitespace-nowrap p-3">
                    {r.emailed_at ? "Sent" : <span className="font-semibold text-[#7D1A15]">Not sent</span>}
                  </td>
                  <td className="whitespace-nowrap p-3">
                    {r.status === "new" ? <span className="font-semibold text-navy">New</span> : "Handled"}
                    {r.handled_at && <span className="block text-[0.8rem] text-ink/45">{fmtDate(r.handled_at)}</span>}
                    {r.trip_id && (
                      <Link href={`/admin/trips/${r.trip_id}`} className="block text-[0.8rem] text-green underline">Open trip</Link>
                    )}
                  </td>
                  <td className="p-3">
                    {r.status === "new" && (
                      <div className="flex gap-2">
                        <form action={convertRequestToTrip}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className={button}>Convert to trip</button>
                        </form>
                        <form action={markRequestHandled}>
                          <input type="hidden" name="id" value={r.id} />
                          <button type="submit" className={quietButton}>Mark handled</button>
                        </form>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-[0.85rem] text-ink/50">
        Convert to trip creates a planning trip for the member with these dates (none for a month-only request)
        and opens it. Mark handled just closes the request. “Not sent” means the notification email failed; the
        request itself was saved.
      </p>
    </AdminPage>
  );
}
