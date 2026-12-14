import { startOfMonth } from "./dates";
import type { Centavos, MonthReport, Txn } from "./types";

type Entry = Pick<Txn, "kind" | "amount" | "categoryName" | "occurredAt">;

/**
 * Totals for one month. While that month is still running, the previous one is cut at the same
 * day of the month, so the 5th is compared with the 5th and not with a full month.
 */
export function summarizeMonth(entries: Entry[], previous: Entry[], month: Date, now = new Date()): MonthReport {
  const running = startOfMonth(now).getTime() === startOfMonth(month).getTime();
  const comparable = running ? previous.filter((e) => e.occurredAt.getDate() <= now.getDate()) : previous;

  const byCategory = new Map<string, { amount: number; previous: number }>();
  const add = (e: Entry, field: "amount" | "previous") => {
    if (e.kind !== "expense") return;
    const row = byCategory.get(e.categoryName) ?? { amount: 0, previous: 0 };
    row[field] += e.amount;
    byCategory.set(e.categoryName, row);
  };
  entries.forEach((e) => add(e, "amount"));
  comparable.forEach((e) => add(e, "previous"));

  const categories = [...byCategory]
    .map(([name, v]) => ({ name, amount: v.amount as Centavos, previous: v.previous as Centavos }))
    .sort((a, b) => b.amount - a.amount || b.previous - a.previous);
  const sum = (ns: number[]) => ns.reduce((a, n) => a + n, 0) as Centavos;

  return {
    running,
    spent: sum(categories.map((c) => c.amount)),
    previousSpent: sum(categories.map((c) => c.previous)),
    earned: sum(entries.filter((e) => e.kind === "income").map((e) => e.amount)),
    categories,
  };
}
