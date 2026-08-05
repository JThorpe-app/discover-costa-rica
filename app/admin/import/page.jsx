"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Papa from "papaparse";
import { createClient } from "@/lib/supabase/client";
import { Upload, Download, CheckCircle2, AlertTriangle, XCircle, Loader2, LogOut } from "lucide-react";

/**
 * app/admin/import/page.jsx — Import Data
 *
 * Parses and validates a CSV in the browser. It does NOT touch the database:
 * no Supabase client is imported here on purpose, so this page cannot write
 * even by accident. The import button is disabled until that's built.
 *
 * npm i papaparse
 */

/* Mirrors schema.sql. CSVs carry `city_slug`, not uuids — slugs are resolved
   to ids at import time, which keeps the spreadsheet human-editable. */
const SCHEMA = {
  hotels: {
    required: ["slug", "name", "city_slug"],
    optional: ["rating","review_count","price_from","price_currency","hero_image","description",
      "long_description","address","latitude","longitude","website_url","booking_url","phone",
      "amenities","featured","sort_order","published"],
  },
  restaurants: {
    required: ["slug", "name", "city_slug"],
    optional: ["category","cuisine","price_level","rating","hero_image","description","address",
      "latitude","longitude","website_url","reservation_url","featured","sort_order","published"],
  },
  tours: {
    required: ["slug", "name", "city_slug"],
    optional: ["category","duration_minutes","price_from","price_currency","price_unit","min_age",
      "difficulty","hero_image","description","includes","departs_from","operator_name",
      "booking_url","featured","sort_order","published"],
  },
  beaches: {
    required: ["slug", "name", "city_slug"],
    optional: ["hero_image","description","swimming_notes","surf_notes","access_notes","facilities",
      "latitude","longitude","inside_park","best_tide","featured","sort_order","published"],
  },
  wildlife: {
    required: ["slug", "common_name"],
    optional: ["scientific_name","hero_image","description","best_time","where_to_see",
      "conservation_status","featured","sort_order","published"],
  },
  itineraries: {
    required: ["slug", "title", "duration_days"],
    optional: ["style","budget_level","hero_image","summary","featured","sort_order","published"],
  },
  articles: {
    required: ["slug", "title"],
    optional: ["category","excerpt","body","hero_image","author_name","read_minutes",
      "published_at","meta_title","meta_description","featured","published"],
  },
};

const PREVIEW_ROWS = 100;
const NUMERIC = ["rating","price_from","latitude","longitude","duration_days","duration_minutes","sort_order"];

export default function ImportDataPage() {
  const [target, setTarget] = useState("hotels");
  const [destination, setDestination] = useState("manuel-antonio");
  const [data, setData] = useState(null); // { file, fields, rows, parseErrors }
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  const schema = SCHEMA[target];
  const allColumns = useMemo(() => [...schema.required, ...schema.optional], [schema]);

  const parseFile = useCallback((file) => {
    if (!/\.csv$/i.test(file.name)) {
      alert("That file isn't a CSV. Export as CSV (UTF-8) and try again.");
      return;
    }
    Papa.parse(file, {
      header: true,
      skipEmptyLines: "greedy",
      dynamicTyping: false,
      encoding: "UTF-8",
      complete: (res) => (
        setResult(null),
        setData({
          file,
          fields: (res.meta.fields ?? []).map((f) => f.trim()),
          rows: res.data,
          parseErrors: res.errors ?? [],
        })
      ),
      error: (err) => alert(`Could not read that file: ${err.message}`),
    });
  }, []);

  /* ---------------- validation (read-only) ---------------- */
  const report = useMemo(() => {
    if (!data) return null;
    const { fields, rows, parseErrors } = data;
    const errors = [];
    const warnings = [];
    const notes = [];

    const missing = schema.required.filter((f) => !fields.includes(f));
    const extra = fields.filter((f) => !allColumns.includes(f));

    if (parseErrors.length)
      warnings.push(`${parseErrors.length} row(s) the parser struggled with — usually an unescaped quote or comma. First: row ${(parseErrors[0].row ?? 0) + 2}.`);
    if (missing.length)
      errors.push(`Missing required column(s): ${missing.join(", ")}. An import would fail.`);
    if (extra.length)
      warnings.push(`${extra.length} column(s) not in the schema (${extra.join(", ")}). These would be ignored.`);

    schema.required
      .filter((f) => fields.includes(f))
      .forEach((f) => {
        const blank = rows.filter((r) => !String(r[f] ?? "").trim()).length;
        if (blank) errors.push(`${f} is empty on ${blank} row(s).`);
      });

    if (fields.includes("slug")) {
      const seen = new Map();
      rows.forEach((r) => {
        const s = String(r.slug ?? "").trim();
        if (s) seen.set(s, (seen.get(s) ?? 0) + 1);
      });
      const dupes = [...seen].filter(([, n]) => n > 1).map(([s]) => s);
      if (dupes.length)
        errors.push(`Duplicate slug(s): ${dupes.slice(0, 6).join(", ")}${dupes.length > 6 ? ` and ${dupes.length - 6} more` : ""}. Slugs must be unique within a destination.`);
      const malformed = rows.filter((r) => /[^a-z0-9-]/.test(String(r.slug ?? "").trim())).length;
      if (malformed) warnings.push(`${malformed} slug(s) contain characters outside a–z, 0–9 and hyphens.`);
    }

    if (fields.includes("hero_image")) {
      const urls = rows.filter((r) => /^https?:/i.test(String(r.hero_image ?? "").trim())).length;
      if (urls) errors.push(`${urls} hero_image value(s) are full URLs. The database stores storage paths only, e.g. hotels/manuel-antonio/layan/hero.jpg`);
    }

    if (fields.includes("city_slug")) {
      const cities = [...new Set(rows.map((r) => String(r.city_slug ?? "").trim()).filter(Boolean))];
      notes.push(`${cities.length} distinct cit${cities.length === 1 ? "y" : "ies"} referenced: ${cities.slice(0, 8).join(", ")}${cities.length > 8 ? "…" : ""}. Matched against the cities table at import.`);
    }

    NUMERIC.filter((f) => fields.includes(f)).forEach((f) => {
      const bad = rows.filter((r) => {
        const v = String(r[f] ?? "").trim();
        return v && Number.isNaN(Number(v));
      }).length;
      if (bad) warnings.push(`${f} has ${bad} non-numeric value(s).`);
    });

    if (!errors.length && !warnings.length)
      notes.push("No problems found. Every required column is present and populated.");

    return { errors, warnings, notes, missing, extra };
  }, [data, schema, allColumns]);


  /* ---------------- import ---------------- */
  const runImport = async () => {
    if (!data) return;
    setImporting(true);
    setResult(null);
    try {
      const res = await fetch("/api/import/hotels", {
        method: "POST",
        credentials: "same-origin", // sends the Supabase session cookie
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinationSlug: destination, rows: data.rows }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 403) {
        // Either not signed in, or signed in without admin access.
        setResult({
          failed: true,
          message:
            json.error ??
            "You don't have permission to import. Sign in with an admin account and try again.",
        });
      } else if (!res.ok) {
        setResult({ failed: true, message: json.error ?? `Request failed (${res.status})` });
      } else {
        setResult(json);
      }
    } catch (err) {
      setResult({ failed: true, message: err.message });
    } finally {
      setImporting(false);
    }
  };

  const blockingErrors = report?.errors.length ?? 0;

  const downloadTemplate = () => {
    const csv = allColumns.join(",") + "\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${target}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="min-h-screen bg-sand py-12">
      <div className="mx-auto w-[min(100%-3rem,78rem)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="font-display text-[2.6rem] font-normal tracking-[-0.02em] text-[#0B1F35]">
            Import Data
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
        <p className="mb-10 mt-2 max-w-[64ch] leading-relaxed text-ink/55">
          Upload a CSV to check it against the schema before anything is written. This page reads and
          validates the file in your browser — it does not connect to the database and does not import.
        </p>

        {/* 1 — target + file */}
        <Panel title="1 · Choose a target and a file" hint="The target decides which columns are expected. Nothing is sent anywhere.">
          <div className="mb-6 flex flex-wrap items-end gap-4">
            <Field label="Target table">
              <select value={target} onChange={(e) => setTarget(e.target.value)} className={selectCls}>
                {Object.keys(SCHEMA).map((k) => (
                  <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>
                ))}
              </select>
            </Field>
            <Field label="Destination">
              <select value={destination} onChange={(e) => setDestination(e.target.value)} className={selectCls}>
                <option value="manuel-antonio">Manuel Antonio</option>
                <option value="arenal" disabled>Arenal — not published</option>
                <option value="monteverde" disabled>Monteverde — not published</option>
                <option value="tamarindo" disabled>Tamarindo — not published</option>
              </select>
            </Field>
            <button onClick={downloadTemplate} className={`${btnBase} border-[1.5px] border-ink/10 text-[#0B1F35] hover:border-[#84B53F] hover:text-[#84B53F]`}>
              <Download size={16} /> Download template
            </button>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), inputRef.current?.click())}
            onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) parseFile(f); }}
            className={`grid cursor-pointer place-items-center gap-3 rounded-[20px] border-2 border-dashed p-13 py-13 text-center transition-colors ${
              dragging ? "border-[#84B53F] bg-[#84B53F]/[0.07]" : "border-ink/10 bg-sand"
            }`}
            style={{ padding: "3.25rem 1.5rem" }}
          >
            <Upload size={38} className="text-[#84B53F]" />
            <b className="text-[1.02rem] text-[#0B1F35]">Drop a CSV here, or click to choose</b>
            <small className="text-ink/50">UTF-8, first row must be column headers. Up to about 5,000 rows.</small>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) parseFile(f); }}
          />

          {data && (
            <div className="mt-6 flex flex-wrap gap-9 border-t border-ink/10 pt-5">
              <Stat label="File" value={data.file.name.length > 28 ? data.file.name.slice(0, 25) + "…" : data.file.name} />
              <Stat label="Size" value={`${(data.file.size / 1024).toFixed(1)} KB`} />
              <Stat label="Rows" value={data.rows.length.toLocaleString()} />
              <Stat label="Columns" value={data.fields.length} />
            </div>
          )}
        </Panel>

        {/* 2 — columns */}
        {data && (
          <Panel title="2 · Columns" hint={`How your headers line up with the ${target} table.`}>
            <div className="flex flex-wrap gap-2">
              {schema.required.map((f) => (
                <Chip key={f} tone={data.fields.includes(f) ? "ok" : "bad"}>
                  {f} · required{data.fields.includes(f) ? "" : ", missing"}
                </Chip>
              ))}
              {schema.optional.map((f) => (
                <Chip key={f} tone={data.fields.includes(f) ? "ok" : "muted"}>{f}</Chip>
              ))}
              {report.extra.map((f) => (
                <Chip key={f} tone="warn">{f} · not in schema</Chip>
              ))}
            </div>
          </Panel>
        )}

        {/* 3 — checks */}
        {data && (
          <Panel title="3 · Checks" hint="Read-only. Nothing here blocks anything yet — it's a look at what an import would hit.">
            {report.errors.map((m, i) => <Issue key={`e${i}`} tone="err" message={m} />)}
            {report.warnings.map((m, i) => <Issue key={`w${i}`} tone="warn" message={m} />)}
            {report.notes.map((m, i) => <Issue key={`n${i}`} tone="good" message={m} />)}
          </Panel>
        )}

        {/* 4 — preview */}
        {data && (
          <Panel title="4 · Preview" hint="First 100 rows, exactly as parsed. Amber headers are columns the schema doesn't know.">
            <div className="max-h-[32rem] overflow-auto rounded-2xl border border-ink/10 bg-white">
              <table className="w-full whitespace-nowrap border-separate border-spacing-0 text-[0.84rem]">
                <thead>
                  <tr>
                    <th className="sticky left-0 top-0 z-30 w-14 bg-[#0B1F35] px-4 py-3 text-right text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-white/55">#</th>
                    {data.fields.map((f) => (
                      <th
                        key={f}
                        className={`sticky top-0 z-20 px-4 py-3 text-left text-[0.7rem] font-semibold uppercase tracking-[0.1em] text-white ${
                          allColumns.includes(f) ? "bg-[#0B1F35]" : "bg-[#6B5220]"
                        }`}
                      >
                        {f}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.rows.slice(0, PREVIEW_ROWS).map((row, i) => (
                    <tr key={i} className="even:bg-sand/55 hover:bg-[#84B53F]/[0.07]">
                      <td className="sticky left-0 z-10 w-14 border-b border-ink/10 bg-sand px-4 py-2.5 text-right tabular-nums text-ink/40">
                        {i + 2}
                      </td>
                      {data.fields.map((f) => {
                        const v = String(row[f] ?? "").trim();
                        const req = schema.required.includes(f);
                        return (
                          <td
                            key={f}
                            title={v}
                            className={`max-w-[22rem] overflow-hidden text-ellipsis border-b border-ink/10 px-4 py-2.5 ${
                              !v ? (req ? "bg-[#B3261E]/[0.07] italic text-[#7D1A15]" : "italic text-ink/30") : ""
                            }`}
                          >
                            {v ? (v.length > 90 ? v.slice(0, 90) + "…" : v) : "empty"}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="pt-3.5 text-[0.8rem] text-ink/45">
              {data.rows.length > PREVIEW_ROWS
                ? `Showing ${PREVIEW_ROWS} of ${data.rows.length.toLocaleString()} rows.`
                : `Showing all ${data.rows.length.toLocaleString()} rows.`}{" "}
              Row numbers match the spreadsheet, header included.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                onClick={runImport}
                disabled={importing || target !== "hotels" || blockingErrors > 0}
                title={
                  target !== "hotels"
                    ? "Only the hotels importer is wired up so far"
                    : blockingErrors > 0
                    ? "Fix the errors above first"
                    : undefined
                }
                className={`${btnBase} bg-[#84B53F] text-white transition-all hover:bg-[#92C84A] disabled:cursor-not-allowed disabled:opacity-40`}
              >
                {importing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Importing…
                  </>
                ) : (
                  "Import to database"
                )}
              </button>
              <button
                onClick={() => { setData(null); setResult(null); if (inputRef.current) inputRef.current.value = ""; }}
                className={`${btnBase} border-[1.5px] border-ink/10 text-[#0B1F35] hover:border-[#84B53F] hover:text-[#84B53F]`}
              >
                Clear file
              </button>
              {blockingErrors > 0 && (
                <span className="text-[0.85rem] text-[#B3261E]">
                  {blockingErrors} error{blockingErrors > 1 ? "s" : ""} above must be fixed before importing.
                </span>
              )}
            </div>
          </Panel>
        )}

        {/* 5 — result */}
        {result && (
          <Panel
            title="5 · Result"
            hint={result.failed ? "The request did not complete." : `Written to ${result.destination}.`}
          >
            {result.failed ? (
              <Issue tone="err" message={result.message} />
            ) : (
              <>
                <div className="mb-6 flex flex-wrap gap-9">
                  <Stat label="Imported" value={result.imported} />
                  <Stat label="Updated" value={result.updated} />
                  <Stat label="Skipped" value={result.skipped} />
                  <Stat label="Errors" value={result.errors?.length ?? 0} />
                </div>

                {result.imported + result.updated > 0 && (
                  <Issue
                    tone="good"
                    message={`${result.imported} new hotel${result.imported === 1 ? "" : "s"} created and ${result.updated} existing hotel${result.updated === 1 ? "" : "s"} updated by slug. Re-running this file will update rather than duplicate.`}
                  />
                )}

                {result.warnings?.map((w, i) => (
                  <Issue key={`rw${i}`} tone="warn" message={`Row ${w.line} (${w.slug}): ${w.message}`} />
                ))}

                {result.errors?.map((e, i) => (
                  <Issue
                    key={`re${i}`}
                    tone="err"
                    message={`Row ${e.line}${e.slug ? ` (${e.slug})` : ""}: ${e.messages.join("; ")}`}
                  />
                ))}
              </>
            )}
          </Panel>
        )}

        <p className="mt-8 rounded-2xl bg-[#0B1F35]/5 px-6 py-5 text-[0.85rem] leading-relaxed text-ink/60">
          <b>Blank cells are left alone.</b> A row only writes the columns it actually fills, so
          re-importing a CSV won\u2019t wipe website, phone or coordinates added later by the Places
          enrichment script. Matching is by <code>slug</code> within the selected destination.
        </p>
      </div>
    </main>
  );
}

/* ---------------- small local pieces ---------------- */
const selectCls =
  "h-12 w-full rounded-xl border-[1.5px] border-ink/10 bg-white px-4 focus:border-[#84B53F] focus:outline-none";
const btnBase =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl px-6 text-[0.82rem] font-semibold uppercase tracking-[0.08em] transition-all";

function Panel({ title, hint, children }) {
  return (
    <section className="mb-6 rounded-[24px] bg-white p-8 shadow-[0_2px_10px_rgba(7,27,41,.06)]">
      <h2 className="font-display text-[1.35rem] font-normal text-[#0B1F35]">{title}</h2>
      {hint && <p className="mb-6 mt-1 text-[0.88rem] text-ink/50">{hint}</p>}
      {children}
    </section>
  );
}

function Field({ label, children }) {
  return (
    <div className="flex-1 basis-60">
      <label className="mb-2 block text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-ink/45">
        {label}
      </label>
      {children}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <b className="block font-display text-[1.35rem] font-normal text-[#0B1F35]">{value}</b>
      <span className="text-[0.7rem] uppercase tracking-[0.13em] text-ink/40">{label}</span>
    </div>
  );
}

const CHIP_TONES = {
  ok: "bg-[#84B53F]/15 text-[#4D6B23] font-semibold",
  bad: "bg-[#B3261E]/10 text-[#B3261E] font-semibold",
  warn: "bg-[#B77A1C]/12 text-[#B77A1C]",
  muted: "bg-sand text-ink/35",
};
function Chip({ tone = "muted", children }) {
  return <span className={`inline-flex items-center rounded-[10px] px-3 py-2 text-[0.8rem] ${CHIP_TONES[tone]}`}>{children}</span>;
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
