"use server";

import { supabase } from "@/lib/destinations";

/**
 * Writes one row to membership_applications with the anon key. RLS allows
 * insert only, with status pinned to 'new'; nothing can be read back.
 * No payment here — applications are reviewed and a link is sent by hand.
 */

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const clip = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function applyForMembership(_prev, formData) {
  // Honeypot: real visitors never see or fill this field.
  if (clip(formData.get("company"), 200)) return { ok: true };

  const name = clip(formData.get("name"), 200);
  const email = clip(formData.get("email"), 320).toLowerCase();
  const destination = clip(formData.get("destination"), 200) || null;
  const notes = clip(formData.get("notes"), 4000) || null;

  const errors = {};
  if (!name) errors.name = "Please add your name.";
  if (!EMAIL.test(email)) errors.email = "Please add a valid email address.";
  if (Object.keys(errors).length) {
    return { ok: false, errors, values: { name, email, destination, notes } };
  }

  const { error } = await supabase
    .from("membership_applications")
    .insert({ name, email, destination, notes });

  if (error) {
    console.error("applyForMembership", error.code, error.message);
    return {
      ok: false,
      message: "Your application didn’t go through. Please try again in a moment.",
      values: { name, email, destination, notes },
    };
  }
  return { ok: true };
}
