import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  addGoal, addSubscription, deleteGoal, deleteSet, deleteTxn, depositToGoal, loadHistory, removeSubscription, setWeeklyBudget, type Undo,
} from "../lib/data";
import { localDay } from "../lib/dates";
import { setStartup, startupEnabled } from "../lib/native";
import { money, relativeDay, yearlyCost } from "../lib/format";
import { toCentavos, type Cadence, type Today, type Txn, type WorkoutSet } from "../lib/types";
import { Icon, categoryStyle } from "./bits";
import { MonthView } from "./MonthView";

export type SheetName = "plan" | "history" | null;

export function Sheet({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet"
          initial={{ opacity: 0, y: 30, x: "-50%", scale: 0.96 }}
          animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }}
          exit={{ opacity: 0, y: 24, x: "-50%", scale: 0.97 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Wraps an async action so a failure becomes a toast instead of an unhandled rejection. */
const guard = (notify: (m: string) => void, fn: () => Promise<void>) => async () => {
  try { await fn(); } catch (e) { notify(`Couldn't save: ${(e as Error).message}`); }
};

const pesos = (s: string) => {
  const n = Number(s.replace(/[₱,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? toCentavos(n) : null;
};

type Notify = (m: string, undo?: Undo) => void;

export function PlanSheet({ today, reload, notify }: { today: Today; reload: () => Promise<void>; notify: Notify }) {
  const [budget, setBudget] = useState(today.weeklyBudget === null ? "" : String(today.weeklyBudget / 100));
  const [sub, setSub] = useState({ name: "", amount: "", cadence: "monthly" as Cadence, next: localDay() });
  const [goal, setGoal] = useState({ name: "", target: "", deadline: "" });
  const [deposit, setDeposit] = useState<Record<string, string>>({});

  const run = (fn: () => Promise<void | Undo>, msg: string) =>
    guard(notify, async () => { const undo = await fn(); await reload(); notify(msg, undo || undefined); })();

  return (
    <>
      <h3>Plan</h3>
      <p className="mute small" style={{ margin: 0 }}>Budget, bills and savings. Changes show on Today right away.</p>

      <section>
        <h4>Weekly budget</h4>
        <form
          className="field"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (budget.trim() === "") return void run(() => setWeeklyBudget(null), "Budget cleared");
            const amount = pesos(budget);
            if (!amount) return notify("Enter the budget as a number, like 3500");
            void run(() => setWeeklyBudget(amount), "Budget saved");
          }}
        >
          <input inputMode="decimal" placeholder="₱3,500" value={budget} onChange={(e) => setBudget(e.target.value)} aria-label="Weekly budget in pesos" />
          <button className="btn">Save</button>
        </form>
      </section>

      <section>
        <h4>Subscriptions and bills</h4>
        <ul className="list">
          {today.subscriptions.map((s) => (
            <li className="item" key={s.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto auto" }}>
              <span><div className="t">{s.name}</div><div className="s">{s.cadence} · next {s.nextDue} · {money(yearlyCost(s.amount, s.cadence))} a year</div></span>
              <span className="amt">{money(s.amount)}</span>
              <button className="del" aria-label={`Stop tracking ${s.name}`} onClick={() => run(() => removeSubscription(s.id), `${s.name} removed`)}>{Icon.trash}</button>
            </li>
          ))}
        </ul>
        <form
          className="field"
          style={{ marginTop: 8 }}
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            const amount = pesos(sub.amount);
            if (!sub.name.trim() || !amount) return notify("Give it a name and an amount");
            void run(() => addSubscription({ name: sub.name.trim(), amount, cadence: sub.cadence, nextDue: sub.next }), `${sub.name.trim()} added`)
              .then(() => setSub({ name: "", amount: "", cadence: "monthly", next: localDay() }));
          }}
        >
          <input placeholder="Spotify" value={sub.name} onChange={(e) => setSub({ ...sub, name: e.target.value })} aria-label="Name" />
          <input inputMode="decimal" placeholder="₱149" value={sub.amount} onChange={(e) => setSub({ ...sub, amount: e.target.value })} aria-label="Amount" style={{ flexBasis: 80 }} />
          <select value={sub.cadence} onChange={(e) => setSub({ ...sub, cadence: e.target.value as Cadence })} aria-label="How often">
            <option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option>
          </select>
          <input type="date" value={sub.next} onChange={(e) => setSub({ ...sub, next: e.target.value })} aria-label="Next due date" />
          <button className="btn">Add</button>
        </form>
      </section>

      <section>
        <h4>Savings goals</h4>
        {today.goals.map((g) => (
          <div key={g.id} className="item" style={{ gridTemplateColumns: "minmax(0,1fr) auto auto" }}>
            <span>
              <div className="t">{g.name}</div>
              <div className="s">{money(g.saved)} of {money(g.target)}{g.deadline ? ` · by ${g.deadline}` : ""}</div>
            </span>
            <form
              className="field"
              style={{ flexWrap: "nowrap" }}
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                const raw = (deposit[g.id] ?? "").trim();
                const amount = pesos(raw.replace(/^-/, ""));
                if (!amount) return;
                const signed = (raw.startsWith("-") ? -amount : amount) as typeof amount;
                void guard(notify, async () => {
                  const moved = await depositToGoal(g, signed);
                  await reload();
                  notify(moved >= 0 ? `Added ${money(moved)} to ${g.name}` : `Took ${money(-moved)} out of ${g.name}`);
                  setDeposit((d) => ({ ...d, [g.id]: "" }));
                })();
              }}
            >
              <input style={{ width: 96, flex: "none", height: 30 }} placeholder="+500" value={deposit[g.id] ?? ""} onChange={(e) => setDeposit({ ...deposit, [g.id]: e.target.value })} aria-label={`Deposit to ${g.name}`} />
              <button className="btn sm">Add</button>
            </form>
            <button className="del" aria-label={`Delete ${g.name}`} onClick={() => run(() => deleteGoal(g.id), `${g.name} deleted`)}>{Icon.trash}</button>
          </div>
        ))}
        <form
          className="field"
          style={{ marginTop: 8 }}
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            const target = pesos(goal.target);
            if (!goal.name.trim() || !target) return notify("Give the goal a name and a target");
            void run(() => addGoal({ name: goal.name.trim(), target, deadline: goal.deadline || null }), `${goal.name.trim()} started`)
              .then(() => setGoal({ name: "", target: "", deadline: "" }));
          }}
        >
          <input placeholder="Laptop fund" value={goal.name} onChange={(e) => setGoal({ ...goal, name: e.target.value })} aria-label="Goal name" />
          <input inputMode="decimal" placeholder="₱50,000" value={goal.target} onChange={(e) => setGoal({ ...goal, target: e.target.value })} aria-label="Target" style={{ flexBasis: 90 }} />
          <input type="date" value={goal.deadline} onChange={(e) => setGoal({ ...goal, deadline: e.target.value })} aria-label="Deadline (optional)" />
          <button className="btn">Start</button>
        </form>
      </section>

      <StartupToggle notify={notify} />
    </>
  );
}

/** Desktop only: whether Life HQ starts in the tray when you sign in to Windows. */
function StartupToggle({ notify }: { notify: Notify }) {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { void startupEnabled().then(setOn, () => setOn(null)); }, []);
  if (on === null) return null;
  const flip = guard(notify, async () => {
    await setStartup(!on);
    setOn(!on);
    notify(!on ? "Life HQ will start with Windows" : "Life HQ won't start with Windows");
  });
  return (
    <section>
      <div className="row">
        <span>
          <h4 style={{ margin: 0 }}>Start with Windows</h4>
          <span className="small faint">Opens quietly in the tray so Ctrl Shift Space always works.</span>
        </span>
        <button className={`toggle ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label="Start with Windows" onClick={flip}><i /></button>
      </div>
    </section>
  );
}

export function HistorySheet({ reload, notify }: { reload: () => Promise<void>; notify: Notify }) {
  const [tab, setTab] = useState<"money" | "month" | "training">("money");
  const [data, setData] = useState<{ txns: Txn[]; sets: WorkoutSet[] } | null>(null);
  const refresh = () => loadHistory().then(setData, (e: Error) => notify(e.message));
  useEffect(() => { void refresh(); }, []);

  const remove = (fn: () => Promise<Undo>) =>
    guard(notify, async () => {
      const undo = await fn();
      await Promise.all([refresh(), reload()]);
      notify("Deleted", async () => { await undo(); await Promise.all([refresh(), reload()]); });
    })();

  return (
    <>
      <h3>History</h3>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === "money"} className={tab === "money" ? "on" : ""} onClick={() => setTab("money")}>Money</button>
        <button role="tab" aria-selected={tab === "month"} className={tab === "month" ? "on" : ""} onClick={() => setTab("month")}>Month</button>
        <button role="tab" aria-selected={tab === "training"} className={tab === "training" ? "on" : ""} onClick={() => setTab("training")}>Training</button>
      </div>
      {tab === "month" ? <MonthView /> : data === null ? <div className="empty">Loading…</div> : tab === "money" ? (
        data.txns.length === 0 ? <div className="empty"><b>No entries yet</b>They show up here as you log them.</div> : (
          <ul className="list">
            {data.txns.map((t) => {
              const st = categoryStyle(t.categoryName);
              return (
                <li className="item" key={t.id} style={{ gridTemplateColumns: "34px minmax(0,1fr) auto 28px" }}>
                  <span className="chipicon" style={{ background: st.color, color: st.color }}><span style={{ color: "#071015" }}>{st.glyph}</span></span>
                  <span><div className="t">{t.note}</div><div className="s">{t.categoryName} · {relativeDay(t.occurredAt)}</div></span>
                  <span className={`amt ${t.kind === "income" ? "in" : ""}`}>{t.kind === "income" ? "+" : "−"}{money(t.amount)}</span>
                  <button className="del" aria-label={`Delete ${t.note}`} onClick={() => remove(() => deleteTxn(t.id))}>{Icon.trash}</button>
                </li>
              );
            })}
          </ul>
        )
      ) : data.sets.length === 0 ? <div className="empty"><b>No sets yet</b>Log one with “squat 80x5”.</div> : (
        <ul className="list">
          {data.sets.map((s) => (
            <li className="item" key={s.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto 28px" }}>
              <span><div className="t">{s.exercise}</div><div className="s">{relativeDay(s.performedAt)}</div></span>
              <span className="amt">{s.weightKg > 0 ? `${s.weightKg} kg × ${s.reps}` : `BW × ${s.reps}`}</span>
              <button className="del" aria-label={`Delete ${s.exercise} set`} onClick={() => remove(() => deleteSet(s.id))}>{Icon.trash}</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
