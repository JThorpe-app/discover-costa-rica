import Link from "next/link";
import { getAdmin } from "@/lib/admin-auth";

/**
 * Every /admin page renders inside this layout, so the admin check runs on
 * the server before any of them (including the client-side /admin/import
 * and /admin/enrich pages) is sent. middleware.js only checks that someone
 * is signed in, and members can sign in.
 *
 * This is not the only check: pages that read data and every server action
 * call getAdmin() / assertAdmin() themselves, because actions can be called
 * without the page, and the API routes use requireAdmin().
 */

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

const NAV = [
  ["Applications", "/admin/applications"],
  ["Requests", "/admin/requests"],
  ["Members", "/admin/members"],
  ["Trips", "/admin/trips"],
  ["Playbook", "/admin/playbook"],
  ["Import", "/admin/import"],
  ["Enrich", "/admin/enrich"],
];

export default async function AdminLayout({ children }) {
  const admin = await getAdmin();

  if (!admin.ok) {
    return (
      <main className="grid min-h-screen place-items-center bg-sand px-6">
        <div role="alert" className="max-w-[28rem] rounded-card bg-white p-9 text-center shadow-soft">
          <h1 className="font-display text-[1.6rem] text-navy">No admin access</h1>
          <p className="mt-3 text-ink/60">{admin.error}</p>
          <Link href="/" className="mt-6 inline-block font-semibold text-green underline underline-offset-4">
            Back to the site
          </Link>
        </div>
      </main>
    );
  }

  return (
    <>
      <nav aria-label="Admin" className="border-b border-ink/10 bg-white">
        <div className="mx-auto flex max-w-[82rem] flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3 text-[0.9rem]">
          <span className="font-semibold text-navy">Admin</span>
          {NAV.map(([label, href]) => (
            <Link key={href} href={href} className="text-ink/70 hover:text-navy hover:underline">{label}</Link>
          ))}
          <span className="ml-auto text-ink/45">{admin.user.email}</span>
        </div>
      </nav>
      {children}
    </>
  );
}
