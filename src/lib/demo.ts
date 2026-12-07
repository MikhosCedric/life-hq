// Dev-only sample data for looking at the UI without an account (open the dev server with #demo).
import { localDay, startOfDay } from "./dates";
import type { Category, Centavos, Today } from "./types";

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
