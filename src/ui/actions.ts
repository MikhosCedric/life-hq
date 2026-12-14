import { useEffect, useState } from "react";
import type { Undo } from "../lib/data";
import { toCentavos, type Today } from "../lib/types";

export type Notify = (msg: string, undo?: Undo) => void;

/** What every page gets: the latest snapshot, and how to refresh it and report back. */
export type PageProps = { today: Today; reload: () => Promise<void>; notify: Notify };

/** Wraps an async action so a failure becomes a toast instead of an unhandled rejection. */
export const guard = (notify: Notify, fn: () => Promise<void>) => async () => {
  try { await fn(); } catch (e) { notify(`Couldn't save: ${(e as Error).message}`); }
};

/** Runs a change, refreshes the app, and shows a toast, with Undo when there is one. */
export const runner = ({ reload, notify }: Pick<PageProps, "reload" | "notify">) => (fn: () => Promise<void | Undo>, msg: string) =>
  guard(notify, async () => { const undo = await fn(); await reload(); notify(msg, undo || undefined); })();

export const pesos = (s: string) => {
  const n = Number(s.replace(/[₱,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? toCentavos(n) : null;
};

/** Loads on mount and whenever `deps` change. Old data stays up while refreshing, and late answers are dropped. */
export function useLoaded<T>(load: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let current = true;
    load().then(
      (data) => { if (current) setState({ data, error: null }); },
      (e: Error) => { if (current) setState((s) => ({ ...s, error: e.message })); },
    );
    return () => { current = false; };
  }, deps);
  return state;
}
