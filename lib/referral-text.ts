import { dateTime } from "./format";
import type { Status, Viewing } from "./referrals";

/** Where a referral stands, in words that fit who is reading. */
export function statusText(r: { status: Status; to: string; chosen: string | null }, viewing: Viewing): string {
  switch (r.status) {
    case "requested": return viewing === "receiver" ? "Offer times for this patient" : `Waiting for ${r.to} to offer times`;
    case "offered": return viewing === "family" ? "Pick a time" : "Waiting for the family to pick a time";
    case "booked": return `Visit on ${dateTime(r.chosen!)}`;
    case "seen": return viewing === "receiver" ? "Seen. Send your note" : "Seen. Waiting for the note";
    case "noted": return viewing === "family" ? `Seen. ${r.to} sent a note back` : "Note sent back";
    case "cancelled": return "Cancelled";
  }
}
