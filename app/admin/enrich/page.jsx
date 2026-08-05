"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Loader2, LogOut, Play, CheckCircle2, AlertTriangle, XCircle, Sparkles } from "lucide-react";

/**
 * app/admin/enrich/page.jsx — Hotel content enrichment
 *
 * Drives the three-stage pipeline behind one admin UI. Each stage posts to
 * its own admin-only API route (app/api/enrich/*), which processes one
 * bounded batch and returns `remaining`. This page loops those batches until
 * `remaining` hits 0, showing live progress — the same batching the CLI
 * scripts get, because both call the same lib/enrich/* implementation.
 *
 * Dry run is the default: nothing is written until you switch a stage to
 * Apply. Every stage refuses to overwrite non-empty or locked columns.
 */

const STAGES = [
  {
    key: "places",
    title: "Stage 1 · Google Places",
    endpoint: "/api/enrich/places",
    blurb:
      "Match each hotel to Google Places by name + city and fill contact & location fields — website, phone, address, coordinates, Google rating. Ambiguous matches are logged, never written.",
  },
  {
    key: "facts",
    title: "Stage 2 · Website facts",
    endpoint: "/api/enrich/facts",
    blurb:
      "For hotels with a website, fetch the site (respecting robots.txt) and extract structured facts — check-in/out, room & dining types, parking, pet policy, setting, adults-only, spa. The page text is hashed for change-detection and then discarded; it is never stored.",
  },
  {
    key: "descriptions",
    title: "Stage 3 · Descriptions",
    endpoint: "/api/enrich/descriptions",
    blurb:
      "Write original short & long descriptions and a meta description from the verified facts already in the database. This stage never sees website text — only database columns — so it cannot copy marketing copy.",
  },
];

const DESTINATIONS = [{ slug: "manuel-antonio", label: "Manuel Antonio" }];

export default function EnrichPage() {
  const [destination, setDestination] = useState("manuel-antonio");
  const [state, setState] = useState(() => Object.fromEntries(STAGES.map((s) => [s.key, blankStage()])));

  const patch = (key, next) => setState((prev) => ({ ...prev, [key]: { ...prev[key], ...next } }));

  async function runStage(stage) {
    const cur = state[stage.key];
    const dryRun = cur.dryRun;
    const force = cur.force;

    patch(stage.key, { running: true, error: null, done: false, stats: {}, report: [], checkedTotal: 0, remaining: null });

    let checkedTotal = 0;
    let stats = {};
    let report = [];
    let offset = 0; // positional cursor — advances by nextOffset regardless of writes

    try {
      for (let i = 0; i < 1000; i++) {
        const res = await fetch(stage.endpoint, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destinationSlug: destination, dryRun, force, offset }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          patch(stage.key, { running: false, error: json.error ?? `Request failed (${res.status})` });
          return;
        }

        checkedTotal += json.checked ?? 0;
        stats = addStats(stats, json.stats ?? {});
        report = report.concat(json.report ?? []).slice(-300);
        patch(stage.key, { checkedTotal, remaining: json.remaining, stats, report });

        // Advance the cursor. If it didn't move, the window was empty — stop.
        const prev = offset;
        offset = json.nextOffset ?? offset + (json.checked ?? 0);
        if (offset <= prev) break;
        if ((json.remaining ?? 0) <= 0) break;
      }
      patch(stage.key, { running: false, done: true });
    } catch (err) {
      patch(stage.key, { running: false, error: err.message });
    }
  }

  return (
    <main className="min-h-screen bg-sand py-12">
      <div className="mx-auto w-[min(100%-3rem,78rem)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="flex items-center gap-3 font-display text-[2.6rem] font-normal tracking-[-0.02em] text-[#0B1F35]">
            <Sparkles size={30} className="text-[#84B53F]" /> Content Enrichment
          </h1>
          <button
            onClick={async () => {
              await createClient().auth.signOut();
              window.location.assign("/login");
            }}
            className="inline-flex h-11 items-center gap-2 rounded-xl border-[1.5px] border-ink/10 px-5 text-[0.78rem] font-semibold uppercase tracking-[0.09em] text-[#0B1F35] transition-colors hover:border-[#84B53F] hover:text-[#84B53F]"
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
        <p className="mb-8 mt-2 max-w-[68ch] leading-relaxed text-ink/55">
          Three stages, run in order. Each processes hotels in batches and never overwrites a value that
          already exists or a column locked by an editor. Runs are dry by default — switch a stage to
          Apply to write.
        </p>

        <div className="mb-8 flex flex-wrap items-end gap-4">
          <div className="basis-72">
            <label className="mb-2 block text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-ink/45">
              Destination
            </label>
            <select
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              className="h-12 w-full rounded-xl border-[1.5px] border-ink/10 bg-white px-4 focus:border-[#84B53F] focus:outline-none"
            >
              {DESTINATIONS.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {STAGES.map((stage) => (
          <StagePanel
            key={stage.key}
            stage={stage}
            st={state[stage.key]}
            onToggle={(field) => patch(stage.key, { [field]: !state[stage.key][field] })}
            onRun={() => runStage(stage)}
          />
        ))}
      </div>
    </main>
  );
}

function blankStage() {
  return { dryRun: true, force: false, running: false, done: false, error: null, checkedTotal: 0, remaining: null, stats: {}, report: [] };
}

function addStats(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) if (typeof v === "number") out[k] = (out[k] ?? 0) + v;
  return out;
}

const STAT_LABELS = {
  matched: "Matched", fieldsFilled: "Fields filled", alreadyComplete: "Already complete",
  lowConfidence: "Low confidence", ambiguous: "Ambiguous", noMatch: "No match",
  extracted: "Extracted", unchanged: "Unchanged", noFacts: "No facts", blocked: "Blocked (robots)",
  fetchErrors: "Fetch errors", generated: "Generated", insufficient: "Insufficient facts", errors: "Errors",
  skipped: "Skipped (already done)",
};

function StagePanel({ stage, st, onToggle, onRun }) {
  return (
    <section className="mb-6 rounded-[24px] bg-white p-8 shadow-[0_2px_10px_rgba(7,27,41,.06)]">
      <h2 className="font-display text-[1.35rem] font-normal text-[#0B1F35]">{stage.title}</h2>
      <p className="mb-6 mt-1 max-w-[72ch] text-[0.88rem] leading-relaxed text-ink/50">{stage.blurb}</p>

      <div className="flex flex-wrap items-center gap-4">
        <button
          onClick={onRun}
          disabled={st.running}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#84B53F] px-6 text-[0.82rem] font-semibold uppercase tracking-[0.08em] text-white transition-all hover:bg-[#92C84A] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {st.running ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Running…
            </>
          ) : (
            <>
              <Play size={15} /> {st.dryRun ? "Dry run" : "Apply"}
            </>
          )}
        </button>

        <Toggle checked={!st.dryRun} disabled={st.running} onChange={() => onToggle("dryRun")} label="Write to database" />
        <Toggle checked={st.force} disabled={st.running} onChange={() => onToggle("force")} label="Force re-check" />

        {st.remaining != null && (
          <span className="text-[0.85rem] text-ink/50">
            {st.checkedTotal} checked{st.remaining > 0 ? ` · ${st.remaining} remaining` : st.done ? " · complete" : ""}
          </span>
        )}
      </div>

      {st.error && (
        <div className="mt-5">
          <Issue tone="err" message={st.error} />
        </div>
      )}

      {Object.keys(st.stats).length > 0 && (
        <div className="mt-6 flex flex-wrap gap-8 border-t border-ink/10 pt-5">
          {Object.entries(st.stats)
            .filter(([, v]) => typeof v === "number")
            .map(([k, v]) => (
              <div key={k}>
                <b className="block font-display text-[1.35rem] font-normal text-[#0B1F35]">{v}</b>
                <span className="text-[0.7rem] uppercase tracking-[0.13em] text-ink/40">{STAT_LABELS[k] ?? k}</span>
              </div>
            ))}
        </div>
      )}

      {st.report.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-ink/45">
            Skipped / needs review ({st.report.length})
          </p>
          <div className="max-h-72 overflow-auto rounded-xl border border-ink/10">
            {st.report.map((r, i) => (
              <div key={i} className="flex gap-3 border-b border-ink/5 px-4 py-2 text-[0.82rem] last:border-0">
                <span className="w-36 shrink-0 font-semibold text-[#7A5210]">{r.status}</span>
                <span className="w-40 shrink-0 truncate text-[#0B1F35]" title={r.name}>{r.name}</span>
                <span className="text-ink/55">{r.reason}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {st.dryRun && !st.running && (
        <p className="mt-4 text-[0.8rem] text-ink/45">
          Dry run — nothing was written. Turn on “Write to database” to apply.
        </p>
      )}
    </section>
  );
}

function Toggle({ checked, disabled, onChange, label }) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={disabled}
      className={`inline-flex items-center gap-2 rounded-xl border-[1.5px] px-4 py-2.5 text-[0.78rem] font-semibold transition-colors disabled:opacity-40 ${
        checked ? "border-[#84B53F] bg-[#84B53F]/10 text-[#4D6B23]" : "border-ink/10 text-ink/55"
      }`}
    >
      <span className={`grid h-4 w-4 place-items-center rounded ${checked ? "bg-[#84B53F] text-white" : "bg-ink/10"}`}>
        {checked ? <CheckCircle2 size={12} /> : null}
      </span>
      {label}
    </button>
  );
}

const ISSUE_TONES = {
  err: { cls: "bg-[#B3261E]/[0.07] text-[#7D1A15]", Icon: XCircle },
  warn: { cls: "bg-[#B77A1C]/[0.09] text-[#7A5210]", Icon: AlertTriangle },
  good: { cls: "bg-[#84B53F]/[0.11] text-[#42601C]", Icon: CheckCircle2 },
};
function Issue({ tone, message }) {
  const { cls, Icon } = ISSUE_TONES[tone];
  return (
    <div className={`mb-2.5 flex gap-3 rounded-xl px-4 py-3 text-[0.88rem] leading-relaxed ${cls}`}>
      <Icon size={18} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </div>
  );
}
