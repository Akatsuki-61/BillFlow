"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "@/components/icons";
import { useTasks } from "@/lib/data/DataProvider";
import { formatCents, formatDateDisplay } from "@/lib/format";
import { sharePercent, taskProgress } from "@/lib/visual-metrics";
import type { InvoiceWithClient } from "@/types/billing";
import type { TaskItem } from "@/types/tasks";
import type { DashboardMetrics } from "../DashboardMetricsContext";
import { AnalyticsCardFooter } from "./WidgetShared";

function SprintTasksList({
  isCompact,
  activeTasks,
  onNavigate,
}: {
  isCompact: boolean;
  activeTasks: TaskItem[];
  onNavigate: () => void;
}) {
  const { tasks } = useTasks();
  return (
    <div className="mt-4 space-y-2">
      {tasks.length === 0 ? (
        <div
          onClick={onNavigate}
          className="p-4 rounded-[16px] bg-surface border border-line-neutral-200/80 flex items-center justify-between cursor-pointer hover:bg-surface-neutral-50"
        >
          <div>
            <div className="text-[13.5px] font-medium text-content-neutral-950">
              Launch your first sprint deliverable
            </div>
            <div className="text-[12px] text-content-neutral-500 mt-1">
              Tasks auto-generate when an invoice reaches Advance Paid
            </div>
          </div>
          <span className="zentra-circle-btn zentra-circle-btn--sm">
            <ArrowUpRight className="w-4 h-4" />
          </span>
        </div>
      ) : (
        (activeTasks.length > 0 ? activeTasks : tasks)
          .slice(0, isCompact ? 2 : 3)
          .map((t) => {
            const progressPct = taskProgress(t);
            const barClass =
              t.status === "done"
                ? "zentra-stripe-green"
                : t.status === "review"
                  ? "zentra-stripe-pink"
                  : t.status === "in-progress"
                    ? "zentra-stripe-blue"
                    : "zentra-stripe-blue-soft";

            return (
              <div
                key={t.id}
                onClick={onNavigate}
                className="p-3 rounded-[16px] bg-surface hover:bg-surface-neutral-50 transition-all cursor-pointer border border-line-neutral-200/80 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          t.priority === "urgent"
                            ? "bg-[#ec4899]"
                            : t.priority === "high"
                              ? "bg-[#f59e0b]"
                              : "bg-accent-solid"
                        }`}
                      />
                      <span className="text-[13.5px] font-medium text-content-neutral-950 truncate">
                        {t.title}
                      </span>
                    </div>
                    <div className="mt-1 pl-4 text-[11.5px] text-content-neutral-400 truncate">
                      {t.clientName || t.category || "Sprint Deliverable"}
                      {t.invoiceCode ? ` · ${t.invoiceCode}` : ""}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="zentra-pill-badge !py-1 !px-2 !text-[10.5px]">
                      {t.status.replace("-", " ")}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div className="flex-1 h-1.5 rounded-full bg-surface-neutral-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barClass} transition-all duration-300`}
                      style={{ width: `${progressPct ?? 0}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums text-content-neutral-600">
                    {progressPct === null ? "No checklist" : `${progressPct}%`}
                  </span>
                </div>
              </div>
            );
          })
      )}
    </div>
  );
}

export function renderOperationsWidget({
  widgetId,
  metrics,
  displayInvoices,
  isCompact,
  onNavigate,
  onNavigateToInvoice,
}: {
  widgetId: string;
  metrics: DashboardMetrics;
  displayInvoices: InvoiceWithClient[];
  isCompact: boolean;
  onNavigate: (href: string) => void;
  onNavigateToInvoice?: (id: string) => void;
}): ReactNode | undefined {
  const {
    activeCurrency,
    filteredInvoices,
    activeTasks,
    totalRevenueCents,
    paidCents,
    pendingCents,
    paidRatioPct,
    pendingReceivablesStr,
    overdueInvoices,
    overdueTotalStr,
    taskCounts,
  } = metrics;

  switch (widgetId) {
    case "billing-alerts":
      return (
        <div className="ui-card p-6 flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950">
                  Billing Alerts
                </h3>
                <span className="zentra-pill-badge !py-1 !px-3 !text-[11px]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      overdueInvoices.length > 0
                        ? "bg-[#ec4899]"
                        : "bg-[#16a34a]"
                    }`}
                  />
                  {overdueInvoices.length} overdue
                </span>
              </div>
            </div>

            <div className="mt-3 p-4 rounded-[16px] bg-surface-neutral-50 border border-line-neutral-200/70">
              <div className="flex items-baseline justify-between">
                <span className="text-[12px] text-content-neutral-500">
                  Total Past Due
                </span>
                <span className="text-[22px] font-medium tracking-[-0.03em] text-content-neutral-950 tabular-nums">
                  {overdueTotalStr}
                </span>
              </div>
              <div className="mt-2 w-full h-2 rounded-full bg-surface-neutral-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    overdueInvoices.length > 0
                      ? "zentra-stripe-pink"
                      : "zentra-stripe-green"
                  }`}
                  style={{
                    width:
                      overdueInvoices.length > 0
                        ? `${Math.min(100, overdueInvoices.length * 25 + 20)}%`
                        : "100%",
                  }}
                />
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {overdueInvoices.length === 0 ? (
                <div className="py-5 text-center text-[12.5px] text-content-neutral-500">
                  All client accounts are on schedule.
                </div>
              ) : (
                overdueInvoices.slice(0, isCompact ? 2 : 3).map((inv) => (
                  <div
                    key={inv.id}
                    onClick={() =>
                      onNavigateToInvoice
                        ? onNavigateToInvoice(inv.id)
                        : onNavigate(
                            `/invoices?invoice=${encodeURIComponent(inv.id)}`,
                          )
                    }
                    className="flex items-center justify-between p-3 rounded-[14px] bg-surface hover:bg-surface-neutral-50 transition-colors cursor-pointer border border-line-neutral-200/80"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="text-[13px] font-medium text-content-neutral-950 truncate">
                        {inv.clientName || "Client Account"}
                      </div>
                      <div className="text-[11px] text-[#ec4899] font-medium">
                        {inv.code} · Due {formatDateDisplay(inv.dueDate)}
                      </div>
                    </div>
                    <span className="text-[13px] font-semibold tabular-nums text-content-neutral-950 shrink-0">
                      {formatCents(inv.amountCents, inv.currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-line-neutral-100 flex items-center justify-between text-[12px] text-content-neutral-500">
            <Link
              href="/invoices?view=overdue-summary"
              className="text-rose-600 dark:text-rose-400 font-medium hover:underline inline-flex items-center gap-1"
            >
              <span>Aging Breakdown</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
            <Link
              href="/invoices"
              className="text-content-neutral-900 font-medium hover:underline inline-flex items-center gap-1"
            >
              <span>Open Invoices</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      );

    case "recent-invoices":
      return (
        <div className="ui-card p-6 flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950">
                  Recent Invoices
                </h3>
                <span className="zentra-pill-badge !py-1 !px-3 !text-[11.5px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#16a34a]" />
                  {paidRatioPct}% collected
                </span>
              </div>
            </div>

            <div className="mt-4 p-4 rounded-[18px] bg-surface-neutral-50 border border-line-neutral-200/70">
              <div className="flex items-center justify-between text-[12px] mb-2">
                <span className="text-content-neutral-500 font-medium">
                  Collected{" "}
                  <strong className="text-content-neutral-950 font-semibold tabular-nums">
                    {formatCents(paidCents, activeCurrency)}
                  </strong>
                </span>
                <span className="text-content-neutral-500 font-medium">
                  Balance{" "}
                  <strong className="text-content-neutral-950 font-semibold tabular-nums">
                    {pendingReceivablesStr}
                  </strong>
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-surface-neutral-200/70 flex gap-1 overflow-hidden">
                <div
                  className="h-full rounded-full zentra-stripe-green transition-all duration-500"
                  style={{ width: `${paidRatioPct}%` }}
                />
                <div
                  className="h-full rounded-full zentra-stripe-blue transition-all duration-500"
                  style={{
                    width: `${sharePercent(pendingCents, totalRevenueCents)}%`,
                  }}
                />
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {displayInvoices.length === 0 ? (
                <div className="py-8 text-center text-[13px] text-content-neutral-400">
                  No invoices generated yet.
                </div>
              ) : (
                displayInvoices.map((inv) => {
                  const invPaid =
                    inv.paidCents ??
                    (inv.status === "PAID" ? inv.amountCents : 0);
                  const invPct =
                    inv.amountCents > 0
                      ? Math.min(
                          100,
                          Math.round((invPaid / inv.amountCents) * 100),
                        )
                      : 0;
                  const barClass =
                    inv.status === "PAID"
                      ? "zentra-stripe-green"
                      : inv.status === "ADVANCE_PAID"
                        ? "zentra-stripe-blue"
                        : "zentra-stripe-pink";

                  return (
                    <div
                      key={inv.id}
                      onClick={() =>
                        onNavigateToInvoice
                          ? onNavigateToInvoice(inv.id)
                          : onNavigate(
                              `/invoices?invoice=${encodeURIComponent(inv.id)}`,
                            )
                      }
                      className="p-3 rounded-[16px] bg-surface hover:bg-surface-neutral-50 transition-all cursor-pointer border border-line-neutral-200/80 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-[10px] bg-surface-neutral-100 border border-line-neutral-200 flex items-center justify-center text-[11px] font-semibold text-content-neutral-800 shrink-0">
                            {(inv.clientName || "C").slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13.5px] font-medium text-content-neutral-950 truncate">
                              {inv.clientName}
                            </div>
                            <div className="text-[11px] text-content-neutral-400 font-mono">
                              {inv.code} · {invPct}% paid
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-[14px] font-semibold tabular-nums text-content-neutral-950">
                            {formatCents(inv.amountCents, inv.currency)}
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-full ${
                              inv.status === "PAID"
                                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : inv.status === "ADVANCE_PAID"
                                  ? "bg-accent/10 text-accent dark:text-accent"
                                  : inv.status === "OVERDUE"
                                    ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                                    : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {inv.status.replace("_", " ")}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 w-full h-1.5 rounded-full bg-surface-neutral-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barClass} transition-all duration-300`}
                          style={{ width: `${invPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <AnalyticsCardFooter
            left={`${filteredInvoices.length} total invoices in period`}
            href="/invoices"
            actionLabel="Open Invoices"
          />
        </div>
      );

    case "sprint-tasks": {
      const sprintColumns = [
        {
          label: "To do",
          count: taskCounts.todo,
          stripe: "zentra-stripe-amber",
          pct: sharePercent(taskCounts.todo, taskCounts.total),
        },
        {
          label: "In progress",
          count: taskCounts.inProgress,
          stripe: "zentra-stripe-blue",
          pct: sharePercent(taskCounts.inProgress, taskCounts.total),
        },
        {
          label: "Review",
          count: taskCounts.review,
          stripe: "zentra-stripe-pink",
          pct: sharePercent(taskCounts.review, taskCounts.total),
        },
        {
          label: "Done",
          count: taskCounts.done,
          stripe: "zentra-stripe-green",
          pct: sharePercent(taskCounts.done, taskCounts.total),
        },
      ];

      return (
        <div className="ui-card p-6 flex flex-col justify-between h-full">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950">
                  Sprint Tasks & Velocity
                </h3>
                <span className="zentra-pill-badge !py-1 !px-3 !text-[11.5px]">
                  <span>{taskCounts.donePct}% completed</span>
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 p-3 rounded-[18px] bg-surface-neutral-50 border border-line-neutral-200/70">
              {sprintColumns.map((col) => (
                <div
                  key={col.label}
                  onClick={() => onNavigate("/tasks")}
                  className="flex flex-col justify-between cursor-pointer group/col"
                >
                  <div>
                    <div className="text-[11px] font-medium text-content-neutral-400 truncate">
                      {col.label}
                    </div>
                    <div className="text-[20px] font-medium tracking-[-0.03em] text-content-neutral-950 tabular-nums leading-tight mt-1">
                      {col.count}
                    </div>
                  </div>
                  <div className="mt-3 w-full h-2.5 rounded-full bg-surface-neutral-200/70 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${col.stripe} transition-all duration-500`}
                      style={{ width: `${col.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <SprintTasksList
              isCompact={isCompact}
              activeTasks={activeTasks}
              onNavigate={() => onNavigate("/tasks")}
            />
          </div>

          <AnalyticsCardFooter
            left={`${activeTasks.length} active · ${taskCounts.done} completed`}
            href="/tasks"
            actionLabel="Open Sprint Board"
          />
        </div>
      );
    }

    default:
      return undefined;
  }
}
