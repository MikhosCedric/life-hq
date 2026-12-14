import { supabase } from "./supabase";
import { localDay, startOfDay, startOfMonth, startOfWeek, weekdayIndex } from "./dates";
import { summarizeMonth } from "./month";
import { SLEEP_NIGHTS } from "./types";
import type { BodyHistory, Cadence, Capture, Category, Centavos, Checkin, Goal, MonthReport, Rating, Subscription, Today, Txn, WorkoutSet } from "./types";

/**
 * Every Supabase call goes through here: an error becomes a thrown Error.
 * The caller names the row shape it selected; the mappers below turn rows into domain types.
 */
async function q<T = unknown>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data as T;
}

export type Undo = () => Promise<void>;

const DEFAULT_CATEGORIES: Omit<Category, "id">[] = [
  { name: "Food", kind: "expense", keywords: ["lunch", "dinner", "breakfast", "coffee", "jollibee", "mcdo", "food", "snack", "milk tea", "meal", "grocer", "merienda"] },
  { name: "Transport", kind: "expense", keywords: ["jeep", "mrt", "lrt", "taxi", "grab", "angkas", "gas", "fare", "joyride", "bus", "trike"] },
  { name: "Bills", kind: "expense", keywords: ["load", "internet", "electric", "water", "rent", "wifi", "meralco"] },
  { name: "School", kind: "expense", keywords: ["book", "print", "xerox", "tuition", "school", "supplies"] },
  { name: "Health", kind: "expense", keywords: ["gym", "protein", "meds", "vitamin", "doctor", "creatine"] },
  { name: "Fun", kind: "expense", keywords: ["movie", "game", "steam", "netflix", "concert", "gift"] },
  { name: "Other", kind: "expense", keywords: [] },
  { name: "Allowance", kind: "income", keywords: ["allowance", "baon"] },
  { name: "Salary", kind: "income", keywords: ["salary", "pay", "freelance", "commission"] },
  { name: "Other income", kind: "income", keywords: [] },
];

/** Safe to run on every sign-in: existing rows are left alone. */
export async function ensureDefaults(): Promise<void> {
  await q(supabase.from("categories").upsert(DEFAULT_CATEGORIES, { onConflict: "user_id,name,kind", ignoreDuplicates: true }));
  await q(supabase.from("accounts").upsert([{ name: "Cash", kind: "cash" }], { onConflict: "user_id,name", ignoreDuplicates: true }));
}

export async function loadCategories(): Promise<Category[]> {
  return q(supabase.from("categories").select("id,name,kind,keywords").order("name"));
}

type TxnRow = { id: string; kind: Txn["kind"]; amount_cents: number; note: string; occurred_at: string; categories: { name: string } | null };
const toTxn = (r: TxnRow): Txn => ({
  id: r.id,
  kind: r.kind,
  amount: r.amount_cents as Centavos,
  note: r.note,
  categoryName: r.categories?.name ?? (r.kind === "income" ? "Income" : "Other"),
  occurredAt: new Date(r.occurred_at),
});

type SetRow = { id: string; weight_kg: number; reps: number; performed_at: string; exercises: { name: string } | null };
const toSet = (r: SetRow): WorkoutSet => ({
  id: r.id,
  exercise: r.exercises?.name ?? "Exercise",
  weightKg: Number(r.weight_kg),
  reps: r.reps,
  performedAt: new Date(r.performed_at),
});

type SubRow = { id: string; name: string; amount_cents: number; cadence: Cadence; next_due: string };
const toSub = (r: SubRow): Subscription => ({ id: r.id, name: r.name, amount: r.amount_cents as Centavos, cadence: r.cadence, nextDue: r.next_due });

type GoalRow = { id: string; name: string; target_cents: number; saved_cents: number; deadline: string | null };
const toGoal = (r: GoalRow): Goal => ({ id: r.id, name: r.name, target: r.target_cents as Centavos, saved: r.saved_cents as Centavos, deadline: r.deadline });

const TXN_COLS = "id,kind,amount_cents,note,occurred_at,categories(name)";
const SET_COLS = "id,weight_kg,reps,performed_at,exercises(name)";

export async function loadToday(): Promise<Today> {
  const weekStart = startOfWeek();
  const dayStart = startOfDay();
  const [weekRows, recentRows, budgetRows, checkRows, setRows, subRows, goalRows, bestRows] = await Promise.all([
    q<{ amount_cents: number; occurred_at: string }[]>(
      supabase.from("transactions").select("amount_cents,occurred_at").eq("kind", "expense").gte("occurred_at", weekStart.toISOString()),
    ),
    q<TxnRow[]>(supabase.from("transactions").select(TXN_COLS).order("occurred_at", { ascending: false }).limit(7)),
    q<{ amount_cents: number }[]>(supabase.from("budgets").select("amount_cents").is("category_id", null).eq("period", "weekly")),
    q<{ sleep_hours: number | null; mood: number | null; energy: number | null }[]>(
      supabase.from("checkins").select("sleep_hours,mood,energy").eq("day", localDay()),
    ),
    q<SetRow[]>(supabase.from("workout_sets").select(SET_COLS).gte("performed_at", dayStart.toISOString()).order("performed_at")),
    q<SubRow[]>(supabase.from("subscriptions").select("id,name,amount_cents,cadence,next_due").eq("active", true).order("next_due")),
    q<GoalRow[]>(supabase.from("savings_goals").select("id,name,target_cents,saved_cents,deadline").order("created_at")),
    q<{ exercise: string; best: number }[]>(supabase.rpc("exercise_bests", { before: dayStart.toISOString() })),
  ]);

  const week = Array.from({ length: 7 }, () => 0);
  for (const r of weekRows) week[weekdayIndex(new Date(r.occurred_at))]! += r.amount_cents;

  const setsToday = setRows.map(toSet);
  const bests = new Map(bestRows.map((r) => [r.exercise, Number(r.best)] as const));

  const c = checkRows[0];
  const checkin: Checkin = {
    sleepHours: c?.sleep_hours == null ? null : Number(c.sleep_hours),
    mood: (c?.mood ?? null) as Rating | null,
    energy: (c?.energy ?? null) as Rating | null,
  };

  return {
    asOf: dayStart,
    recent: recentRows.map(toTxn),
    week: week as Centavos[],
    weeklyBudget: (budgetRows[0]?.amount_cents ?? null) as Centavos | null,
    checkin,
    setsToday,
    bests,
    subscriptions: subRows.map(toSub),
    goals: goalRows.map(toGoal),
  };
}

const deleteIds = (table: string, ids: string[]) => async () => {
  await q(supabase.from(table).delete().in("id", ids));
};

/** Saves one capture and returns how to take it back. */
export async function save(c: Capture): Promise<Undo> {
  switch (c.kind) {
    case "expense":
    case "income": {
      const row = await q<{ id: string }>(
        supabase.from("transactions").insert({ kind: c.kind, amount_cents: c.amount, note: c.note, category_id: c.category?.id ?? null }).select("id").single(),
      );
      return deleteIds("transactions", [row.id]);
    }
    case "set": {
      const ex = await q<{ id: string }>(
        supabase.from("exercises").upsert({ name: c.exercise }, { onConflict: "user_id,name" }).select("id").single(),
      );
      const rows = Array.from({ length: c.sets }, () => ({ exercise_id: ex.id, weight_kg: c.weightKg, reps: c.reps }));
      const inserted = await q<{ id: string }[]>(supabase.from("workout_sets").insert(rows).select("id"));
      return deleteIds("workout_sets", inserted.map((r) => r.id));
    }
    case "checkin":
      return saveCheckin({ sleepHours: c.sleepHours, mood: c.mood, energy: c.energy });
  }
}

type CheckinPatch = { sleepHours?: number; mood?: Rating; energy?: Rating };

/** Merges into today's single check-in row; undo restores the previous row exactly. */
export async function saveCheckin(patch: CheckinPatch): Promise<Undo> {
  const day = localDay();
  const before = await q<{ sleep_hours: number | null; mood: number | null; energy: number | null }[]>(
    supabase.from("checkins").select("sleep_hours,mood,energy").eq("day", day),
  );
  const prev = before[0];
  // Write only the fields this patch sets, so two quick taps (mood, then energy) can't erase each other.
  const next = {
    day,
    ...(patch.sleepHours !== undefined && { sleep_hours: patch.sleepHours }),
    ...(patch.mood !== undefined && { mood: patch.mood }),
    ...(patch.energy !== undefined && { energy: patch.energy }),
  };
  await q(supabase.from("checkins").upsert(next, { onConflict: "user_id,day" }));
  return async () => {
    if (prev) await q(supabase.from("checkins").upsert({ day, ...prev }, { onConflict: "user_id,day" }));
    else await q(supabase.from("checkins").delete().eq("day", day));
  };
}

/** Deletes one row and returns an undo that puts the identical row (same id) back. */
async function deleteWithUndo(table: string, id: string): Promise<Undo> {
  const row = await q<Record<string, unknown>>(supabase.from(table).select("*").eq("id", id).single());
  await q(supabase.from(table).delete().eq("id", id));
  return async () => { await q(supabase.from(table).insert(row)); };
}

export const deleteTxn = (id: string) => deleteWithUndo("transactions", id);

export async function loadTxns(limit: number): Promise<Txn[]> {
  const rows = await q<TxnRow[]>(supabase.from("transactions").select(TXN_COLS).order("occurred_at", { ascending: false }).limit(limit));
  return rows.map(toTxn);
}

export async function loadBody(): Promise<BodyHistory> {
  const since = startOfDay();
  since.setDate(since.getDate() - (SLEEP_NIGHTS - 1));
  const [sets, sleep] = await Promise.all([
    q<SetRow[]>(supabase.from("workout_sets").select(SET_COLS).order("performed_at", { ascending: false }).limit(1000)),
    q<{ day: string; sleep_hours: number }[]>(
      supabase.from("checkins").select("day,sleep_hours").gte("day", localDay(since)).not("sleep_hours", "is", null),
    ),
  ]);
  return { sets: sets.map(toSet), sleep: new Map(sleep.map((r) => [r.day, Number(r.sleep_hours)] as const)) };
}

/** PostgREST returns at most 1,000 rows per request, so keep reading until a short page. */
async function txnsIn(from: Date, to: Date): Promise<Txn[]> {
  const PAGE = 1000;
  const all: Txn[] = [];
  for (;;) {
    const rows = await q<TxnRow[]>(
      supabase.from("transactions").select(TXN_COLS).gte("occurred_at", from.toISOString()).lt("occurred_at", to.toISOString())
        .order("occurred_at").order("id").range(all.length, all.length + PAGE - 1),
    );
    all.push(...rows.map(toTxn));
    if (rows.length < PAGE) return all;
  }
}

export async function loadMonth(month: Date): Promise<MonthReport> {
  const start = startOfMonth(month);
  const [entries, previous] = await Promise.all([txnsIn(start, startOfMonth(start, 1)), txnsIn(startOfMonth(start, -1), start)]);
  return summarizeMonth(entries, previous, start);
}

export const deleteSet = (id: string) => deleteWithUndo("workout_sets", id);

export async function setWeeklyBudget(amount: Centavos | null) {
  if (amount === null) await q(supabase.from("budgets").delete().is("category_id", null).eq("period", "weekly"));
  else await q(supabase.from("budgets").upsert({ category_id: null, period: "weekly", amount_cents: amount }, { onConflict: "user_id,category_id,period" }));
}

export async function addSubscription(s: Omit<Subscription, "id">) {
  await q(supabase.from("subscriptions").insert({ name: s.name, amount_cents: s.amount, cadence: s.cadence, next_due: s.nextDue, due_day: Number(s.nextDue.slice(8, 10)) }));
}

/** Logs the payment and rolls the due date forward in one database transaction. */
export async function paySubscription(s: Subscription, billsCategory: Category | null): Promise<Undo> {
  const txn = await q<string>(supabase.rpc("pay_subscription", { sub_id: s.id, category: billsCategory?.id ?? null }));
  return async () => { await q(supabase.rpc("unpay_subscription", { sub_id: s.id, txn, prev_due: s.nextDue })); };
}

export async function removeSubscription(id: string) {
  await q(supabase.from("subscriptions").update({ active: false }).eq("id", id));
}

export async function addGoal(g: Omit<Goal, "id" | "saved">) {
  await q(supabase.from("savings_goals").insert({ name: g.name, target_cents: g.target, deadline: g.deadline }));
}

/** Adds (negative withdraws) atomically in the database; returns the amount that actually moved. */
export async function depositToGoal(g: Goal, amount: Centavos): Promise<Centavos> {
  return q<Centavos>(supabase.rpc("deposit_goal", { goal_id: g.id, amount }));
}

export const deleteGoal = (id: string) => deleteWithUndo("savings_goals", id);
