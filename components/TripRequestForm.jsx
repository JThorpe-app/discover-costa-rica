"use client";

import { useEffect, useMemo, useState } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { requestTrip } from "@/app/members/actions";
import {
  MONTHS, addDays, fromYmd, monthLabel, nightsBetween, nightsLabel, rangeLabel, toYmd,
} from "@/lib/trip-requests";

/**
 * "Tell us when you're coming" on /members.
 *
 * Two ways in: exact dates (arrival + departure) or "Dates not set yet"
 * (a month and year). Exact dates use react-day-picker's range calendar on
 * devices with a mouse or trackpad, and the browser's own date inputs on
 * touch devices, so iOS and Android show their native pickers. The native
 * inputs are also what renders before JavaScript loads.
 *
 * The form posts plain fields (mode, arrives_on/departs_on or travel_month,
 * notes); app/members/actions.js checks everything again on the server.
 */

const field =
  "mt-2 block w-full rounded-tile border-[1.5px] border-ink/15 bg-white px-4 py-3.5 text-[1rem] text-ink outline-none transition-colors focus:border-green";
const label = "block text-[0.78rem] font-semibold uppercase tracking-[0.12em] text-navy";

// Calendar colours: the site's green for the chosen days, navy for text.
const calendarVars = {
  "--rdp-accent-color": "#5e8a26",
  "--rdp-accent-background-color": "#eef5e3",
  "--rdp-today-color": "#0B1F35",
  "--rdp-day-height": "42px",
  "--rdp-day-width": "42px",
  "--rdp-day_button-height": "40px",
  "--rdp-day_button-width": "40px",
  "--rdp-months-gap": "2.5rem",
};

function useMedia(query, initial) {
  const [match, setMatch] = useState(initial);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

export default function TripRequestForm() {
  const [state, action] = useFormState(requestTrip, null);
  const [sent, setSent] = useState(null);
  useEffect(() => { if (state?.ok) setSent(state.summary); }, [state]);

  if (sent) {
    return (
      <div role="status" className="rounded-card bg-sand p-[clamp(1.5rem,4vw,2.5rem)] text-center">
        <h3 className="font-display text-h3 font-normal text-navy">Thank you, we have your dates</h3>
        <p className="mt-3 text-[1.05rem] text-ink/75">{sent}</p>
        <p className="mx-auto mt-3 max-w-[44ch] leading-relaxed text-ink/60">We’ll be in touch by email to start planning.</p>
        <button type="button" onClick={() => setSent(null)} className="mt-6 font-semibold text-green underline underline-offset-4">
          Send another trip
        </button>
      </div>
    );
  }
  // After "Send another" the fields mount fresh, so they start empty.
  return <RequestFields action={action} message={state?.ok === false ? state.message : null} />;
}

function RequestFields({ action, message }) {
  const [mode, setMode] = useState("dates");
  // Fine pointer = mouse/trackpad → calendar. Touch → native inputs. Starts
  // false so the server render (and no-JS) is the native inputs.
  const calendar = useMedia("(hover: hover) and (pointer: fine)", false);
  const wide = useMedia("(min-width: 768px)", true);

  const today = toYmd(new Date());
  const [arrives, setArrives] = useState("");
  const [departs, setDeparts] = useState("");

  const thisYear = new Date().getFullYear();
  const thisMonth = new Date().getMonth() + 1;
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const years = [thisYear, thisYear + 1, thisYear + 2];
  const monthPast = (y, m) => +y === thisYear && m < thisMonth;
  // Picking this year after a month that has passed clears the month.
  useEffect(() => { if (year && month && monthPast(year, +month)) setMonth(""); }, [year]); // eslint-disable-line react-hooks/exhaustive-deps

  const nights = arrives && departs && departs > arrives ? nightsBetween(arrives, departs) : 0;
  const ready = mode === "dates" ? nights > 0 : !!(year && month);

  return (
    <form action={action} className="rounded-card bg-white p-[clamp(1.5rem,4vw,2.5rem)] shadow-soft ring-1 ring-ink/[0.06]">
      <h3 className="font-display text-h3 font-normal text-navy">Tell us when you’re coming</h3>

      <fieldset className="mt-6">
        <legend className="sr-only">Do you know your dates?</legend>
        <div className="grid w-full grid-cols-2 rounded-full bg-sand p-1 sm:inline-grid sm:w-auto">
          {[["dates", "I know my dates"], ["month", "Dates not set yet"]].map(([value, text]) => (
            <label key={value}
              className={`cursor-pointer whitespace-nowrap rounded-full px-3 py-2 text-center text-[0.88rem] font-semibold sm:px-4 sm:text-[0.9rem] transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-green ${mode === value ? "bg-white text-navy shadow-sm" : "text-ink/55 hover:text-navy"}`}>
              <input type="radio" name="mode" value={value} checked={mode === value}
                onChange={() => setMode(value)} className="sr-only" />
              {text}
            </label>
          ))}
        </div>
      </fieldset>

      {mode === "dates" ? (
        <div className="mt-6">
          {calendar ? (
            <>
              <DayPicker
                mode="range"
                numberOfMonths={wide ? 2 : 1}
                selected={{ from: fromYmd(arrives) ?? undefined, to: fromYmd(departs) ?? undefined }}
                onSelect={(r) => {
                  const from = r?.from ? toYmd(r.from) : "";
                  const to = r?.to ? toYmd(r.to) : "";
                  setArrives(from);
                  setDeparts(to && to > from ? to : "");
                }}
                min={1}
                excludeDisabled
                disabled={{ before: fromYmd(today) }}
                startMonth={fromYmd(today)}
                endMonth={new Date(thisYear + 3, 11)}
                style={calendarVars}
                className="text-navy"
              />
              <input type="hidden" name="arrives_on" value={arrives} />
              <input type="hidden" name="departs_on" value={departs} />
              <p id="tr-status" aria-live="polite" className="mt-4 min-h-[1.5rem] text-[0.95rem] text-ink/70">
                {nights > 0 ? (
                  <>
                    <span className="font-semibold text-navy">{rangeLabel(arrives, departs)}</span>
                    {" · "}{nightsLabel(nights)}
                    <button type="button" onClick={() => { setArrives(""); setDeparts(""); }}
                      className="ml-4 text-[0.85rem] text-ink/50 underline underline-offset-4 hover:text-navy">Clear</button>
                  </>
                ) : arrives ? "Now choose your departure date." : "Choose your arrival date, then your departure date."}
              </p>
            </>
          ) : (
            <>
              {/* Stacked on phones: side by side, the native field clips the year. */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="tr-arrives" className={label}>Arrival</label>
                  <input id="tr-arrives" name="arrives_on" type="date" required min={today} value={arrives}
                    onChange={(e) => {
                      const v = e.target.value;
                      setArrives(v);
                      if (departs && v && departs <= v) setDeparts("");
                    }}
                    className={field} />
                </div>
                <div>
                  <label htmlFor="tr-departs" className={label}>Departure</label>
                  <input id="tr-departs" name="departs_on" type="date" required
                    min={arrives ? addDays(arrives, 1) : addDays(today, 1)} value={departs}
                    onChange={(e) => setDeparts(e.target.value)}
                    className={field} />
                </div>
              </div>
              <p id="tr-status" aria-live="polite" className="mt-3 min-h-[1.5rem] text-[0.95rem] text-ink/70">
                {nights > 0 ? <><span className="font-semibold text-navy">{nightsLabel(nights)}</span>{" · "}{rangeLabel(arrives, departs)}</>
                  : departs && arrives && departs <= arrives ? "Departure must be after arrival." : ""}
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="mt-6">
          <p className="mb-4 text-[0.95rem] text-ink/60">Roughly when? Choose the month; we’ll work out the days together.</p>
          <div className="grid max-w-[28rem] grid-cols-[1fr_8rem] gap-4">
            <div>
              <label htmlFor="tr-month" className={label}>Month</label>
              <select id="tr-month" value={month} onChange={(e) => setMonth(e.target.value)} required className={field}>
                <option value="">Choose…</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1).padStart(2, "0")} disabled={!!year && monthPast(year, i + 1)}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tr-year" className={label}>Year</label>
              <select id="tr-year" value={year} onChange={(e) => setYear(e.target.value)} required className={field}>
                <option value="">Choose…</option>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </div>
          <input type="hidden" name="travel_month" value={year && month ? `${year}-${month}` : ""} />
          {year && month && <p id="tr-status" aria-live="polite" className="mt-3 text-[0.95rem] font-semibold text-navy">{monthLabel(`${year}-${month}`)}</p>}
        </div>
      )}

      <div className="mt-6">
        <label htmlFor="tr-notes" className={label}>
          Anything else <span className="font-normal normal-case tracking-normal text-ink/45">(optional)</span>
        </label>
        <textarea id="tr-notes" name="notes" rows={3} maxLength={2000}
          placeholder="Who’s coming, where you’d like to stay, anything we should know."
          className={`${field} resize-y`} />
      </div>

      {message && <p role="alert" className="mt-6 rounded-tile bg-sand px-4 py-3 text-[0.95rem] text-ink/75">{message}</p>}

      <Submit ready={ready} />
    </form>
  );
}

function Submit({ ready }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={!ready || pending}
      className="mt-8 inline-flex h-[60px] w-full items-center justify-center rounded-tile bg-charcoal text-[0.88rem] font-semibold uppercase tracking-[0.09em] text-gold transition-all hover:-translate-y-0.5 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:px-12">
      {pending ? "Sending…" : "Send dates"}
    </button>
  );
}
