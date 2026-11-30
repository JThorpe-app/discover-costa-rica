import Link from "next/link";
import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash, fmtDate, button } from "@/components/admin";

export const dynamic = "force-dynamic";
export const metadata = { title: "Members | Admin" };

const DUE_DAYS = 30;

export default async function MembersAdminPage({ searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null;

  const { data: members, error } = await admin.supabase
    .from("members")
    .select("id, name, email, status, joined_on, renews_on, auth_user_id, invited_at")
    .order("renews_on", { ascending: true, nullsFirst: true });
  if (error) console.error("[admin] members", error.code, error.message);

  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + DUE_DAYS * 86400000).toISOString().slice(0, 10);
  const due = (m) => !m.renews_on ? "No renewal date" : m.renews_on < today ? "Overdue" : m.renews_on <= soon ? "Due soon" : null;

  return (
    <AdminPage title="Members">
      <Flash searchParams={searchParams} />
      <Link href="/admin/members/new" className={`${button} mb-6 inline-block`}>New member</Link>
      {error ? (
        <p role="alert" className="text-[#7D1A15]">Members couldn’t be loaded. The server log has the details.</p>
      ) : !members.length ? (
        <p className="text-ink/60">No members yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-ink/10 bg-white">
          <table className="w-full min-w-[48rem] text-left text-[0.9rem]">
            <thead className="bg-sand text-[0.75rem] uppercase tracking-[0.08em] text-ink/55">
              <tr>
                <th className="p-3">Name</th><th className="p-3">Email</th><th className="p-3">Status</th>
                <th className="p-3">Joined</th><th className="p-3">Renews</th><th className="p-3">Signed in</th><th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-t border-ink/10">
                  <td className="p-3 font-semibold">{m.name}</td>
                  <td className="p-3">{m.email}</td>
                  <td className="p-3">{m.status}</td>
                  <td className="whitespace-nowrap p-3">{fmtDate(m.joined_on)}</td>
                  <td className="whitespace-nowrap p-3">
                    {fmtDate(m.renews_on)}
                    {due(m) && <span className="ml-2 rounded bg-gold/25 px-1.5 py-0.5 text-[0.75rem] font-semibold text-[#6b5320]">{due(m)}</span>}
                  </td>
                  <td className="whitespace-nowrap p-3">{m.auth_user_id ? "Yes" : m.invited_at ? `Invited ${fmtDate(m.invited_at)}` : "Not yet"}</td>
                  <td className="whitespace-nowrap p-3">
                    <Link href={`/admin/members/${m.id}`} className="font-semibold text-green underline">Edit</Link>{" · "}
                    <Link href={`/admin/trips?member=${m.id}`} className="font-semibold text-green underline">Trips</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-[0.85rem] text-ink/50">Sorted by renewal date, soonest first. “Due soon” means within {DUE_DAYS} days.</p>
    </AdminPage>
  );
}
