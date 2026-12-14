import { deleteSet, loadBody } from "../lib/data";
import { localDay, parseDay, startOfDay } from "../lib/dates";
import { DEMO, demoBody } from "../lib/demo";
import { relativeDay } from "../lib/format";
import { liftProgress, type Lift } from "../lib/lifts";
import { SLEEP_NIGHTS, type BodyHistory, type WorkoutSet } from "../lib/types";
import { runner, useLoaded, type PageProps } from "./actions";
import { Card, Icon } from "./bits";
import { BatteryCard, CheckinCard, TrainingCard } from "./shared";

export function BodyPage(page: PageProps) {
  const { today } = page;
  const { data, error } = useLoaded(() => (DEMO ? Promise.resolve(demoBody()) : loadBody()), [today]);
  return (
    <>
      {error && <div className="notice err" style={{ marginBottom: 12 }}>Couldn't load your history: {error}</div>}
      <div className="split even">
        <div className="col">
          <div className="pair">
            <BatteryCard checkin={today.checkin} />
            <CheckinCard {...page} delay={0.05} />
          </div>
          {data && <SleepCard sleep={data.sleep} asOf={today.asOf} />}
        </div>
        <div className="col">
          <TrainingCard today={today} delay={0.04} />
          {data && <Strength lifts={liftProgress(data.sets, today.bests)} />}
          {data && data.sets.length > 0 && <SetLog sets={data.sets} {...page} />}
        </div>
      </div>
    </>
  );
}

const SCALE_HOURS = 10;

function SleepCard({ sleep, asOf }: { sleep: BodyHistory["sleep"]; asOf: Date }) {
  const nights = Array.from({ length: SLEEP_NIGHTS }, (_, i) => {
    const date = startOfDay(asOf);
    date.setDate(date.getDate() - (SLEEP_NIGHTS - 1 - i));
    return { date, hours: sleep.get(localDay(date)) ?? null };
  });
  const logged = nights.flatMap((n) => (n.hours === null ? [] : [n.hours]));
  return (
    <Card still delay={0.12}>
      <h2>Sleep <span className="tag">last {SLEEP_NIGHTS} nights</span></h2>
      {logged.length === 0 ? <div className="empty"><b>No sleep logged yet</b>Try “slept 7.5”.</div> : (
        <>
          <div className="num bodytotal">{(logged.reduce((a, h) => a + h, 0) / logged.length).toFixed(1)}h</div>
          <div className="small mute">average over {logged.length} logged night{logged.length > 1 ? "s" : ""}</div>
          <div className="nights">
            <div className="goal-line" style={{ bottom: `${(8 / SCALE_HOURS) * 100}%` }}><span>8h</span></div>
            {nights.map(({ date, hours }) => (
              <div
                key={date.getTime()}
                className="night"
                title={`${date.toLocaleDateString("en-PH", { weekday: "short", month: "short", day: "numeric" })}: ${hours === null ? "not logged" : `${hours}h`}`}
              >
                {hours !== null && <i style={{ height: `${Math.min(1, hours / SCALE_HOURS) * 100}%` }} />}
              </div>
            ))}
          </div>
          <div className="nights-x">{nights.map(({ date }) => <span key={date.getTime()}>{date.getDate()}</span>)}</div>
        </>
      )}
    </Card>
  );
}

function Strength({ lifts }: { lifts: Lift[] }) {
  return (
    <Card still delay={0.1}>
      <h2>Strength <span className="tag">best set per session</span></h2>
      {lifts.length === 0 ? <div className="empty"><b>No lifts yet</b>Log one with “squat 80x5”.</div> : (
        <ul className="list">
          {lifts.map((l) => (
            <li className="item liftrow" key={l.exercise}>
              <span><div className="t">{l.exercise}</div><div className="s">{trend(l)}</div></span>
              <Spark lift={l} />
              <span className="amt">{l.best} {l.unit}<div className="s">best</div></span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function trend({ sessions, unit }: Lift): string {
  if (sessions.length === 1) return "1 session";
  const first = sessions[0]!;
  const gain = sessions.at(-1)!.top - first.top;
  const since = parseDay(first.day).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
  return gain === 0 ? `Same as ${since}` : `${gain > 0 ? "+" : "−"}${Math.abs(gain)} ${unit} since ${since}`;
}

function Spark({ lift }: { lift: Lift }) {
  const W = 96, H = 30, PAD = 5;
  const tops = lift.sessions.map((s) => s.top);
  if (tops.length < 2) return <span />;
  const lo = Math.min(...tops), range = Math.max(...tops) - lo;
  const points = tops.map((t, i) => [
    PAD + (i / (tops.length - 1)) * (W - 2 * PAD),
    range === 0 ? H / 2 : H - PAD - ((t - lo) / range) * (H - 2 * PAD),
  ] as const);
  const [x, y] = points.at(-1)!;
  return (
    <svg width={W} height={H} role="img">
      <title>{lift.sessions.map((s) => `${s.day}: ${s.top} ${lift.unit}`).join("\n")}</title>
      <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--coral)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x} cy={y} r="4" fill="var(--coral)" />
    </svg>
  );
}

const LOG_LENGTH = 40;

function SetLog({ sets, reload, notify }: PageProps & { sets: WorkoutSet[] }) {
  const run = runner({ reload, notify });
  return (
    <Card still delay={0.16}>
      <h2>Set log {sets.length > LOG_LENGTH && <span className="tag">latest {LOG_LENGTH}</span>}</h2>
      <ul className="list">
        {sets.slice(0, LOG_LENGTH).map((s) => (
          <li className="item" key={s.id} style={{ gridTemplateColumns: "minmax(0,1fr) auto 28px" }}>
            <span><div className="t">{s.exercise}</div><div className="s">{relativeDay(s.performedAt)}</div></span>
            <span className="amt">{s.weightKg > 0 ? `${s.weightKg} kg × ${s.reps}` : `BW × ${s.reps}`}</span>
            <button className="del" aria-label={`Delete ${s.exercise} set`} onClick={() => run(() => deleteSet(s.id), "Deleted")}>{Icon.trash}</button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
