import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { loadMonth } from "../lib/data";
import { startOfMonth } from "../lib/dates";
import { DEMO, demoMonth } from "../lib/demo";
import { money } from "../lib/format";
import type { MonthReport } from "../lib/types";
import { categoryStyle } from "./bits";

const monthName = (d: Date, year = true) => d.toLocaleDateString("en-PH", year ? { month: "long", year: "numeric" } : { month: "long" });

/** Where the month's money went, against the month before. */
export function MonthView() {
  const [month, setMonth] = useState(() => startOfMonth());
  const [report, setReport] = useState<MonthReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Paging quickly can finish out of order; only the month on screen may land.
    let current = true;
    setReport(null);
    setError(null);
    (DEMO ? Promise.resolve(demoMonth(month)) : loadMonth(month)).then(
      (r) => { if (current) setReport(r); },
      (e: Error) => { if (current) setError(e.message); },
    );
    return () => { current = false; };
  }, [month]);

  const isThisMonth = month.getTime() === startOfMonth().getTime();
  return (
    <>
      <div className="row monthnav">
        <button className="iconbtn" aria-label="Previous month" onClick={() => setMonth(startOfMonth(month, -1))}>‹</button>
        <b aria-live="polite">{monthName(month)}</b>
        <button className="iconbtn" aria-label="Next month" disabled={isThisMonth} onClick={() => setMonth(startOfMonth(month, 1))}>›</button>
      </div>
      {error ? <div className="notice err">Couldn't load this month: {error}</div>
        : report === null ? <div className="empty">Loading…</div>
        : <Report r={report} previousName={monthName(startOfMonth(month, -1), false)} />}
    </>
  );
}

function Report({ r, previousName }: { r: MonthReport; previousName: string }) {
  if (r.categories.length === 0 && r.earned === 0) {
    return <div className="empty"><b>Nothing logged this month</b>Spending shows up here by category.</div>;
  }
  const top = Math.max(1, ...r.categories.flatMap((c) => [c.amount, c.previous]));
  const baseline = r.running ? `${previousName} by this day` : previousName;
  const diff = r.spent - r.previousSpent;
  return (
    <>
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div><div className="small faint">Spent</div><div className="num monthtotal">{money(r.spent)}</div></div>
        {r.earned > 0 && <div style={{ textAlign: "right" }}><div className="small faint">Came in</div><div className="num">{money(r.earned)}</div></div>}
      </div>
      {r.previousSpent > 0 && (
        <p className="small monthdiff">
          {diff === 0 ? `Same as ${baseline}` : `${money(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than ${baseline}`}
        </p>
      )}
      <ul className="catbars">
        {r.categories.map((c, i) => {
          const st = categoryStyle(c.name);
          return (
            <li key={c.name} title={`${c.name}: ${money(c.amount)} · ${baseline}: ${money(c.previous)}`}>
              <span className="chipicon" style={{ background: st.color, color: st.color }}><span style={{ color: "#071015" }}>{st.glyph}</span></span>
              <div>
                <div className="row"><span>{c.name}</span><span className="num">{money(c.amount)}</span></div>
                <div className="catbar">
                  <motion.div initial={{ width: 0 }} animate={{ width: `${(c.amount / top) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 22, delay: i * 0.04 }} />
                  {c.previous > 0 && <i style={{ left: `${(c.previous / top) * 100}%` }} />}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {r.previousSpent > 0 && <p className="small faint catkey"><i /> {baseline}</p>}
    </>
  );
}
