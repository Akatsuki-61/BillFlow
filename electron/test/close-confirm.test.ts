import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCloseConfirmController,
  CLOSE_CONFIRM_CHANNELS,
  type CloseConfirmWindow,
  type CloseConfirmEvent,
} from "../close-confirm";

describe("Close confirmation controller", () => {
  let isUnlocked: boolean;
  let savedWindowState: boolean;
  let quitAppCalls: number;
  let exitCalls: number;
  let mockWin: CloseConfirmWindow;
  let mockEvent: CloseConfirmEvent;
  let preventDefaultCalls: number;
  let sentIpcMessages: Array<{ channel: string; args: unknown[] }>;

  beforeEach(() => {
    isUnlocked = true;
    savedWindowState = false;
    quitAppCalls = 0;
    exitCalls = 0;
    preventDefaultCalls = 0;
    sentIpcMessages = [];

    delete process.env.BILLFLOW_USER_DATA;
    delete process.env.BILLFLOW_VERIFY_HIDDEN;

    mockEvent = {
      preventDefault: () => {
        preventDefaultCalls++;
      },
    };

    mockWin = {
      isDestroyed: vi.fn(() => false),
      isMinimized: vi.fn(() => false),
      restore: vi.fn(),
      show: vi.fn(),
      focus: vi.fn(),
      webContents: {
        isLoading: vi.fn(() => false),
        isCrashed: vi.fn(() => false),
        send: vi.fn((channel: string, ...args: unknown[]) => {
          sentIpcMessages.push({ channel, args });
        }),
      },
    };
  });

  function makeController(
    overrides?: Partial<Parameters<typeof createCloseConfirmController>[0]>,
  ) {
    return createCloseConfirmController({
      getMainWindow: () => mockWin,
      isWorkspaceUnlocked: () => isUnlocked,
      saveWindowState: () => {
        savedWindowState = true;
      },
      quitApp: () => {
        quitAppCalls++;
      },
      fallbackTimeoutMs: 50,
      ...overrides,
    });
  }

  it("performs a clean quit via quitApp on confirmed exit (never app.exit)", () => {
    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    controller.handleWindowClose(mockEvent);

    expect(preventDefaultCalls).toBe(1);
    expect(controller.getState().closeConfirmPending).toBe(true);
    expect(sentIpcMessages).toEqual([
      { channel: CLOSE_CONFIRM_CHANNELS.confirmClose, args: [] },
    ]);

    // User confirms Exit
    controller.handleCloseResponse(true);

    expect(savedWindowState).toBe(true);
    expect(quitAppCalls).toBe(1);
    expect(exitCalls).toBe(0);
    expect(controller.getState().allowQuitWithoutPrompt).toBe(true);
    expect(controller.getState().closeConfirmPending).toBe(false);

    // Subsequent close bypasses prompt
    preventDefaultCalls = 0;
    controller.handleWindowClose(mockEvent);
    expect(preventDefaultCalls).toBe(0);
  });

  it("keeps app intact and does not quit on cancelled exit (Stay)", () => {
    let teardownExecuted = false;
    const controller = makeController({
      quitApp: () => {
        teardownExecuted = true;
      },
    });
    controller.handleCloseConfirmReady(true);

    controller.handleWindowClose(mockEvent);
    expect(preventDefaultCalls).toBe(1);
    expect(controller.getState().closeConfirmPending).toBe(true);

    // User clicks Stay
    controller.handleCloseResponse(false);

    expect(quitAppCalls).toBe(0);
    expect(teardownExecuted).toBe(false);
    expect(controller.getState().closeConfirmPending).toBe(false);
    expect(controller.getState().allowQuitWithoutPrompt).toBe(false);
  });

  it("bypasses exit confirmation for programmatic quitWithoutPrompt", () => {
    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    controller.quitWithoutPrompt();

    expect(quitAppCalls).toBe(1);
    expect(controller.getState().allowQuitWithoutPrompt).toBe(true);

    // When the close event fires after quitWithoutPrompt, it is not cancelled
    preventDefaultCalls = 0;
    controller.handleWindowClose(mockEvent);
    expect(preventDefaultCalls).toBe(0);
    expect(savedWindowState).toBe(true);
  });

  it("bypasses exit confirmation in automated test mode", () => {
    process.env.BILLFLOW_USER_DATA = "/tmp/test-data";
    process.env.BILLFLOW_VERIFY_HIDDEN = "1";

    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    controller.handleWindowClose(mockEvent);

    expect(preventDefaultCalls).toBe(0);
    expect(savedWindowState).toBe(true);
    expect(controller.getState().closeConfirmPending).toBe(false);
  });

  it("bypasses exit confirmation when workspace is locked", () => {
    isUnlocked = false;
    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    controller.handleWindowClose(mockEvent);

    expect(preventDefaultCalls).toBe(0);
    expect(savedWindowState).toBe(true);
    expect(controller.getState().closeConfirmPending).toBe(false);
  });

  it("bypasses exit confirmation when renderer has not signaled ready", () => {
    const controller = makeController();
    // closeConfirmReady is false by default

    controller.handleWindowClose(mockEvent);

    expect(preventDefaultCalls).toBe(0);
    expect(savedWindowState).toBe(true);
    expect(controller.getState().closeConfirmPending).toBe(false);
  });

  it("bypasses exit confirmation when renderer is loading or crashed", () => {
    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    // Loading
    vi.mocked(mockWin.webContents.isLoading).mockReturnValue(true);
    controller.handleWindowClose(mockEvent);
    expect(preventDefaultCalls).toBe(0);

    // Crashed
    vi.mocked(mockWin.webContents.isLoading).mockReturnValue(false);
    vi.mocked(mockWin.webContents.isCrashed).mockReturnValue(true);
    controller.handleWindowClose(mockEvent);
    expect(preventDefaultCalls).toBe(0);
  });

  it("restores, shows, and focuses window when minimized before prompting", () => {
    vi.mocked(mockWin.isMinimized).mockReturnValue(true);

    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    controller.handleWindowClose(mockEvent);

    expect(mockWin.restore).toHaveBeenCalledTimes(1);
    expect(mockWin.show).toHaveBeenCalledTimes(1);
    expect(mockWin.focus).toHaveBeenCalledTimes(1);
    expect(preventDefaultCalls).toBe(1);
  });

  it("resets pending state on full-document navigation, crash, and closed", () => {
    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    // 1. Full-document navigation (e.g. reload)
    controller.handleWindowClose(mockEvent);
    expect(controller.getState().closeConfirmPending).toBe(true);
    controller.resetOnNavigation({ isMainFrame: true, isSameDocument: false });
    expect(controller.getState().closeConfirmPending).toBe(false);
    expect(controller.getState().closeConfirmReady).toBe(false);
    expect(controller.getState().hasFallbackTimer).toBe(false);

    // 2. Renderer gone (crash)
    controller.handleCloseConfirmReady(true);
    controller.handleWindowClose(mockEvent);
    expect(controller.getState().closeConfirmPending).toBe(true);
    controller.resetOnRendererGone();
    expect(controller.getState().closeConfirmPending).toBe(false);
    expect(controller.getState().closeConfirmReady).toBe(false);

    // 3. Window closed
    controller.handleCloseConfirmReady(true);
    controller.handleWindowClose(mockEvent);
    expect(controller.getState().closeConfirmPending).toBe(true);
    controller.resetOnWindowClosed();
    expect(controller.getState().closeConfirmPending).toBe(false);
    expect(controller.getState().closeConfirmReady).toBe(false);
  });

  it("preserves closeConfirmReady and dialog prompt across same-document SPA navigations", () => {
    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    // Next.js App Router client-side route transition (history.pushState)
    controller.resetOnNavigation({ isMainFrame: true, isSameDocument: true });
    expect(controller.getState().closeConfirmReady).toBe(true);

    // Closing after switching tabs must still prompt instead of bypassing
    controller.handleWindowClose(mockEvent);
    expect(preventDefaultCalls).toBe(1);
    expect(controller.getState().closeConfirmPending).toBe(true);

    // Same-document navigation while dialog is open must not drop pending state
    controller.resetOnNavigation({ isMainFrame: true, isSameDocument: true });
    expect(controller.getState().closeConfirmPending).toBe(true);
    expect(controller.getState().closeConfirmReady).toBe(true);
  });

  it("cancels fallback timeout once renderer acknowledges opening the dialog", () => {
    vi.useFakeTimers();
    try {
      const controller = makeController({ fallbackTimeoutMs: 200 });
      controller.handleCloseConfirmReady(true);

      controller.handleWindowClose(mockEvent);
      expect(controller.getState().closeConfirmPending).toBe(true);
      expect(controller.getState().hasFallbackTimer).toBe(true);

      // Renderer received window:confirm-close and opened the modal
      controller.handleCloseConfirmAck();
      expect(controller.getState().hasFallbackTimer).toBe(false);
      expect(controller.getState().closeConfirmPending).toBe(true);

      // User takes 10 seconds to read the dialog — app must NOT auto-quit
      vi.advanceTimersByTime(10_000);
      expect(quitAppCalls).toBe(0);
      expect(controller.getState().allowQuitWithoutPrompt).toBe(false);
      expect(controller.getState().closeConfirmPending).toBe(true);

      // User then clicks Stay
      controller.handleCloseResponse(false);
      expect(quitAppCalls).toBe(0);
      expect(controller.getState().closeConfirmPending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("quits automatically if the renderer fails to acknowledge before fallback timeout", async () => {
    vi.useFakeTimers();
    try {
      const controller = makeController({ fallbackTimeoutMs: 200 });
      controller.handleCloseConfirmReady(true);

      controller.handleWindowClose(mockEvent);
      expect(controller.getState().closeConfirmPending).toBe(true);
      expect(quitAppCalls).toBe(0);

      vi.advanceTimersByTime(250);

      expect(quitAppCalls).toBe(1);
      expect(savedWindowState).toBe(true);
      expect(controller.getState().allowQuitWithoutPrompt).toBe(true);
      expect(controller.getState().closeConfirmPending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("ignores invalid close responses or responses when not pending", () => {
    const controller = makeController();
    controller.handleCloseConfirmReady(true);

    // Response when not pending
    controller.handleCloseResponse(true);
    expect(quitAppCalls).toBe(0);

    // Start pending
    controller.handleWindowClose(mockEvent);
    expect(controller.getState().closeConfirmPending).toBe(true);

    // Non-boolean response
    controller.handleCloseResponse("invalid" as unknown as boolean);
    expect(controller.getState().closeConfirmPending).toBe(true);
    expect(quitAppCalls).toBe(0);
  });
});
