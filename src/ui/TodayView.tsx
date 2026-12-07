import { motion } from "motion/react";
import { useState } from "react";
import type { Category, Checkin, Rating, Today } from "../lib/types";
import { daysUntil, parseDay } from "../lib/dates";
import { money, relativeDay, yearlyCost } from "../lib/format";
import { paySubscription, saveCheckin, type Undo } from "../lib/data";
import { Card, CountUp, Ring, categoryStyle } from "./bits";

type Props = {
  today: Today;
  categories: Category[];
  reload: () => Promise<void>;
  notify: (msg: string, undo?: Undo) => void;
  openCapture: () => void;
  openPlan: () => void;
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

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

export function TodayView({ today, categories, reload, notify, openCapture, openPlan }: Props) {
  const todayIdx = (today.asOf.getDay() + 6) % 7;
  const [paying, setPaying] = useState(false);
  const spentToday = today.week[todayIdx] ?? 0;
  const weekTotal = today.week.reduce((a, b) => a + b, 0);
  const maxDay = Math.max(...today.week, 1);
  const budget = today.weeklyBudget;
  const left = budget === null ? null : budget - weekTotal;
  const b = battery(today.checkin);

  const setCheck = async (patch: Parameters<typeof saveCheckin>[0], label: string) => {
    try {
      const undo = await saveCheckin(patch);
      await reload();
      notify(label, undo);
    } catch (e) {
      notify(`Couldn't save: ${(e as Error).message}`);
    }
  };

  const lifts = groupLifts(today);
  const bill = today.subscriptions[0] ?? null;
  const goal = today.goals[0] ?? null;
  const subsYear = today.subscriptions.reduce((a, s) => a + yearlyCost(s.amount, s.cadence), 0);

  return (
    <div className="grid">
      <Card className="hero glow-mint" delay={0}>
        <h2>Spent today <span className="tag">{DAYS[todayIdx]}</span></h2>
        <div className="hero-top">
          <div className="big num"><CountUp value={spentToday} format={money} /></div>
          <div className="stat">
            <b className="num"><CountUp value={weekTotal} format={money} /></b>
            <span className="mute small">this week</span>
          </div>
        </div>
        {budget !== null && left !== null ? (
          <>
            <div className={`meter ${left < 0 ? "over" : ""}`}>
              <motion.div initial={{ width: 0 }} animate={{ width: `${Math.min(100, (weekTotal / budget) * 100)}%` }} transition={{ type: "spring", stiffness: 70, damping: 16, delay: 0.2 }} />
            </div>
            <div className="row small">
              <span className={left < 0 ? "" : "mute"} style={left < 0 ? { color: "var(--coral)" } : undefined}>
                {left >= 0 ? `${money(left)} left` : `${money(-left)} over`}
              </span>
              <span className="faint">Weekly budget {money(budget)}</span>
            </div>
          </>
        ) : (
          <div className="row small" style={{ marginTop: 12 }}>
            <span className="faint">No weekly budget yet.</span>
            <button className="link" onClick={openPlan}>Set one</button>
          </div>
        )}
        <div className="week">
          {today.week.map((d, i) => (
            <div key={i} className={`bar ${i === todayIdx ? "today" : ""}`} title={money(d)}>
              <motion.i
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ type: "spring", stiffness: 120, damping: 14, delay: 0.15 + i * 0.05 }}
                style={{ height: Math.max(5, (d / maxDay) * 66) }}
              />
              <span>{DAYS[i]![0]}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="ringc glow-coral" delay={0.06}>
        <h2 style={{ alignSelf: "stretch" }}>Body battery</h2>
        <Ring value={b ?? 0} label="Body battery" />
        <p>{batteryNote(b)}</p>
      </Card>

      <Card className="check" delay={0.12}>
        <h2>Check-in <span className="tag">today</span></h2>
        <div className="line">
          <span>Sleep</span>
          <div className="stepper">
            <button aria-label="Less sleep" onClick={() => setCheck({ sleepHours: Math.max(0, (today.checkin.sleepHours ?? 7.5) - 0.5) }, "Sleep updated")}>−</button>
            <b className="num">{today.checkin.sleepHours === null ? "–" : `${today.checkin.sleepHours}h`}</b>
            <button aria-label="More sleep" onClick={() => setCheck({ sleepHours: Math.min(24, (today.checkin.sleepHours ?? 6.5) + 0.5) }, "Sleep updated")}>+</button>
          </div>
        </div>
        <RatingRow label="Mood" value={today.checkin.mood} onPick={(r) => setCheck({ mood: r }, `Mood ${r}/5`)} />
        <RatingRow label="Energy" value={today.checkin.energy} sky onPick={(r) => setCheck({ energy: r }, `Energy ${r}/5`)} />
      </Card>

      <Card className="recent" delay={0.18}>
        <h2>Recent <button className="link" onClick={openCapture}>Log something</button></h2>
        {today.recent.length === 0 ? (
          <div className="empty"><b>Nothing logged yet</b>Press Ctrl Shift Space and type “250 lunch”.</div>
        ) : (
          <ul className="list">
            {today.recent.map((t, i) => {
              const st = categoryStyle(t.categoryName);
              return (
                <motion.li key={t.id} className="item" layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.04 }}>
                  <span className="chipicon" style={{ background: st.color, color: st.color }}><span style={{ color: "#071015" }}>{st.glyph}</span></span>
                  <span>
                    <div className="t">{t.note}</div>
                    <div className="s">{t.categoryName} · {relativeDay(t.occurredAt)}</div>
                  </span>
                  <span className={`amt ${t.kind === "income" ? "in" : ""}`}>{t.kind === "income" ? "+" : "−"}{money(t.amount)}</span>
                </motion.li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="work" delay={0.24}>
        <h2>Training <span className="tag">today</span></h2>
        {lifts.length === 0 ? (
          <div className="empty"><b>No lifting logged</b>Try “bench 60x5x3”.</div>
        ) : (
          lifts.map((l) => (
            <div className="lift" key={l.exercise}>
              <span>{l.exercise}{l.pr && <span className="pr">PR</span>}</span>
              <span className="mute small num">{l.top > 0 ? `${l.top} kg · ` : ""}{l.sets} × {l.reps}</span>
            </div>
          ))
        )}
      </Card>

      <div className="side">
        <Card delay={0.3}>
          <h2>Next bill {bill && <span className={`bill-days ${daysUntil(bill.nextDue) <= 3 ? "soon" : ""}`}>{dueLabel(bill.nextDue)}</span>}</h2>
          {bill ? (
            <>
              <div className="row"><b>{bill.name}</b><span className="amt">{money(bill.amount)}</span></div>
              <div className="row small" style={{ marginTop: 6 }}>
                <span className="faint">{money(subsYear)} a year in total</span>
                <button
                  className="link"
                  disabled={paying}
                  onClick={async () => {
                    setPaying(true);
                    try {
                      const undo = await paySubscription(bill, categories.find((c) => c.name === "Bills") ?? null);
                      await reload();
                      notify(`Paid ${bill.name}, next due moved`, undo);
                    } catch (e) {
                      notify(`Couldn't save: ${(e as Error).message}`);
                    } finally {
                      setPaying(false);
                    }
                  }}
                >
                  Mark paid
                </button>
              </div>
            </>
          ) : (
            <div className="row small"><span className="faint">No subscriptions tracked.</span><button className="link" onClick={openPlan}>Add</button></div>
          )}
        </Card>
        <Card delay={0.36}>
          <h2>{goal ? goal.name : "Savings goal"}</h2>
          {goal ? (
            <div className="goal">
              <div className="jar">
                <motion.div className="liquid" initial={{ height: 0 }} animate={{ height: `${Math.min(100, (goal.saved / goal.target) * 100)}%` }} transition={{ type: "spring", stiffness: 40, damping: 12, delay: 0.4 }}>
                  <svg viewBox="0 0 120 10" preserveAspectRatio="none"><path d="M0 5 Q15 0 30 5 T60 5 T90 5 T120 5 V10 H0Z" fill="#ffc35c" /></svg>
                </motion.div>
              </div>
              <div>
                <div className="amt" style={{ fontSize: 18 }}><CountUp value={goal.saved} format={money} /></div>
                <div className="small faint">of {money(goal.target)}{goal.deadline ? ` · ${perWeek(goal.target - goal.saved, goal.deadline)}` : ""}</div>
                <button className="link" onClick={openPlan} style={{ marginTop: 4 }}>Add money</button>
              </div>
            </div>
          ) : (
            <div className="row small"><span className="faint">Saving for something?</span><button className="link" onClick={openPlan}>Start a goal</button></div>
          )}
        </Card>
      </div>
    </div>
  );
}

function RatingRow({ label, value, onPick, sky }: { label: string; value: Rating | null; onPick: (r: Rating) => void; sky?: boolean }) {
  return (
    <div className="line">
      <span>{label}</span>
      <div className={`dots ${sky ? "cool" : ""}`}>
        {([1, 2, 3, 4, 5] as Rating[]).map((r) => (
          <button key={r} className={`dot ${value !== null && r <= value ? "on" : ""}`} aria-label={`${label} ${r} of 5`} onClick={() => onPick(r)} />
        ))}
      </div>
    </div>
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

const dueLabel = (day: string) => {
  const d = daysUntil(day);
  return d < 0 ? `${-d}d late` : d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d} days`;
};

const perWeek = (remaining: number, deadline: string) => {
  const weeks = Math.max(1, Math.ceil((parseDay(deadline).getTime() - Date.now()) / (7 * 86_400_000)));
  return remaining <= 0 ? "reached" : `${money(remaining / weeks)} a week`;
};
