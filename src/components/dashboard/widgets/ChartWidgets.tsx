"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { ArrowUpRight } from "@/components/icons";
import { formatCents, getCurrencySymbol } from "@/lib/format";
import { sharePercent } from "@/lib/visual-metrics";
import type { DashboardMetrics } from "../DashboardMetricsContext";
import { PaymentsFunnelCard } from "../ZentraCharts";
import { AnalyticsCardFooter } from "./WidgetShared";

function ChartLoadingSkeleton() {
  return (
    <div
      className="min-h-[260px] w-full flex flex-col justify-between p-1 animate-pulse"
      aria-hidden="true"
    >
      <div className="flex items-center justify-between">
        <div className="h-4 w-28 rounded-md bg-surface-neutral-100" />
        <div className="h-4 w-14 rounded-md bg-surface-neutral-100" />
      </div>
      <div className="h-[190px] w-full rounded-xl bg-surface-neutral-100/70" />
    </div>
  );
}

const LatencyPercentilesChart = dynamic(
  () =>
    import("../charts/LatencyPercentilesChart").then(
      (m) => m.LatencyPercentilesChart,
    ),
  { ssr: false, loading: () => <ChartLoadingSkeleton /> },
);

const PortfolioComparisonChart = dynamic(
  () =>
    import("../charts/PortfolioComparisonChart").then(
      (m) => m.PortfolioComparisonChart,
    ),
  { ssr: false, loading: () => <ChartLoadingSkeleton /> },
);

const GrowthBenchmarkChart = dynamic(
  () =>
    import("../charts/GrowthBenchmarkChart").then(
      (m) => m.GrowthBenchmarkChart,
    ),
  { ssr: false, loading: () => <ChartLoadingSkeleton /> },
);

const AudienceGrowthChart = dynamic(
  () =>
    import("../charts/AudienceGrowthChart").then(
      (m) => m.AudienceGrowthChart,
    ),
  { ssr: false, loading: () => <ChartLoadingSkeleton /> },
);

const ServiceTrendsLineChart = dynamic(
  () =>
    import("../charts/ServiceTrendsLineChart").then(
      (m) => m.ServiceTrendsLineChart,
    ),
  { ssr: false, loading: () => <ChartLoadingSkeleton /> },
);

const ItemizedVolumeBarChart = dynamic(
  () =>
    import("../charts/ItemizedVolumeBarChart").then(
      (m) => m.ItemizedVolumeBarChart,
    ),
  { ssr: false, loading: () => <ChartLoadingSkeleton /> },
);

export const CHART_WIDGET_CARDS: Record<
  string,
  {
    title: string;
    subtitle: string;
    footerLabel: string;
    href: string;
    actionLabel: string;
    Chart: ComponentType;
  }
> = {
  "latency-percentiles-chart": {
    title: "Active Time Percentiles",
    subtitle:
      "Recorded active time of completed tasks, grouped by completion month",
    footerLabel: "Completed tasks active hours",
    href: "/tasks",
    actionLabel: "Open Sprint Board",
    Chart: LatencyPercentilesChart,
  },
  "portfolio-comparison-chart": {
    title: "Service Line-Item Mix",
    subtitle: "Gross service values, grouped from item descriptions",
    footerLabel: "Itemized service catalog breakdown",
    href: "/catalog",
    actionLabel: "Open Catalog",
    Chart: PortfolioComparisonChart,
  },
  "growth-benchmark-chart": {
    title: "Weekly Completed Work",
    subtitle: "Completed tasks by completion date over the last eight weeks",
    footerLabel: "8-week sprint velocity benchmark",
    href: "/analytics",
    actionLabel: "Open Analytics",
    Chart: GrowthBenchmarkChart,
  },
  "audience-growth-chart": {
    title: "Collections & Net Cashflow",
    subtitle: "Recorded payments, contractor payouts and expenses",
    footerLabel: "Net cashflow & collections ledger",
    href: "/analytics",
    actionLabel: "Open Analytics",
    Chart: AudienceGrowthChart,
  },
  "service-trends-line-chart": {
    title: "Service Delivery Trends",
    subtitle: "Completed tasks by month and inferred service group",
    footerLabel: "Monthly service category delivery",
    href: "/analytics",
    actionLabel: "Open Analytics",
    Chart: ServiceTrendsLineChart,
  },
  "itemized-volume-bar-chart": {
    title: "Contract Deliverables Volume",
    subtitle: "Issued invoice items by month and inferred service group",
    footerLabel: "Service volume by description category",
    href: "/catalog",
    actionLabel: "Open Catalog",
    Chart: ItemizedVolumeBarChart,
  },
};

export function renderChartWidget({
  widgetId,
  svgUid,
  metrics,
  isCompact,
  isDashboard,
  onNavigate,
  onRemove,
}: {
  widgetId: string;
  svgUid: string;
  metrics: DashboardMetrics;
  isCompact: boolean;
  isDashboard: boolean;
  onNavigate: (href: string) => void;
  onRemove?: () => void;
}): ReactNode | undefined {
  const {
    activeCurrency,
    filteredInvoices,
    monthlyStats,
    totalRevenueStr,
    outsourcedCostsStr,
    pipelineStages,
    paidRatioPct,
    paidCount,
    advancePaidCount,
    pendingCount,
    overdueInvoices,
  } = metrics;

  switch (widgetId) {
    case "revenue-expenses-chart": {
      const rawMax = Math.max(
        0,
        ...monthlyStats.map((m) => Math.max(m.revenueCents, m.expensesCents)),
      );
      const maxChartVal = rawMax;
      const topLabel = formatCents(maxChartVal, activeCurrency);
      const midLabel = formatCents(
        Math.round(maxChartVal / 2),
        activeCurrency,
      );

      return (
        <div className="ui-card p-6 flex flex-col justify-between h-full min-h-[330px]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950">
                Revenue vs Expenses
              </h3>
              {!isCompact && (
                <p className="text-[12.5px] text-content-neutral-500 mt-1">
                  Six months: billed revenue and linked fees by invoice month;
                  expenses by incurred date
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="zentra-pill-badge !py-1 !px-3 !text-[11.5px]">
                <span className="w-2 h-2 rounded-full bg-accent-solid" />
                <span>Revenue</span>
              </span>
              <span className="zentra-pill-badge !py-1 !px-3 !text-[11.5px]">
                <span className="w-2 h-2 rounded-full bg-[#ec4899]" />
                <span>Expenses</span>
              </span>
            </div>
          </div>

          <div className="my-4">
            <svg
              viewBox="0 0 540 170"
              className="w-full h-[175px] overflow-visible"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <linearGradient
                  id={`revBarGrad-${svgUid}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor="var(--theme-accent)" />
                  <stop
                    offset="100%"
                    stopColor="var(--theme-accent-deep-solid)"
                  />
                </linearGradient>
                <linearGradient
                  id={`expBarGrad-${svgUid}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor="#f472b6" />
                  <stop offset="100%" stopColor="#db2777" />
                </linearGradient>
              </defs>

              <line
                x1="45"
                y1="28"
                x2="525"
                y2="28"
                className="analytics-grid-line"
              />
              <line
                x1="45"
                y1="80"
                x2="525"
                y2="80"
                className="analytics-grid-line"
              />
              <line
                x1="45"
                y1="135"
                x2="525"
                y2="135"
                className="analytics-grid-line"
              />

              <text
                x="38"
                y="32"
                textAnchor="end"
                className="analytics-axis-text"
              >
                {topLabel}
              </text>
              <text
                x="38"
                y="84"
                textAnchor="end"
                className="analytics-axis-text"
              >
                {midLabel}
              </text>
              <text
                x="38"
                y="138"
                textAnchor="end"
                className="analytics-axis-text"
              >
                {getCurrencySymbol(activeCurrency)}0
              </text>

              {monthlyStats.map((m, i) => {
                const cx = 82 + i * 78;
                const revHeight =
                  maxChartVal > 0 && m.revenueCents > 0
                    ? (m.revenueCents / maxChartVal) * 102
                    : 0;
                const expHeight =
                  maxChartVal > 0 && m.expensesCents > 0
                    ? (m.expensesCents / maxChartVal) * 102
                    : 0;
                const revY = 135 - revHeight;
                const expY = 135 - expHeight;
                const isCurrent = i === 5;

                return (
                  <g key={m.key}>
                    <rect
                      x={cx - 19}
                      y="22"
                      width="38"
                      height="113"
                      rx="11"
                      className="analytics-capsule-bg"
                    />
                    <rect
                      x={cx - 13}
                      y={revY}
                      width="11"
                      height={revHeight}
                      rx="5.5"
                      fill={`url(#revBarGrad-${svgUid})`}
                    >
                      <title>{`${m.label} Revenue: ${formatCents(m.revenueCents, activeCurrency)}`}</title>
                    </rect>
                    <rect
                      x={cx + 2}
                      y={expY}
                      width="11"
                      height={expHeight}
                      rx="5.5"
                      fill={`url(#expBarGrad-${svgUid})`}
                    >
                      <title>{`${m.label} Expenses: ${formatCents(m.expensesCents, activeCurrency)}`}</title>
                    </rect>
                    <text
                      x={cx}
                      y="154"
                      className={`analytics-month-text ${isCurrent ? "active" : ""}`}
                    >
                      {m.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="pt-3 border-t border-line-neutral-100 flex items-center justify-between text-[12.5px] text-content-neutral-500">
            <div className="flex items-center gap-4">
              <span>
                Gross:{" "}
                <strong className="text-content-neutral-950 font-semibold tabular-nums">
                  {totalRevenueStr}
                </strong>
              </span>
              <span>
                Outsourced:{" "}
                <strong className="text-content-neutral-950 font-semibold tabular-nums">
                  {outsourcedCostsStr}
                </strong>
              </span>
            </div>
            <Link
              href="/analytics"
              className="text-content-neutral-950 font-medium hover:underline inline-flex items-center gap-1"
            >
              <span>Open Analytics</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      );
    }

    case "profit-trajectory-chart":
      return (
        <PaymentsFunnelCard
          stages={pipelineStages}
          currency={activeCurrency}
          isCompact={isCompact}
          isDashboard={isDashboard}
          onOpenInvoices={() => onNavigate("/invoices")}
          onRemove={isDashboard ? onRemove : undefined}
        />
      );

    case "collection-rate-gauge": {
      const radius = 40;
      const circumference = 2 * Math.PI * radius;
      const hasInvoices = filteredInvoices.length > 0;
      const strokeDashoffset = hasInvoices
        ? circumference * (1 - paidRatioPct / 100)
        : circumference;

      return (
        <div className="ui-card p-6 flex flex-col justify-between h-full">
          <div className="flex items-center justify-between">
            <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950">
              Collection Efficiency
            </h3>
          </div>

          <div className="my-4 flex items-center gap-5">
            <div className="relative w-24 h-24 shrink-0 flex items-center justify-center">
              <svg
                className="w-full h-full transform -rotate-90"
                viewBox="0 0 100 100"
              >
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  stroke="var(--ui-subtle)"
                  strokeWidth="10"
                  fill="transparent"
                />
                {paidRatioPct > 0 && (
                  <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    stroke="#16a34a"
                    strokeWidth="10"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="transparent"
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-[22px] font-medium tracking-[-0.03em] text-content-neutral-950 tabular-nums">
                  {hasInvoices ? `${paidRatioPct}%` : "0%"}
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-3 min-w-0">
              {[
                {
                  label: "Settled",
                  count: paidCount,
                  stripe: "zentra-stripe-green",
                },
                {
                  label: "Advance Paid",
                  count: advancePaidCount,
                  stripe: "zentra-stripe-amber",
                },
                {
                  label: "Open Balance",
                  count: pendingCount,
                  stripe: "zentra-stripe-blue",
                },
              ].map((row) => (
                <div key={row.label}>
                  <div className="flex justify-between text-[12px] mb-1">
                    <span className="text-content-neutral-500">{row.label}</span>
                    <span className="font-semibold text-content-neutral-900 tabular-nums">
                      {row.count}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-surface-neutral-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.stripe}`}
                      style={{
                        width: `${sharePercent(row.count, filteredInvoices.length)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <AnalyticsCardFooter
            left={`${overdueInvoices.length} overdue invoices`}
            href="/invoices"
            actionLabel="Open Invoices"
            className="pt-3 text-[12px]"
          />
        </div>
      );
    }

    default: {
      const chartCard = CHART_WIDGET_CARDS[widgetId];
      if (!chartCard) return undefined;
      const { title, subtitle, footerLabel, href, actionLabel, Chart } =
        chartCard;
      return (
        <div className="ui-card p-6 flex flex-col justify-between h-full">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950">
                {title}
              </h3>
              {!isCompact && (
                <p className="text-[12.5px] text-content-neutral-500 mt-1">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <Chart />
          <AnalyticsCardFooter
            left={footerLabel}
            href={href}
            actionLabel={actionLabel}
            className="mt-4 pt-3 text-[12.5px]"
          />
        </div>
      );
    }
  }
}
