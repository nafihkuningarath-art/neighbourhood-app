"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Mic, Send, Trash2, X } from "lucide-react";
import { SahaiMascot, SahaiName, type Mood } from "./SahaiMascot";
import { allowedLinks, starters, type SahaiMode } from "@/lib/sahai/links";

type Msg = { role: "user" | "assistant"; content: string };

const STORE = "sahai-chat-v1";
const TEASED = "sahai-teased-v1";

/** Pull the buttons and markers out of a reply. Half-written [[...]] markers are hidden while it streams. */
function parse(content: string, allowed: string[]) {
  const links: { path: string; label: string }[] = [];
  let text = content.replace(/\[\[go:([^|\]]+)\|([^\]]+)\]\]/g, (_, path: string, label: string) => {
    const p = path.trim();
    if (allowed.includes(p) && links.length < 2 && !links.some((l) => l.path === p)) links.push({ path: p, label: label.trim().slice(0, 40) });
    return "";
  });
  const unsure = /\[\[unsure\]\]/.test(text);
  const error = /\[\[error\]\]/.test(text);
  text = text.replace(/\[\[(unsure|error)\]\]/g, "").replace(/\[\[[^\]]*$/, "").replace(/\[$/, "").trim();
  return { text, links, unsure, error };
}

function bold(line: string): ReactNode[] {
  return line.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part.replace(/\*/g, "")));
}

function Body({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim() !== "");
  return (
    <div className="space-y-1.5">
      {lines.map((l, i) => {
        const m = l.match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (m)
          return (
            <div key={i} className="flex gap-2">
              <b className="text-[#d4622f]">{m[1]}</b>
              <span>{bold(m[2])}</span>
            </div>
          );
        const b = l.match(/^\s*[-•*]\s+(.*)$/);
        if (b)
          return (
            <div key={i} className="flex gap-2">
              <span className="text-[#d4622f]">•</span>
              <span>{bold(b[1])}</span>
            </div>
          );
        return <p key={i}>{bold(l)}</p>;
      })}
    </div>
  );
}

type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};
function recognition(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function SahaiChat({ mode, name, withNav = false }: { mode: SahaiMode; name?: string; withNav?: boolean }) {
  const router = useRouter();
  const allowed = allowedLinks(mode);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [mood, setMood] = useState<Mood>("hello");
  const [teaser, setTeaser] = useState(false);
  const [canVoice, setCanVoice] = useState(false);
  const [listening, setListening] = useState(false);
  const [lang, setLang] = useState<"en-IN" | "ml-IN">("en-IN");
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recRef = useRef<Rec | null>(null);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Bring back this visit's chat, and decide whether to wave at the person once
  useEffect(() => {
    let saved: Msg[] = [];
    try {
      const raw = sessionStorage.getItem(STORE);
      if (raw) saved = (JSON.parse(raw) as Msg[]).filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string").slice(-30);
    } catch {
      /* storage may be blocked */
    }
    queueMicrotask(() => {
      if (saved.length) setMsgs(saved);
      setCanVoice(!!recognition());
    });
    let t1: ReturnType<typeof setTimeout> | undefined;
    let t2: ReturnType<typeof setTimeout> | undefined;
    try {
      if (!saved.length && !sessionStorage.getItem(TEASED)) {
        sessionStorage.setItem(TEASED, "1");
        t1 = setTimeout(() => setTeaser(true), 2500);
        t2 = setTimeout(() => setTeaser(false), 10000);
      }
    } catch {
      /* ignore */
    }
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      abortRef.current?.abort();
      recRef.current?.stop();
      if (moodTimer.current) clearTimeout(moodTimer.current);
    };
  }, []);

  useEffect(() => {
    try {
      if (msgs.length) sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30)));
      else sessionStorage.removeItem(STORE);
    } catch {
      /* ignore */
    }
  }, [msgs]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, open]);

  const settle = useCallback((m: Mood) => {
    setMood(m);
    if (moodTimer.current) clearTimeout(moodTimer.current);
    if (m === "happy") moodTimer.current = setTimeout(() => setMood("hello"), 3000);
  }, []);

  const send = useCallback(
    async (raw: string) => {
      const q = raw.trim().slice(0, 500);
      if (!q || busy) return;
      const history: Msg[] = [...msgs, { role: "user", content: q }];
      setMsgs([...history, { role: "assistant", content: "" }]);
      setInput("");
      setBusy(true);
      setMood("thinking");
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const fail = (text: string) => {
        setMsgs([...history, { role: "assistant", content: `${text}\n[[unsure]]` }]);
        settle("unsure");
      };
      try {
        const res = await fetch("/api/sahai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: history.slice(-12) }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          fail(
            res.status === 429
              ? "I need a little rest, there were many questions just now. Please try again in a while."
              : res.status === 503
                ? "I am not ready yet. Please ask a committee member for now."
                : "Sorry, something went wrong. Please try again.",
          );
          return;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let acc = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += dec.decode(value, { stream: true });
          setMood("talking");
          setMsgs([...history, { role: "assistant", content: acc }]);
        }
        const p = parse(acc, allowed);
        if (!p.text) fail("Sorry, I could not answer that. Please try again.");
        else if (p.error) {
          setMsgs([...history, { role: "assistant", content: `${p.text}\n\nSorry, I got cut off. Please ask again.` }]);
          settle("unsure");
        } else settle(p.unsure ? "unsure" : "happy");
      } catch (e) {
        if ((e as Error).name !== "AbortError") fail("Sorry, I could not connect. Please check the internet and try again.");
      } finally {
        setBusy(false);
      }
    },
    [allowed, busy, msgs, settle],
  );

  const toggleMic = () => {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const R = recognition();
    if (!R) return;
    const r = new R();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      let s = "";
      for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript;
      setInput(s);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    recRef.current = r;
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
    }
  };

  const clear = () => {
    abortRef.current?.abort();
    setBusy(false);
    setMsgs([]);
    settle("hello");
  };

  const go = (path: string) => {
    setOpen(false);
    router.push(path);
  };

  const shownMood: Mood = busy ? (mood === "talking" ? "talking" : "thinking") : mood;
  const hello = name ? `Namaskaram, ${name}! I am Sahai.` : "Namaskaram! I am Sahai.";
  const lastIdx = msgs.length - 1;

  if (!open)
    return (
      <div className={`fixed right-4 z-40 flex items-end gap-2 ${withNav ? "bottom-[calc(5.9rem+env(safe-area-inset-bottom))]" : "bottom-[max(1.25rem,env(safe-area-inset-bottom))]"}`}>
        {teaser && (
          <button
            type="button"
            onClick={() => {
              setTeaser(false);
              setOpen(true);
            }}
            className="sahai-pop glass mb-3 max-w-[13rem] rounded-2xl rounded-br-md px-3.5 py-2.5 text-left text-sm font-semibold leading-snug text-[#26321a]"
          >
            {name ? `Hi ${name}! ` : "Hi! "}Need help using PJ Care? Ask me.
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Sahai, your PJ Care helper"
          className="sahai-fab relative flex size-16 items-center justify-center rounded-full bg-white/80 shadow-[0_8px_28px_rgba(61,82,32,.35)] ring-2 ring-white backdrop-blur transition active:scale-95"
        >
          <SahaiMascot mood={teaser ? "hello" : "resting"} size={56} />
          <span aria-hidden className="absolute -top-0.5 -right-0.5 size-3.5 rounded-full bg-[#d4622f] ring-2 ring-white" />
        </button>
      </div>
    );

  return (
    <div
      role="dialog"
      aria-label="Sahai chat"
      className="sahai-panel fixed inset-x-2 top-[max(0.5rem,env(safe-area-inset-top))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-50 flex flex-col overflow-hidden rounded-[28px] border border-white/70 bg-[linear-gradient(160deg,#eef2dc_0%,#dfe9c4_45%,#cddcae_100%)] shadow-[0_20px_60px_rgba(38,50,26,.35)] sm:inset-x-auto sm:top-auto sm:right-4 sm:bottom-4 sm:h-[640px] sm:max-h-[calc(100dvh-2rem)] sm:w-[400px]"
    >
      <div aria-hidden className="sahai-drift-a pointer-events-none absolute -top-10 -left-12 size-56 rounded-full bg-[radial-gradient(circle,#b7cc7c_0%,rgba(183,204,124,0)_70%)]" />
      <div aria-hidden className="sahai-drift-b pointer-events-none absolute -right-16 bottom-24 size-64 rounded-full bg-[radial-gradient(circle,#f2c58b_0%,rgba(242,197,139,0)_70%)]" />

      {/* header */}
      <div className="glass relative m-3 mb-0 flex items-center gap-3 rounded-3xl px-3.5 py-2.5">
        <div className="sahai-still">
          <SahaiMascot mood="hello" size={46} />
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <SahaiName className="text-xl" />
          <div className="text-xs font-semibold text-[#566b34]">Your PJ Care helper</div>
        </div>
        {msgs.length > 0 && (
          <button type="button" onClick={clear} aria-label="Start a new chat" className="flex size-9 items-center justify-center rounded-full text-[#566b34] transition hover:bg-white/60">
            <Trash2 className="size-[18px]" />
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="flex size-9 items-center justify-center rounded-full bg-white/60 text-[#26321a] transition hover:bg-white">
          <X className="size-5" />
        </button>
      </div>

      {/* messages */}
      <div className="relative flex-1 space-y-3 overflow-y-auto px-3.5 py-4" aria-live="polite">
        <div className="sahai-rise glass max-w-[85%] rounded-[20px] rounded-bl-md px-3.5 py-2.5 text-[15px] font-semibold leading-snug text-[#26321a]">
          {hello} Ask me anything about using PJ Care, in English, Malayalam or Manglish.
        </div>
        {msgs.length === 0 && (
          <div className="sahai-rise flex flex-wrap gap-2 [animation-delay:.25s]">
            {starters(mode).map((s) => (
              <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-[#3d5220]/20 bg-white/75 px-3 py-2 text-[13px] font-bold text-[#26321a] transition hover:bg-white active:scale-95">
                {s}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => {
          if (m.role === "user")
            return (
              <div key={i} className="sahai-rise ml-auto max-w-[80%] rounded-[20px] rounded-br-md bg-[#4f6b2a] px-3.5 py-2.5 text-[15px] font-semibold leading-snug whitespace-pre-wrap text-white">
                {m.content}
              </div>
            );
          const p = parse(m.content, allowed);
          const typing = busy && i === lastIdx && !p.text;
          return (
            <div key={i} className="sahai-rise flex items-end gap-2">
              <div className={`shrink-0 transition-all ${i === lastIdx ? "" : "sahai-still"}`}>
                <SahaiMascot mood={i === lastIdx ? shownMood : "hello"} size={i === lastIdx ? 56 : 34} />
              </div>
              <div className="glass max-w-[calc(100%-3.75rem)] min-w-0 rounded-[20px] rounded-bl-md px-3.5 py-2.5 text-[15px] font-semibold leading-snug text-[#26321a]">
              {typing ? (
                <span className="flex items-center gap-1.5 py-1.5" aria-label="Sahai is thinking">
                  <i className="sahai-t1 size-2 rounded-full bg-[#4f6b2a]" />
                  <i className="sahai-t2 size-2 rounded-full bg-[#4f6b2a]" />
                  <i className="sahai-t3 size-2 rounded-full bg-[#4f6b2a]" />
                  <span className="ml-1 text-xs font-bold text-[#566b34]">thinking…</span>
                </span>
              ) : (
                <Body text={p.text} />
              )}
              {!(busy && i === lastIdx) && p.links.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {p.links.map((l) => (
                    <button key={l.path} type="button" onClick={() => go(l.path)} className="inline-flex items-center gap-1.5 rounded-full bg-[#4f6b2a] px-3.5 py-2 text-[13px] font-extrabold text-white transition active:scale-95">
                      {l.label} <ArrowRight className="size-3.5" />
                    </button>
                  ))}
                </div>
              )}
              {!(busy && i === lastIdx) && p.unsure && (
                <p className="mt-2 rounded-xl bg-white/60 px-2.5 py-1.5 text-xs font-bold text-[#8a3f1a]">I am not fully sure. Please ask a committee admin to be certain.</p>
              )}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <p className="relative px-4 pb-1.5 text-center text-[11px] font-semibold text-[#566b34]">Sahai only explains how to use the app. Never share your password or codes here.</p>

      {/* input */}
      <form
        className="glass relative m-3 mt-1 flex items-center gap-1.5 rounded-[26px] py-1.5 pr-1.5 pl-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={500}
          placeholder={listening ? "Listening…" : "Type your question…"}
          aria-label="Your question"
          enterKeyHint="send"
          className="min-w-0 flex-1 bg-transparent py-2 text-[15px] font-semibold text-[#26321a] outline-none placeholder:text-[#7a8a5c]"
        />
        {canVoice && (
          <>
            <button type="button" onClick={() => setLang((l) => (l === "en-IN" ? "ml-IN" : "en-IN"))} aria-label="Change speaking language" className="h-8 shrink-0 rounded-full px-2 text-[11px] font-extrabold text-[#3d5220] transition hover:bg-white/60">
              {lang === "en-IN" ? "EN" : "മല"}
            </button>
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? "Stop listening" : "Speak your question"}
              className={`flex size-11 shrink-0 items-center justify-center rounded-full transition ${listening ? "sahai-listen bg-[#d4622f] text-white" : "bg-[#e9efd6] text-[#3d5220] hover:bg-white"}`}
            >
              <Mic className="size-5" />
            </button>
          </>
        )}
        <button type="submit" disabled={busy || !input.trim()} aria-label="Send" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#4f6b2a] text-white transition active:scale-95 disabled:opacity-40">
          <Send className="size-5" />
        </button>
      </form>
    </div>
  );
}
