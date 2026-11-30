"use client";

import { useState } from "react";
import Markdown from "@/components/Markdown";
import { input } from "@/components/admin";

/**
 * A plain markdown textarea with a live preview, rendered with the same
 * component /members uses. Part of an ordinary <form>; it submits by name.
 */
export default function MarkdownField({ name, label, defaultValue = "", rows = 18 }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <label className="block text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-ink/55">
        {label}
        <textarea name={name} rows={rows} value={value} onChange={(e) => setValue(e.target.value)}
          className={`${input} font-mono text-[0.88rem] leading-relaxed`} />
      </label>
      <div>
        <span className="block text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-ink/55">Preview</span>
        <div className="mt-1 min-h-[8rem] rounded-lg border border-ink/10 bg-white p-5">
          {value.trim() ? <Markdown>{value}</Markdown> : <p className="text-ink/40">Nothing to preview yet.</p>}
        </div>
      </div>
    </div>
  );
}
