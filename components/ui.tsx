import Image from "next/image";
import logo from "@/assets/logo.webp";
import { faceFor } from "@/lib/faces";
import { Character, type Look } from "./characters";

export function Logo({ size = 32 }: { size?: number }) {
  return <Image src={logo} alt="" width={size} height={size} unoptimized loading="eager" className="shrink-0 rounded-xl" />;
}

/** The default picture for someone: a little character for their role. */
export const Avatar = ({ look, name, size }: { look: Look; name?: string; size?: number }) => <Character look={faceFor(look, name)} size={size} />;

export function PageHead({ title, sub, back, action }: { title: string; sub?: React.ReactNode; back?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="mb-6 lg:mb-8">
      {back && <p className="mb-2 text-small font-bold">{back}</p>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1>{title}</h1>
        {action}
      </div>
      {sub && <p className="mt-1 text-muted">{sub}</p>}
    </header>
  );
}

export function Allergies({ food, medicine }: { food: string[]; medicine: string }) {
  if (!food.length && !medicine) return <p className="text-muted">No allergies recorded.</p>;
  return (
    <ul className="flex flex-wrap gap-2">
      {food.map((a) => <li key={a} className="chip chip-alert">⚠ Food: {a}</li>)}
      {medicine && <li className="chip chip-alert">⚠ Medicine: {medicine}</li>}
    </ul>
  );
}
