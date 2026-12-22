"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "@/components/icons";
import { CardMenuButton } from "../ZentraCharts";

export function AnalyticsCardFooter({
  left,
  href,
  actionLabel,
  className = "mt-4 pt-3 text-[12.5px]",
}: {
  left: ReactNode;
  href: string;
  actionLabel: string;
  className?: string;
}) {
  return (
    <div
      className={`dashboard-widget-footer relative z-10 border-t border-line-neutral-100 flex items-center justify-between text-content-neutral-500 ${className}`}
    >
      <span className="dashboard-widget-footer-copy truncate text-[12px]">
        {left}
      </span>
      <Link
        href={href}
        onClick={(e) => e.stopPropagation()}
        className="text-content-neutral-950 font-medium hover:underline inline-flex items-center gap-1 shrink-0"
      >
        <span>{actionLabel}</span>
        <ArrowUpRight className="w-3.5 h-3.5" />
      </Link>
    </div>
  );
}

export interface ZentraMetricConfig {
  title: string;
  value: ReactNode;
  badgeText: string;
  subtitle: string;
  footerLabel?: string;
  barPct?: number;
  stripeTone?: "blue" | "green" | "pink" | "amber";
  href?: string;
  actionLabel?: string;
}

export function ZentraMetricCard({
  title,
  value,
  badgeText,
  subtitle,
  footerLabel,
  barPct = 0,
  stripeTone = "blue",
  href = "/analytics",
  actionLabel,
  isCompact,
  isDashboard,
  onNavigate,
  onRemove,
}: ZentraMetricConfig & {
  isCompact: boolean;
  isDashboard: boolean;
  onNavigate: (href: string) => void;
  onRemove?: () => void;
}) {
  const stripeClass =
    stripeTone === "green"
      ? "zentra-stripe-green"
      : stripeTone === "pink"
        ? "zentra-stripe-pink"
        : stripeTone === "amber"
          ? "zentra-stripe-amber"
          : "zentra-stripe-blue";

  const dotActiveColor =
    stripeTone === "green"
      ? "bg-[#16a34a]"
      : stripeTone === "pink"
        ? "bg-[#ec4899]"
        : stripeTone === "amber"
          ? "bg-[#f59e0b]"
          : "bg-accent-solid";

  const clampedPct = Math.max(0, Math.min(100, Math.round(barPct)));

  return (
    <div
      role="link"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "Enter" && event.target === event.currentTarget)
          onNavigate(href);
      }}
      onClick={() => onNavigate(href)}
      className={`ui-card cursor-pointer flex flex-col justify-between h-full ${
        isCompact ? "p-4 min-h-[195px]" : "p-6 min-h-[248px]"
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950 truncate">
            {title}
          </h3>
          {isDashboard && (
            <CardMenuButton
              label={`${title} options`}
              actions={[
                {
                  label: actionLabel || `Open ${title}`,
                  onClick: () => onNavigate(href),
                },
                ...(onRemove
                  ? [
                      {
                        label: "Hide widget",
                        onClick: onRemove,
                        tone: "danger" as const,
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </div>

        <div className="my-4 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div
              className={`${
                isCompact ? "text-[26px]" : "text-[34px] xl:text-[38px]"
              } dashboard-widget-value font-normal tracking-[-0.035em] text-content-neutral-950 leading-none tabular-nums truncate`}
            >
              {value}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="zentra-pill-badge !py-1 !px-3 !text-[11.5px]">
                <span className={`w-1.5 h-1.5 rounded-full ${dotActiveColor}`} />
                {badgeText}
              </span>
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--ui-border-hairline)] space-y-2">
          <div className="flex items-center justify-between text-[12.5px] text-content-neutral-500 gap-2">
            <span className="truncate">{subtitle}</span>
            <span className="font-medium tabular-nums text-content-neutral-950 shrink-0">
              {clampedPct}%
            </span>
          </div>
          <div className="data-track">
            <div
              className={`data-fill ${stripeClass} transition-[width] duration-500`}
              style={{
                width: `${clampedPct > 0 ? Math.max(4, clampedPct) : 0}%`,
              }}
            />
          </div>
        </div>
      </div>

      {!isDashboard && (
        <AnalyticsCardFooter
          left={footerLabel || badgeText}
          href={href}
          actionLabel={actionLabel || `Open ${title}`}
        />
      )}
    </div>
  );
}
