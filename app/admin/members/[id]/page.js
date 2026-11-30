import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash, fmtDate, quietButton } from "@/components/admin";
import { resendInvite, updateMember } from "@/app/admin/actions";
import MemberForm from "@/app/admin/members/MemberForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Member | Admin" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MemberAdminPage({ params, searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null;
  if (!UUID.test(params.id)) notFound();

  const { data: member, error } = await admin.supabase
    .from("members")
    .select("id, name, email, phone, status, joined_on, renews_on, auth_user_id, invited_at, application_id, created_at")
    .eq("id", params.id)
    .maybeSingle();
  if (error) console.error("[admin] member", error.code, error.message);
  if (!error && !member) notFound();

  return (
    <AdminPage title={member ? member.name : "Member"}>
      <Flash searchParams={searchParams} />
      {error ? (
        <p role="alert" className="text-[#7D1A15]">This member couldn’t be loaded. The server log has the details.</p>
      ) : (
        <>
          <p className="mb-6 text-[0.9rem] text-ink/60">
            {member.auth_user_id ? "Has signed in." : "Hasn’t signed in yet."}
            {member.invited_at && ` Last invite sent ${fmtDate(member.invited_at)}.`}
            {member.application_id ? " Joined from an application." : " Added manually."}
            {" "}<Link href={`/admin/trips?member=${member.id}`} className="font-semibold text-green underline">Trips</Link>
          </p>
          <MemberForm action={updateMember} member={member} submitLabel="Save member" />
          <form action={resendInvite} className="mt-6">
            <input type="hidden" name="id" value={member.id} />
            <button type="submit" className={quietButton}>Resend invite</button>
            <span className="ml-3 text-[0.85rem] text-ink/50">Emails {member.email} a sign-in link.</span>
          </form>
        </>
      )}
    </AdminPage>
  );
}
