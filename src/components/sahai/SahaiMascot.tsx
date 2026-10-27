export type Mood = "hello" | "thinking" | "talking" | "happy" | "unsure" | "resting";

/** Sahai: a round green helper with a coconut-leaf sprout. The mood changes the eyes, mouth and little extras. */
export function SahaiMascot({ mood = "hello", size = 56, className = "" }: { mood?: Mood; size?: number; className?: string }) {
  const ink = "#26321a";
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Sahai" className={className}>
      <g className={mood === "resting" ? "sahai-breathe" : "sahai-bob"}>
        {/* sprout */}
        <g className="sahai-sprout">
          <path d="M60 8c-4 8-2 14 2 18-8-1-14-5-18-12 6-6 12-7 16-6z" fill="#4f6b2a" />
          <path d="M62 24c6-8 14-10 20-8-2 8-8 12-16 12z" fill="#6c8c3a" />
        </g>
        {/* arms */}
        <ellipse cx="16" cy="78" rx="7" ry="11" fill="#7d9a49" transform="rotate(14 16 78)" />
        {mood === "hello" || mood === "happy" ? (
          <g className="sahai-wave">
            <ellipse cx="105" cy="58" rx="7" ry="12" fill="#7d9a49" transform="rotate(-24 105 58)" />
          </g>
        ) : (
          <ellipse cx="104" cy="78" rx="7" ry="11" fill="#7d9a49" transform="rotate(-14 104 78)" />
        )}
        {/* body */}
        <ellipse cx="60" cy="68" rx="42" ry="40" fill="#8ba653" />
        <ellipse cx="60" cy="80" rx="26" ry="22" fill="#cfdca0" />
        {/* eyes */}
        {mood === "happy" ? (
          <g fill="none" stroke={ink} strokeWidth="3.4" strokeLinecap="round">
            <path d="M39 65q6-9 12 0" />
            <path d="M69 65q6-9 12 0" />
          </g>
        ) : mood === "resting" ? (
          <g fill="none" stroke={ink} strokeWidth="3.4" strokeLinecap="round">
            <path d="M39 62q6 5 12 0" />
            <path d="M69 62q6 5 12 0" />
          </g>
        ) : (
          <g className="sahai-blink" style={{ transformOrigin: "60px 62px" }}>
            <circle cx="45" cy="62" r="6" fill={ink} />
            <circle cx="75" cy="62" r="6" fill={ink} />
            {mood === "thinking" ? (
              <>
                <circle cx="48" cy="59" r="2" fill="#fff" />
                <circle cx="78" cy="59" r="2" fill="#fff" />
              </>
            ) : (
              <>
                <circle cx="47" cy="60" r="2" fill="#fff" />
                <circle cx="77" cy="60" r="2" fill="#fff" />
              </>
            )}
          </g>
        )}
        {/* brows */}
        {mood === "unsure" && (
          <g fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round">
            <path d="M37 51l13-3" />
            <path d="M70 48l13 3" />
          </g>
        )}
        {mood === "thinking" && <path d="M70 50q6-4 13-1" fill="none" stroke={ink} strokeWidth="2.6" strokeLinecap="round" />}
        {/* cheeks */}
        <ellipse cx="34" cy="74" rx="6" ry="4" fill="#f0a78a" opacity={mood === "happy" ? 0.95 : 0.7} />
        <ellipse cx="86" cy="74" rx="6" ry="4" fill="#f0a78a" opacity={mood === "happy" ? 0.95 : 0.7} />
        {/* mouth */}
        {mood === "talking" ? (
          <ellipse className="sahai-talk" cx="60" cy="78" rx="6" ry="4" fill={ink} style={{ transformOrigin: "60px 78px" }} />
        ) : mood === "happy" ? (
          <path d="M47 73c2 11 24 11 26 0z" fill={ink} />
        ) : mood === "thinking" ? (
          <circle cx="62" cy="78" r="2.8" fill={ink} />
        ) : mood === "unsure" ? (
          <path d="M49 79q5-4 10 0t11 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
        ) : (
          <path d="M51 76c4 5 14 5 18 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
        )}
      </g>
      {/* extras */}
      {mood === "thinking" && (
        <g fill="#d4622f">
          <circle className="sahai-dot-a" cx="94" cy="26" r="3.2" />
          <circle className="sahai-dot-b" cx="104" cy="18" r="3.8" />
          <circle className="sahai-dot-c" cx="114" cy="10" r="4.4" />
        </g>
      )}
      {mood === "unsure" && (
        <text className="sahai-float" x="92" y="30" fontSize="26" fontWeight="800" fill="#d4622f" fontFamily="system-ui, sans-serif">
          ?
        </text>
      )}
      {mood === "resting" && (
        <text className="sahai-float" x="90" y="30" fontSize="22" fontWeight="800" fill="#566b34" fontFamily="system-ui, sans-serif">
          z
        </text>
      )}
    </svg>
  );
}

/** The name, with "Sah" and "ai" in two colours */
export function SahaiName({ className = "" }: { className?: string }) {
  return (
    <span className={`font-extrabold tracking-tight ${className}`}>
      <span className="text-[#3d5220]">Sah</span>
      <span className="text-[#d4622f]">ai</span>
    </span>
  );
}
