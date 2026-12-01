"use client";

import React, { type CSSProperties } from "react";
import { ChevronDown, Check } from "@/components/icons";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import {
  GlassPopupAnchor,
  GlassPopupSurface,
  useGlassPopup,
} from "@/components/liquid-glass";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
}

interface SelectDropdownProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[] | SelectOption<T>[];
  icon?: React.ReactNode;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  align?: "left" | "right";
  ariaLabel?: string;
  renderValue?: (option: SelectOption<T> | undefined) => React.ReactNode;
}

export function SelectDropdown<T extends string = string>({
  value,
  onChange,
  options,
  icon,
  placeholder = "Select...",
  className = "",
  buttonClassName = "",
  menuClassName = "",
  align = "left",
  ariaLabel,
  renderValue,
}: SelectDropdownProps<T>) {
  const popup = useGlassPopup({ matchWidth: false });
  const selectedOption = options.find((opt) => opt.value === value);

  return (
    <Select
      value={value}
      onValueChange={(next: unknown) => {
        if (typeof next === "string") onChange(next as T);
      }}
      placeholder={placeholder}
    >
      <div className={`relative inline-block ${className}`}>
        <SelectTrigger
          data-glass-host=""
          aria-label={ariaLabel || selectedOption?.label || placeholder}
          className={`inline-flex h-10 cursor-pointer items-center justify-between gap-2 rounded-full border border-black/10 bg-white/60 px-4 text-[13px] font-medium whitespace-nowrap text-neutral-900 outline-none select-none focus-visible:ring-2 focus-visible:ring-[#3291FF] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-white/10 dark:text-white data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900 ${buttonClassName}`}
        >
          <GlassPopupAnchor popup={popup} />
          <span className="inline-flex items-center gap-2 min-w-0 truncate">
            {icon && (
              <span className="shrink-0 text-current opacity-80" aria-hidden="true">
                {icon}
              </span>
            )}
            <span className="truncate">
              {renderValue ? (
                renderValue(selectedOption)
              ) : (
                <SelectValue />
              )}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="w-3.5 h-3.5 shrink-0 opacity-70"
          />
        </SelectTrigger>
      </div>

      <SelectContent
        data-glass-popup=""
        data-glass-skip=""
        sideOffset={12}
        align={align === "right" ? "end" : "start"}
        className={`z-50 min-w-[190px] rounded-3xl p-1.5 text-[13px] text-neutral-900 outline-none data-[glass-tone=dark]:text-white data-[glass-tone=light]:text-neutral-900 ${menuClassName}`}
      >
        <GlassPopupSurface popup={popup} />
        <SelectList className="max-h-[300px] overflow-y-auto rounded-[18px] outline-none no-scrollbar">
          {options.map((option, index) => {
            const isSelected = option.value === value;
            return (
              <SelectItem
                key={option.value}
                value={option.value}
                style={{ "--glass-i": index } as CSSProperties}
                className="relative flex h-9 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 font-medium outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40 data-[highlighted]:bg-current/10 data-[selected]:font-semibold"
              >
                <span className="flex items-center gap-2 truncate">
                  {option.icon && (
                    <span className="shrink-0 w-3.5 h-3.5 flex items-center justify-center">
                      {option.icon}
                    </span>
                  )}
                  <span className="truncate">{option.label}</span>
                </span>
                {isSelected && (
                  <Check
                    className="w-3.5 h-3.5 text-accent shrink-0 ml-2"
                    strokeWidth={2.4}
                    aria-hidden="true"
                  />
                )}
              </SelectItem>
            );
          })}
        </SelectList>
      </SelectContent>
    </Select>
  );
}
