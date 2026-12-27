// The pictures for meals, medicines and feeds, and the one used where a screen would otherwise feel bare.
import Image, { type StaticImageData } from "next/image";
import breakfastArt from "@/assets/breakfast.webp";
import lunchArt from "@/assets/lunch.webp";
import dinnerArt from "@/assets/dinner.webp";
import snackArt from "@/assets/snack.webp";
import medicineArt from "@/assets/medicine.webp";
import ivArt from "@/assets/iv.webp";
import labArt from "@/assets/lab.webp";
import careArt from "@/assets/care.webp";

export type Glyph = "Breakfast" | "Lunch" | "Dinner" | "Snack" | "medicine" | "feed" | "vitals" | "lab";

const PICTURES: Record<Exclude<Glyph, "vitals">, StaticImageData> = {
  Breakfast: breakfastArt, Lunch: lunchArt, Dinner: dinnerArt, Snack: snackArt,
  medicine: medicineArt, feed: ivArt, lab: labArt,
};

const FRAME = "shrink-0 rounded-2xl shadow-[0_2px_8px_rgb(58_31_46/0.12)]";

export function KindIcon({ glyph, size = 52 }: { glyph: Glyph; size?: number }) {
  if (glyph !== "vitals") return <Image src={PICTURES[glyph]} alt="" width={size} height={size} unoptimized loading="eager" className={FRAME} />;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className={FRAME} style={{ background: "#fff0d6" }}>
      <>
        <path d="M24 38C13 31 9 25 9 19a8 8 0 0 1 15-4 8 8 0 0 1 15 4c0 6-4 12-15 19Z" fill="#e0567f" />
        <path d="M11 24h8l3-6 4 11 3-5h8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </>
    </svg>
  );
}

/** Set its width with a class; the height follows. */
export function Plate({ className = "" }: { className?: string }) {
  return <Image src={careArt} alt="" unoptimized loading="eager" className={`h-auto ${className}`} />;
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
