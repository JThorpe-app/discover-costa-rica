import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash } from "@/components/admin";
import TripForm from "@/app/admin/trips/TripForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "New trip | Admin" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NewTripPage({ searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null;
  const memberId = searchParams?.member;
  if (!UUID.test(memberId ?? "")) notFound();

  const { data: member } = await admin.supabase.from("members").select("id, name").eq("id", memberId).maybeSingle();
  if (!member) notFound();

  return (
    <AdminPage title={`New trip for ${member.name}`}>
      <Flash searchParams={searchParams} />
      <Link href={`/admin/trips?member=${member.id}`} className="mb-6 inline-block text-green underline">← {member.name}’s trips</Link>
      <TripForm memberId={member.id} />
    </AdminPage>
  );
}
