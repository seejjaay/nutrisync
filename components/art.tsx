// Small drawings for meals and medicines, and the plate used where a screen would otherwise feel bare.

export type Glyph = "Breakfast" | "Lunch" | "Dinner" | "Snack" | "medicine" | "feed" | "vitals" | "lab";

const GLYPHS: Record<Glyph, { back: string; draw: React.ReactNode }> = {
  Breakfast: {
    back: "#fff0c4",
    draw: (
      <>
        <path d="M10 27c-2-9 6-17 14-16 9 0 16 6 14 15-1 8-8 12-15 11-7 0-12-3-13-10Z" fill="#fff" />
        <circle cx="24" cy="24" r="7" fill="#f7b32b" />
        <circle cx="22" cy="22" r="2" fill="#ffe08a" />
      </>
    ),
  },
  Lunch: {
    back: "#dcf3e7",
    draw: (
      <>
        <path d="M14 22c1-7 6-9 10-7 4-4 10-1 10 7Z" fill="#fff" />
        <path d="M19 20c2-7 8-9 11-6-1 5-5 7-11 6Z" fill="#3f9d6b" />
        <path d="M9 23h30c0 9-7 15-15 15S9 32 9 23Z" fill="#e0567f" />
        <path d="M13 28h22" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".6" />
      </>
    ),
  },
  Dinner: {
    back: "#e3ebfb",
    draw: (
      <>
        <circle cx="24" cy="26" r="15" fill="#fff" />
        <path d="M14 26c5-7 13-7 17 0-4 7-12 7-17 0Z" fill="#6f9fd8" />
        <path d="M30 26l7-5v10Z" fill="#6f9fd8" />
        <circle cx="18.500" cy="24.500" r="1.4" fill="#3a1f2e" />
        <path d="M37 7a7 7 0 1 0 5 10 6 6 0 0 1-5-10Z" fill="#f7b32b" />
      </>
    ),
  },
  Snack: {
    back: "#ffe7d8",
    draw: (
      <>
        <path d="M24 17c7-5 14 0 13 9-1 8-6 13-10 12-2-1-4-1-6 0-4 1-9-4-10-12-1-9 6-14 13-9Z" fill="#e4524f" />
        <path d="M24 17c0-4 1-6 3-8" fill="none" stroke="#5a3426" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M26 11c3-4 7-4 9-2-2 4-6 5-9 2Z" fill="#3f9d6b" />
        <path d="M17 23c1-2 3-3 5-3" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".7" />
      </>
    ),
  },
  feed: {
    back: "#ece5fb",
    draw: (
      <>
        <path d="M24 9c6 8 11 14 11 20a11 11 0 0 1-22 0c0-6 5-12 11-20Z" fill="#8e72c9" />
        <path d="M18 29a6 6 0 0 0 5 6" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".8" />
      </>
    ),
  },
  vitals: {
    back: "#fff0d6",
    draw: (
      <>
        <path d="M24 38C13 31 9 25 9 19a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 6-4 12-15 19Z" fill="#e0567f" />
        <path d="M11 24h8l3-6 4 11 3-5h8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </>
    ),
  },
  lab: {
    back: "#dcedfa",
    draw: (
      <>
        <path d="M20 10h8v9l8 15a3 3 0 0 1-3 5H15a3 3 0 0 1-3-5l8-15Z" fill="#fff" />
        <path d="M16.5 29h15l4 7a1.5 1.5 0 0 1-1.3 2H13.800a1.500 1.500 0 0 1-1.300-2Z" fill="#6f9fd8" />
        <path d="M18 10h12" stroke="#3a1f2e" strokeWidth="2.4" strokeLinecap="round" />
      </>
    ),
  },
  medicine: {
    back: "#ece5fb",
    draw: (
      <g transform="rotate(-40 24 24)">
        <rect x="8" y="17" width="32" height="14" rx="7" fill="#fff" />
        <path d="M24 17H15a7 7 0 0 0 0 14h9Z" fill="#8e72c9" />
        <path d="M13 21h8" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity=".7" />
      </g>
    ),
  },
};

export function KindIcon({ glyph, size = 52 }: { glyph: Glyph; size?: number }) {
  const art = GLYPHS[glyph];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className="shrink-0 rounded-2xl shadow-[0_2px_8px_rgb(58_31_46/0.12)]" style={{ background: art.back }}>
      {art.draw}
    </svg>
  );
}

export function Plate({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 220" className={className} aria-hidden="true">
      <ellipse cx="160" cy="196" rx="132" ry="16" fill="#f7cdd9" opacity=".7" />
      <circle cx="152" cy="112" r="88" fill="#fff" />
      <circle cx="152" cy="112" r="68" fill="#fff5f7" />
      {/* rice */}
      <path d="M96 116c0-26 18-40 34-40 14 0 24 12 24 28 0 24-20 36-36 36s-22-10-22-24Z" fill="#fdf0d5" />
      <path d="M108 106l6-4M122 94l7 2M118 118l7 1M134 108l5 4M108 130l7-3M128 130l6 3M136 90l5 5" stroke="#e8d3a2" strokeWidth="4" strokeLinecap="round" />
      {/* fish */}
      <path d="M150 86c14-18 40-18 54 0-14 18-40 18-54 0Z" fill="#f59a62" />
      <path d="M200 86l20-14v28Z" fill="#f59a62" />
      <circle cx="165" cy="82" r="3.500" fill="#3a1f2e" />
      <path d="M182 74c6 8 6 16 0 24" fill="none" stroke="#e07a42" strokeWidth="3" strokeLinecap="round" />
      {/* greens and tomato */}
      <path d="M148 152c-2-26 18-40 42-36-2 26-20 40-42 36Z" fill="#3f9d6b" />
      <path d="M152 148c10-12 20-20 32-26" fill="none" stroke="#dcf3e7" strokeWidth="3" strokeLinecap="round" />
      <circle cx="202" cy="140" r="17" fill="#e4524f" />
      <path d="M202 124l5 7-10 0Z" fill="#3f9d6b" />
      {/* banana */}
      <path d="M246 62c22 24 22 70-6 98-4 3-10-1-7-6 17-28 18-54 3-84-3-6 5-13 10-8Z" fill="#ffd36b" />
      <path d="M244 60l6-8" stroke="#8a5200" strokeWidth="5" strokeLinecap="round" />
      {/* glass of water */}
      <path d="M32 74h40l-6 86H38Z" fill="#e1f1fa" />
      <path d="M36 106h32l-4 50H40Z" fill="#9fd2ee" />
      {/* capsule and tablet */}
      <g transform="rotate(-28 262 184)">
        <rect x="236" y="174" width="52" height="22" rx="11" fill="#fff" />
        <path d="M262 174h-15a11 11 0 0 0 0 22h15Z" fill="#8e72c9" />
      </g>
      <g transform="rotate(24 70 182)">
        <ellipse cx="70" cy="182" rx="17" ry="11" fill="#f7a9c0" />
        <path d="M70 173v18" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" />
      </g>
      {/* sparkles */}
      <path d="M278 30v16M270 38h16M50 40v12M44 46h12" stroke="#e0567f" strokeWidth="4" strokeLinecap="round" />
      <circle cx="112" cy="18" r="5" fill="#ffd36b" />
      <circle cx="214" cy="22" r="4" fill="#8e72c9" />
    </svg>
  );
}

/** A ring that fills as the day's items are done. */
export function Ring({ done, total }: { done: number; total: number }) {
  const around = 2 * Math.PI * 42;
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={`${done} of ${total} done`} className="h-20 w-20 shrink-0 sm:h-28 sm:w-28">
      <circle cx="50" cy="50" r="42" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="11" />
      {done > 0 && (
        <circle cx="50" cy="50" r="42" fill="none" stroke="#ffd36b" strokeWidth="11" strokeLinecap="round"
          strokeDasharray={`${(done / total) * around} ${around}`} transform="rotate(-90 50 50)" />
      )}
      <text x="50" y="50" textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="24" fontWeight="800">{done}/{total}</text>
    </svg>
  );
}
