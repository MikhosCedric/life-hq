const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD (never toISOString, which is UTC). */
export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const startOfDay = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Monday 00:00 local of the week containing d. */
export const startOfWeek = (d = new Date()) => {
  const s = startOfDay(d);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
};

/** First day, 00:00 local, of the month `offset` months from d. */
export const startOfMonth = (d = new Date(), offset = 0) => new Date(d.getFullYear(), d.getMonth() + offset, 1);

/** Index 0 = Monday. */
export const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7;

/** Parses YYYY-MM-DD as a local date, not UTC midnight. */
export const parseDay = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
};

export const daysUntil = (day: string, from = new Date()) =>
  Math.round((parseDay(day).getTime() - startOfDay(from).getTime()) / 86_400_000);
