import { isRating, toCentavos, type Capture, type Category, type MoneyKind, type ParseResult } from "./types";

const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const toNum = (s: string) => Number(s.replace(/,/g, ""));
const ok = (capture: Capture): ParseResult => ({ status: "ok", capture });
const UNKNOWN: ParseResult = { status: "unknown" };

const titleCase = (s: string) =>
  s.trim().replace(/\s+/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

/** Picks the category whose keywords appear in the note; falls back to "Other". */
export function matchCategory(note: string, kind: MoneyKind, categories: Category[]): Category | null {
  const words = note.toLowerCase();
  const pool = categories.filter((c) => c.kind === kind);
  // Whole words only (plurals allowed): "rent" must not match "parent", nor "bus" "business".
  const hit = (k: string) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:e?s)?\\b`).test(words);
  return (
    pool.find((c) => c.keywords.some(hit)) ??
    pool.find((c) => c.name.toLowerCase().startsWith("other")) ??
    null
  );
}

function parseCheckin(s: string): ParseResult | null {
  if (!/\b(slept|sleep|mood|energy)\b/i.test(s)) return null;
  const grab = (re: RegExp) => {
    const m = s.match(re);
    return m?.[1] === undefined ? undefined : Number(m[1]);
  };
  const sleepHours = grab(/\b(?:slept|sleep)\s*(\d+(?:\.\d+)?)/i);
  const mood = grab(/\bmood\s*(\d+)/i);
  const energy = grab(/\benergy\s*(\d+)/i);
  // "250 energy drink" mentions a keyword but carries no rating: let the money parser try it.
  if (sleepHours === undefined && mood === undefined && energy === undefined) return null;
  if (sleepHours !== undefined && (sleepHours < 0 || sleepHours > 24)) return UNKNOWN;
  if (mood !== undefined && !isRating(mood)) return UNKNOWN;
  if (energy !== undefined && !isRating(energy)) return UNKNOWN;
  return ok({ kind: "checkin", sleepHours, mood, energy });
}

function parseSet(s: string): ParseResult | null {
  // "bench 60x5x3", "squat 82.5kg x 5", "pullups x8x3" (bodyweight)
  const m = s.match(/^([a-z][a-z .'-]*?)\s+(\d+(?:\.\d+)?)?\s*(?:kg)?\s*[x×]\s*(\d+)(?:\s*[x×]\s*(\d+))?$/i);
  if (!m) return null;
  const reps = Number(m[3]);
  const sets = m[4] === undefined ? 1 : Number(m[4]);
  if (reps < 1 || sets < 1 || sets > 20) return UNKNOWN;
  return ok({ kind: "set", exercise: titleCase(m[1]!), weightKg: m[2] === undefined ? 0 : Number(m[2]), reps, sets });
}

function parseMoney(s: string, categories: Category[]): ParseResult | null {
  const income = s.startsWith("+");
  const body = income ? s.slice(1).trim() : s;
  // Amount first ("250 lunch") or last ("lunch 250"), with optional ₱ or php.
  const lead = body.match(new RegExp(`^(?:₱|php)?\\s*(${NUM})\\s*(.*)$`, "i"));
  const trail = body.match(new RegExp(`^(.+?)\\s+(?:₱|php)?\\s*(${NUM})$`, "i"));
  const [amountText, note] = lead ? [lead[1]!, lead[2]!] : trail ? [trail[2]!, trail[1]!] : [];
  if (amountText === undefined || note === undefined) return null;
  const amount = toCentavos(toNum(amountText));
  if (amount <= 0) return UNKNOWN;
  if (!income && note.trim() === "") return UNKNOWN; // a bare number is too ambiguous to save
  const kind: MoneyKind = income ? "income" : "expense";
  const cleanNote = note.trim() || "income";
  return ok({ kind, amount, note: cleanNote, category: matchCategory(cleanNote, kind, categories) });
}

/** Reads one line of quick capture. Pure: no I/O, no clock. */
export function parse(input: string, categories: Category[]): ParseResult {
  const s = input.trim();
  if (s === "") return { status: "empty" };
  return parseCheckin(s) ?? parseSet(s) ?? parseMoney(s, categories) ?? UNKNOWN;
}
