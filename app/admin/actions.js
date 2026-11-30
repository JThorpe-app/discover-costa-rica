"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { assertAdmin } from "@/lib/admin-auth";
import { sendMagicLink } from "@/lib/member-invite";
import { monthLabel } from "@/lib/trip-requests";

/**
 * Admin writes. Every action calls assertAdmin() first: server actions can
 * be POSTed directly, so the page they appear on is not a gate. All reads
 * and writes use the service-role client from assertAdmin(); it is created
 * on the server and never reaches the browser.
 *
 * Feedback goes back as ?ok=<code> / ?error=<code> (see components/admin.jsx).
 * redirect() works by throwing, so it is always called outside try/catch.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PHONE = /^[0-9 +().\-/xX]+$/;

// Browsers submit textarea line breaks as \r\n; store plain \n.
const text = (f, k, max) => {
  const v = f.get(k);
  return typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : "";
};
const id = (f, k = "id") => {
  const v = text(f, k, 36);
  return UUID.test(v) ? v : null;
};
const date = (f, k) => {
  const v = text(f, k, 10);
  return DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) ? v : v ? undefined : null;
};
const likeExact = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const origin = async () => (await headers()).get("origin") ?? "";
const go = (path, kind, code) => redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${code}`);
const fail = (where, e) => console.error(`[admin] ${where}`, e?.code ?? "", e?.message ?? e);

const todayUTC = () => new Date().toISOString().slice(0, 10);
const plusOneYear = (d) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y + 1, m - 1, day)).toISOString().slice(0, 10);
};

/* ------------------------------------------------------------------ */
/* Applications                                                        */
/* ------------------------------------------------------------------ */

export async function approveApplication(formData) {
  const { supabase: db, user } = await assertAdmin();
  const appId = id(formData);
  if (!appId) go("/admin/applications", "error", "invalid");

  let outcome;
  try {
    const { data: app, error } = await db
      .from("membership_applications")
      .select("id, name, email, phone, status")
      .eq("id", appId)
      .maybeSingle();
    if (error) throw error;
    if (!app) outcome = "not-found";
    else if (app.status === "invited") outcome = "already-decided";
    else {
      const email = app.email.trim().toLowerCase();
      const { data: existing, error: lookupError } = await db
        .from("members").select("id").ilike("email", likeExact(email)).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) outcome = "already-member";
      else {
        const joined = todayUTC();
        const { data: member, error: insertError } = await db
          .from("members")
          .insert({
            name: app.name, email, phone: app.phone, status: "active",
            joined_on: joined, renews_on: plusOneYear(joined), application_id: app.id,
          })
          .select("id")
          .single();
        if (insertError?.code === "23505") outcome = "already-member";
        else if (insertError) throw insertError;
        else {
          try {
            await sendMagicLink(db, email, await origin());
          } catch (e) {
            fail("approve: invite email", e);
            outcome = "invite-failed";
          }
          if (!outcome) {
            const now = new Date().toISOString();
            const { error: e1 } = await db.from("members").update({ invited_at: now }).eq("id", member.id);
            const { error: e2 } = await db.from("membership_applications")
              .update({ status: "invited", decided_at: now, decided_by: user.id }).eq("id", app.id);
            if (e1 || e2) throw e1 ?? e2;
            outcome = "approved";
          }
        }
      }
    }
  } catch (e) {
    fail("approve", e);
    outcome = "failed";
  }

  revalidatePath("/admin/applications");
  revalidatePath("/admin/members");
  go("/admin/applications", outcome === "approved" ? "ok" : "error", outcome);
}

export async function declineApplication(formData) {
  const { supabase: db, user } = await assertAdmin();
  const appId = id(formData);
  if (!appId) go("/admin/applications", "error", "invalid");

  let outcome;
  try {
    const { data, error } = await db
      .from("membership_applications")
      .update({ status: "declined", decided_at: new Date().toISOString(), decided_by: user.id })
      .eq("id", appId)
      .in("status", ["new", "reviewing"])
      .select("id");
    if (error) throw error;
    outcome = data.length ? "declined" : "already-decided";
  } catch (e) {
    fail("decline", e);
    outcome = "failed";
  }
  revalidatePath("/admin/applications");
  go("/admin/applications", outcome === "declined" ? "ok" : "error", outcome);
}

/* ------------------------------------------------------------------ */
/* Members                                                             */
/* ------------------------------------------------------------------ */

function memberFields(f) {
  const v = {
    name: text(f, "name", 200),
    email: text(f, "email", 320).toLowerCase(),
    phone: text(f, "phone", 41) || null,
    status: text(f, "status", 10),
    joined_on: date(f, "joined_on"),
    renews_on: date(f, "renews_on"),
  };
  const ok =
    v.name && EMAIL.test(v.email) &&
    (!v.phone || (v.phone.length <= 40 && PHONE.test(v.phone))) &&
    ["active", "lapsed"].includes(v.status) &&
    v.joined_on && v.renews_on !== undefined;
  return ok ? v : null;
}

export async function createMember(formData) {
  const { supabase: db } = await assertAdmin();
  const v = memberFields(formData);
  if (!v) go("/admin/members/new", "error", "invalid");

  let outcome, newId;
  try {
    const { data, error } = await db.from("members").insert(v).select("id").single();
    if (error?.code === "23505") outcome = "already-member";
    else if (error) throw error;
    else { outcome = "member-created"; newId = data.id; }
  } catch (e) {
    fail("create member", e);
    outcome = "failed";
  }
  revalidatePath("/admin/members");
  if (newId) go(`/admin/members/${newId}`, "ok", outcome);
  go("/admin/members/new", "error", outcome);
}

export async function updateMember(formData) {
  const { supabase: db } = await assertAdmin();
  const memberId = id(formData);
  const v = memberFields(formData);
  if (!memberId) go("/admin/members", "error", "invalid");
  if (!v) go(`/admin/members/${memberId}`, "error", "invalid");

  let outcome;
  try {
    const { data, error } = await db.from("members").update(v).eq("id", memberId).select("id");
    if (error?.code === "23505") outcome = "already-member";
    else if (error) throw error;
    else outcome = data.length ? "member-saved" : "not-found";
  } catch (e) {
    fail("update member", e);
    outcome = "failed";
  }
  revalidatePath("/admin/members");
  go(`/admin/members/${memberId}`, outcome === "member-saved" ? "ok" : "error", outcome);
}

export async function resendInvite(formData) {
  const { supabase: db } = await assertAdmin();
  const memberId = id(formData);
  if (!memberId) go("/admin/members", "error", "invalid");

  let outcome;
  try {
    const { data: member, error } = await db.from("members").select("id, email").eq("id", memberId).maybeSingle();
    if (error) throw error;
    if (!member) outcome = "not-found";
    else {
      try {
        await sendMagicLink(db, member.email, await origin());
        await db.from("members").update({ invited_at: new Date().toISOString() }).eq("id", member.id);
        outcome = "invited";
      } catch (e) {
        fail("resend invite", e);
        outcome = "invite-failed";
      }
    }
  } catch (e) {
    fail("resend invite", e);
    outcome = "failed";
  }
  revalidatePath("/admin/members");
  go(`/admin/members/${memberId}`, outcome === "invited" ? "ok" : "error", outcome);
}

/* ------------------------------------------------------------------ */
/* Trips                                                               */
/* ------------------------------------------------------------------ */

export async function saveTrip(formData) {
  const { supabase: db } = await assertAdmin();
  const tripId = text(formData, "id", 36) ? id(formData) : null; // empty = new trip
  const memberId = id(formData, "member_id");
  const v = {
    member_id: memberId,
    title: text(formData, "title", 200),
    starts_on: date(formData, "starts_on"),
    ends_on: date(formData, "ends_on"),
    status: text(formData, "status", 10),
    itinerary_md: text(formData, "itinerary_md", 100000) || null,
    internal_notes: text(formData, "internal_notes", 20000) || null,
  };
  const back = tripId ? `/admin/trips/${tripId}` : `/admin/trips/new?member=${memberId ?? ""}`;
  const valid =
    memberId && v.title && v.starts_on !== undefined && v.ends_on !== undefined &&
    ["planning", "confirmed", "past"].includes(v.status) &&
    !(v.starts_on && v.ends_on && v.ends_on < v.starts_on) &&
    (text(formData, "id", 36) === "" || tripId);
  if (!valid) go(back, "error", "invalid");

  let outcome, savedId = tripId;
  try {
    if (tripId) {
      const { data, error } = await db.from("member_trips").update(v).eq("id", tripId).select("id");
      if (error) throw error;
      outcome = data.length ? "trip-saved" : "not-found";
    } else {
      const { data, error } = await db.from("member_trips").insert(v).select("id").single();
      if (error) throw error;
      savedId = data.id;
      outcome = "trip-saved";
    }
  } catch (e) {
    fail("save trip", e);
    outcome = "failed";
  }
  revalidatePath("/admin/trips");
  if (outcome === "trip-saved") go(`/admin/trips/${savedId}`, "ok", outcome);
  go(back, "error", outcome);
}

/* ------------------------------------------------------------------ */
/* Playbook and Reach us                                               */
/* ------------------------------------------------------------------ */

export async function savePlaybook(formData) {
  const { supabase: db } = await assertAdmin();
  const body = text(formData, "body_md", 200000);
  const whatsapp = text(formData, "whatsapp", 41);
  const email = text(formData, "contact_email", 320);
  if (whatsapp.length > 40 || (email && !EMAIL.test(email))) go("/admin/playbook", "error", "invalid");

  let outcome;
  try {
    const { error: e1 } = await db.from("playbook").update({ body_md: body }).eq("id", true);
    if (e1) throw e1;
    const { error: e2 } = await db.from("member_settings").upsert([
      { key: "whatsapp", value: whatsapp || null },
      { key: "contact_email", value: email || null },
    ]);
    if (e2) throw e2;
    outcome = "playbook-saved";
  } catch (e) {
    fail("save playbook", e);
    outcome = "failed";
  }
  revalidatePath("/admin/playbook");
  revalidatePath("/members");
  go("/admin/playbook", outcome === "playbook-saved" ? "ok" : "error", outcome);
}

/* ------------------------------------------------------------------ */
/* Trip requests                                                       */
/* ------------------------------------------------------------------ */

export async function markRequestHandled(formData) {
  const { supabase: db, user } = await assertAdmin();
  const reqId = id(formData);
  if (!reqId) go("/admin/requests", "error", "invalid");

  let outcome;
  try {
    const { data, error } = await db.from("trip_requests")
      .update({ status: "handled", handled_at: new Date().toISOString(), handled_by: user.id })
      .eq("id", reqId).eq("status", "new").select("id");
    if (error) throw error;
    outcome = data.length ? "request-handled" : "request-already-handled";
  } catch (e) {
    fail("mark request handled", e);
    outcome = "failed";
  }
  revalidatePath("/admin/requests");
  go("/admin/requests", outcome === "request-handled" ? "ok" : "error", outcome);
}

/**
 * Turns a request into a planning trip with its dates filled in (no dates
 * for a month-only request) and opens the trip for editing. The request is
 * claimed first (status new → handled) so two clicks can't make two trips.
 */
export async function convertRequestToTrip(formData) {
  const { supabase: db, user } = await assertAdmin();
  const reqId = id(formData);
  if (!reqId) go("/admin/requests", "error", "invalid");

  let outcome, tripId;
  try {
    const { data: claimed, error: claimError } = await db.from("trip_requests")
      .update({ status: "handled", handled_at: new Date().toISOString(), handled_by: user.id })
      .eq("id", reqId).eq("status", "new")
      .select("id, member_id, arrives_on, departs_on, travel_month, notes");
    if (claimError) throw claimError;
    const r = claimed?.[0];
    if (!r) outcome = "request-already-handled";
    else {
      const { data: trip, error: tripError } = await db.from("member_trips").insert({
        member_id: r.member_id,
        title: monthLabel((r.arrives_on ?? r.travel_month).slice(0, 7)),
        starts_on: r.arrives_on,
        ends_on: r.departs_on,
        status: "planning",
        internal_notes: r.notes ? `From the member’s request:\n${r.notes}` : null,
      }).select("id").single();
      if (tripError) {
        // Release the claim so the request can be converted again.
        await db.from("trip_requests").update({ status: "new", handled_at: null, handled_by: null }).eq("id", r.id);
        throw tripError;
      }
      tripId = trip.id;
      const { error: linkError } = await db.from("trip_requests").update({ trip_id: trip.id }).eq("id", r.id);
      if (linkError) fail("link request to trip", linkError); // the trip exists; the link is a convenience
      outcome = "request-converted";
    }
  } catch (e) {
    fail("convert request", e);
    outcome = "failed";
  }
  revalidatePath("/admin/requests");
  revalidatePath("/admin/trips");
  if (tripId) go(`/admin/trips/${tripId}`, "ok", outcome);
  go("/admin/requests", "error", outcome);
}
