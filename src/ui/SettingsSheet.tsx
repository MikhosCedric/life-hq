import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { setStartup, startupEnabled } from "../lib/native";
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
