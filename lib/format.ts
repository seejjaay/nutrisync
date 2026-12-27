const TZ = "Asia/Manila";

export const todayLabel = (now = new Date()) =>
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "long", month: "long", day: "numeric" }).format(now);

export function greeting(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hourCycle: "h23" }).format(now));
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** How to address someone in passing: a first name, or "Dr." with the surname. */
export function firstName(name: string) {
  const words = name.replace(/,.*$/, "").trim().split(/\s+/);
  return /^dr\.?$/i.test(words[0]) && words.length > 1 ? `Dr. ${words.at(-1)}` : words[0];
}

/** "07:30" as "7:30 AM". */
export function clock(time: string) {
  const hour = Number(time.slice(0, 2));
  return `${hour % 12 || 12}:${time.slice(3, 5)} ${hour < 12 ? "AM" : "PM"}`;
}

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

/** "2026-12-27" as "Sun, Dec 27". */
export const shortDay = (date: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).format(new Date(`${date}T00:00:00Z`));
