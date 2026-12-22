"use client";

import type { ReactNode } from "react";
import { LayoutGroup, m, useReducedMotion } from "motion/react";
import { SPRING_NAV_GLIDE } from "@/lib/motion";

export interface FilterPillOption<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
}

interface FilterPillGroupProps<T extends string> {
  id: string;
  options: FilterPillOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  role?: "group" | "tablist";
  className?: string;
}

export function FilterPillGroup<T extends string>({
  id,
  options,
  value,
  onChange,
  ariaLabel,
  role = "group",
  className = "flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 shrink-0",
}: FilterPillGroupProps<T>) {
  const reducedMotion = useReducedMotion();
  const isTablist = role === "tablist";

  return (
    <LayoutGroup id={id}>
      <div role={role} aria-label={ariaLabel} className={className}>
        {options.map((option) => {
          const isActive = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role={isTablist ? "tab" : undefined}
              aria-selected={isTablist ? isActive : undefined}
              aria-pressed={!isTablist ? isActive : undefined}
              onClick={() => onChange(option.value)}
              className="ui-filter-pill"
            >
              {isActive && (
                <m.span
                  layoutId={`${id}-active-pill`}
                  transition={reducedMotion ? { duration: 0 } : SPRING_NAV_GLIDE}
                  className="ui-filter-pill-active"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-2">
                <span>{option.label}</span>
                {typeof option.count === "number" && (
                  <span className="opacity-75 font-normal tabular-nums">
                    {option.count}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}
