"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/admin-auth";
import { sendMagicLink } from "@/lib/member-invite";
import { sendOwnerEmail } from "@/lib/notify";
import { addDays, fromYmd, requestSummary, todayInCostaRica } from "@/lib/trip-requests";

/**
 * Magic-link sign-in for members. No passwords.
 *
 * A link is sent only when the email has a members row. Non-members get the
 * same reply as members, so the form cannot be used to find out who is a
 * member, and strangers cannot create accounts or use up the email quota.
 *
 * sendMagicLink (lib/member-invite.js) creates the account if needed and
 * sends the Supabase Magic Link email; admin invites use the same path.
 */

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// The email is echoed back so the code step knows who is signing in. Members
// and non-members get the same reply.
const sent = (email) => ({ ok: true, email });
const FAILED =
  "We couldn’t send a sign-in link just now. Please try again in a few minutes.";

// ilike treats % and _ as wildcards; escape them so the match is exact.
const likeExact = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function sendMemberLink(_prev, formData) {
  const raw = formData.get("email");
  const email = typeof raw === "string" ? raw.trim().toLowerCase().slice(0, 320) : "";
  if (!EMAIL.test(email)) return { ok: false, message: "Please enter a valid email address.", email };

  try {
    const service = getServiceSupabase();

    const { data: member, error: lookupError } = await service
      .from("members")
      .select("id")
      .ilike("email", likeExact(email))
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!member) return sent(email); // Same reply as a member; nothing sent.

    await sendMagicLink(service, email, (await headers()).get("origin") ?? "");

    return sent(email);
  } catch (e) {
    console.error("sendMemberLink", e?.code ?? e?.status ?? "", e?.message ?? e);
    return { ok: false, message: FAILED, email };
  }
}

/**
 * The 6-digit code from the same sign-in email ({{ .Token }} in the Magic
 * Link template). It exists for the installed iPhone app: links from Mail
 * open in Safari, which keeps separate cookies, so the app would stay signed
 * out. Typing the code signs in whichever browser or app it is typed into.
 * The link keeps working exactly as before.
 *
 * verifyOtp runs on the server with the session client, which sets the
 * session cookies on this response. Supabase rate-limits verify attempts,
 * and a code works once and expires with the link.
 */
// Supabase reports a wrong code and an expired one the same way (otp_expired).
const CODE_FAILED = "That code didn’t work. It may be mistyped, expired or already used. Check the latest email, or send yourself a new one.";

export async function verifyMemberCode(_prev, formData) {
  const rawEmail = formData.get("email");
  const rawCode = formData.get("code");
  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase().slice(0, 320) : "";
  const code = typeof rawCode === "string" ? rawCode.replace(/\s+/g, "") : "";
  if (!EMAIL.test(email)) return { ok: false, codeStep: false, message: "Please enter your email again." };
  if (!/^\d{6,10}$/.test(code)) return { ok: false, codeStep: true, email, message: "Enter the 6-digit code from the email." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error) {
    console.error("verifyMemberCode", error.code ?? error.status ?? "", error.message);
    return { ok: false, codeStep: true, email, message: CODE_FAILED };
  }
  redirect("/members");
}

export async function signOutMember() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/members/sign-in");
}

/* ------------------------------------------------------------------ */
/* "Tell us when you're coming"                                        */
/* ------------------------------------------------------------------ */

const REQUEST_FAILED = "That didn’t send. Please try again, or reach us directly below.";
const MAX_PER_DAY = 5;

/**
 * A member sends exact dates or a month. Who the member is comes from their
 * session (RLS returns only their own members row), never from the form.
 * The row is written with the service role; members have no grants on
 * trip_requests. The request is saved before the email is attempted, so a
 * mail failure never loses it: /admin/requests flags unsent emails.
 */
export async function requestTrip(_prev, formData) {
  const field = (k, max) => {
    const v = formData.get(k);
    return typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, max) : "";
  };
  const mode = field("mode", 10);
  const notes = field("notes", 2000) || null;

  // Server-side checks mirror the form's. One day of slack on "today" so a
  // member west of Costa Rica, still on yesterday's date, isn't refused.
  const earliest = addDays(todayInCostaRica(), -1);
  const latest = addDays(todayInCostaRica(), 3 * 366);
  let row;
  if (mode === "dates") {
    const arrives = field("arrives_on", 10), departs = field("departs_on", 10);
    if (!fromYmd(arrives) || !fromYmd(departs)) return { ok: false, message: "Please choose your arrival and departure dates." };
    if (arrives < earliest) return { ok: false, message: "Your arrival date is in the past." };
    if (departs <= arrives) return { ok: false, message: "Departure must be after arrival." };
    if (departs > latest) return { ok: false, message: "Please choose dates within the next three years." };
    row = { arrives_on: arrives, departs_on: departs };
  } else if (mode === "month") {
    const month = field("travel_month", 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return { ok: false, message: "Please choose a month and year." };
    if (month < earliest.slice(0, 7)) return { ok: false, message: "That month has already passed." };
    if (month > latest.slice(0, 7)) return { ok: false, message: "Please choose a month within the next three years." };
    row = { travel_month: `${month}-01` };
  } else {
    return { ok: false, message: REQUEST_FAILED };
  }

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { ok: false, message: "Your session has ended. Please sign in again." };
    const { data: member, error: memberError } = await supabase
      .from("members").select("id, name, email, phone, status").maybeSingle();
    if (memberError) throw memberError;
    if (!member) return { ok: false, message: REQUEST_FAILED };

    const service = getServiceSupabase();
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count, error: countError } = await service
      .from("trip_requests").select("id", { count: "exact", head: true })
      .eq("member_id", member.id).gte("created_at", since);
    if (countError) throw countError;
    if (count >= MAX_PER_DAY) {
      return { ok: false, message: "We’ve had several requests from you today. Please reach us directly below." };
    }

    const { data: saved, error: insertError } = await service
      .from("trip_requests").insert({ member_id: member.id, notes, ...row }).select("id").single();
    if (insertError) throw insertError;

    const summary = requestSummary(row);
    try {
      const origin = (await headers()).get("origin") ?? "";
      await sendOwnerEmail({
        to: process.env.TRIP_REQUEST_NOTIFY_TO,
        replyTo: member.email,
        subject: `Trip request: ${member.name} — ${summary}`,
        text: [
          `${member.name} sent trip dates from the members page.`,
          "",
          `When:   ${summary}`,
          `Notes:  ${notes ?? "—"}`,
          "",
          `Member: ${member.name} (${member.status})`,
          `Email:  ${member.email}`,
          `Phone:  ${member.phone ?? "—"}`,
          "",
          `Requests: ${origin}/admin/requests`,
          "Reply to this email to answer the member directly.",
        ].join("\n"),
      });
      await service.from("trip_requests").update({ emailed_at: new Date().toISOString() }).eq("id", saved.id);
    } catch (e) {
      // Saved but not emailed: the admin list shows it as "email not sent".
      console.error("requestTrip: email", e?.message ?? e);
    }

    return { ok: true, summary };
  } catch (e) {
    console.error("requestTrip", e?.code ?? "", e?.message ?? e);
    return { ok: false, message: REQUEST_FAILED };
  }
}
