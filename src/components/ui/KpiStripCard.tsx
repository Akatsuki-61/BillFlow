"use client";

import type { ReactNode } from "react";

interface KpiStripCardProps {
  label: string;
  value: ReactNode;
  subtext?: ReactNode;
  icon?: ReactNode;
  tone?: "default" | "accent" | "emerald" | "amber" | "rose";
  onClick?: () => void;
  className?: string;
}

const VALUE_TONE_CLASS: Record<NonNullable<KpiStripCardProps["tone"]>, string> = {
  default: "text-content-neutral-900",
  accent: "text-accent",
  emerald: "text-content-emerald-600",
  amber: "text-amber-600 dark:text-amber-400",
  rose: "text-rose-600 dark:text-rose-400",
};

export function KpiStripCard({
  label,
  value,
  subtext,
  icon,
  tone = "default",
  onClick,
  className = "",
}: KpiStripCardProps) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`ui-card p-4 text-left flex flex-col gap-1 ${onClick ? "cursor-pointer hover:border-accent/40 transition-colors" : ""} ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-content-neutral-500">
          {label}
        </span>
        {icon && <span className="text-content-neutral-400 shrink-0">{icon}</span>}
      </div>
      <div className={`text-xl font-bold tabular-nums tracking-tight ${VALUE_TONE_CLASS[tone]}`}>
        {value}
      </div>
      {subtext && (
        <div className="text-xs text-content-neutral-500">{subtext}</div>
      )}
    </Tag>
  );
}
