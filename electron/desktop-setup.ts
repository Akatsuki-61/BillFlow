import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import { app, BrowserWindow, Notification, shell } from "electron";
import { getRootDb } from "./db";
import { appSetup } from "./db/schema";
import { ipcMain } from "./security";
import type { DesktopSetup } from "../src/types/profiles";

const runFile = promisify(execFile);

export function resolveNotificationIcon(): string | undefined {
  if (process.platform !== "win32") return undefined;
  try {
    const candidates = [
      process.resourcesPath
        ? path.join(process.resourcesPath, "brand", "icon.png")
        : "",
      typeof app?.getAppPath === "function"
        ? path.join(app.getAppPath(), "build", "icon.png")
        : "",
    ].filter(Boolean);
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // Non-fatal in headless / test environments
  }
  return undefined;
}

export function emitNotificationInboxEntry(entry: {
  title: string;
  detail: string;
  href?: string;
  variant?: "success" | "info" | "error";
  deliveredVia?: "native" | "in-app";
}) {
  try {
    if (typeof BrowserWindow?.getAllWindows !== "function") return;
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
        win.webContents.send("notifications:inbox-entry", entry);
      }
    }
  } catch {
    // Non-fatal in headless / test environments
  }
}

export function getDesktopSetup(): DesktopSetup | null {
  return (
    getRootDb()
      .select({
        permissionsPending: appSetup.permissionsPending,
        notificationsEnabled: appSetup.notificationsEnabled,
        calendarConnected: appSetup.calendarConnected,
      })
      .from(appSetup)
      .where(eq(appSetup.id, 1))
      .get() ?? null
  );
}

export function finishDesktopSetup() {
  getRootDb()
    .update(appSetup)
    .set({ permissionsPending: false })
    .where(eq(appSetup.id, 1))
    .run();
}

export function desktopNotificationsEnabled() {
  if (process.env.BILLFLOW_USER_DATA && process.env.BILLFLOW_VERIFY_HIDDEN === "1") {
    return false;
  }
  const setup = getDesktopSetup();
  return setup ? !setup.permissionsPending && setup.notificationsEnabled : true;
}

async function connectAppleCalendar() {
  if (
    process.platform !== "darwin" ||
    process.env.BILLFLOW_DISABLE_NATIVE_CALENDAR === "1"
  ) {
    return "Apple Calendar is unavailable in this session.";
  }
  if (getDesktopSetup()?.calendarConnected !== false) return null;

  try {
    // A read-only Apple event asks for Automation access without importing events.
    await runFile(
      "/usr/bin/osascript",
      ["-e", 'tell application id "com.apple.iCal" to count calendars'],
      { timeout: 90_000, maxBuffer: 16_384 },
    );
  } catch {
    return "Calendar access is unavailable. To retry, allow BillFlow to control Calendar in System Settings → Privacy & Security → Automation.";
  }

  getRootDb()
    .update(appSetup)
    .set({ calendarConnected: true })
    .where(eq(appSetup.id, 1))
    .run();
  return null;
}

export function presentNativeNotification(options: {
  title: string;
  body: string;
  onClick?: () => void;
  inbox?: { href?: string; variant?: "success" | "info" | "error" };
}): boolean {
  try {
    if (
      typeof Notification !== "function" ||
      (typeof Notification.isSupported === "function" &&
        !Notification.isSupported())
    ) {
      return false;
    }
    const icon = resolveNotificationIcon();
    const note = new Notification({
      title: options.title,
      body: options.body,
      ...(icon ? { icon } : {}),
    });
    if (options.onClick && typeof note.on === "function") {
      note.on("click", options.onClick);
    }
    if (typeof note.show === "function") note.show();
    if (options.inbox) {
      emitNotificationInboxEntry({
        title: options.title,
        detail: options.body,
        href: options.inbox.href,
        variant: options.inbox.variant,
        deliveredVia: "native",
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function setDesktopNotificationsEnabled(enabled: boolean): string | null {
  if (enabled) {
    // Electron 44 initializes its macOS notification authorization request
    // when it creates the native presenter. Its API reports support, not the OS grant.
    if (
      process.env.BILLFLOW_VERIFY_HIDDEN !== "1" &&
      !Notification.isSupported()
    ) {
      return "Desktop notifications are unavailable on this device.";
    }
    getRootDb()
      .update(appSetup)
      .set({ notificationsEnabled: true })
      .where(eq(appSetup.id, 1))
      .run();

    if (process.env.BILLFLOW_VERIFY_HIDDEN !== "1") {
      presentNativeNotification({
        title: "BillFlow",
        body:
          process.platform === "win32"
            ? "Windows notifications are enabled."
            : "System notifications are enabled.",
      });
    }
    return null;
  }

  getRootDb()
    .update(appSetup)
    .set({ notificationsEnabled: false })
    .where(eq(appSetup.id, 1))
    .run();
  return null;
}

export function registerDesktopSetupHandlers() {
  ipcMain.handle("integrations:requestNotifications", () =>
    setDesktopNotificationsEnabled(true),
  );
  ipcMain.handle("integrations:disableNotifications", () =>
    setDesktopNotificationsEnabled(false),
  );
  ipcMain.handle("integrations:openNotificationSettings", () => {
    if (process.platform === "darwin") {
      return shell.openExternal(
        "x-apple.systempreferences:com.apple.Notifications-Settings.extension",
      );
    }
    if (process.platform === "win32") {
      return shell.openExternal("ms-settings:notifications");
    }
  });
  ipcMain.handle("integrations:connectCalendar", connectAppleCalendar);
}
