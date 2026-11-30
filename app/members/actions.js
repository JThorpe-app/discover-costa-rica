"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getServiceSupabase } from "@/lib/admin-auth";

/**
 * Magic-link sign-in for members. No passwords.
 *
 * A link is sent only when the email has a members row. Non-members get the
 * same reply as members, so the form cannot be used to find out who is a
 * member, and strangers cannot create accounts or use up the email quota.
 *
 * A member without an account gets one here (service role), already
 * confirmed and with no password, so the only way in is a magic link sent
 * to that inbox. Migration 010 links the account to the members row.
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
      .select("id, auth_user_id")
      .ilike("email", likeExact(email))
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!member) return SENT; // Same reply as a member; nothing sent.

    if (!member.auth_user_id) {
      const { error: createError } = await service.auth.admin.createUser({
        email,
        email_confirm: true,
      });
      // An existing account is fine: the magic link below signs it in.
      if (createError && !/already|exists|registered/i.test(createError.message)) throw createError;
    }

    const origin = (await headers()).get("origin") ?? "";
    const anon = createPlainClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      { auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" } }
    );
    const { error: sendError } = await anon.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${origin}/members` },
    });
    if (sendError) throw sendError;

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
