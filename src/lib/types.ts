declare const brand: unique symbol;

/** Money is always whole centavos, never floating pesos. */
export type Centavos = number & { readonly [brand]: "Centavos" };
export const toCentavos = (pesos: number) => Math.round(pesos * 100) as Centavos;

export type Rating = 1 | 2 | 3 | 4 | 5;
export const isRating = (n: number): n is Rating => Number.isInteger(n) && n >= 1 && n <= 5;

export type MoneyKind = "expense" | "income";

export type Category = { id: string; name: string; kind: MoneyKind; keywords: string[] };

export type Capture =
  | { kind: MoneyKind; amount: Centavos; note: string; category: Category | null }
  | { kind: "set"; exercise: string; weightKg: number; reps: number; sets: number }
  | { kind: "checkin"; sleepHours?: number; mood?: Rating; energy?: Rating };

export type ParseResult =
  | { status: "empty" }
  | { status: "unknown" }
  | { status: "ok"; capture: Capture };

export type Txn = {
  id: string;
  kind: MoneyKind;
  amount: Centavos;
  note: string;
  categoryName: string;
  occurredAt: Date;
};

export type WorkoutSet = { id: string; exercise: string; weightKg: number; reps: number; performedAt: Date };

export type Checkin = { sleepHours: number | null; mood: Rating | null; energy: Rating | null };

export type Cadence = "weekly" | "monthly" | "yearly";
export type Subscription = { id: string; name: string; amount: Centavos; cadence: Cadence; nextDue: string };

export type Goal = { id: string; name: string; target: Centavos; saved: Centavos; deadline: string | null };

export type Today = {
  /** Local midnight of the day this snapshot describes. Labels derive from it, not from the clock. */
  asOf: Date;
  recent: Txn[];
  /** Spending per day this week, Monday first. */
  week: Centavos[];
  weeklyBudget: Centavos | null;
  checkin: Checkin;
  setsToday: WorkoutSet[];
  /** Heaviest weight ever lifted per exercise, before today. */
  bests: Map<string, number>;
  subscriptions: Subscription[];
  goals: Goal[];
};

export type MonthReport = {
  /** True while the month is still going, when `previous` covers only the days so far. */
  running: boolean;
  spent: Centavos;
  previousSpent: Centavos;
  earned: Centavos;
  /** Expense categories, largest first. */
  categories: { name: string; amount: Centavos; previous: Centavos }[];
};

export type PageName = "today" | "money" | "body";

/** How many nights the Body page charts. */
export const SLEEP_NIGHTS = 14;
export type BodyHistory = {
  /** Newest first. */
  sets: WorkoutSet[];
  /** Hours slept, by local day, over the last SLEEP_NIGHTS days. */
  sleep: Map<string, number>;
};
