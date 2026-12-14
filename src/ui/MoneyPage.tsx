import { useState, type FormEvent } from "react";
import {
  addGoal, addSubscription, deleteGoal, deleteTxn, depositToGoal, loadTxns, removeSubscription, setWeeklyBudget,
} from "../lib/data";
import { localDay } from "../lib/dates";
import { DEMO, demoToday } from "../lib/demo";
import { money, yearlyCost } from "../lib/format";
import type { Cadence, Category } from "../lib/types";
import { guard, pesos, runner, useLoaded, type PageProps } from "./actions";
import { Card, Icon } from "./bits";
import { MonthView } from "./MonthView";
import { DueBadge, PayButton, TxnCells } from "./shared";

export function MoneyPage({ categories, ...page }: PageProps & { categories: Category[] }) {
  return (
    <div className="split">
      <div className="col">
        <Card still><MonthView refresh={page.today} /></Card>
        <Entries {...page} />
      </div>
      <div className="col">
        <Budget {...page} />
        <Bills categories={categories} {...page} />
        <Goals {...page} />
      </div>
    </div>
  );
}

const PAGE_SIZE = 40;

function Entries({ today, reload, notify }: PageProps) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const { data, error } = useLoaded(() => (DEMO ? Promise.resolve(demoToday().recent) : loadTxns(limit)), [today, limit]);
  const run = runner({ reload, notify });
  return (
    <Card still delay={0.06}>
      <h2>All entries</h2>
      {error && <div className="notice err">Couldn't load entries: {error}</div>}
      {data === null ? !error && <div className="empty">Loading…</div>
        : data.length === 0 ? <div className="empty"><b>No entries yet</b>Press Ctrl Shift Space and type “250 lunch”.</div>
        : (
          <ul className="list">
            {data.map((t) => (
              <li className="item deletable" key={t.id}>
                <TxnCells t={t} />
                <button className="del" aria-label={`Delete ${t.note}`} onClick={() => run(() => deleteTxn(t.id), "Deleted")}>{Icon.trash}</button>
              </li>
            ))}
          </ul>
        )}
      {data !== null && data.length >= limit && <button className="link more" onClick={() => setLimit(limit + PAGE_SIZE)}>Show older entries</button>}
    </Card>
  );
}

function Budget({ today, reload, notify }: PageProps) {
  const [budget, setBudget] = useState(today.weeklyBudget === null ? "" : String(today.weeklyBudget / 100));
  const run = runner({ reload, notify });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (budget.trim() === "") return void run(() => setWeeklyBudget(null), "Budget cleared");
    const amount = pesos(budget);
    if (!amount) return notify("Enter the budget as a number, like 3500");
    void run(() => setWeeklyBudget(amount), "Budget saved");
  };
  return (
    <Card still delay={0.04}>
      <h2>Weekly budget</h2>
      <form className="field" onSubmit={submit}>
        <input inputMode="decimal" placeholder="₱3,500" value={budget} onChange={(e) => setBudget(e.target.value)} aria-label="Weekly budget in pesos" />
        <button className="btn">Save</button>
      </form>
    </Card>
  );
}

const newBill = () => ({ name: "", amount: "", cadence: "monthly" as Cadence, next: localDay() });

function Bills({ today, categories, reload, notify }: PageProps & { categories: Category[] }) {
  const [sub, setSub] = useState(newBill);
  const run = runner({ reload, notify });
  const yearly = today.subscriptions.reduce((a, s) => a + yearlyCost(s.amount, s.cadence), 0);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const amount = pesos(sub.amount);
    const name = sub.name.trim();
    if (!name || !amount) return notify("Give it a name and an amount");
    void run(async () => {
      await addSubscription({ name, amount, cadence: sub.cadence, nextDue: sub.next });
      setSub(newBill());
    }, `${name} added`);
  };
  return (
    <Card still delay={0.1}>
      <h2>Bills and subscriptions {yearly > 0 && <span className="tag">{money(yearly)} a year</span>}</h2>
      <ul className="list">
        {today.subscriptions.map((s) => (
          <li className="item bill" key={s.id}>
            <span>
              <div className="t">{s.name} <DueBadge day={s.nextDue} /></div>
              <div className="s">{money(s.amount)} {s.cadence}</div>
            </span>
            <PayButton bill={s} categories={categories} reload={reload} notify={notify} />
            <button className="del" aria-label={`Stop tracking ${s.name}`} onClick={() => run(() => removeSubscription(s.id), `${s.name} removed`)}>{Icon.trash}</button>
          </li>
        ))}
      </ul>
      <form className="field" style={{ marginTop: 8 }} onSubmit={submit}>
        <input placeholder="Spotify" value={sub.name} onChange={(e) => setSub({ ...sub, name: e.target.value })} aria-label="Name" />
        <input inputMode="decimal" placeholder="₱149" value={sub.amount} onChange={(e) => setSub({ ...sub, amount: e.target.value })} aria-label="Amount" style={{ flexBasis: 80 }} />
        <select value={sub.cadence} onChange={(e) => setSub({ ...sub, cadence: e.target.value as Cadence })} aria-label="How often">
          <option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option>
        </select>
        <input type="date" value={sub.next} onChange={(e) => setSub({ ...sub, next: e.target.value })} aria-label="Next due date" />
        <button className="btn">Add</button>
      </form>
    </Card>
  );
}

const NEW_GOAL = { name: "", target: "", deadline: "" };

function Goals({ today, reload, notify }: PageProps) {
  const [goal, setGoal] = useState(NEW_GOAL);
  const [deposit, setDeposit] = useState<Record<string, string>>({});
  const run = runner({ reload, notify });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const target = pesos(goal.target);
    const name = goal.name.trim();
    if (!name || !target) return notify("Give the goal a name and a target");
    void run(async () => {
      await addGoal({ name, target, deadline: goal.deadline || null });
      setGoal(NEW_GOAL);
    }, `${name} started`);
  };
  return (
    <Card still delay={0.16}>
      <h2>Savings goals</h2>
      {today.goals.map((g) => (
        <div key={g.id} className="goalrow">
          <div className="item" style={{ gridTemplateColumns: "minmax(0,1fr) auto 28px" }}>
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
                if (!amount) return notify("Enter an amount, like 500 or -200");
                const signed = (raw.startsWith("-") ? -amount : amount) as typeof amount;
                void guard(notify, async () => {
                  const moved = await depositToGoal(g, signed);
                  await reload();
                  notify(moved >= 0 ? `Added ${money(moved)} to ${g.name}` : `Took ${money(-moved)} out of ${g.name}`);
                  setDeposit((d) => ({ ...d, [g.id]: "" }));
                })();
              }}
            >
              <input style={{ width: 84, flex: "none", height: 30 }} placeholder="+500" value={deposit[g.id] ?? ""} onChange={(e) => setDeposit({ ...deposit, [g.id]: e.target.value })} aria-label={`Deposit to ${g.name}`} />
              <button className="btn sm">Add</button>
            </form>
            <button className="del" aria-label={`Delete ${g.name}`} onClick={() => run(() => deleteGoal(g.id), `${g.name} deleted`)}>{Icon.trash}</button>
          </div>
          <div className="meter amber"><div style={{ width: `${Math.min(100, (g.saved / g.target) * 100)}%` }} /></div>
        </div>
      ))}
      <form className="field" style={{ marginTop: 8 }} onSubmit={submit}>
        <input placeholder="Laptop fund" value={goal.name} onChange={(e) => setGoal({ ...goal, name: e.target.value })} aria-label="Goal name" />
        <input inputMode="decimal" placeholder="₱50,000" value={goal.target} onChange={(e) => setGoal({ ...goal, target: e.target.value })} aria-label="Target" style={{ flexBasis: 90 }} />
        <input type="date" value={goal.deadline} onChange={(e) => setGoal({ ...goal, deadline: e.target.value })} aria-label="Deadline (optional)" />
        <button className="btn">Start</button>
      </form>
    </Card>
  );
}
