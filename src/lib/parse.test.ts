import { describe, expect, it } from "vitest";
import { parse } from "./parse";
import type { Category } from "./types";

const cats: Category[] = [
  { id: "food", name: "Food", kind: "expense", keywords: ["lunch", "jollibee", "coffee"] },
  { id: "trans", name: "Transport", kind: "expense", keywords: ["jeep", "grab"] },
  { id: "other", name: "Other", kind: "expense", keywords: [] },
  { id: "allow", name: "Allowance", kind: "income", keywords: ["allowance"] },
  { id: "oinc", name: "Other income", kind: "income", keywords: [] },
];
const capture = (s: string) => {
  const r = parse(s, cats);
  if (r.status !== "ok") throw new Error(`expected ok for "${s}", got ${r.status}`);
  return r.capture;
};

describe("money", () => {
  it("reads an expense with the amount first", () => {
    expect(capture("250 lunch jollibee")).toMatchObject({ kind: "expense", amount: 25000, note: "lunch jollibee", category: { id: "food" } });
  });
  it("reads an expense with the amount last, peso sign and decimals", () => {
    expect(capture("coffee ₱125.50")).toMatchObject({ kind: "expense", amount: 12550, category: { id: "food" } });
  });
  it("reads thousands separators", () => {
    expect(capture("1,200 rent")).toMatchObject({ amount: 120000, category: { id: "other" } });
  });
  it("reads income with a plus sign", () => {
    expect(capture("+15000 allowance")).toMatchObject({ kind: "income", amount: 1500000, category: { id: "allow" } });
    expect(capture("+500")).toMatchObject({ kind: "income", amount: 50000, category: { id: "oinc" } });
  });
  it("logs expenses whose note mentions a check-in word", () => {
    expect(capture("250 energy drink")).toMatchObject({ kind: "expense", amount: 25000, note: "energy drink" });
    expect(capture("mood ring 300")).toMatchObject({ kind: "expense", amount: 30000 });
  });
  it("matches category keywords as whole words", () => {
    expect(capture("500 gift for parent")).toMatchObject({ category: { id: "other" } });
    expect(capture("80 jeeps")).toMatchObject({ category: { id: "trans" } });
  });
  it("refuses a bare number or a zero amount", () => {
    expect(parse("250", cats).status).toBe("unknown");
    expect(parse("0 lunch", cats).status).toBe("unknown");
  });
});

describe("workouts", () => {
  it("reads weight, reps and sets", () => {
    expect(capture("bench 60x5x3")).toEqual({ kind: "set", exercise: "Bench", weightKg: 60, reps: 5, sets: 3 });
  });
  it("defaults to one set and allows kg and spaces", () => {
    expect(capture("Front squat 82.5kg x 5")).toEqual({ kind: "set", exercise: "Front Squat", weightKg: 82.5, reps: 5, sets: 1 });
  });
  it("reads bodyweight sets", () => {
    expect(capture("pullups x8x3")).toEqual({ kind: "set", exercise: "Pullups", weightKg: 0, reps: 8, sets: 3 });
  });
});

describe("check-ins", () => {
  it("reads any combination of sleep, mood and energy", () => {
    expect(capture("slept 7.5 mood 4 energy 3")).toEqual({ kind: "checkin", sleepHours: 7.5, mood: 4, energy: 3 });
    expect(capture("mood 2")).toEqual({ kind: "checkin", sleepHours: undefined, mood: 2, energy: undefined });
  });
  it("rejects out-of-range ratings instead of clamping", () => {
    expect(parse("mood 9", cats).status).toBe("unknown");
    expect(parse("slept 30", cats).status).toBe("unknown");
  });
});

it("separates empty input from gibberish", () => {
  expect(parse("   ", cats).status).toBe("empty");
  expect(parse("hello there", cats).status).toBe("unknown");
});
