import "server-only";

export type ChatMsg = { role: "user" | "assistant"; content: string };

const MAX_TOKENS = 700;

/** Which AI is switched on? Whichever key the owner added in Vercel (Claude first, then Gemini). */
export function providerName(): "anthropic" | "gemini" | null {
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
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

async function* anthropic(system: string, messages: ChatMsg[], signal: AbortSignal): AsyncGenerator<string> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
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
      if (j.type === "content_block_delta" && j.delta?.text) yield j.delta.text;
    } catch {
      /* ignore half lines */
    }
  }
}

/** Ask Google which flash models this key can use (used only if the default name is not found) */
async function pickGeminiModel(signal: AbortSignal): Promise<string | null> {
  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
      signal,
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] };
    const names = (j.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent") && m.name)
      .map((m) => (m.name as string).replace(/^models\//, ""))
      .filter((n) => /^gemini-[\d.]+-flash(-\d+)?$/.test(n));
    names.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    return names[0] ?? null;
  } catch {
    return null;
  }
}

async function* gemini(system: string, messages: ChatMsg[], signal: AbortSignal): AsyncGenerator<string> {
  // "think" = switch off the slow hidden thinking so answers start fast
  const bodyFor = (think: boolean) =>
    JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: 1200, temperature: 0.3, ...(think ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
    });
  const url = (model: string) =>
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;

  // Try one model after another. If a model is busy, missing, or does not start answering within 7 seconds, go to the next one.
  const chosen = process.env.SAHAI_MODEL;
  const models: (string | null)[] = chosen ? [chosen] : ["gemini-flash-latest", "gemini-flash-lite-latest", null];
  let lastStatus = 0;
  for (const m of models) {
    if (signal.aborted) return;
    const model = m ?? (await pickGeminiModel(signal));
    if (!model) break;
    const ctl = new AbortController();
    const onAbort = () => ctl.abort();
    signal.addEventListener("abort", onAbort);
    const timer = setTimeout(() => ctl.abort(), 7000);
    let started = false;
    try {
      const call = (think: boolean) =>
        fetch(url(model), {
          method: "POST",
          signal: ctl.signal,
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
              clearTimeout(timer);
            }
            yield part.text;
          }
        }
      }
      if (started) return;
      lastStatus = 204; // answered with nothing
    } catch (e) {
      if (started || signal.aborted) throw e;
      lastStatus = lastStatus || 408; // too slow or network hiccup: try the next model
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
    }
  }
  throw new Error(`gemini failed ${lastStatus}`);
}

export function streamReply(system: string, messages: ChatMsg[], signal: AbortSignal): AsyncGenerator<string> {
  return providerName() === "anthropic" ? anthropic(system, messages, signal) : gemini(system, messages, signal);
}
