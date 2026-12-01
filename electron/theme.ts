import { app, BrowserWindow, nativeTheme } from "electron";
import { ipcMain } from "./security";
import fs from "fs";
import path from "path";
import { atomicWrite } from "./managed-files";
import { isThemePreference, type ThemePreference } from "../src/lib/theme";

let preference: ThemePreference = "system";

export function windowThemeColors() {
  return nativeTheme.shouldUseDarkColors
    ? { color: "#111115", symbolColor: "#f4f4f6" }
    : { color: "#f2f2f4", symbolColor: "#0d0d12" };
}

function applyWindowTheme() {
  const colors = windowThemeColors();
  for (const window of BrowserWindow.getAllWindows()) {
    if (typeof window.isDestroyed === "function" && window.isDestroyed()) continue;
    try {
      window.setBackgroundColor(colors.color);
      if (process.platform === "win32") window.setTitleBarOverlay(colors);
    } catch {
      // Child/dialog windows without titleBarOverlay throw if setTitleBarOverlay is called.
    }
  }
}

export function registerThemeHandlers() {
  const filePath = path.join(app.getPath("userData"), "appearance.json");
  try {
    const saved: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (isThemePreference(saved)) preference = saved;
  } catch {
    /* First launch or an unreadable preference follows the OS. */
  }
  nativeTheme.themeSource = preference;
  nativeTheme.on("updated", applyWindowTheme);

  // Only the app's top-level renderer can access these narrow IPC methods.
  ipcMain.on("theme:initial", (event) => {
    event.returnValue =
      event.senderFrame === event.sender.mainFrame ? preference : "system";
  });
  ipcMain.handle("theme:set", (event, value: unknown) => {
    if (
      event.senderFrame !== event.sender.mainFrame ||
      !isThemePreference(value)
    ) {
      throw new Error("Invalid theme preference");
    }
    if (value !== preference) {
      // Atomic replacement prevents partial preferences after an interrupted write.
      atomicWrite(filePath, JSON.stringify(value), 0o600);
    }
    preference = value;
    nativeTheme.themeSource = value;
    applyWindowTheme();
  });
}
