/**
 * lib/enrich/anthropic.mjs
 *
 *   npm i @anthropic-ai/sdk
 *
 * Server-only Anthropic client for Stages 2 and 3. The API key is read from
 * ANTHROPIC_API_KEY and never leaves the server — mirroring the discipline
 * around SUPABASE_SERVICE_ROLE_KEY in lib/admin-auth.js. A NEXT_PUBLIC_
 * variant of the key would ship to the browser, so its presence is a loud,
 * immediate failure rather than a silent leak.
 */

import Anthropic from "@anthropic-ai/sdk";

/** Opus 4.8 — the current, most capable Claude model. Adaptive thinking, structured outputs. */
export const ENRICH_MODEL = "claude-opus-4-8";

let cached = null;

export function getAnthropic() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("ANTHROPIC_API_KEY is not set on the server.");
  if (process.env.NEXT_PUBLIC_ANTHROPIC_API_KEY) {
    throw new Error(
      "NEXT_PUBLIC_ANTHROPIC_API_KEY is set. The Anthropic key must never be exposed to the browser — remove it."
    );
  }
  if (!cached) cached = new Anthropic({ apiKey: key });
  return cached;
}

/**
 * Run one structured-output request and return the parsed object.
 *
 * `schema` is a JSON Schema; the model is constrained to it via
 * output_config.format, so the response is a single JSON text block we can
 * parse without defensive scraping. Thinking is left off: these are bounded
 * extraction / generation calls, and the schema constraint keeps any stray
 * reasoning out of the response.
 */
export async function structuredCall(anthropic, { system, user, schema, maxTokens = 2048 }) {
  const res = await anthropic.messages.create({
    model: ENRICH_MODEL,
    max_tokens: maxTokens,
    system,
    output_config: { format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: user }],
  });

  if (res.stop_reason === "refusal") {
    throw new Error("Model declined the request (safety refusal).");
  }

  const text = res.content.find((b) => b.type === "text")?.text ?? "";
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Model did not return valid JSON: ${text.slice(0, 200)}`);
  }
}
