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

async function* gemini(system: string, messages: ChatMsg[], signal: AbortSignal): AsyncGenerator<string> {
  const model = process.env.SAHAI_MODEL || "gemini-2.5-flash";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      generationConfig: { maxOutputTokens: MAX_TOKENS, temperature: 0.3, thinkingConfig: { thinkingBudget: 0 } },
    }),
  });
  if (!res.ok) throw new Error(`gemini ${res.status}`);
  for await (const d of sseData(res)) {
    try {
      const j = JSON.parse(d) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      for (const p of j.candidates?.[0]?.content?.parts ?? []) if (p.text) yield p.text;
    } catch {
      /* ignore half lines */
    }
  }
}

export function streamReply(system: string, messages: ChatMsg[], signal: AbortSignal): AsyncGenerator<string> {
  return providerName() === "anthropic" ? anthropic(system, messages, signal) : gemini(system, messages, signal);
}
