import { motion } from "motion/react";
import { parseDay } from "../lib/dates";
import { money, yearlyCost } from "../lib/format";
import type { Category, PageName } from "../lib/types";
import type { PageProps } from "./actions";
import { Card, CountUp } from "./bits";
import { BatteryCard, CheckinCard, DueBadge, PayButton, TrainingCard, TxnCells } from "./shared";

type Props = PageProps & { categories: Category[]; go: (page: PageName) => void };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function TodayView({ today, categories, reload, notify, go }: Props) {
  const openMoney = () => go("money");
  const todayIdx = (today.asOf.getDay() + 6) % 7;
  const spentToday = today.week[todayIdx] ?? 0;
  const weekTotal = today.week.reduce((a, b) => a + b, 0);
  const maxDay = Math.max(...today.week, 1);
  const budget = today.weeklyBudget;
  const left = budget === null ? null : budget - weekTotal;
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
            <button className="link" onClick={openMoney}>Set one</button>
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

      <BatteryCard checkin={today.checkin} delay={0.06} />
      <CheckinCard today={today} reload={reload} notify={notify} delay={0.12} />

      <Card className="recent" delay={0.18}>
        <h2>Recent <button className="link" onClick={openMoney}>All money</button></h2>
        {today.recent.length === 0 ? (
          <div className="empty"><b>Nothing logged yet</b>Press Ctrl Shift Space and type “250 lunch”.</div>
        ) : (
          <ul className="list">
            {today.recent.map((t, i) => {
              return (
                <motion.li key={t.id} className="item" layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.04 }}>
                  <TxnCells t={t} />
                </motion.li>
              );
            })}
          </ul>
        )}
      </Card>

      <TrainingCard today={today} delay={0.24} onOpen={() => go("body")} />

      <div className="side">
        <Card delay={0.3}>
          <h2>Next bill {bill && <DueBadge day={bill.nextDue} />}</h2>
          {bill ? (
            <>
              <div className="row"><b>{bill.name}</b><span className="amt">{money(bill.amount)}</span></div>
              <div className="row small" style={{ marginTop: 6 }}>
                <span className="faint">{money(subsYear)} a year in total</span>
                <PayButton bill={bill} categories={categories} reload={reload} notify={notify} />
              </div>
            </>
          ) : (
            <div className="row small"><span className="faint">No subscriptions tracked.</span><button className="link" onClick={openMoney}>Add</button></div>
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
                <button className="link" onClick={openMoney} style={{ marginTop: 4 }}>Add money</button>
              </div>
            </div>
          ) : (
            <div className="row small"><span className="faint">Saving for something?</span><button className="link" onClick={openMoney}>Start a goal</button></div>
          )}
        </Card>
      </div>
    </div>
  );
}

const perWeek = (remaining: number, deadline: string) => {
  const weeks = Math.max(1, Math.ceil((parseDay(deadline).getTime() - Date.now()) / (7 * 86_400_000)));
  return remaining <= 0 ? "reached" : `${money(remaining / weeks)} a week`;
};
