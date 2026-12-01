"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useReducedMotion } from "motion/react";
import { X } from "@/components/icons";
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
} from "@/components/liquid-glass/glass-dialog";

/** Shared Liquid Glass desktop dialog frame. Forms keep their own submit and draft behavior. */
export function Dialog({
  children,
  onClose,
  width = 620,
  compact = false,
  alert = false,
  ariaLabel = "Dialog",
}: {
  children: ReactNode;
  onClose: () => void;
  width?: number;
  compact?: boolean;
  alert?: boolean;
  ariaLabel?: string;
}) {
  const [open, setOpen] = useState(true);
  const reducedMotion = useReducedMotion();
  const shellRef = useRef<HTMLDivElement>(null);
  const closedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const shell = shellRef.current;
    if (!open || !shell) return;
    const isolated: HTMLElement[] = [];
    let branch: HTMLElement | null = shell;
    while (branch?.parentElement) {
      for (const sibling of Array.from(branch.parentElement.children)) {
        if (
          sibling !== branch &&
          sibling instanceof HTMLElement &&
          sibling.tagName !== "CANVAS" &&
          !sibling.inert
        ) {
          sibling.inert = true;
          isolated.push(sibling);
        }
      }
      branch = branch.parentElement;
      if (branch === document.body) break;
    }
    return () => {
      for (const el of isolated) {
        el.inert = false;
      }
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const requestClose = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    setOpen(false);
    if (reducedMotion) {
      onCloseRef.current();
    } else {
      timerRef.current = setTimeout(() => {
        onCloseRef.current();
      }, 155);
    }
  }, [reducedMotion]);

  if (typeof document === "undefined") return null;

  return (
    <GlassDialog
      alert={alert as never}
      open={open}
      onOpenChange={(nextOpen: boolean) => {
        if (!nextOpen) requestClose();
      }}
    >
      <GlassDialogContent
        tint={0.6}
        blur={10.25}
        dim={0.3}
        className={`app-dialog app-no-drag !p-0 !gap-0 !w-auto ${
          compact ? "app-dialog--compact" : ""
        }`}
        style={{
          width: `min(${width}px, calc(100vw - 2rem))`,
          maxWidth: "calc(100vw - 2rem)",
        }}
      >
        <GlassDialogTitle className="sr-only">{ariaLabel}</GlassDialogTitle>
        <div
          ref={shellRef}
          className="app-dialog-shell relative flex flex-col min-h-0 max-h-[calc(100dvh-3rem)] w-full overflow-hidden rounded-[inherit]"
        >
          {children}
          <button
            type="button"
            data-glass-pick=""
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              requestClose();
            }}
            onMouseDown={(e) => {
              e.stopPropagation();
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
            aria-label="Close dialog"
            className="ui-button ui-button--ghost ui-button--icon app-dialog-close app-no-drag"
            style={{ WebkitAppRegion: "no-drag" } as CSSProperties}
          >
            <X className="w-4 h-4 pointer-events-none" />
          </button>
        </div>
      </GlassDialogContent>
    </GlassDialog>
  );
}
