import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { parse } from "../lib/parse";
import { save, type Undo } from "../lib/data";
import { moneyExact } from "../lib/format";
import type { Capture as CaptureT, Category, PageName, ParseResult, Today } from "../lib/types";
import { Icon } from "./bits";

type Props = {
  page: PageName;
  open: boolean;
  onClose: () => void;
  categories: Category[];
  today: Today | null;
  onSaved: (msg: string, undo: Undo) => void;
};

/** Every kind of entry works from anywhere. The page only changes which examples are offered. */
const EXAMPLES: Record<PageName, { placeholder: string; tries: string[] }> = {
  today: { placeholder: "250 lunch, bench 60x5x3, slept 7 mood 4…", tries: ["250 lunch jollibee", "+500 gcash", "bench 60x5x3", "slept 7.5 mood 4 energy 4", "45 jeep", "pullups x8x3"] },
  money: { placeholder: "250 lunch, +500 gcash…", tries: ["250 lunch jollibee", "45 jeep", "299 load", "+500 gcash", "+15000 salary"] },
  body: { placeholder: "bench 60x5x3, slept 7 mood 4…", tries: ["bench 60x5x3", "squat 80x5", "pullups x8x3", "slept 7.5 mood 4 energy 4"] },
};

const KIND = {
  expense: { label: "Expense", color: "var(--mint)" },
  income: { label: "Income", color: "var(--mint)" },
  set: { label: "Workout", color: "var(--coral)" },
  checkin: { label: "Check-in", color: "var(--sky)" },
} as const;

/** Chips that show how the line was understood, before anything is saved. */
function chipsFor(c: CaptureT, today: Today | null): string[] {
  switch (c.kind) {
    case "expense":
    case "income":
      return [moneyExact(c.amount), c.category?.name ?? "Uncategorised", c.note];
    case "set": {
      const best = today?.bests.get(c.exercise);
      return [
        c.exercise,
        c.weightKg > 0 ? `${c.weightKg} kg × ${c.reps}` : `Bodyweight × ${c.reps}`,
        `${c.sets} set${c.sets > 1 ? "s" : ""}`,
        ...(best !== undefined && c.weightKg > best ? ["New PR"] : []),
      ];
    }
    case "checkin":
      return [
        ...(c.sleepHours !== undefined ? [`Sleep ${c.sleepHours}h`] : []),
        ...(c.mood !== undefined ? [`Mood ${c.mood}/5`] : []),
        ...(c.energy !== undefined ? [`Energy ${c.energy}/5`] : []),
      ];
  }
}

function savedMessage(c: CaptureT, today: Today | null): string {
  switch (c.kind) {
    case "expense": return `${moneyExact(c.amount)} on ${c.category?.name ?? "Other"}`;
    case "income": return `+${moneyExact(c.amount)} income`;
    case "set": {
      const best = today?.bests.get(c.exercise);
      return best !== undefined && c.weightKg > best ? `New ${c.exercise} PR at ${c.weightKg} kg` : `Logged ${c.sets} × ${c.exercise}`;
    }
    case "checkin": return "Check-in saved";
  }
}

export function Capture({ page, open, onClose, categories, today, onSaved }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const result: ParseResult = parse(text, categories);

  useEffect(() => {
    if (open) { setText(""); setError(null); }
  }, [open]);

  const submit = async () => {
    if (result.status !== "ok" || busy) return;
    setBusy(true);
    setError(null);
    try {
      const undo = await save(result.capture);
      onSaved(savedMessage(result.capture, today), undo);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <motion.div
            className="palette"
            role="dialog"
            aria-label="Quick capture"
            initial={{ opacity: 0, y: -14, scale: 0.96, filter: "blur(8px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -8, scale: 0.97, filter: "blur(6px)" }}
            transition={{ type: "spring", stiffness: 420, damping: 30 }}
          >
            <div className="palette-in">
              {Icon.spark}
              <input
                ref={input}
                autoFocus
                value={text}
                placeholder={EXAMPLES[page].placeholder}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") onClose();
                  if (e.key === "Enter") void submit();
                }}
              />
            </div>
            <div className="preview" aria-live="polite">
              <AnimatePresence mode="popLayout">
                {result.status === "empty" && (
                  <motion.span key="empty" className="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    Log an expense, income, a lift or a check-in. Enter saves, Esc closes.
                  </motion.span>
                )}
                {result.status === "unknown" && (
                  <motion.span key="unknown" className="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    Not sure what that is yet. Try one of the examples below.
                  </motion.span>
                )}
                {result.status === "ok" && [
                  <motion.span key={`k-${result.capture.kind}`} layout className="chip kind" style={{ background: KIND[result.capture.kind].color }} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }}>
                    {KIND[result.capture.kind].label}
                  </motion.span>,
                  ...chipsFor(result.capture, today).map((c, i) => (
                    <motion.span key={`${i}-${c}`} layout className="chip" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ type: "spring", stiffness: 500, damping: 30, delay: i * 0.03 }}>
                      {c}
                    </motion.span>
                  )),
                ]}
              </AnimatePresence>
              {error && <span className="hint" style={{ color: "var(--coral)" }}>{error}</span>}
            </div>
            <div className="examples">
              {EXAMPLES[page].tries.map((x) => (
                <button key={x} type="button" onClick={() => { setText(x); input.current?.focus(); }}>{x}</button>
              ))}
            </div>
            <div className="palette-foot"><span><kbd>Enter</kbd> save</span><span><kbd>Esc</kbd> close</span><span style={{ marginLeft: "auto" }}>{busy ? "Saving…" : "Ctrl Shift Space from anywhere"}</span></div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
