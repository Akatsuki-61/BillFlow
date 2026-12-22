"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { ToastBanner } from "@/components/ui/ToastBanner";
import {
  appendNotificationInbox,
  getNotificationDeliveryMode,
  NOTIFICATION_MODE_UPDATED_EVENT,
  type NotificationDeliveryMode,
} from "@/lib/notifications";
import { activeProfileScope } from "@/lib/profile-scope";
import {
  formatUserErrorMessage,
  hasTechnicalErrorPrefix,
} from "@/lib/user-error";

export type ToastVariant = "success" | "error" | "info";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  type?: ToastVariant;
  durationMs?: number;
  action?: ToastAction;
  icon?: React.ReactNode;
  dedupeKey?: string;
  className?: string;
}

interface ToastState {
  id: number;
  message: React.ReactNode;
  type: ToastVariant;
  durationMs: number;
  action?: ToastAction;
  icon?: React.ReactNode;
  dedupeKey?: string;
  className?: string;
}

interface ToastContextValue {
  showToast: (
    message: React.ReactNode,
    variantOrOptions?: ToastVariant | ToastOptions,
  ) => number;
  dismissToast: (id?: number) => void;
}

const MAX_VISIBLE_TOASTS = 5;
const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const deliveryModeRef = useRef<NotificationDeliveryMode>("in-app");
  const toastMetaRef = useRef<Array<{ id: number; dedupeKey?: string }>>([]);
  const timersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const seqRef = useRef(0);
  const stackRef = useRef<HTMLDivElement>(null);
  const toastsCountRef = useRef(0);
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const portalTarget = isClient ? document.body : null;
  const latestToastId = toasts.length > 0 ? toasts[toasts.length - 1]?.id : null;

  const promotePopoverTopLayer = useCallback(() => {
    const stack = stackRef.current as (HTMLDivElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    }) | null;
    if (!stack || typeof stack.showPopover !== "function") return;
    try {
      if (stack.matches(":popover-open")) {
        stack.hidePopover?.();
      }
      stack.showPopover();
    } catch {
      // Ignore environments where popover transitions throw
    }
  }, []);

  useEffect(() => {
    toastsCountRef.current = toasts.length;
  }, [toasts.length]);

  useEffect(() => {
    if (!portalTarget || toasts.length === 0) return;
    promotePopoverTopLayer();
  }, [toasts.length, latestToastId, portalTarget, promotePopoverTopLayer]);

  useEffect(() => {
    if (!portalTarget) return;
    let rafId: number | null = null;
    const onDialogOpened = () => {
      if (toastsCountRef.current === 0) return;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (toastsCountRef.current > 0) {
          promotePopoverTopLayer();
        }
      });
    };
    window.addEventListener("billflow:dialog-opened", onDialogOpened);
    return () => {
      window.removeEventListener("billflow:dialog-opened", onDialogOpened);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [portalTarget, promotePopoverTopLayer]);

  useEffect(() => {
    const sync = () => {
      deliveryModeRef.current = getNotificationDeliveryMode();
    };
    sync();
    window.addEventListener(NOTIFICATION_MODE_UPDATED_EVENT, sync);
    return () => {
      window.removeEventListener(NOTIFICATION_MODE_UPDATED_EVENT, sync);
    };
  }, []);

  const clearTimer = useCallback((id: number) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id?: number) => {
      if (typeof id === "number") {
        clearTimer(id);
        toastMetaRef.current = toastMetaRef.current.filter(
          (item) => item.id !== id,
        );
        setToasts((prev) => prev.filter((item) => item.id !== id));
        return;
      }
      for (const timer of timersRef.current.values()) {
        clearTimeout(timer);
      }
      timersRef.current.clear();
      toastMetaRef.current = [];
      setToasts([]);
    },
    [clearTimer],
  );

  const enqueueInAppToast = useCallback(
    (
      message: React.ReactNode,
      type: ToastVariant,
      durationMs: number,
      opts: ToastOptions,
      id: number,
    ) => {
      const nextToast: ToastState = {
        id,
        message,
        type,
        durationMs,
        action: opts.action,
        icon: opts.icon,
        dedupeKey: opts.dedupeKey,
        className: opts.className,
      };

      const removedIds = new Set<number>();
      const filteredMeta = opts.dedupeKey
        ? toastMetaRef.current.filter((item) => {
            if (item.dedupeKey === opts.dedupeKey) {
              removedIds.add(item.id);
              return false;
            }
            return true;
          })
        : toastMetaRef.current;
      const nextMeta = [{ id, dedupeKey: opts.dedupeKey }, ...filteredMeta];
      if (nextMeta.length > MAX_VISIBLE_TOASTS) {
        for (const dropped of nextMeta.slice(MAX_VISIBLE_TOASTS)) {
          removedIds.add(dropped.id);
        }
      }
      toastMetaRef.current = nextMeta.slice(0, MAX_VISIBLE_TOASTS);
      for (const removedId of removedIds) {
        clearTimer(removedId);
      }

      // Stack newest toast at the top (index 0) and oldest toast at the bottom
      setToasts((prev) => {
        const filtered = removedIds.size
          ? prev.filter((item) => !removedIds.has(item.id))
          : prev;
        return [nextToast, ...filtered].slice(0, MAX_VISIBLE_TOASTS);
      });

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          timersRef.current.delete(id);
          toastMetaRef.current = toastMetaRef.current.filter(
            (item) => item.id !== id,
          );
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, durationMs);
        timersRef.current.set(id, timer);
      }
    },
    [clearTimer],
  );

  const showToast = useCallback(
    (
      message: React.ReactNode,
      variantOrOptions?: ToastVariant | ToastOptions,
    ): number => {
      const opts: ToastOptions =
        typeof variantOrOptions === "string"
          ? { type: variantOrOptions }
          : variantOrOptions || {};
      const type: ToastVariant = opts.type || "success";
      const durationMs = opts.durationMs ?? 3600;
      const id = ++seqRef.current;

      const resolvedMessage: React.ReactNode =
        typeof message === "string" &&
        (type === "error" || hasTechnicalErrorPrefix(message))
          ? formatUserErrorMessage(message, message)
          : message;

      const logToBellInbox = (deliveredVia: "in-app" | "native") => {
        if (typeof resolvedMessage !== "string") return;
        const trimmed = resolvedMessage.trim();
        if (!trimmed) return;
        appendNotificationInbox(
          {
            title: type === "error" ? "Alert" : "Notification",
            detail: trimmed,
            variant: type,
            deliveredVia,
          },
          activeProfileScope(),
        );
      };

      if (
        deliveryModeRef.current === "native" &&
        typeof resolvedMessage === "string" &&
        !opts.action &&
        typeof window !== "undefined" &&
        window.billflow?.digest?.notify
      ) {
        void window.billflow.digest
          .notify({
            title: type === "error" ? "BillFlow · Alert" : "BillFlow",
            body: resolvedMessage,
          })
          .then((result) => {
            if (result?.sent) {
              logToBellInbox("native");
            } else {
              logToBellInbox("in-app");
              enqueueInAppToast(resolvedMessage, type, durationMs, opts, id);
            }
          })
          .catch(() => {
            logToBellInbox("in-app");
            enqueueInAppToast(resolvedMessage, type, durationMs, opts, id);
          });
        return id;
      }

      logToBellInbox("in-app");
      enqueueInAppToast(resolvedMessage, type, durationMs, opts, id);
      return id;
    },
    [enqueueInAppToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast }),
    [showToast, dismissToast],
  );

  const toastStack = (
    <div
      ref={stackRef}
      data-toast-stack="true"
      {...({ popover: "manual" } as Record<string, string>)}
      className="bf-toast-stack"
      aria-live="polite"
      aria-relevant="additions removals"
    >
      <MotionPresence
        onExitComplete={() => {
          const stack = stackRef.current as (HTMLDivElement & {
            hidePopover?: () => void;
          }) | null;
          if (
            toastsCountRef.current === 0 &&
            stack &&
            typeof stack.hidePopover === "function" &&
            stack.matches(":popover-open")
          ) {
            try {
              stack.hidePopover();
            } catch {
              // Ignore environments where popover transitions throw
            }
          }
        }}
      >
        {toasts.map((toast) => (
          <ToastBanner
            key={toast.id}
            stacked
            message={toast.message}
            variant={toast.type}
            durationMs={toast.durationMs}
            icon={toast.icon}
            className={toast.className}
            action={
              toast.action
                ? {
                    label: toast.action.label,
                    onClick: () => {
                      toast.action?.onClick();
                      dismissToast(toast.id);
                    },
                  }
                : undefined
            }
            onDismiss={() => dismissToast(toast.id)}
          />
        ))}
      </MotionPresence>
    </div>
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {portalTarget ? createPortal(toastStack, portalTarget) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return ctx;
}
