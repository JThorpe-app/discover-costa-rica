import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash } from "@/components/admin";
import { createMember } from "@/app/admin/actions";
import MemberForm from "@/app/admin/members/MemberForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "New member | Admin" };

export default async function NewMemberPage({ searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null;
  return (
    <AdminPage title="New member">
      <Flash searchParams={searchParams} />
      <p className="mb-6 max-w-[40rem] text-ink/60">
        Creates a member without an application. No email is sent; use Resend invite on their page when
        you want them to sign in.
      </p>
      <MemberForm action={createMember} submitLabel="Create member" />
    </AdminPage>
  );
}
