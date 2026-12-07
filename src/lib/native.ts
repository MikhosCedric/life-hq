/** Thin bridge to the Tauri shell. Every call is a no-op in a plain browser (vite dev). */
export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const win = async () => (await import("@tauri-apps/api/window")).getCurrentWindow();

export const minimize = async () => { if (isTauri) await (await win()).minimize(); };
export const toggleMaximize = async () => { if (isTauri) await (await win()).toggleMaximize(); };
/** Close hides to the tray; Quit lives in the tray menu. */
export const hide = async () => { if (isTauri) await (await win()).hide(); };

/** Fires when the global shortcut or the tray asks for quick capture. Returns an unsubscribe. */
export async function onCaptureRequest(fn: () => void): Promise<() => void> {
  if (!isTauri) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen("open-capture", fn);
}
