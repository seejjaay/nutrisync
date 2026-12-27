// Default profile pictures: one little character per role. No photos are stored.
import type { Role } from "@/lib/types";

export type Look = Role | "child";

const INK = "#3a1f2e";
const SKIN = "#f4c29c";

const Face = ({ y = 29 }: { y?: number }) => (
  <>
    <circle cx="27" cy={y} r="1.7" fill={INK} />
    <circle cx="37" cy={y} r="1.7" fill={INK} />
    <circle cx="23.5" cy={y + 4} r="2.4" fill="#e0567f" opacity=".35" />
    <circle cx="40.5" cy={y + 4} r="2.4" fill="#e0567f" opacity=".35" />
    <path d={`M28 ${y + 5}q4 4 8 0`} fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
  </>
);

const Head = ({ cy = 28, r = 13 }) => (
  <>
    <rect x="28" y={cy + r - 4} width="8" height="9" rx="3" fill="#e9ae85" />
    <circle cx="32" cy={cy} r={r} fill={SKIN} />
  </>
);

const body = "M11 64c1-13 9-19 21-19s20 6 21 19Z";

const ART: Record<Look, { back: string; draw: React.ReactNode }> = {
  doctor: {
    back: "#d9eefa",
    draw: (
      <>
        <path d={body} fill="#fff" />
        <path d="M26 46l6 12 6-12Z" fill="#4d9fc9" />
        <path d="M26 46l6 14 6-14" fill="none" stroke="#c9d8e4" strokeWidth="1.6" />
        <Head />
        <path d="M19 27c-1-10 6-15 13-15s15 4 13 15c-3-1-4-5-4-7-5 4-13 5-19 4-1 1-2 2-3 3Z" fill="#4a2a38" />
        <Face />
        <path d="M23 47c-1 8 3 11 6 11M41 47c1 5 0 8-2 9" fill="none" stroke="#b31b5b" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="39" cy="58" r="3" fill="#fff" stroke="#b31b5b" strokeWidth="2.2" />
      </>
    ),
  },
  nurse: {
    back: "#dcf3e7",
    draw: (
      <>
        <path d={body} fill="#2f8f83" />
        <path d="M27 46l5 7 5-7Z" fill={SKIN} />
        <path d="M18 31c-2-12 5-20 14-20s16 8 14 20c-2 6-4 8-6 8l-16-1c-3-1-5-3-6-7Z" fill="#7a4a35" />
        <Head />
        <path d="M20 24c2-7 7-9 12-9s10 2 12 9c-4-2-7-4-8-6-4 4-10 6-16 6Z" fill="#7a4a35" />
        <path d="M21 17c1-7 6-9 11-9s10 2 11 9c-7-3-15-3-22 0Z" fill="#fff" />
        <path d="M32 16c-5-3-3-7 0-4 3-3 5 1 0 4Z" fill="#e0567f" />
        <Face />
      </>
    ),
  },
  patient: {
    back: "#ffe7d8",
    draw: (
      <>
        <path d={body} fill="#e0567f" />
        <path d="M26 46c1 5 11 5 12 0Z" fill="#c43d68" />
        <Head />
        <path d="M19 29c-2-11 5-17 13-17 9 0 15 6 13 17-2-2-3-6-3-9-6 2-14 1-17-3-2 4-4 7-6 12Z" fill="#3a2430" />
        <Face />
      </>
    ),
  },
  child: {
    back: "#fff0c4",
    draw: (
      <>
        <path d="M16 64c1-11 7-16 16-16s15 5 16 16Z" fill="#f08a3c" />
        <path d="M32 53l1.8 3.6 4 .5-2.9 2.7.8 3.9-3.7-1.9-3.7 1.9.8-3.9-2.9-2.7 4-.5Z" fill="#fff0c4" />
        <Head cy={32} r={15} />
        <path d="M17 31c-2-12 6-18 15-18s17 6 15 18c-3-2-4-6-4-8-7 3-16 3-21-1-2 2-4 5-5 9Z" fill="#5a3426" />
        <path d="M30 14c0-6 5-8 9-6-3 1-4 3-4 6Z" fill="#5a3426" />
        <Face y={34} />
      </>
    ),
  },
  caregiver: {
    back: "#ece5fb",
    draw: (
      <>
        <path d={body} fill="#8e72c9" />
        <path d="M27 46l5 18 5-18Z" fill="#fff" />
        <circle cx="32" cy="11" r="7" fill="#4a2a38" />
        <Head />
        <path d="M19 29c-2-11 5-17 13-17s15 6 13 17c-2-3-4-7-4-9-5 3-13 4-18 2-2 2-3 4-4 7Z" fill="#4a2a38" />
        <Face />
        <path d="M43 57c-6-3.5-3.5-8 0-5 3.500-3 6 1.500 0 5Z" fill="#ffd36b" />
      </>
    ),
  },
};

export function Character({ look, size = 48 }: { look: Look; size?: number }) {
  const art = ART[look];
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="shrink-0 overflow-hidden rounded-full" style={{ background: art.back }}>
      {art.draw}
    </svg>
  );
}
