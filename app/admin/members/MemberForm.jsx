import { Label, input, button } from "@/components/admin";

/** Server-rendered member form, used for both new and edit. */
export default function MemberForm({ action, member, submitLabel }) {
  const m = member ?? { status: "active", joined_on: new Date().toISOString().slice(0, 10) };
  return (
    <form action={action} className="grid max-w-[40rem] gap-4 rounded-lg border border-ink/10 bg-white p-6">
      {member && <input type="hidden" name="id" value={member.id} />}
      <Label text="Name"><input name="name" required maxLength={200} defaultValue={m.name ?? ""} className={input} /></Label>
      <Label text="Email"><input name="email" type="email" required maxLength={320} defaultValue={m.email ?? ""} className={input} /></Label>
      <Label text="Phone (optional)"><input name="phone" type="tel" maxLength={40} defaultValue={m.phone ?? ""} className={input} /></Label>
      <Label text="Status">
        <select name="status" defaultValue={m.status} className={input}>
          <option value="active">active</option>
          <option value="lapsed">lapsed</option>
        </select>
      </Label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Joined"><input name="joined_on" type="date" required defaultValue={m.joined_on ?? ""} className={input} /></Label>
        <Label text="Renews"><input name="renews_on" type="date" defaultValue={m.renews_on ?? ""} className={input} /></Label>
      </div>
      <div><button type="submit" className={button}>{submitLabel}</button></div>
    </form>
  );
}
