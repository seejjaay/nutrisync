import { Character, type Look } from "./characters";

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      <rect width="48" height="48" rx="14" fill="#B31B5B" />
      <path d="M14 30c0-10 7-16 20-16 0 13-6 20-15 20-2 0-3.6-.6-5-4Z" fill="#fff" />
      <path d="M14 36c3-7 8-11 14-14" stroke="#B31B5B" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** The default picture for someone: a little character for their role. */
export const Avatar = ({ look, size }: { look: Look; size?: number }) => <Character look={look} size={size} />;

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
