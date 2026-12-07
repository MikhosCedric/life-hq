import { animate, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

/** A glass card that tilts toward the pointer and carries a moving highlight. */
export function Card({ className = "", children, delay = 0 }: { className?: string; children: ReactNode; delay?: number }) {
  const rx = useSpring(0, { stiffness: 180, damping: 18 });
  const ry = useSpring(0, { stiffness: 180, damping: 18 });
  const ref = useRef<HTMLElement>(null);
  const move = (e: PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    const px = (e.clientX - b.left) / b.width;
    const py = (e.clientY - b.top) / b.height;
    el.style.setProperty("--mx", `${px * 100}%`);
    el.style.setProperty("--my", `${py * 100}%`);
    rx.set((0.5 - py) * 5);
    ry.set((px - 0.5) * 5);
  };
  const leave = () => { rx.set(0); ry.set(0); };
  return (
    <motion.section
      ref={ref}
      className={`card ${className}`}
      onPointerMove={move}
      onPointerLeave={leave}
      style={{ rotateX: rx, rotateY: ry }}
      initial={{ opacity: 0, y: 18, scale: 0.98, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      transition={{ duration: 0.6, delay, ease: [0.2, 0.9, 0.25, 1] }}
    >
      {children}
    </motion.section>
  );
}

/** Animates a number from its previous value to the new one. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const prev = useRef(0);
  useEffect(() => {
    const controls = animate(prev.current, value, {
      duration: 0.9,
      ease: [0.2, 0.9, 0.25, 1],
      onUpdate: (v) => setShown(v),
    });
    prev.current = value;
    return () => controls.stop();
  }, [value]);
  return <>{format(shown)}</>;
}

/** Body-battery ring: arc length springs to the value. */
export function Ring({ value, max = 100, label }: { value: number; max?: number; label: string }) {
  const R = 66;
  const C = 2 * Math.PI * R;
  const v = useSpring(0, { stiffness: 60, damping: 16 });
  useEffect(() => { v.set(Math.max(0, Math.min(1, value / max))); }, [value, max, v]);
  const offset = useTransform(v, (x) => C * (1 - x));
  return (
    <svg className="ring" viewBox="0 0 170 170" role="img" aria-label={`${label} ${value} of ${max}`}>
      <defs>
        <linearGradient id="battery" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffc35c" />
          <stop offset="1" stopColor="#ff5c7a" />
        </linearGradient>
      </defs>
      <circle className="track" cx="85" cy="85" r={R} />
      <motion.circle className="arc" cx="85" cy="85" r={R} transform="rotate(-90 85 85)" strokeDasharray={C} style={{ strokeDashoffset: offset }} />
      <text className="ring-val" x="85" y="92"><CountUp value={value} format={(n) => String(Math.round(n))} /></text>
      <text className="ring-sub" x="85" y="113">of {max}</text>
    </svg>
  );
}

export const Icon = {
  plus: <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>,
  home: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>,
  history: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>,
  plan: <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2v4M16 2v4" /></svg>,
  spark: <svg className="spark" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z" /><circle cx="19" cy="19" r="2" /></svg>,
  x: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>,
  min: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M5 12h14" /></svg>,
  max: <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><rect x="5" y="5" width="14" height="14" rx="2" /></svg>,
  out: <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg>,
  trash: <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>,
};

/** Category glyph and colour, shared by Today and History. */
export const CATEGORY_STYLE: Record<string, { glyph: string; color: string }> = {
  Food: { glyph: "Fd", color: "#ffc35c" },
  Transport: { glyph: "Tr", color: "#74b9ff" },
  Bills: { glyph: "Bl", color: "#ff9a7a" },
  School: { glyph: "Sc", color: "#c3a6ff" },
  Health: { glyph: "Hl", color: "#3ef0b0" },
  Fun: { glyph: "Fn", color: "#ff7eb6" },
  Income: { glyph: "+", color: "#3ef0b0" },
  Allowance: { glyph: "+", color: "#3ef0b0" },
  Salary: { glyph: "+", color: "#3ef0b0" },
  "Other income": { glyph: "+", color: "#3ef0b0" },
};
export const categoryStyle = (name: string) => CATEGORY_STYLE[name] ?? { glyph: name.slice(0, 2), color: "#a7b0bd" };
