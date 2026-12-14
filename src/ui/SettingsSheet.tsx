import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { appVersion, findUpdate, installUpdate, setStartup, startupEnabled } from "../lib/native";
import { supabase } from "../lib/supabase";
import { guard, type Notify } from "./actions";

export function SettingsSheet({ open, email, notify }: { open: boolean; email: string; notify: Notify }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet"
          role="dialog"
          aria-label="Settings"
          initial={{ opacity: 0, y: 30, x: "-50%", scale: 0.96 }}
          animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }}
          exit={{ opacity: 0, y: 24, x: "-50%", scale: 0.97 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
        >
          <h3>Settings</h3>
          <StartupToggle notify={notify} />
          <Updates />
          <section>
            <div className="row">
              <span><h4>Account</h4><span className="small mute">{email}</span></span>
              <button className="btn ghost sm" onClick={() => supabase.auth.signOut()}>Sign out</button>
            </div>
          </section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

type UpdateState =
  | { at: "idle" | "checking" | "latest" }
  | { at: "installing"; version: string }
  | { at: "failed"; during: "check" | "install" };

function updateNote(s: UpdateState): string {
  switch (s.at) {
    case "idle": return "Updates install by themselves. You can also check now.";
    case "checking": return "Checking…";
    case "latest": return "You have the latest version.";
    case "installing": return `Installing ${s.version}. Life HQ will close and reopen.`;
    case "failed": return s.during === "check" ? "Couldn't check for updates. Are you online?" : "Couldn't install the update. Try again in a minute.";
  }
}

/** Desktop only: the installed version, and a check that doesn't wait for the automatic one. */
function Updates() {
  const [version, setVersion] = useState<string | null>(null);
  const [state, setState] = useState<UpdateState>({ at: "idle" });
  useEffect(() => { void appVersion().then(setVersion, () => setVersion(null)); }, []);
  if (version === null) return null;

  const check = async () => {
    setState({ at: "checking" });
    let found: string | null;
    try { found = await findUpdate(); } catch { return setState({ at: "failed", during: "check" }); }
    if (found === null) return setState({ at: "latest" });
    setState({ at: "installing", version: found });
    try { await installUpdate(); } catch { setState({ at: "failed", during: "install" }); }
  };
  return (
    <section>
      <div className="row">
        <span><h4>Version {version}</h4><span className="small mute" role="status">{updateNote(state)}</span></span>
        <button className="btn ghost sm" disabled={state.at === "checking" || state.at === "installing"} onClick={check}>Check for updates</button>
      </div>
    </section>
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
          <h4>Start with Windows</h4>
          <span className="small mute">Opens quietly in the tray so Ctrl Shift Space always works.</span>
        </span>
        <button className={`toggle ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label="Start with Windows" onClick={flip}><i /></button>
      </div>
    </section>
  );
}
