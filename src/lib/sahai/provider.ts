import "server-only";

export type ChatMsg = { role: "user" | "assistant"; content: string };

const MAX_TOKENS = 700;

/** Is any AI switched on? (keys are added by the owner in Vercel) */
export function providerName(): string | null {
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  if (process.env.GROQ_API_KEY) return "groq";
  if (process.env.CEREBRAS_API_KEY) return "cerebras";
  if (process.env.GEMINI_API_KEY) return "gemini";
  return null;
}

/** Read "data: ..." lines of a server-sent-events stream */
async function* sseData(res: Response): AsyncGenerator<string> {
  if (!res.body) return;
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, "");
      buf = buf.slice(i + 1);
      if (line.startsWith("data:")) {
        const d = line.slice(5).trim();
        if (d && d !== "[DONE]") yield d;
      }
    }
  }
}

/** A request that is cancelled if no answer starts within `ms` */
function guarded(signal: AbortSignal, ms: number) {
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  signal.addEventListener("abort", onAbort);
  const timer = setTimeout(() => ctl.abort(), ms);
  return {
    signal: ctl.signal,
    started: () => clearTimeout(timer),
    done: () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
    },
  };
}

type Run = (system: string, messages: ChatMsg[], signal: AbortSignal) => AsyncGenerator<string>;

/* ------------------------------ Claude (paid, optional) ------------------------------ */

async function* anthropic(system: string, messages: ChatMsg[], signal: AbortSignal): AsyncGenerator<string> {
  const g = guarded(signal, 12000);
  let started = false;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: g.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY ?? "",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.SAHAI_MODEL || "claude-haiku-4-5",
        max_tokens: MAX_TOKENS,
        temperature: 0.3,
        stream: true,
        system,
        messages,
      }),
    });
    if (!res.ok) throw new Error(`anthropic ${res.status}`);
    for await (const d of sseData(res)) {
      try {
        const j = JSON.parse(d) as { type?: string; delta?: { text?: string } };
        if (j.type === "content_block_delta" && j.delta?.text) {
          if (!started) {
            started = true;
            g.started();
          }
          yield j.delta.text;
        }
      } catch {
        /* ignore half lines */
      }
    }
    if (!started) throw new Error("anthropic empty");
  } finally {
    g.done();
  }
}

/* ------------------------------ Gemini (free, smartest for Malayalam) ------------------------------ */

/** Flash models this key can use, newest first (used as extra backups) */
async function listFlashModels(signal: AbortSignal): Promise<string[]> {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
      signal,
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    });
    if (!res.ok) return [];
    const j = (await res.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] };
    const names = (j.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && m.name)
      .map((m) => (m.name as string).replace(/^models\//, ""))
      .filter((n) => /^gemini-[\d.]+-flash(-lite)?$/.test(n));
    return names.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  } catch {
    return [];
  }
}

async function* gemini(system: string, messages: ChatMsg[], signal: AbortSignal): AsyncGenerator<string> {
  // think = switch off the slow hidden thinking so answers start fast
  const bodyFor = (think: boolean) =>
    JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: 1200, temperature: 0.3, ...(think ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
    });
  const url = (model: string) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;

  // One model after another. A busy (503), missing (404) or slow (6 s) model just moves us to the next one.
  const chosen = process.env.SAHAI_MODEL;
  const queue: string[] = chosen ? [chosen] : ["gemini-flash-latest", "gemini-flash-lite-latest"];
  let extrasLoaded = !!chosen;
  let tried = 0;
  let lastStatus = 0;
  while (tried < 4 && !signal.aborted) {
    let model = queue.shift();
    if (!model) {
      if (extrasLoaded) break;
      extrasLoaded = true;
      const seen = new Set(["gemini-flash-latest", "gemini-flash-lite-latest"]);
      queue.push(...(await listFlashModels(signal)).filter((n) => !seen.has(n)).slice(0, 2));
      model = queue.shift();
      if (!model) break;
    }
    tried++;
    const g = guarded(signal, 6000);
    let started = false;
    try {
      const call = (think: boolean) =>
        fetch(url(model as string), {
          method: "POST",
          signal: g.signal,
          headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
          body: bodyFor(think),
        });
      let res = await call(true);
      if (res.status === 400) res = await call(false); // this model does not accept the setting
      if (!res.ok) {
        lastStatus = res.status;
        continue;
      }
      for await (const d of sseData(res)) {
        let j: { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] };
        try {
          j = JSON.parse(d);
        } catch {
          continue; // half line
        }
        for (const part of j.candidates?.[0]?.content?.parts ?? []) {
          if (part.text && !part.thought) {
            if (!started) {
              started = true;
              g.started();
            }
            yield part.text;
          }
        }
      }
      if (started) return;
      lastStatus = 204; // answered with nothing
    } catch (e) {
      if (started || signal.aborted) throw e;
      lastStatus = lastStatus || 408; // too slow or network hiccup
    } finally {
      g.done();
    }
  }
  throw new Error(`gemini failed ${lastStatus}`);
}

/* ------------------------------ Groq and Cerebras (free, very fast) ------------------------------ */

type OpenAICompat = { base: string; key: string | undefined; model: string | undefined; fallback: string; prefer: RegExp[] };

const GROQ = (): OpenAICompat => ({
  base: "https://api.groq.com/openai/v1",
  key: process.env.GROQ_API_KEY,
  model: process.env.SAHAI_GROQ_MODEL,
  fallback: "llama-3.3-70b-versatile",
  prefer: [/llama-3\.3-70b/, /gpt-oss-120b/, /qwen.*(32|235)b/, /llama/],
});
const CEREBRAS = (): OpenAICompat => ({
  base: "https://api.cerebras.ai/v1",
  key: process.env.CEREBRAS_API_KEY,
  model: process.env.SAHAI_CEREBRAS_MODEL,
  fallback: "llama-3.3-70b",
  prefer: [/llama-?3\.3-70b/, /gpt-oss-120b/, /qwen.*(32|235)b/, /llama/],
});

/** Groq and Cerebras speak the same "OpenAI" language, so one function serves both */
function openaiCompat(cfg: () => OpenAICompat): Run {
  return async function* (system, messages, signal) {
    const c = cfg();
    const headers = { "content-type": "application/json", authorization: `Bearer ${c.key ?? ""}` };
    const call = (model: string, sig: AbortSignal) =>
      fetch(`${c.base}/chat/completions`, {
        method: "POST",
        signal: sig,
        headers,
        body: JSON.stringify({
          model,
          stream: true,
          max_tokens: MAX_TOKENS,
          temperature: 0.3,
          messages: [{ role: "system", content: system }, ...messages],
        }),
      });
    const g = guarded(signal, 7000);
    let started = false;
    try {
      let res = await call(c.model || c.fallback, g.signal);
      if (res.status === 404 && !c.model) {
        // the default model name is gone: ask which models exist and pick the best match
        const list = await fetch(`${c.base}/models`, { signal: g.signal, headers })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        const ids = ((list as { data?: { id?: string }[] } | null)?.data ?? []).map((m) => m.id ?? "").filter(Boolean);
        const pick = c.prefer.map((re) => ids.find((id) => re.test(id))).find(Boolean);
        if (pick) res = await call(pick, g.signal);
      }
      if (!res.ok) throw new Error(`openai-compat ${res.status}`);
      for await (const d of sseData(res)) {
        try {
          const j = JSON.parse(d) as { choices?: { delta?: { content?: string } }[] };
          const t = j.choices?.[0]?.delta?.content;
          if (t) {
            if (!started) {
              started = true;
              g.started();
            }
            yield t;
          }
        } catch {
          /* ignore half lines */
        }
      }
      if (!started) throw new Error("openai-compat empty");
    } finally {
      g.done();
    }
  };
}

const groq = openaiCompat(GROQ);
const cerebras = openaiCompat(CEREBRAS);

/* ------------------------------ Choosing who answers ------------------------------ */

/** Malayalam script, or common Manglish words: Gemini understands these best */
function looksMalayalam(text: string): boolean {
  if (/[ഀ-ൿ]/.test(text)) return true;
  return /\b(ente|enthu|enthella|engane|aanu|alla|undo|cheyyam|cheyyuka|cheyyan|ningal|njan|entha|evide|ariyilla|venam|pattum|illa|vishesham|vishesho|kudumbam|sahayam|marannu|aarkkum|ethra|enkil|pinne)\b/i.test(text);
}

/**
 * Try the AIs one after another until one answers. Order:
 * paid Claude (if a key exists), then for Malayalam/Manglish Gemini first, otherwise the fast ones first (Groq, Cerebras, Gemini).
 * Throws only if every one fails before answering.
 */
export async function* streamReply(system: string, messages: ChatMsg[], signal: AbortSignal): AsyncGenerator<string> {
  const question = messages[messages.length - 1]?.content ?? "";
  const runs: Run[] = [];
  if (process.env.ANTHROPIC_API_KEY) runs.push(anthropic);
  const fast: Run[] = [];
  if (process.env.GROQ_API_KEY) fast.push(groq);
  if (process.env.CEREBRAS_API_KEY) fast.push(cerebras);
  const smart: Run[] = process.env.GEMINI_API_KEY ? [gemini] : [];
  runs.push(...(looksMalayalam(question) ? [...smart, ...fast] : [...fast, ...smart]));

  let lastErr: unknown = new Error("no provider");
  for (const run of runs) {
    let started = false;
    try {
      for await (const t of run(system, messages, signal)) {
        started = true;
        yield t;
      }
      if (started) return;
    } catch (e) {
      if (started || signal.aborted) throw e;
      lastErr = e;
    }
  }
  throw lastErr;
}
