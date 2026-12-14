// Dev-only sample data for looking at the UI without an account (open the dev server with #demo).
import { localDay, startOfDay, startOfMonth } from "./dates";
import { summarizeMonth } from "./month";
import type { BodyHistory, Category, Centavos, MonthReport, Today } from "./types";

export const DEMO = import.meta.env.DEV && typeof location !== "undefined" && location.hash === "#demo";

const c = (pesos: number) => (pesos * 100) as Centavos;
const at = (h: number, m: number, daysAgo = 0) => {
  const d = startOfDay();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m);
  return d;
};

export const demoCategories: Category[] = [
  { id: "f", name: "Food", kind: "expense", keywords: ["lunch", "coffee", "jollibee"] },
  { id: "t", name: "Transport", kind: "expense", keywords: ["jeep", "grab"] },
  { id: "o", name: "Other", kind: "expense", keywords: [] },
  { id: "a", name: "Allowance", kind: "income", keywords: ["allowance"] },
  { id: "oi", name: "Other income", kind: "income", keywords: [] },
];

export function demoToday(): Today {
  const idx = (new Date().getDay() + 6) % 7;
  const week = [420, 610, 280, 900, 350, 520, 0].map((v, i) => (i < idx ? c(v) : i === idx ? c(361) : c(0)));
  return {
    asOf: startOfDay(),
    recent: [
      { id: "1", kind: "expense", amount: c(250), note: "lunch jollibee", categoryName: "Food", occurredAt: at(12, 20) },
      { id: "2", kind: "expense", amount: c(85), note: "coffee", categoryName: "Food", occurredAt: at(8, 12) },
      { id: "3", kind: "expense", amount: c(26), note: "jeep to school", categoryName: "Transport", occurredAt: at(7, 40) },
      { id: "4", kind: "income", amount: c(15000), note: "allowance", categoryName: "Allowance", occurredAt: at(9, 0, 1) },
      { id: "5", kind: "expense", amount: c(320), note: "printing thesis draft", categoryName: "School", occurredAt: at(15, 5, 2) },
      { id: "6", kind: "expense", amount: c(149), note: "Spotify", categoryName: "Bills", occurredAt: at(10, 0, 3) },
    ],
    week,
    weeklyBudget: c(3500),
    checkin: { sleepHours: 6.5, mood: 4, energy: 3 },
    setsToday: [
      { id: "s1", exercise: "Bench", weightKg: 60, reps: 5, performedAt: at(7, 0) },
      { id: "s2", exercise: "Bench", weightKg: 60, reps: 5, performedAt: at(7, 4) },
      { id: "s3", exercise: "Overhead Press", weightKg: 35, reps: 6, performedAt: at(7, 12) },
    ],
    bests: new Map([["Bench", 57.5], ["Overhead Press", 37.5]]),
    subscriptions: [
      { id: "b1", name: "Spotify", amount: c(149), cadence: "monthly", nextDue: localDay(new Date(Date.now() + 3 * 86_400_000)) },
      { id: "b2", name: "Netflix", amount: c(549), cadence: "monthly", nextDue: localDay(new Date(Date.now() + 31 * 86_400_000)) },
    ],
    goals: [{ id: "g1", name: "Laptop fund", target: c(50000), saved: c(31000), deadline: `${new Date().getFullYear() + 1}-04-30` }],
  };
}

/** This month and the two before it have entries; older months are empty. */
export function demoMonth(month: Date): MonthReport {
  const spend: [string, number[]][] = [["Food", [3240, 2810, 3900]], ["Transport", [940, 1120, 870]], ["Bills", [1699, 1699, 1550]], ["School", [1320, 0, 400]], ["Fun", [0, 750, 300]]];
  const entriesFor = (m: Date) => {
    const now = startOfMonth();
    const ago = (now.getFullYear() - m.getFullYear()) * 12 + now.getMonth() - m.getMonth();
    const rows = spend.flatMap(([categoryName, byAge]) => (byAge[ago] ? [{ kind: "expense" as const, amount: c(byAge[ago]), categoryName, occurredAt: m }] : []));
    return rows.length ? [...rows, { kind: "income" as const, amount: c(15000), categoryName: "Allowance", occurredAt: m }] : [];
  };
  return summarizeMonth(entriesFor(month), entriesFor(startOfMonth(month, -1)), month);
}

export function demoBody(): BodyHistory {
  // Best set of each session, oldest first. Zero reps marks a bodyweight move, where the number is the reps.
  const plan: [string, number, number[]][] = [
    ["Bench", 5, [50, 52.5, 52.5, 55, 57.5, 60]], ["Squat", 5, [70, 75, 75, 80, 82.5, 85]],
    ["Overhead Press", 6, [32.5, 35, 37.5, 35, 35, 35]], ["Pullups", 0, [6, 7, 7, 8, 9, 10]],
  ];
  const sets = plan.flatMap(([exercise, reps, tops]) =>
    tops.map((top, i) => ({
      id: `${exercise}${i}`, exercise, weightKg: reps ? top : 0, reps: reps || top,
      performedAt: at(7, 0, (tops.length - 1 - i) * 4 + (exercise === "Squat" ? 1 : 0)),
    })),
  ).sort((a, b) => b.performedAt.getTime() - a.performedAt.getTime());
  const hours = [7, 6.5, 8, null, 5.5, 7.5, 8.5, 6, 7, null, 6.5, 7.5, 8, 6.5];
  const sleep = new Map(hours.flatMap((h, i) => (h === null ? [] : [[localDay(at(0, 0, hours.length - 1 - i)), h] as const])));
  return { sets, sleep };
}
