"use client";

import type { ReactNode } from "react";
import { Search, X } from "@/components/icons";

interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
  type?: "text" | "search";
  rightSlot?: ReactNode;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search...",
  ariaLabel,
  className = "w-full sm:w-64",
  inputClassName = "",
  type = "text",
  rightSlot,
}: SearchInputProps) {
  return (
    <div className={`relative ${className}`}>
      <Search className="w-3.5 h-3.5 text-content-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        type={type}
        value={value}
        aria-label={ariaLabel ?? placeholder}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`ui-field ui-search-input w-full pl-9 ${value || rightSlot ? "pr-8" : "pr-3"} text-xs ${inputClassName}`}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-content-neutral-400 hover:text-content-neutral-700 hover:bg-surface-neutral-100 cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      ) : (
        rightSlot && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2">
            {rightSlot}
          </div>
        )
      )}
    </div>
  );
}
