"use client";
import type { ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import { FloatingMenu } from "./FloatingMenu";

export interface ContextMenuItem {
  label: string;
  icon?: ReactNode;
  onClick: () => void;
  tone?: "default" | "danger";
}

export function ContextMenu({
  isOpen,
  x,
  y,
  onClose,
  items,
}: {
  isOpen: boolean;
  x: number;
  y: number;
  onClose: () => void;
  items: ContextMenuItem[];
}) {
  return (
    <AnimatePresence>
      {isOpen && (
        <FloatingMenu
          anchor={{ x, y }}
          label="Widget actions"
          onClose={onClose}
        >
          {items.map((item) => (
            <button
              type="button"
              role="menuitem"
              key={item.label}
              data-tone={item.tone}
              onClick={() => {
                onClose();
                item.onClick();
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </FloatingMenu>
      )}
    </AnimatePresence>
  );
}
