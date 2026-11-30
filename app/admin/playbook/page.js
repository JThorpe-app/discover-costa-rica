import { getAdmin } from "@/lib/admin-auth";
import { AdminPage, Flash, Label, input, button } from "@/components/admin";
import MarkdownField from "@/components/MarkdownField";
import { savePlaybook } from "@/app/admin/actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Playbook | Admin" };

export default async function PlaybookAdminPage({ searchParams }) {
  const admin = await getAdmin();
  if (!admin.ok) return null;
  const db = admin.supabase;

  const [playbook, settings] = await Promise.all([
    db.from("playbook").select("body_md, updated_at").eq("id", true).maybeSingle(),
    db.from("member_settings").select("key, value"),
  ]);
  const error = playbook.error ?? settings.error;
  if (error) console.error("[admin] playbook", error.code, error.message);
  const setting = Object.fromEntries((settings.data ?? []).map((r) => [r.key, r.value ?? ""]));

  return (
    <AdminPage title="Playbook">
      <Flash searchParams={searchParams} />
      {error ? (
        // Never show an empty editor when loading failed: saving it would wipe the playbook.
        <p role="alert" className="text-[#7D1A15]">The playbook couldn’t be loaded, so editing is disabled. The server log has the details.</p>
      ) : (
        <form action={savePlaybook} className="grid gap-6 rounded-lg border border-ink/10 bg-white p-6">
          <MarkdownField name="body_md" label="Playbook (markdown, shown to active members)" defaultValue={playbook.data?.body_md ?? ""} rows={24} />
          <fieldset className="grid gap-4 sm:grid-cols-2">
            <legend className="mb-2 font-semibold text-navy">Reach us</legend>
            <Label text="WhatsApp">
              <input name="whatsapp" maxLength={40} defaultValue={setting.whatsapp ?? ""} className={input} />
              <span className="mt-1 block text-[0.8rem] normal-case tracking-normal text-ink/45">
                Include the country code, e.g. +506 8888 1234. Hidden on /members until it has 7+ digits.
              </span>
            </Label>
            <Label text="Email">
              <input name="contact_email" type="email" maxLength={320} defaultValue={setting.contact_email ?? ""} className={input} />
            </Label>
          </fieldset>
          <div><button type="submit" className={button}>Save</button></div>
        </form>
      )}
    </AdminPage>
  );
}
