/** Today's date in the Philippines, as YYYY-MM-DD. */
export const manilaDate = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(now);

export function ageOn(birthDate: string, today = manilaDate()): number {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

export const isAdult = (birthDate: string, today?: string) => ageOn(birthDate, today) >= 18;

/** The time in the Philippines, as HH:MM. */
export const manilaTime = (now = new Date()) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
