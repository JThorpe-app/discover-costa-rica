"use client";

import { useEffect } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { applyForMembership } from "@/app/membership/actions";

const field =
  "mt-2 block w-full rounded-tile border-[1.5px] border-ink/15 bg-white px-4 py-3.5 text-[1rem] text-ink outline-none transition-colors focus:border-green";
const label = "block text-[0.78rem] font-semibold uppercase tracking-[0.12em] text-navy";

export default function MembershipApplyForm({ destinations = [] }) {
  const [state, action] = useFormState(applyForMembership, null);

  // Surface a failed insert in the browser console as well as on the page.
  useEffect(() => {
    if (state?.error) console.error("Membership application failed:", state.error);
  }, [state]);

  if (state?.ok === true) {
    return (
      <div role="status" className="rounded-card bg-white p-10 text-center shadow-soft">
        <h3 className="font-display text-h3 font-normal text-navy">Application received</h3>
        <p className="mx-auto mt-4 max-w-[46ch] leading-relaxed text-ink/60">
          We review each one and reply by email. If you’re offered a place, the email
          includes a link to complete your membership.
        </p>
      </div>
    );
  }

  const v = state?.values ?? {};
  const e = state?.errors ?? {};

  return (
    <form action={action} noValidate className="rounded-card bg-white p-[clamp(1.5rem,4vw,2.5rem)] shadow-soft">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div>
          <label htmlFor="ma-name" className={label}>Name</label>
          <input id="ma-name" name="name" required autoComplete="name" defaultValue={v.name}
            aria-invalid={!!e.name} aria-describedby={e.name ? "ma-name-err" : undefined} className={field} />
          {e.name && <p id="ma-name-err" className="mt-2 text-[0.85rem] text-[#b42318]">{e.name}</p>}
        </div>
        <div>
          <label htmlFor="ma-email" className={label}>Email</label>
          <input id="ma-email" name="email" type="email" required autoComplete="email" defaultValue={v.email}
            aria-invalid={!!e.email} aria-describedby={e.email ? "ma-email-err" : undefined} className={field} />
          {e.email && <p id="ma-email-err" className="mt-2 text-[0.85rem] text-[#b42318]">{e.email}</p>}
        </div>
      </div>

      <div className="mt-6">
        <label htmlFor="ma-phone" className={label}>
          Phone <span className="font-normal normal-case tracking-normal text-ink/45">(optional)</span>
        </label>
        <input id="ma-phone" name="phone" type="tel" autoComplete="tel" maxLength={40} defaultValue={v.phone ?? ""}
          aria-invalid={!!e.phone} aria-describedby={e.phone ? "ma-phone-err" : undefined} className={field} />
        {e.phone && <p id="ma-phone-err" className="mt-2 text-[0.85rem] text-[#b42318]">{e.phone}</p>}
      </div>

      <div className="mt-6">
        <label htmlFor="ma-destination" className={label}>Destination</label>
        <input id="ma-destination" name="destination" list="ma-destinations" defaultValue={v.destination ?? ""}
          placeholder="Where in Costa Rica?" className={field} />
        <datalist id="ma-destinations">
          {destinations.map((d) => <option key={d} value={d} />)}
          <option value="Not sure yet" />
        </datalist>
      </div>

      <div className="mt-6">
        <label htmlFor="ma-notes" className={label}>Notes</label>
        <textarea id="ma-notes" name="notes" rows={5} defaultValue={v.notes ?? ""}
          placeholder="When you’d like to travel, who’s coming, anything we should know."
          className={`${field} resize-y`} />
      </div>

      {/* SMS consent: unchecked by default and never required. After a
          failed submit it keeps only what the applicant ticked. */}
      <div className="mt-6 flex items-start gap-3">
        <input id="ma-sms" name="sms_consent" type="checkbox" value="yes" defaultChecked={v.smsConsent === true}
          className="mt-[0.2rem] h-5 w-5 shrink-0 accent-green" />
        <label htmlFor="ma-sms" className="text-[0.9rem] leading-relaxed text-ink/70">
          I agree to receive automated text messages from Three Keys at the number provided about my trips. Consent is not a condition of membership. Message and data rates may apply. Reply STOP to unsubscribe.
        </label>
      </div>

      {/* Honeypot — hidden from people and screen readers. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="ma-hp">Leave this field empty</label>
        <input id="ma-hp" name="ma_hp" tabIndex={-1} autoComplete="off" />
      </div>

      {state?.message && (
        <p role="alert" className="mt-6 rounded-tile bg-sand px-4 py-3 text-[0.95rem] text-ink/75">{state.message}</p>
      )}

      <Submit />
      <p className="mt-4 text-center text-[0.85rem] text-ink/45">
        No payment is taken here. Accepted members receive a payment link by email.
      </p>
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
      className="mt-8 inline-flex h-[64px] w-full items-center justify-center rounded-tile bg-charcoal text-[0.88rem] font-semibold uppercase tracking-[0.09em] text-gold transition-all hover:-translate-y-0.5 disabled:translate-y-0 disabled:opacity-60">
      {pending ? "Sending…" : "Apply for membership"}
    </button>
  );
}
