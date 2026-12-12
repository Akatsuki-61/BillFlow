"use client";
import { useState, useId, type ReactNode } from "react";
import { ChevronDown, Check } from "@/components/icons";
import { AnimatePresence } from "motion/react";
import { FloatingMenu, openMenuOnArrow } from "./FloatingMenu";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  icon?: ReactNode;
}
interface SelectDropdownProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  icon?: ReactNode;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  align?: "left" | "right";
  ariaLabel?: string;
  renderValue?: (option: SelectOption<T> | undefined) => ReactNode;
}
export function SelectDropdown<T extends string = string>({
  value,
  onChange,
  options,
  icon,
  placeholder = "Select…",
  className = "",
  buttonClassName = "",
  menuClassName = "",
  align = "left",
  ariaLabel,
  renderValue,
}: SelectDropdownProps<T>) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const id = useId();
  const selected = options.find((opt) => opt.value === value);
  return (
    <div className={"relative inline-block " + className}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={!!anchor}
        aria-controls={anchor ? id : undefined}
        aria-label={ariaLabel || selected?.label || placeholder}
        className={buttonClassName}
        onKeyDown={openMenuOnArrow}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        {icon && <span aria-hidden="true">{icon}</span>}
        <span className="truncate">
          {renderValue ? renderValue(selected) : selected?.label || placeholder}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={"w-3.5 h-3.5 shrink-0 " + (anchor ? "rotate-180" : "")}
        />
      </button>
      <AnimatePresence>
        {anchor && (
          <FloatingMenu
            listbox
            anchor={anchor}
            id={id}
            label={ariaLabel || "Options"}
            align={align}
            className={menuClassName}
            onClose={() => setAnchor(null)}
          >
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={opt.value === value}
                onClick={() => {
                  onChange(opt.value);
                  setAnchor(null);
                }}
              >
                {opt.icon}
                <span className="truncate">{opt.label}</span>
                {opt.value === value && (
                  <Check aria-hidden="true" className="ml-auto w-3.5 h-3.5" />
                )}
              </button>
            ))}
          </FloatingMenu>
        )}
      </AnimatePresence>
    </div>
  );
}
