"use client";

import { createPortal } from "react-dom";
import {
  useLayoutEffect,
  useRef,
  type ReactNode,
  type KeyboardEvent,
} from "react";
import { m, useReducedMotion, useIsPresent } from "motion/react";
import {
  SPRING_MENU_POPOVER,
  EXIT_MENU_POPOVER,
  POPOVER_INITIAL_SCALE,
} from "@/lib/motion";

type Anchor = HTMLElement | { x: number; y: number };
export function openMenuOnArrow(event: KeyboardEvent<HTMLButtonElement>) {
  if (
    event.key === "ArrowDown" &&
    event.currentTarget.getAttribute("aria-expanded") !== "true"
  ) {
    event.preventDefault();
    event.currentTarget.click();
  }
}

function focusItem(panel: HTMLElement, item: HTMLElement) {
  item.focus({ preventScroll: true });
  const bounds = panel.getBoundingClientRect();
  const rect = item.getBoundingClientRect();
  if (rect.top < bounds.top) panel.scrollTop -= bounds.top - rect.top + 6;
  if (rect.bottom > bounds.bottom)
    panel.scrollTop += rect.bottom - bounds.bottom + 6;
}

export function FloatingMenu({
  anchor,
  label,
  id,
  onClose,
  children,
  align = "left",
  className = "",
  listbox = false,
}: {
  anchor: Anchor;
  label: string;
  id?: string;
  onClose: () => void;
  children: ReactNode;
  align?: "left" | "right";
  className?: string;
  listbox?: boolean;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const present = useIsPresent();
  const reduced = useReducedMotion();
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);
  const trigger = anchor instanceof HTMLElement ? anchor : null;
  const x = "x" in anchor ? anchor.x : 0;
  const y = "y" in anchor ? anchor.y : 0;
  const previousFocus = useRef<HTMLElement | null>(null);
  const restore = () =>
    (trigger ?? previousFocus.current)?.focus({ preventScroll: true });

  useLayoutEffect(() => {
    const panel = menu.current;
    if (!panel || !present) return;
    if (
      document.activeElement instanceof HTMLElement &&
      !panel.contains(document.activeElement)
    ) {
      previousFocus.current = document.activeElement;
    }
    const rect = trigger?.getBoundingClientRect();
    const gap = rect ? 6 : 0;
    const margin = 8;
    const bottom = (rect?.bottom ?? y) + gap;
    const top = (rect?.top ?? y) - gap;
    const below = innerHeight - margin - bottom;
    const above = top - margin;
    const up = panel.offsetHeight > below && above > below;
    panel.style.maxHeight = Math.max(1, up ? above : below) + "px";
    const left = rect
      ? align === "right"
        ? rect.right - panel.offsetWidth
        : rect.left
      : x;
    panel.style.left =
      Math.max(
        margin,
        Math.min(left, innerWidth - margin - panel.offsetWidth),
      ) + "px";
    panel.style.top =
      Math.max(margin, up ? top - panel.offsetHeight : bottom) + "px";
    panel.style.transformOrigin = (up ? "bottom " : "top ") + align;
    const initial =
      panel.querySelector<HTMLElement>('[aria-selected="true"]') ??
      panel.querySelector<HTMLElement>("button:not(:disabled)");
    if (initial) focusItem(panel, initial);
    const outside = (e: Event) => {
      if (
        e.target instanceof Node &&
        !panel.contains(e.target) &&
        !trigger?.contains(e.target)
      )
        close.current();
    };
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && panel.contains(event.target)) return;
      // A scroll that brought the trigger into view can be delivered after the click.
      // Only dismiss an anchored menu if that scroll actually moved its trigger.
      if (trigger && rect && trigger.isConnected) {
        const now = trigger.getBoundingClientRect();
        if (
          Math.abs(now.top - rect.top) < 1 &&
          Math.abs(now.left - rect.left) < 1
        )
          return;
      }
      close.current();
    };
    const resize = () => close.current();
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", resize);
    };
  }, [align, present, trigger, x, y]);

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    event.stopPropagation();
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      restore();
      close.current();
      return;
    }
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      ),
    );
    if (!items.length) return;
    const current = items.findIndex((item) => item === document.activeElement);
    const next = (
      {
        Home: 0,
        End: items.length - 1,
        ArrowDown: (current + 1) % items.length,
        ArrowUp: (current - 1 + items.length) % items.length,
      } as Record<string, number>
    )[event.key];
    if (next !== undefined) {
      event.preventDefault();
      focusItem(event.currentTarget, items[next]);
    }
  }
  return createPortal(
    <m.div
      ref={menu}
      id={id}
      role={listbox ? "listbox" : "menu"}
      aria-label={label}
      inert={!present}
      className={"app-no-drag floating-menu " + className}
      initial={reduced ? false : { opacity: 0, scale: POPOVER_INITIAL_SCALE }}
      animate={{ opacity: 1, scale: 1, transition: SPRING_MENU_POPOVER }}
      exit={{
        opacity: 0,
        transition: reduced ? { duration: 0 } : EXIT_MENU_POPOVER,
      }}
      onKeyDown={navigate}
      onClickCapture={(event) => {
        if ((event.target as Element).closest("button:not(:disabled)"))
          restore();
      }}
      onClick={(event) => event.stopPropagation()}
    >
      {children}
    </m.div>,
    document.body,
  );
}
