// Halfway reminders: when they are due and what they say. Kept free of side effects so it can be tested.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const SEND_HOUR = 16; // 4pm UK: after school, and well before bedtime

/** Whole days since 1970 for an issue's "Monday 28 December 2026", or null if it can't be read. */
export function weekDay(weekOf: unknown): number | null {
  const m = String(weekOf ?? "").match(/(\d{1,2}) ([A-Z][a-z]+) (\d{4})$/);
  const mon = m ? MONTHS.indexOf(m[2]) : -1;
  return m && mon > -1 ? Date.UTC(+m[3], mon, +m[1]) / 864e5 : null;
}

/** Today's UK date and hour, whatever the time of year. */
export function ukNow(now: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, day: Date.UTC(+p.year, +p.month - 1, +p.day) / 864e5, hour: +p.hour };
}

/** 3, 2 or 1 when a reminder is due now (the Friday, Saturday and Sunday before the next issue), otherwise 0. */
export function daysLeft(weekOf: unknown, now: Date): number {
  const w = weekDay(weekOf), t = ukNow(now);
  if (w === null || t.hour !== SEND_HOUR) return 0;
  const left = w + 7 - t.day;
  return left >= 1 && left <= 3 ? left : 0;
}

export function reminderText(issue: number, left: number): string {
  if (left === 1) return `📰 A new Scoop lands tomorrow! There's still time for a few more stories in Issue ${issue}.`;
  return `📚 ${left} days until the next Scoop. Fancy another story from Issue ${issue}?`;
}
