/** Thin bridge to the Tauri shell. Every call is a no-op in a plain browser (vite dev). */
export const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const win = async () => (await import("@tauri-apps/api/window")).getCurrentWindow();

export const minimize = async () => { if (isTauri) await (await win()).minimize(); };
export const toggleMaximize = async () => { if (isTauri) await (await win()).toggleMaximize(); };
/** Close hides to the tray; Quit lives in the tray menu. */
export const hide = async () => { if (isTauri) await (await win()).hide(); };

/** Launch at Windows sign-in. `null` outside the desktop app. */
export async function startupEnabled(): Promise<boolean | null> {
  if (!isTauri) return null;
  return (await import("@tauri-apps/plugin-autostart")).isEnabled();
}

const STARTUP_PREF = "lifehq.startup";

/** "off" only when the user turned it off; the default is on. */
export const startupPreference = () => {
  try { return localStorage.getItem(STARTUP_PREF) ?? "on"; } catch { return "on"; }
};

export async function setStartup(on: boolean): Promise<void> {
  if (!isTauri) return;
  const a = await import("@tauri-apps/plugin-autostart");
  await (on ? a.enable() : a.disable());
  try { localStorage.setItem(STARTUP_PREF, on ? "on" : "off"); } catch { /* preference stays default */ }
}

/** The installed version. `null` outside the desktop app. */
export async function appVersion(): Promise<string | null> {
  if (!isTauri) return null;
  return (await import("@tauri-apps/api/app")).getVersion();
}

/** The newer version waiting to be installed, or `null` when this one is the latest. */
export async function findUpdate(): Promise<string | null> {
  return (await import("@tauri-apps/api/core")).invoke<string | null>("find_update");
}

/** Installs the newest version. On success the app closes and reopens, so this doesn't return. */
export async function installUpdate(): Promise<void> {
  await (await import("@tauri-apps/api/core")).invoke("install_update");
}

/** Fires when the global shortcut or the tray asks for quick capture. Returns an unsubscribe. */
export async function onCaptureRequest(fn: () => void): Promise<() => void> {
  if (!isTauri) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen("open-capture", fn);
}
