import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import { ensureDefaults, loadCategories, loadToday, type Undo } from "./lib/data";
import { isTauri, onCaptureRequest, setStartup, startupPreference } from "./lib/native";
import { money } from "./lib/format";
import { DEMO, demoCategories, demoToday } from "./lib/demo";
import type { Category, PageName, Today } from "./lib/types";
import { Icon } from "./ui/bits";
import { Capture } from "./ui/Capture";
import { BodyPage } from "./ui/BodyPage";
import { MoneyPage } from "./ui/MoneyPage";
import { SettingsSheet } from "./ui/SettingsSheet";
import { SignIn } from "./ui/SignIn";
import { Titlebar } from "./ui/Titlebar";
import { TodayView } from "./ui/TodayView";

type Toast = { id: number; msg: string; undo?: Undo; err?: boolean };

function Backdrop() {
  return (
    <div className="sky" aria-hidden>
      <div className="blob a" /><div className="blob b" /><div className="blob c" />
      <div className="vignette" /><div className="grain" />
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // Start with Windows unless switched off. Re-registering on every launch keeps the login
  // entry pointing at this copy of the app, e.g. after reinstalling to another folder.
  useEffect(() => {
    if (isTauri && startupPreference() !== "off") void setStartup(true).catch(() => {});
  }, []);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <>
      <Backdrop />
      {session === undefined ? <div className="loading"><div className="orbit"><i /><i /><i /></div></div>
        : DEMO ? <Home email="demo" />
        : session === null ? <SignIn />
        : <Home key={session.user.id} email={session.user.email ?? ""} />}
    </>
  );
}

function Home({ email }: { email: string }) {
  const [today, setToday] = useState<Today | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [capture, setCapture] = useState(false);
  const [page, setPage] = useState<PageName>("today");
  const [settings, setSettings] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      setToday(DEMO ? demoToday() : await loadToday());
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      try {
        if (DEMO) setCategories(demoCategories);
        else {
          await ensureDefaults();
          setCategories(await loadCategories());
        }
      } catch (e) {
        setLoadError((e as Error).message);
      }
      await reload();
    })();
  }, [reload]);

  const notify = useCallback((msg: string, undo?: Undo) => {
    window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), msg, undo, err: msg.startsWith("Couldn't") });
    toastTimer.current = window.setTimeout(() => setToast(null), undo ? 5000 : 2600);
  }, []);

  // The app lives in the tray for days: refresh when it comes back into view and at local midnight.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") void reload(); };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    let timer: number;
    const armMidnight = () => {
      const next = new Date(); next.setHours(24, 0, 5, 0);
      timer = window.setTimeout(() => { void reload(); armMidnight(); }, next.getTime() - Date.now());
    };
    armMidnight();
    return () => {
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearTimeout(timer);
    };
  }, [reload]);

  // Global shortcut from the native shell, plus the same chord inside the window.
  useEffect(() => {
    let off = () => {};
    void onCaptureRequest(() => { setSettings(false); setCapture(true); }).then((u) => { off = u; });
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.code === "Space") { e.preventDefault(); setSettings(false); setCapture(true); }
      if (e.key === "Escape") setSettings(false);
    };
    window.addEventListener("keydown", key);
    return () => { off(); window.removeEventListener("keydown", key); };
  }, []);

  const go = (p: PageName) => { setSettings(false); setPage(p); };
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="shell">
      <Titlebar />
      {/* Keyed by page so each one opens at the top and plays its entrance. */}
      <main key={page} className="page" onMouseDown={() => setSettings(false)}>
        <motion.div className="head" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <div>
            <h1>{page === "money" ? "Money" : page === "body" ? "Body" : greeting}</h1>
            <p>{summary(page, today)}</p>
          </div>
          <button className="capture-hint" onClick={() => setCapture(true)}>Log anything <kbd>Ctrl</kbd><kbd>Shift</kbd><kbd>Space</kbd></button>
        </motion.div>
        {loadError && <div className="notice err" style={{ marginBottom: 12 }}>Couldn't reach your data: {loadError}</div>}
        {today ? (
          page === "money" ? <MoneyPage today={today} categories={categories} reload={reload} notify={notify} />
          : page === "body" ? <BodyPage today={today} reload={reload} notify={notify} />
          : <TodayView today={today} categories={categories} reload={reload} notify={notify} go={go} />
        ) : !loadError && <div className="loading" style={{ height: 300 }}><div className="orbit"><i /><i /><i /></div></div>}
      </main>

      <SettingsSheet open={settings} email={email} notify={notify} />

      <div className="dock-wrap">
          <motion.nav className="dock" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 22, delay: 0.35 }}>
            <DockButton active={page === "today"} onClick={() => go("today")} icon={Icon.home} label="Today" />
            <DockButton active={page === "money"} onClick={() => go("money")} icon={Icon.money} label="Money" />
            <button className="fab" aria-label="Quick capture" onClick={() => { setSettings(false); setCapture(true); }}>{Icon.plus}</button>
            <DockButton active={page === "body"} onClick={() => go("body")} icon={Icon.body} label="Body" />
            <button className="dock-btn" aria-expanded={settings} onClick={() => setSettings((s) => !s)}>{Icon.settings}Settings</button>
          </motion.nav>
      </div>

      <Capture page={page} open={capture} onClose={() => setCapture(false)} categories={categories} today={today} onSaved={(m, u) => { void reload(); notify(m, u); }} />

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className={`toast ${toast.err ? "err" : ""}`}
            initial={{ opacity: 0, y: 20, x: "-50%", scale: 0.95 }}
            animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }}
            exit={{ opacity: 0, y: 12, x: "-50%", scale: 0.97 }}
            transition={{ type: "spring", stiffness: 500, damping: 32 }}
          >
            {toast.msg}
            {toast.undo && (
              <button onClick={async () => { const u = toast.undo!; setToast(null); try { await u(); await reload(); notify("Undone"); } catch (e) { notify(`Couldn't undo: ${(e as Error).message}`); } }}>Undo</button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DockButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button className={`dock-btn ${active ? "active" : ""}`} onClick={onClick} aria-pressed={active}>
      {active && <motion.span layoutId="dock-pill" className="pill" transition={{ type: "spring", stiffness: 500, damping: 35 }} />}
      {icon}{label}
    </button>
  );
}

function summary(page: PageName, t: Today | null): string {
  if (!t) return "Loading your day…";
  if (page === "body") return "Sleep, energy and training.";
  if (page === "money") {
    const spent = t.week.reduce((a, b) => a + b, 0);
    if (t.weeklyBudget === null) return `${money(spent)} spent this week.`;
    const left = t.weeklyBudget - spent;
    return left >= 0 ? `${money(left)} left this week.` : `${money(-left)} over budget this week.`;
  }
  const idx = (t.asOf.getDay() + 6) % 7;
  const bits = [];
  bits.push(t.week[idx] ? "Money logged today" : "Nothing spent yet today");
  if (t.setsToday.length) bits.push(`${t.setsToday.length} sets done`);
  if (t.checkin.mood === null && t.checkin.sleepHours === null) bits.push("check-in pending");
  return bits.join(" · ") + ".";
}
