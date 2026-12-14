// Cards and rows that appear on the dashboard and on the Money or Body page.
import { useState } from "react";
import { paySubscription, saveCheckin } from "../lib/data";
import { daysUntil } from "../lib/dates";
import { money, relativeDay } from "../lib/format";
import type { Category, Checkin, Rating, Subscription, Today, Txn } from "../lib/types";
import { guard, runner, type PageProps } from "./actions";
import { Card, Ring, categoryStyle } from "./bits";

/** Sleep 40%, energy 30%, mood 30%, re-weighted over whatever has been logged. */
export function battery(c: Checkin): number | null {
  const parts: [number, number][] = [];
  if (c.sleepHours !== null) parts.push([Math.min(c.sleepHours / 8, 1), 40]);
  if (c.energy !== null) parts.push([c.energy / 5, 30]);
  if (c.mood !== null) parts.push([c.mood / 5, 30]);
  if (parts.length === 0) return null;
  const weight = parts.reduce((a, [, w]) => a + w, 0);
  return Math.round((parts.reduce((a, [v, w]) => a + v * w, 0) / weight) * 100);
}

const batteryNote = (b: number | null) =>
  b === null ? "Log sleep, mood and energy to charge it."
  : b >= 75 ? "Charged. A good day to push a heavy session."
  : b >= 50 ? "Steady. Train, but keep it moderate."
  : "Running low. Sleep is the cheapest fix.";

export function BatteryCard({ checkin, delay = 0 }: { checkin: Checkin; delay?: number }) {
  const b = battery(checkin);
  return (
    <Card className="ringc glow-coral" delay={delay}>
      <h2 style={{ alignSelf: "stretch" }}>Body battery</h2>
      <Ring value={b ?? 0} label="Body battery" />
      <p>{batteryNote(b)}</p>
    </Card>
  );
}

export function CheckinCard({ today, reload, notify, delay = 0 }: PageProps & { delay?: number }) {
  const run = runner({ reload, notify });
  const setCheck = (patch: Parameters<typeof saveCheckin>[0], label: string) => run(() => saveCheckin(patch), label);
  const { sleepHours, mood, energy } = today.checkin;
  return (
    <Card className="check" delay={delay}>
      <h2>Check-in <span className="tag">today</span></h2>
      <div className="line">
        <span>Sleep</span>
        <div className="stepper">
          <button aria-label="Less sleep" onClick={() => setCheck({ sleepHours: Math.max(0, (sleepHours ?? 7.5) - 0.5) }, "Sleep updated")}>−</button>
          <b className="num">{sleepHours === null ? "–" : `${sleepHours}h`}</b>
          <button aria-label="More sleep" onClick={() => setCheck({ sleepHours: Math.min(24, (sleepHours ?? 6.5) + 0.5) }, "Sleep updated")}>+</button>
        </div>
      </div>
      <RatingRow label="Mood" value={mood} onPick={(r) => setCheck({ mood: r }, `Mood ${r}/5`)} />
      <RatingRow label="Energy" value={energy} cool onPick={(r) => setCheck({ energy: r }, `Energy ${r}/5`)} />
    </Card>
  );
}

function RatingRow({ label, value, onPick, cool }: { label: string; value: Rating | null; onPick: (r: Rating) => void; cool?: boolean }) {
  return (
    <div className="line">
      <span>{label}</span>
      <div className={`dots ${cool ? "cool" : ""}`}>
        {([1, 2, 3, 4, 5] as Rating[]).map((r) => (
          <button key={r} className={`dot ${value !== null && r <= value ? "on" : ""}`} aria-label={`${label} ${r} of 5`} onClick={() => onPick(r)} />
        ))}
      </div>
    </div>
  );
}

/** Today's lifts. `onOpen` adds the link to the Body page. */
export function TrainingCard({ today, delay = 0, onOpen }: { today: Today; delay?: number; onOpen?: () => void }) {
  const lifts = groupLifts(today);
  return (
    <Card className="work" delay={delay}>
      <h2>{onOpen ? <>Training <button className="link" onClick={onOpen}>All training</button></> : <>Today's training</>}</h2>
      {lifts.length === 0 ? (
        <div className="empty"><b>No lifting logged today</b>Try “bench 60x5x3”.</div>
      ) : (
        lifts.map((l) => (
          <div className="lift" key={l.exercise}>
            <span>{l.exercise}{l.pr && <span className="pr">PR</span>}</span>
            <span className="mute small num">{l.top > 0 ? `${l.top} kg · ` : ""}{l.sets} × {l.reps}</span>
          </div>
        ))
      )}
    </Card>
  );
}

function groupLifts(t: Today) {
  const by = new Map<string, { exercise: string; top: number; sets: number; reps: number; pr: boolean }>();
  for (const s of t.setsToday) {
    const g = by.get(s.exercise) ?? { exercise: s.exercise, top: 0, sets: 0, reps: s.reps, pr: false };
    g.sets += 1;
    if (s.weightKg >= g.top) { g.top = s.weightKg; g.reps = s.reps; }
    const prev = t.bests.get(s.exercise);
    g.pr = prev !== undefined && g.top > prev;
    by.set(s.exercise, g);
  }
  return [...by.values()];
}

export function DueBadge({ day }: { day: string }) {
  const d = daysUntil(day);
  const label = d < 0 ? `${-d}d late` : d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`;
  return <span className={`bill-days ${d <= 3 ? "soon" : ""}`}>{label}</span>;
}

export function PayButton({ bill, categories, reload, notify }: Pick<PageProps, "reload" | "notify"> & { bill: Subscription; categories: Category[] }) {
  const [paying, setPaying] = useState(false);
  const pay = async () => {
    setPaying(true);
    await guard(notify, async () => {
      const undo = await paySubscription(bill, categories.find((c) => c.name === "Bills") ?? null);
      await reload();
      notify(`Paid ${bill.name}, next due moved`, undo);
    })();
    setPaying(false);
  };
  return <button className="link" disabled={paying} onClick={pay}>Mark paid</button>;
}

/** The icon, text and amount cells of one entry. The caller supplies the `.item` row. */
export function TxnCells({ t }: { t: Txn }) {
  const st = categoryStyle(t.categoryName);
  return (
    <>
      <span className="chipicon" style={{ background: st.color, color: st.color }}><span style={{ color: "#071015" }}>{st.glyph}</span></span>
      <span>
        <div className="t">{t.note}</div>
        <div className="s">{t.categoryName} · {relativeDay(t.occurredAt)}</div>
      </span>
      <span className={`amt ${t.kind === "income" ? "in" : ""}`}>{t.kind === "income" ? "+" : "−"}{money(t.amount)}</span>
    </>
  );
}
