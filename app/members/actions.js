"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/admin-auth";
import { sendMagicLink } from "@/lib/member-invite";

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
const SENT = { ok: true };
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
    if (!member) return SENT; // Same reply as a member; nothing sent.

    await sendMagicLink(service, email, (await headers()).get("origin") ?? "");

    return SENT;
  } catch (e) {
    console.error("sendMemberLink", e?.code ?? e?.status ?? "", e?.message ?? e);
    return { ok: false, message: FAILED, email };
  }
}

export async function signOutMember() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/members/sign-in");
}
