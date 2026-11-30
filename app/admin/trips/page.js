import Link from "next/link";
import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash, Label, fmtDate, input, button, quietButton } from "@/components/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trips | Admin" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TripsAdminPage({ searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null;
  const db = admin.supabase;
  const memberId = UUID.test(searchParams?.member ?? "") ? searchParams.member : null;

  const { data: members, error } = await db.from("members").select("id, name, email").order("name");
  if (error) console.error("[admin] trips: members", error.code, error.message);

  let trips = null, tripsError = null;
  if (memberId) {
    ({ data: trips, error: tripsError } = await db
      .from("member_trips")
      .select("id, title, starts_on, ends_on, status, updated_at")
      .eq("member_id", memberId)
      .order("starts_on", { ascending: false, nullsFirst: true }));
    if (tripsError) console.error("[admin] trips", tripsError.code, tripsError.message);
  }
  const selected = members?.find((m) => m.id === memberId);

  return (
    <AdminPage title="Trips">
      <Flash searchParams={searchParams} />
      {error ? (
        <p role="alert" className="text-[#7D1A15]">Members couldn’t be loaded. The server log has the details.</p>
      ) : (
        <form method="get" className="mb-8 flex max-w-[40rem] items-end gap-3">
          <Label text="Member" className="flex-1">
            <select name="member" defaultValue={memberId ?? ""} className={input}>
              <option value="" disabled>Choose a member…</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.email}</option>)}
            </select>
          </Label>
          <button type="submit" className={quietButton}>Show trips</button>
        </form>
      )}

      {selected && (
        <>
          <div className="mb-4 flex items-center gap-4">
            <h2 className="font-display text-[1.4rem] text-navy">{selected.name}</h2>
            <Link href={`/admin/trips/new?member=${selected.id}`} className={button}>New trip</Link>
          </div>
          {tripsError ? (
            <p role="alert" className="text-[#7D1A15]">Trips couldn’t be loaded.</p>
          ) : !trips.length ? (
            <p className="text-ink/60">No trips yet.</p>
          ) : (
            <ul className="divide-y divide-ink/10 rounded-lg border border-ink/10 bg-white">
              {trips.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 p-4">
                  <Link href={`/admin/trips/${t.id}`} className="font-semibold text-navy underline">{t.title}</Link>
                  <span className="text-ink/60">{fmtDate(t.starts_on)} – {fmtDate(t.ends_on)}</span>
                  <span className="text-ink/60">{t.status}</span>
                  <span className="ml-auto text-[0.8rem] text-ink/40">updated {fmtDate(t.updated_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </AdminPage>
  );
}
