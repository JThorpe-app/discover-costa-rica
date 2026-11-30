import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash, fmtDate, button, quietButton } from "@/components/admin";
import { approveApplication, declineApplication } from "@/app/admin/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Applications | Admin" };

export default async function ApplicationsPage({ searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null; // The admin layout shows the refusal.

  const { data: apps, error } = await admin.supabase
    .from("membership_applications")
    .select("id, created_at, name, email, phone, destination, notes, sms_consent, sms_consent_at, status, decided_at")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) console.error("[admin] applications", error.code, error.message);

  return (
    <AdminPage title="Applications">
      <Flash searchParams={searchParams} />
      {error ? (
        <p role="alert" className="text-[#7D1A15]">Applications couldn’t be loaded. The server log has the details.</p>
      ) : !apps.length ? (
        <p className="text-ink/60">No applications yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-ink/10 bg-white">
          <table className="w-full min-w-[60rem] text-left text-[0.9rem]">
            <thead className="bg-sand text-[0.75rem] uppercase tracking-[0.08em] text-ink/55">
              <tr>
                <th className="p-3">Received</th><th className="p-3">Name</th><th className="p-3">Email</th>
                <th className="p-3">Phone</th><th className="p-3">Destination</th><th className="p-3">Notes</th>
                <th className="p-3">SMS consent</th><th className="p-3">Status</th><th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id} className="border-t border-ink/10 align-top">
                  <td className="whitespace-nowrap p-3">{fmtDate(a.created_at)}</td>
                  <td className="p-3 font-semibold">{a.name}</td>
                  <td className="p-3">{a.email}</td>
                  <td className="whitespace-nowrap p-3">{a.phone ?? "—"}</td>
                  <td className="p-3">{a.destination ?? "—"}</td>
                  <td className="max-w-[22rem] whitespace-pre-wrap p-3 text-ink/75">{a.notes ?? "—"}</td>
                  <td className="whitespace-nowrap p-3">{a.sms_consent ? `Yes, ${fmtDate(a.sms_consent_at)}` : "No"}</td>
                  <td className="whitespace-nowrap p-3">
                    {a.status}
                    {a.decided_at && <span className="block text-[0.8rem] text-ink/45">{fmtDate(a.decided_at)}</span>}
                  </td>
                  <td className="p-3">
                    <div className="flex gap-2">
                      {a.status !== "invited" && (
                        <form action={approveApplication}>
                          <input type="hidden" name="id" value={a.id} />
                          <button type="submit" className={button}>Approve</button>
                        </form>
                      )}
                      {["new", "reviewing"].includes(a.status) && (
                        <form action={declineApplication}>
                          <input type="hidden" name="id" value={a.id} />
                          <button type="submit" className={quietButton}>Decline</button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-[0.85rem] text-ink/50">
        Approve creates the member (active, renewal one year out), emails them a sign-in link and marks the
        application invited. Decline sends no email.
      </p>
    </AdminPage>
  );
}
