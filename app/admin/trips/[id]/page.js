import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash } from "@/components/admin";
import TripForm from "@/app/admin/trips/TripForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Trip | Admin" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function TripAdminPage({ params, searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null;
  if (!UUID.test(params.id)) notFound();

  const { data: trip, error } = await admin.supabase
    .from("member_trips")
    .select("id, member_id, title, starts_on, ends_on, status, itinerary_md, internal_notes, member:members(id, name)")
    .eq("id", params.id)
    .maybeSingle();
  if (error) console.error("[admin] trip", error.code, error.message);
  if (!error && !trip) notFound();

  return (
    <AdminPage title={trip ? trip.title : "Trip"}>
      <Flash searchParams={searchParams} />
      {error ? (
        <p role="alert" className="text-[#7D1A15]">This trip couldn’t be loaded. The server log has the details.</p>
      ) : (
        <>
          <Link href={`/admin/trips?member=${trip.member_id}`} className="mb-6 inline-block text-green underline">
            ← {trip.member?.name ?? "Member"}’s trips
          </Link>
          <TripForm trip={trip} />
        </>
      )}
    </AdminPage>
  );
}
