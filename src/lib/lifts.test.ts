import { expect, it } from "vitest";
import { liftProgress } from "./lifts";

const set = (exercise: string, weightKg: number, reps: number, day: number) =>
  ({ id: `${exercise}${weightKg}${reps}${day}`, exercise, weightKg, reps, performedAt: new Date(2026, 11, day, 18) });

it("tracks the heaviest set of each day, oldest first", () => {
  const [bench] = liftProgress([set("Bench", 62.5, 3, 9), set("Bench", 60, 5, 2), set("Bench", 50, 8, 2)]);
  expect(bench).toEqual({
    exercise: "Bench", unit: "kg", best: 62.5,
    sessions: [{ day: "2026-12-02", top: 60 }, { day: "2026-12-09", top: 62.5 }],
  });
});

it("counts reps for bodyweight exercises", () => {
  const [pullups] = liftProgress([set("Pullups", 0, 8, 2), set("Pullups", 0, 10, 2)]);
  expect(pullups).toMatchObject({ unit: "reps", best: 10 });
});

it("keeps an older all-time best that the loaded sets don't include", () => {
  expect(liftProgress([set("Bench", 60, 5, 2)], new Map([["Bench", 80]]))[0]!.best).toBe(80);
});

it("lists the most recently trained exercise first", () => {
  expect(liftProgress([set("Bench", 60, 5, 2), set("Squat", 90, 5, 4)]).map((l) => l.exercise)).toEqual(["Squat", "Bench"]);
});
