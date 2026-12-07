import type { ReactNode } from "react";
import { hide, isTauri, minimize, toggleMaximize } from "../lib/native";
import { Icon } from "./bits";

export function Titlebar({ children }: { children?: ReactNode }) {
  return (
    <header className="titlebar">
      <div className="brand" data-tauri-drag-region><span className="brand-mark" />Life HQ</div>
      <div className="drag" data-tauri-drag-region>
        {new Date().toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" })}
      </div>
      {children}
      {isTauri && (
        <div className="winbtns">
          <button aria-label="Minimize" onClick={minimize}>{Icon.min}</button>
          <button aria-label="Maximize" onClick={toggleMaximize}>{Icon.max}</button>
          <button aria-label="Hide to tray" className="close" onClick={hide}>{Icon.x}</button>
        </div>
      )}
    </header>
  );
}
