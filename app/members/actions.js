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
