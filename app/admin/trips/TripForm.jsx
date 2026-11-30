import { Label, input, button } from "@/components/admin";
import MarkdownField from "@/components/MarkdownField";
import { saveTrip } from "@/app/admin/actions";

/** Server-rendered trip form (new and edit). The itinerary is a markdown field with preview. */
export default function TripForm({ trip, memberId }) {
  const t = trip ?? { status: "planning" };
  return (
    <form action={saveTrip} className="grid gap-4 rounded-lg border border-ink/10 bg-white p-6">
      <input type="hidden" name="id" value={trip?.id ?? ""} />
      <input type="hidden" name="member_id" value={trip?.member_id ?? memberId} />
      <div className="grid gap-4 md:grid-cols-[2fr_1fr_1fr_1fr]">
        <Label text="Title"><input name="title" required maxLength={200} defaultValue={t.title ?? ""} className={input} /></Label>
        <Label text="Starts"><input name="starts_on" type="date" defaultValue={t.starts_on ?? ""} className={input} /></Label>
        <Label text="Ends"><input name="ends_on" type="date" defaultValue={t.ends_on ?? ""} className={input} /></Label>
        <Label text="Status">
          <select name="status" defaultValue={t.status} className={input}>
            <option value="planning">planning</option>
            <option value="confirmed">confirmed</option>
            <option value="past">past</option>
          </select>
        </Label>
      </div>
      <MarkdownField name="itinerary_md" label="Itinerary (markdown, shown to the member)" defaultValue={t.itinerary_md ?? ""} />
      <Label text="Internal notes (never shown to the member)">
        <textarea name="internal_notes" rows={4} defaultValue={t.internal_notes ?? ""} className={input} />
      </Label>
      <div><button type="submit" className={button}>Save trip</button></div>
    </form>
  );
}
