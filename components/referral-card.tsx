import Link from "next/link";
import { path, type Mode } from "@/lib/mode";
import { statusText } from "@/lib/referral-text";
import type { ReferralRow } from "@/lib/referrals";
import { Avatar } from "./ui";

export function ReferralCard({ mode, referral }: { mode: Mode; referral: ReferralRow }) {
  const title = referral.viewing === "receiver" ? referral.patient : `Referral to ${referral.to}`;
  const waiting =
    (referral.viewing === "family" && referral.status === "offered") ||
    (referral.viewing === "receiver" && ["requested", "booked", "seen"].includes(referral.status));
  return (
    <Link href={path(mode, `/referrals/${referral.id}`)} className="card card-link flex items-center gap-4 !p-4">
      <Avatar look={referral.viewing === "receiver" ? "patient" : "doctor"} name={referral.viewing === "receiver" ? referral.patient : referral.to} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block font-extrabold">{title}</span>
        <span className="block text-small text-muted">From {referral.from}</span>
        <span className={`mt-1 chip ${waiting ? "chip-now" : ""}`}>{statusText(referral, referral.viewing)}</span>
      </span>
      <span aria-hidden="true" className="text-lead text-rose">›</span>
    </Link>
  );
}
