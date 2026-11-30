"use server";

import { supabase } from "@/lib/destinations";

/**
 * Writes one row to membership_applications with the anon key. RLS allows
 * insert only, with status pinned to 'new'; nothing can be read back.
 * No payment here — applications are reviewed and a link is sent by hand.
 */

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Loose, matching the database check: digits, spaces, + ( ) . - / x, 7+ digits.
const PHONE = /^[0-9 +().\-/xX]+$/;
const FAILED =
  "Your application didn’t go through. Please try again in a moment, or email us if it keeps happening.";
const clip = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function applyForMembership(_prev, formData) {
  // Honeypot. It used to be named "company", which browsers autofill with the
  // visitor's organisation even though it is hidden, so real applications were
  // dropped while the page said "Application received". The name now matches
  // no autofill category. A filled honeypot is reported as a failure, never as
  // success: success is shown only after a row is actually written.
  if (clip(formData.get("ma_hp"), 200)) {
    console.warn("applyForMembership: honeypot filled; nothing written");
    return { ok: false, message: FAILED, error: { code: "honeypot" } };
  }

  const name = clip(formData.get("name"), 200);
  const email = clip(formData.get("email"), 320).toLowerCase();
  const destination = clip(formData.get("destination"), 200) || null;
  const notes = clip(formData.get("notes"), 4000) || null;
  const phone = clip(formData.get("phone"), 41) || null;
  // Only an explicit tick counts. The time it was given is set by the database.
  const smsConsent = formData.get("sms_consent") === "yes";

  const errors = {};
  if (!name) errors.name = "Please add your name.";
  if (!EMAIL.test(email)) errors.email = "Please add a valid email address.";
  if (phone && (phone.length > 40 || !PHONE.test(phone) || phone.replace(/\D/g, "").length < 7))
    errors.phone = "Please check the phone number, or leave it blank.";
  else if (smsConsent && !phone)
    errors.phone = "Add a phone number to receive texts, or untick the box below.";
  if (Object.keys(errors).length) {
    return { ok: false, errors, values: { name, email, destination, notes, phone, smsConsent } };
  }

  // Plain insert: no .select() / returning. Visitors have no SELECT grant,
  // so asking for the row back would fail even when the insert succeeded.
  let error;
  try {
    ({ error } = await supabase
      .from("membership_applications")
      .insert({ name, email, destination, notes, phone, sms_consent: smsConsent }));
  } catch (e) {
    error = { code: "network", message: e?.message ?? String(e) };
  }

  if (error) {
    console.error("applyForMembership", error.code, error.message);
    return {
      ok: false,
      message: FAILED,
      // Passed to the browser so the form can log it to the console.
      error: { code: error.code ?? null, message: error.message ?? null },
      values: { name, email, destination, notes, phone, smsConsent },
    };
  }
  return { ok: true };
}
