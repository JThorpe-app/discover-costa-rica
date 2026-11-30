import { redirect } from "next/navigation";
import Link from "next/link";
import { getDestinationBySlug, getPublishedDestinations } from "@/lib/destinations";
import { createClient } from "@/lib/supabase/server";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import Markdown from "@/components/Markdown";
import TripRequestForm from "@/components/TripRequestForm";
import InstallPrompt from "@/components/InstallPrompt";
import { Container, SectionHead } from "@/components/ui";
import { signOutMember } from "@/app/members/actions";
import { STATUS_LABEL, emailContact, sortTrips, tripDates, whatsappContact } from "@/lib/members";

/**
 * /members — the signed-in member's trips, the playbook and how to reach us.
 *
 * Every read goes through the member's own session (anon key + RLS, see
 * migration 010): their own members row, their own trips without
 * internal_notes, the playbook only while active, and member_settings.
 * Records are managed in the Supabase Table Editor.
 */

export const dynamic = "force-dynamic";

export default async function MembersPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/members/sign-in");

  const destinations = await getPublishedDestinations();
  const destination = await getDestinationBySlug(destinations[0]?.slug ?? "manuel-antonio");

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("id, name, status, renews_on")
    .maybeSingle();

  let body;
  if (memberError) {
    console.error("members page: member", memberError.code, memberError.message);
    body = <Problem />;
  } else if (!member) {
    body = <NotAMember email={user.email} />;
  } else {
    const active = member.status === "active";
    const [trips, playbook, settings] = await Promise.all([
      // Explicit columns: members have no access to internal_notes.
      supabase.from("member_trips").select("id, title, starts_on, ends_on, status, itinerary_md"),
      active ? supabase.from("playbook").select("body_md").maybeSingle() : Promise.resolve({ data: null }),
      supabase.from("member_settings").select("key, value"),
    ]);
    for (const [name, r] of [["trips", trips], ["playbook", playbook], ["settings", settings]]) {
      if (r.error) console.error(`members page: ${name}`, r.error.code, r.error.message);
    }
    const setting = Object.fromEntries((settings.data ?? []).map((r) => [r.key, r.value]));
    body = trips.error ? <Problem /> : (
      <MemberView
        member={member}
        trips={sortTrips(trips.data ?? [])}
        playbook={active ? playbook.data?.body_md ?? "" : null}
        playbookFailed={active && !!playbook.error}
        whatsapp={whatsappContact(setting.whatsapp)}
        email={emailContact(setting.contact_email)}
      />
    );
  }

  return (
    <>
      <SiteHeader destination={destination} />
      <main className="pt-[var(--header-h)]">{body}</main>
      <SiteFooter destination={destination} />
    </>
  );
}

function MemberView({ member, trips, playbook, playbookFailed, whatsapp, email }) {
  const firstName = member.name.trim().split(/\s+/)[0];
  return (
    <>
      <section className="bg-charcoal py-[clamp(3rem,6vw,5rem)] text-white">
        <Container className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <span className="text-[0.78rem] font-semibold uppercase tracking-[0.4em] text-gold">Three Keys</span>
            <h1 className="mt-3 font-display text-h2 font-normal">Welcome, {firstName}</h1>
          </div>
          <form action={signOutMember}>
            <button type="submit" className="text-[0.85rem] font-semibold uppercase tracking-[0.12em] text-white/70 underline-offset-4 hover:text-white hover:underline">
              Sign out
            </button>
          </form>
        </Container>
        {member.status === "lapsed" && (
          <Container>
            <p role="status" className="mt-8 rounded-tile border border-gold/40 bg-white/5 px-5 py-4 text-[0.95rem] leading-relaxed text-white/85">
              Your membership has lapsed. Your trips are still here; the playbook returns when you
              renew. Get in touch below to renew.
            </p>
          </Container>
        )}
        <Container>
          <InstallPrompt />
        </Container>
      </section>

      <section id="trips" className="bg-white py-section">
        <Container>
          <SectionHead eyebrow="Members" title="Your trips" />
          {trips.length ? (
            <div className="mx-auto grid max-w-[52rem] gap-7">
              {trips.map((t) => <Trip key={t.id} trip={t} />)}
            </div>
          ) : (
            <p className="mx-auto max-w-[52ch] text-center text-lede text-ink/60">
              No trips planned yet.{" "}
              <a href="#plan" className="text-green underline underline-offset-4">Tell us when you’re coming.</a>
            </p>
          )}
          <div id="plan" className="mx-auto mt-14 max-w-[52rem] scroll-mt-28">
            <TripRequestForm />
          </div>
        </Container>
      </section>

      {playbook !== null && (
        <section id="playbook" className="bg-sand py-section">
          <Container>
            <SectionHead eyebrow="Members" title="The playbook" />
            <div className="mx-auto max-w-[44rem] rounded-card bg-white p-[clamp(1.5rem,4vw,2.75rem)] shadow-soft">
              {playbookFailed ? (
                <p className="text-ink/60">The playbook couldn’t be loaded. Please refresh the page.</p>
              ) : playbook.trim() ? (
                <Markdown>{playbook}</Markdown>
              ) : (
                <p className="text-ink/60">The playbook is being written. Check back soon.</p>
              )}
            </div>
          </Container>
        </section>
      )}

      <section id="reach-us" className="bg-white py-section">
        <Container>
          <SectionHead eyebrow="Members" title="Reach us" />
          <dl className="mx-auto grid max-w-[36rem] gap-5 text-center">
            {whatsapp && (
              <div>
                <dt className="text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-ink/45">WhatsApp</dt>
                <dd className="mt-1 text-[1.2rem]">
                  <a href={whatsapp.href} target="_blank" rel="noopener noreferrer" className="text-navy underline-offset-4 hover:underline">
                    {whatsapp.display}
                  </a>
                </dd>
              </div>
            )}
            {email && (
              <div>
                <dt className="text-[0.78rem] font-semibold uppercase tracking-[0.14em] text-ink/45">Email</dt>
                <dd className="mt-1 text-[1.2rem]">
                  <a href={`mailto:${email}`} className="text-navy underline-offset-4 hover:underline">{email}</a>
                </dd>
              </div>
            )}
            {!whatsapp && !email && (
              <p className="text-ink/60">Contact details are being updated. Please reply to any of our emails in the meantime.</p>
            )}
          </dl>
        </Container>
      </section>
    </>
  );
}

function Trip({ trip }) {
  const dates = tripDates(trip.starts_on, trip.ends_on);
  const badge = {
    confirmed: "bg-green/15 text-[#3d5a1a]",
    planning: "bg-gold/20 text-[#6b5320]",
    past: "bg-ink/[0.06] text-ink/55",
  }[trip.status];
  return (
    <article className="rounded-card bg-white p-[clamp(1.5rem,4vw,2.5rem)] shadow-soft ring-1 ring-ink/[0.06]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-h3 font-normal text-navy">{trip.title}</h3>
          {dates && <p className="mt-1 text-[0.95rem] text-ink/55">{dates}</p>}
        </div>
        <span className={`rounded-full px-3 py-1 text-[0.72rem] font-semibold uppercase tracking-[0.12em] ${badge}`}>
          {STATUS_LABEL[trip.status] ?? trip.status}
        </span>
      </div>
      {trip.itinerary_md?.trim() && (
        <div className="mt-6 border-t border-ink/[0.08] pt-6">
          <Markdown>{trip.itinerary_md}</Markdown>
        </div>
      )}
    </article>
  );
}

function NotAMember({ email }) {
  return (
    <section className="bg-sand py-section">
      <Container>
        <div className="mx-auto max-w-[36rem] rounded-card bg-white p-10 text-center shadow-soft">
          <h1 className="font-display text-h3 font-normal text-navy">We don’t have a membership under this email</h1>
          <p className="mt-4 leading-relaxed text-ink/60">
            You’re signed in as <strong className="font-semibold text-ink">{email}</strong>. If you applied
            with a different address, sign out and use that one.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-6">
            <Link href="/membership" className="font-semibold text-green underline underline-offset-4">Apply for membership</Link>
            <form action={signOutMember}>
              <button type="submit" className="font-semibold text-ink/60 underline underline-offset-4">Sign out</button>
            </form>
          </div>
        </div>
      </Container>
    </section>
  );
}

function Problem() {
  return (
    <section className="bg-sand py-section">
      <Container>
        <div role="alert" className="mx-auto max-w-[36rem] rounded-card bg-white p-10 text-center shadow-soft">
          <h1 className="font-display text-h3 font-normal text-navy">Something went wrong</h1>
          <p className="mt-4 leading-relaxed text-ink/60">Your member page couldn’t be loaded. Please refresh in a moment.</p>
        </div>
      </Container>
    </section>
  );
}
