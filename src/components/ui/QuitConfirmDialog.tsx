"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { Button } from "@/components/ui/Workspace";

type QuitPromptState = {
  requestId: string;
  source: "window-close" | "quit-command";
} | null;

export function QuitConfirmDialog() {
  const [prompt, setPrompt] = useState<QuitPromptState>(null);
  const [remember, setRemember] = useState(false);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const appApi = window.billflow?.app;
    if (!appApi?.onQuitConfirmRequest) return;

    const stopRequests = appApi.onQuitConfirmRequest((payload) => {
      // Ensure any native top-layer <dialog> (such as Smart Capture) yields to QuitConfirmDialog.
      document.querySelectorAll("dialog[open]").forEach((el) => {
        try {
          (el as HTMLDialogElement).close();
        } catch {
          // ignore
        }
      });
      setRemember(false);
      setPrompt({
        requestId: payload.requestId,
        source: payload.source,
      });
    });
    const stopCancellations = appApi.onQuitConfirmCanceled((requestId) => {
      setPrompt((current) => current?.requestId === requestId ? null : current);
    });
    return () => {
      stopRequests();
      stopCancellations();
    };
  }, []);

  useEffect(() => {
    if (!prompt) return;
    const frame = requestAnimationFrame(() => {
      const cancelButton = cancelButtonRef.current;
      if (!cancelButton) return;
      cancelButton.focus();
      window.billflow?.app?.ackQuitConfirm(prompt.requestId);
    });
    return () => cancelAnimationFrame(frame);
  }, [prompt]);

  const respond = useCallback(
    (confirmed: boolean) => {
      if (!prompt) return;
      const currentRequestId = prompt.requestId;
      const shouldRemember = confirmed ? remember : false;
      setPrompt(null);
      setRemember(false);
      window.billflow?.app?.respondQuitConfirm({
        requestId: currentRequestId,
        confirmed,
        remember: shouldRemember,
      });
    },
    [prompt, remember],
  );

  return (
    <MotionPresence>
      {prompt && (
        <Dialog
          onClose={() => respond(false)}
          width={440}
          backdropClassName="!z-[250]"
        >
          <div className="app-dialog-header">
            <div className="flex items-start gap-4 min-w-0">
              <div
                className="w-10 h-10 rounded-xl bg-accent-faint border border-border-accent/40 flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <Image
                  src="/brand/logo-color.png"
                  alt=""
                  width={24}
                  height={24}
                  unoptimized
                  className="dark:hidden"
                />
                <Image
                  src="/brand/logo-white.png"
                  alt=""
                  width={24}
                  height={24}
                  unoptimized
                  className="hidden dark:block"
                />
              </div>
              <div className="min-w-0">
                <h2 className="!text-[20px] !font-semibold !leading-tight">
                  Quit BillFlow?
                </h2>
                <p className="!mt-1">Are you sure you want to quit BillFlow?</p>
              </div>
            </div>
          </div>

          <div className="app-dialog-body space-y-4">
            <p className="text-[12.5px] leading-relaxed text-content-neutral-600">
              Your workspace data is saved locally on this device.
            </p>
            <label className="rounded-2xl border border-line-neutral-200 bg-surface-neutral-50/75 px-3 py-3 flex items-center gap-3 cursor-pointer hover:bg-surface-neutral-100/80 transition-colors select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="w-4 h-4 rounded cursor-pointer shrink-0"
              />
              <span className="text-[13px] font-medium text-content-neutral-800">
                Don’t ask again for this way of quitting
              </span>
            </label>
          </div>

          <div className="app-dialog-footer">
            <button
              ref={cancelButtonRef}
              type="button"
              className="ui-button ui-button--secondary ui-button--default"
              onClick={() => respond(false)}
            >
              No
            </button>
            <Button
              type="button"
              variant="primary"
              onClick={() => respond(true)}
            >
              Yes, Quit
            </Button>
          </div>
        </Dialog>
      )}
    </MotionPresence>
  );
}
