import fs from "node:fs";
import { atomicWrite } from "./atomic-write";

export type QuitSource = "window-close" | "quit-command";

type QuitPreferences = Partial<Record<QuitSource, boolean>>;

export function readQuitPreferences(file: string): QuitPreferences {
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    return {
      "window-close": raw?.["window-close"] === true,
      "quit-command": raw?.["quit-command"] === true,
    };
  } catch {
    return {};
  }
}

export function saveQuitPreference(file: string, source: QuitSource) {
  atomicWrite(file, JSON.stringify({ ...readQuitPreferences(file), [source]: true }));
}

interface CloseEvent {
  preventDefault: () => void;
}

export function createCloseConfirmController(deps: {
  platform: NodeJS.Platform;
  isAutomated: () => boolean;
  isSuppressed: (source: QuitSource) => boolean;
  remember: (source: QuitSource) => void;
  confirm: (source: QuitSource) => Promise<{ confirmed: boolean; remember: boolean }>;
  quitApp: () => void;
}) {
  let quitting = false;
  let pending = false;

  const quitWithoutPrompt = () => {
    if (quitting) return;
    quitting = true;
    // Leave Electron’s current close/before-quit event before starting a new quit.
    queueMicrotask(deps.quitApp);
  };

  async function request(source: QuitSource) {
    if (pending || quitting) return;
    if (deps.isAutomated() || deps.isSuppressed(source)) {
      quitWithoutPrompt();
      return;
    }

    pending = true;
    try {
      const result = await deps.confirm(source);
      if (!result.confirmed || quitting) return;
      if (result.remember) {
        try { deps.remember(source); } catch (error) {
          console.warn("Could not save quit confirmation preference:", error);
        }
      }
      quitWithoutPrompt();
    } catch (error) {
      console.warn("Could not show quit confirmation:", error);
    } finally {
      pending = false;
    }
  }

  return {
    quitWithoutPrompt,
    markQuitting() {
      quitting = true;
    },
    isQuitting() {
      return quitting;
    },
    handleWindowClose(event: CloseEvent) {
      if (quitting || deps.platform !== "win32" || deps.isAutomated()) return;
      event.preventDefault();
      void request("window-close");
    },
    handleBeforeQuit(event: CloseEvent) {
      if (quitting || deps.isAutomated()) return;
      event.preventDefault();
      void request("quit-command");
    },
  };
}
