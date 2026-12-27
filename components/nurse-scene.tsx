"use client";

import Image, { type StaticImageData } from "next/image";
import { useState } from "react";
import glass from "@/assets/scene/glass.webp";
import nurse from "@/assets/scene/nurse.webp";
import pills from "@/assets/scene/pills.webp";
import plate from "@/assets/scene/plate.webp";
import spark from "@/assets/scene/spark.webp";

// Where each piece sits on a 728 by 1050 stage, and what it does when pressed. The top is left clear for what she says.
type Piece = {
  id: string; art: StaticImageData; left: number; top: number; width: number; /** How far it follows the pointer. */ depth: number;
  label: string; says: string[]; press: Keyframe[];
};

const PIECES: Piece[] = [
  {
    id: "nurse", art: nurse, left: 152, top: 110, width: 553, depth: 6, label: "Say hello to the nurse",
    says: ["Hi! I’m here to help.", "Allergies come first.", "Right meal, right patient."],
    press: [{ translate: "0 0", scale: "1" }, { translate: "0 -5%", scale: "1.03" }, { translate: "0 0", scale: "0.99" }, { translate: "0 0", scale: "1" }],
  },
  {
    id: "plate", art: plate, left: 174, top: 740, width: 540, depth: 12, label: "Plate of food",
    says: ["Yum! Lunch is served."],
    press: [{ rotate: "0deg" }, { rotate: "-5deg" }, { rotate: "4deg" }, { rotate: "-2deg" }, { rotate: "0deg" }],
  },
  {
    id: "glass", art: glass, left: 12, top: 674, width: 150, depth: 17, label: "Glass of water",
    says: ["Sip, sip. Fluids get logged."],
    press: [{ rotate: "0deg", translate: "0 0" }, { rotate: "16deg", translate: "0 -12%" }, { rotate: "-6deg" }, { rotate: "0deg", translate: "0 0" }],
  },
  {
    id: "pills", art: pills, left: 100, top: 948, width: 136, depth: 22, label: "Medicines",
    says: ["Medicine time, right on schedule."],
    press: [{ translate: "0 0", rotate: "0deg" }, { translate: "0 -70%", rotate: "180deg" }, { translate: "0 0", rotate: "360deg" }, { translate: "0 -15%", rotate: "360deg" }, { translate: "0 0", rotate: "360deg" }],
  },
];

const SPARKS = [[138, 290, 46], [154, 486, 36], [674, 388, 46], [648, 528, 30]];
const at = (left: number, top: number, width: number) => ({ left: `${(left / 728) * 100}%`, top: `${(top / 1050) * 100}%`, width: `${(width / 728) * 100}%` });
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The nurse and the meal, in layers that drift, lean toward the pointer and answer when pressed. */
export function NurseScene({ className = "" }: { className?: string }) {
  const [says, setSays] = useState("");
  const [turn, setTurn] = useState(0);

  const press = (piece: Piece, button: HTMLElement) => {
    // The nurse has a few things to say, in order.
    setSays(piece.says[piece.id === "nurse" ? turn % piece.says.length : 0]);
    if (piece.id === "nurse") setTurn(turn + 1);
    if (still()) return;
    button.querySelector<HTMLElement>(".react")?.animate(piece.press, { duration: 700, easing: "cubic-bezier(.3,.7,.3,1)" });
    button.parentElement?.querySelectorAll<HTMLElement>(".spark img").forEach((s, i) =>
      s.animate([{ scale: "1", rotate: "0deg" }, { scale: "1.9", rotate: "90deg" }, { scale: "1", rotate: "0deg" }], { duration: 650, delay: i * 60, easing: "ease-out" }));
  };

  const lean = (e: React.PointerEvent<HTMLDivElement>) => {
    if (still()) return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--x", String(((e.clientX - box.left) / box.width - 0.5) * 2));
    e.currentTarget.style.setProperty("--y", String(((e.clientY - box.top) / box.height - 0.5) * 2));
  };

  return (
    <div className={`scene ${className}`} onPointerMove={lean}
      onPointerLeave={(e) => { e.currentTarget.style.setProperty("--x", "0"); e.currentTarget.style.setProperty("--y", "0"); }}>
      {SPARKS.map(([left, top, width], i) => (
        <span key={i} aria-hidden="true" className="spark piece" style={{ ...at(left, top, width), ["--depth" as string]: -8 }}>
          <span className="idle" style={{ animationDelay: `${i * -0.7}s` }}><Image src={spark} alt="" unoptimized loading="eager" /></span>
        </span>
      ))}
      {PIECES.map((p) => (
        <button key={p.id} type="button" className={`piece ${p.id}`} aria-label={p.label} style={{ ...at(p.left, p.top, p.width), ["--depth" as string]: p.depth }}
          onClick={(e) => press(p, e.currentTarget)}>
          <span className="idle"><span className="react"><Image src={p.art} alt="" unoptimized loading="eager" /></span></span>
        </button>
      ))}
      <p role="status" className={says ? "bubble" : "sr-only"}>{says}</p>
    </div>
  );
}
