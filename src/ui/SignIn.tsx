import { motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { supabase } from "../lib/supabase";
import { Titlebar } from "./Titlebar";

export function SignIn() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err: boolean } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { data, error } =
      mode === "in"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    setBusy(false);
    if (error) return setMsg({ text: error.message, err: true });
    if (mode === "up" && !data.session) {
      setMode("in");
      setMsg({ text: "Check your inbox and confirm your email, then sign in here.", err: false });
    }
  };

  return (
    <div className="auth">
      <Titlebar />
      <div className="auth-body">
        <motion.div
          className="card auth-card"
          initial={{ opacity: 0, y: 24, scale: 0.96, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          transition={{ duration: 0.7, ease: [0.2, 0.9, 0.25, 1] }}
        >
          <div className="orbit"><i /><i /><i /></div>
          <h1>{mode === "in" ? "Welcome back" : "Start your HQ"}</h1>
          <p>Money and body, logged in seconds.</p>
          <form onSubmit={submit}>
            <div className="field"><input type="email" required autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="field"><input type="password" required minLength={8} autoComplete={mode === "in" ? "current-password" : "new-password"} placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            {msg && <div className={`notice ${msg.err ? "err" : ""}`}>{msg.text}</div>}
            <button className="btn" disabled={busy}>{busy ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}</button>
          </form>
          <p style={{ margin: "14px 0 0", fontSize: 13 }}>
            {mode === "in" ? "New here? " : "Have an account? "}
            <button className="link" onClick={() => { setMode(mode === "in" ? "up" : "in"); setMsg(null); }}>{mode === "in" ? "Create an account" : "Sign in"}</button>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
