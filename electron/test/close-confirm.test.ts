import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createCloseConfirmController, readQuitPreferences, saveQuitPreference } from "../close-confirm";

const tick = async () => { await Promise.resolve(); };
const closeEvent = () => ({ preventDefault: vi.fn() });

function fixture(platform: NodeJS.Platform, file?: string) {
  const confirm = vi.fn(async () => ({ confirmed: true, remember: false }));
  const quitApp = vi.fn();
  const remember = vi.fn((source) => { if (file) saveQuitPreference(file, source); });
  const controller = createCloseConfirmController({
    platform, confirm, remember, quitApp, isAutomated: () => false,
    isSuppressed: (source) => Boolean(file && readQuitPreferences(file)[source]),
  });
  return { confirm, quitApp, remember, controller };
}

describe("desktop quit confirmation", () => {
  it("keeps Windows close and quit command preferences independent across launches", async () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-quit-test-"));
    const file = path.join(folder, "quit.json");
    try {
      const first = fixture("win32", file);
      first.confirm.mockResolvedValueOnce({ confirmed: true, remember: true });
      const event = closeEvent();
      first.controller.handleWindowClose(event);
      await tick();
      expect(event.preventDefault).toHaveBeenCalledOnce();
      expect(first.confirm).toHaveBeenCalledWith("window-close");
      expect(first.quitApp).toHaveBeenCalledOnce();
      expect(readQuitPreferences(file)).toEqual({ "window-close": true, "quit-command": false });

      const second = fixture("win32", file);
      second.confirm.mockResolvedValueOnce({ confirmed: true, remember: true });
      second.controller.handleBeforeQuit(closeEvent());
      await tick();
      expect(second.confirm).toHaveBeenCalledOnce();
      expect(second.confirm).toHaveBeenCalledWith("quit-command");
      expect(second.quitApp).toHaveBeenCalledOnce();

      const lastClose = fixture("win32", file);
      lastClose.controller.handleWindowClose(closeEvent());
      await tick();
      expect(lastClose.confirm).not.toHaveBeenCalled();
      expect(lastClose.quitApp).toHaveBeenCalledOnce();
      const lastQuit = fixture("win32", file);
      lastQuit.controller.handleBeforeQuit(closeEvent());
      await tick();
      expect(lastQuit.confirm).not.toHaveBeenCalled();
      expect(lastQuit.quitApp).toHaveBeenCalledOnce();
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  it("leaves the Mac red control as window close and confirms Mac Quit", async () => {
    const { controller, confirm, quitApp } = fixture("darwin");
    const redControl = closeEvent();
    controller.handleWindowClose(redControl);
    expect(redControl.preventDefault).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    const quit = closeEvent();
    controller.handleBeforeQuit(quit);
    expect(quit.preventDefault).toHaveBeenCalledOnce();
    await tick();
    expect(confirm).toHaveBeenCalledOnce();
    expect(quitApp).toHaveBeenCalledOnce();
  });

  it("No never changes the preference, and repeated requests share the open prompt", async () => {
    const { controller, confirm, quitApp, remember } = fixture("win32");
    confirm.mockResolvedValueOnce({ confirmed: false, remember: true });
    controller.handleWindowClose(closeEvent());
    controller.handleBeforeQuit(closeEvent());
    await tick();
    expect(confirm).toHaveBeenCalledOnce();
    expect(remember).not.toHaveBeenCalled();
    expect(quitApp).not.toHaveBeenCalled();
    controller.handleWindowClose(closeEvent());
    await tick();
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it("allows an internal restart to skip confirmation", async () => {
    const { controller, quitApp, confirm } = fixture("win32");
    controller.quitWithoutPrompt();
    const command = closeEvent();
    const window = closeEvent();
    controller.handleBeforeQuit(command);
    controller.handleWindowClose(window);
    expect(command.preventDefault).not.toHaveBeenCalled();
    expect(window.preventDefault).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    await tick();
    expect(quitApp).toHaveBeenCalledOnce();
  });

  it("exposes markQuitting/isQuitting and bypasses prompts once window-all-closed marks quit", () => {
    const { controller, confirm, quitApp } = fixture("win32");
    expect(controller.isQuitting()).toBe(false);
    controller.markQuitting();
    expect(controller.isQuitting()).toBe(true);
    const command = closeEvent();
    const window = closeEvent();
    controller.handleBeforeQuit(command);
    controller.handleWindowClose(window);
    expect(command.preventDefault).not.toHaveBeenCalled();
    expect(window.preventDefault).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    expect(quitApp).not.toHaveBeenCalled();
  });
});
