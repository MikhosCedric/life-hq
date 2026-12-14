import { localDay } from "./dates";
import type { WorkoutSet } from "./types";

export type Lift = {
  exercise: string;
  /** Bodyweight moves have no load, so their progress is counted in reps. */
  unit: "kg" | "reps";
  best: number;
  /** Best set of each training day, oldest first. Never empty. */
  sessions: { day: string; top: number }[];
};

/** Strength progress per exercise, most recently trained first. `allTime` covers sets older than `sets`. */
export function liftProgress(sets: WorkoutSet[], allTime: ReadonlyMap<string, number> = new Map()): Lift[] {
  const byExercise = new Map<string, WorkoutSet[]>();
  for (const s of sets) {
    const own = byExercise.get(s.exercise);
    if (own) own.push(s);
    else byExercise.set(s.exercise, [s]);
  }

  return [...byExercise]
    .map(([exercise, own]): Lift => {
      const before = allTime.get(exercise) ?? 0;
      const loaded = before > 0 || own.some((s) => s.weightKg > 0);
      const byDay = new Map<string, number>();
      for (const s of own) {
        const day = localDay(s.performedAt);
        byDay.set(day, Math.max(byDay.get(day) ?? 0, loaded ? s.weightKg : s.reps));
      }
      const sessions = [...byDay].map(([day, top]) => ({ day, top })).sort((a, b) => a.day.localeCompare(b.day));
      return { exercise, unit: loaded ? "kg" : "reps", best: Math.max(before, ...sessions.map((s) => s.top)), sessions };
    })
    .sort((a, b) => b.sessions.at(-1)!.day.localeCompare(a.sessions.at(-1)!.day) || a.exercise.localeCompare(b.exercise));
}
