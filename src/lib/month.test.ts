import { describe, expect, it } from "vitest";
import { startOfMonth } from "./dates";
import { summarizeMonth } from "./month";
import { toCentavos, type MoneyKind } from "./types";

const entry = (pesos: number, categoryName: string, occurredAt: Date, kind: MoneyKind = "expense") =>
  ({ kind, amount: toCentavos(pesos), categoryName, occurredAt });
const dec = (d: number) => new Date(2026, 11, d, 12);
const nov = (d: number) => new Date(2026, 10, d, 12);

describe("summarizeMonth", () => {
  it("totals expenses by category, largest first, and keeps income apart", () => {
    const r = summarizeMonth(
      [entry(100, "Food", dec(1)), entry(300, "Bills", dec(2)), entry(50.25, "Food", dec(3)), entry(5000, "Allowance", dec(1), "income")],
      [], dec(1), dec(14),
    );
    expect(r.categories.map((c) => [c.name, c.amount])).toEqual([["Bills", 30000], ["Food", 15025]]);
    expect(r.spent).toBe(45025);
    expect(r.earned).toBe(500000);
  });

  it("compares a running month with last month up to the same day", () => {
    const r = summarizeMonth([entry(100, "Food", dec(2))], [entry(80, "Food", nov(14)), entry(900, "Food", nov(15))], dec(1), dec(14));
    expect(r.previousSpent).toBe(8000);
  });

  it("compares a finished month with the whole month before it", () => {
    const r = summarizeMonth([entry(100, "Food", nov(2))], [entry(80, "Food", new Date(2026, 9, 31))], nov(1), dec(14));
    expect(r.previousSpent).toBe(8000);
  });

  it("keeps a category that only had spending last month", () => {
    const r = summarizeMonth([], [entry(80, "Fun", nov(3))], dec(1), dec(14));
    expect(r.categories).toEqual([{ name: "Fun", amount: 0, previous: 8000 }]);
  });
});

it("startOfMonth steps across a year boundary", () => {
  expect(startOfMonth(new Date(2026, 11, 31), 1)).toEqual(new Date(2027, 0, 1));
  expect(startOfMonth(new Date(2026, 2, 31), -1)).toEqual(new Date(2026, 1, 1));
});
