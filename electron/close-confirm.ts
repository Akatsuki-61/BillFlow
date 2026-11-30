export interface CloseConfirmWebContents {
  isLoading: () => boolean;
  isCrashed: () => boolean;
  send: (channel: string, ...args: unknown[]) => void;
}

export interface CloseConfirmWindow {
  isDestroyed: () => boolean;
  isMinimized: () => boolean;
  restore: () => void;
  show: () => void;
  focus: () => void;
  webContents: CloseConfirmWebContents;
}

export interface CloseConfirmEvent {
  preventDefault: () => void;
}

export interface CloseConfirmNavigationEvent {
  isMainFrame: boolean;
  isSameDocument?: boolean;
}

export interface CloseConfirmControllerDeps {
  getMainWindow: () => CloseConfirmWindow | null;
  isWorkspaceUnlocked: () => boolean;
  isAutomatedTestMode?: () => boolean;
  saveWindowState: () => void;
  quitApp: () => void;
  fallbackTimeoutMs?: number;
}

export const CLOSE_CONFIRM_CHANNELS = {
  confirmClose: "window:confirm-close",
  closeResponse: "window:close-response",
  closeConfirmReady: "window:close-confirm-ready",
  closeConfirmAck: "window:close-confirm-ack",
} as const;

export function isAutomatedTestEnv(): boolean {
  return (
    Boolean(process.env.BILLFLOW_USER_DATA) &&
    process.env.BILLFLOW_VERIFY_HIDDEN === "1"
  );
}

export function createCloseConfirmController(deps: CloseConfirmControllerDeps) {
  let allowQuitWithoutPrompt = false;
  let closeConfirmPending = false;
  let closeConfirmReady = false;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

  const isAutomated = deps.isAutomatedTestMode ?? isAutomatedTestEnv;
  const fallbackMs = deps.fallbackTimeoutMs ?? 2000;

  const clearFallbackTimer = () => {
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
  };

  const quitWithoutPrompt = () => {
    allowQuitWithoutPrompt = true;
    closeConfirmPending = false;
    clearFallbackTimer();
    deps.quitApp();
  };

  const shouldBypassPrompt = (win: CloseConfirmWindow | null): boolean => {
    if (allowQuitWithoutPrompt || isAutomated()) return true;
    if (!win || win.isDestroyed()) return true;
    if (
      !deps.isWorkspaceUnlocked() ||
      win.webContents.isLoading() ||
      win.webContents.isCrashed() ||
      !closeConfirmReady
    ) {
      return true;
    }
    return false;
  };

  const handleWindowClose = (event: CloseConfirmEvent) => {
    const win = deps.getMainWindow();
    if (shouldBypassPrompt(win)) {
      deps.saveWindowState();
      return;
    }

    event.preventDefault();

    if (win!.isMinimized()) {
      win!.restore();
    }
    win!.show();
    win!.focus();

    if (closeConfirmPending) return;
    closeConfirmPending = true;

    clearFallbackTimer();
    fallbackTimer = setTimeout(() => {
      fallbackTimer = null;
      if (!closeConfirmPending) return;
      closeConfirmPending = false;
      closeConfirmReady = false;
      deps.saveWindowState();
      quitWithoutPrompt();
    }, fallbackMs);

    win!.webContents.send(CLOSE_CONFIRM_CHANNELS.confirmClose);
  };

  const handleCloseConfirmReady = (ready: unknown) => {
    if (typeof ready === "boolean") {
      closeConfirmReady = ready;
    }
  };

  const handleCloseConfirmAck = () => {
    if (!closeConfirmPending) return;
    clearFallbackTimer();
  };

  const handleCloseResponse = (confirmed: unknown) => {
    if (typeof confirmed !== "boolean") return;
    if (!closeConfirmPending) return;
    closeConfirmPending = false;
    clearFallbackTimer();
    if (confirmed) {
      deps.saveWindowState();
      quitWithoutPrompt();
    }
  };

  const resetOnNavigation = (event: CloseConfirmNavigationEvent) => {
    if (event.isMainFrame && !event.isSameDocument) {
      closeConfirmPending = false;
      closeConfirmReady = false;
      clearFallbackTimer();
    }
  };

  const resetOnRendererGone = () => {
    closeConfirmPending = false;
    closeConfirmReady = false;
    clearFallbackTimer();
  };

  const resetOnWindowClosed = () => {
    closeConfirmPending = false;
    closeConfirmReady = false;
    clearFallbackTimer();
  };

  const resetOnWindowCreated = () => {
    allowQuitWithoutPrompt = false;
    closeConfirmPending = false;
    closeConfirmReady = false;
    clearFallbackTimer();
  };

  return {
    handleWindowClose,
    handleCloseConfirmReady,
    handleCloseConfirmAck,
    handleCloseResponse,
    resetOnNavigation,
    resetOnRendererGone,
    resetOnWindowClosed,
    resetOnWindowCreated,
    quitWithoutPrompt,
    shouldBypassPrompt,
    getState: () => ({
      allowQuitWithoutPrompt,
      closeConfirmPending,
      closeConfirmReady,
      hasFallbackTimer: fallbackTimer !== null,
    }),
  };
}

export type CloseConfirmController = ReturnType<
  typeof createCloseConfirmController
>;
