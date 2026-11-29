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
const clip = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function applyForMembership(_prev, formData) {
  // Honeypot: real visitors never see or fill this field.
  if (clip(formData.get("company"), 200)) return { ok: true };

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

  const { error } = await supabase
    .from("membership_applications")
    .insert({ name, email, destination, notes, phone, sms_consent: smsConsent });

  if (error) {
    console.error("applyForMembership", error.code, error.message);
    return {
      ok: false,
      message: "Your application didn’t go through. Please try again in a moment.",
      values: { name, email, destination, notes, phone, smsConsent },
    };
  }
  return { ok: true };
}
