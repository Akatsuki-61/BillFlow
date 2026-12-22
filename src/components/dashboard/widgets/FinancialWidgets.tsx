"use client";

import type { ReactNode } from "react";
import { DataDots, MonthlyBars } from "@/components/ui/DataGraphic";
import { useClients, useVendors } from "@/lib/data/DataProvider";
import { formatCents, getCurrencySymbol } from "@/lib/format";
import { recentMonths } from "@/lib/visual-metrics";
import { computeCashflowRunwayCard } from "@/lib/widgets/chartData";
import type { DashboardMetrics } from "../DashboardMetricsContext";
import {
  DotMatrixCard,
  GrossVolumeCard,
  RetentionSteppedCard,
} from "../ZentraCharts";
import {
  AnalyticsCardFooter,
  ZentraMetricCard,
  type ZentraMetricConfig,
} from "./WidgetShared";

function ActiveClientsMonthlyDots() {
  const { clients } = useClients();
  return (
    <DataDots
      label="New clients by month"
      noun="clients"
      points={recentMonths().map((month) => ({
        ...month,
        value: clients.filter((client) =>
          client.createdAt.startsWith(month.key),
        ).length,
      }))}
    />
  );
}

function OutsourcedCostsMetric({
  renderCard,
}: {
  renderCard: (vendorCount: number) => ReactNode;
}) {
  const { vendors } = useVendors();
  return <>{renderCard(vendors.length)}</>;
}

export function renderFinancialWidget({
  widgetId,
  metrics,
  isCompact,
  isDashboard,
  onNavigate,
  onRemove,
}: {
  widgetId: string;
  metrics: DashboardMetrics;
  isCompact: boolean;
  isDashboard: boolean;
  onNavigate: (href: string) => void;
  onRemove?: () => void;
}): ReactNode | undefined {
  const renderZentraMetric = (config: ZentraMetricConfig) => (
    <ZentraMetricCard
      {...config}
      isCompact={isCompact}
      isDashboard={isDashboard}
      onNavigate={onNavigate}
      onRemove={onRemove}
    />
  );

  const {
    activeCurrency,
    grossDeltaPct,
    invoicesCountDelta,
    clientsCountDelta,
    filteredInvoices,
    financials,
    totalOutsourcedCents,
    outsourcedCostsStr,
    totalRevenueCents,
    paidCount,
    paidFullCents,
    advanceCentsCollected,
    pendingCents,
    pendingCount,
    paidRatioPct,
    avgInvoiceCents,
    avgInvoiceStr,
    pendingReceivablesStr,
    opexStr,
    opexRatioPct,
    isLoss,
    netProfitStr,
    marginPct,
    totalClientsCount,
    activeClientsCount,
    topClient,
    topClientPct,
    effectiveHourlyRate,
    totalTrackedHours,
    overdueInvoices,
    overdueTotalStr,
    currencyIssuedCount,
    monthlyStats,
    steppedRetentionSeries,
    steppedPeakIndex,
    steppedPeakPct,
    invoiceDotBuckets,
    invoicePeakLabel,
    clientDotBuckets,
    clientPeakLabel,
    taskCounts,
  } = metrics;

  switch (widgetId) {
    case "total-revenue":
      return (
        <GrossVolumeCard
          totalRevenueCents={totalRevenueCents}
          paidFullCents={paidFullCents}
          advanceCentsCollected={advanceCentsCollected}
          pendingCents={pendingCents}
          grossDeltaPct={grossDeltaPct}
          paidRatioPct={paidRatioPct}
          currency={activeCurrency}
          isCompact={isCompact}
          isDashboard={isDashboard}
          onOpenInvoices={() => onNavigate("/invoices")}
          onRemove={isDashboard ? onRemove : undefined}
        />
      );

    case "net-profit":
      if (isDashboard) {
        return (
          <RetentionSteppedCard
            title={isLoss ? "Net Loss" : "Net Margin"}
            points={steppedRetentionSeries}
            peakIndex={steppedPeakIndex}
            peakPct={steppedPeakPct}
            onOpenAnalytics={() => onNavigate("/analytics")}
            onRemove={onRemove}
          />
        );
      }
      return (
        <div
          className={`ui-card flex flex-col justify-between h-full ${
            isCompact ? "p-4 min-h-[195px]" : "p-6 min-h-[248px]"
          }`}
        >
          <div>
            <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950 truncate">
              {isLoss ? "Net Loss & Margin" : "Net Profit & Margin"}
            </h3>
            <div
              className={`mt-3 ${
                isCompact ? "text-[26px]" : "text-[34px] xl:text-[36px]"
              } dashboard-widget-value font-normal tracking-[-0.035em] text-content-neutral-950 leading-none tabular-nums truncate`}
            >
              {netProfitStr}
            </div>
            <p className="summary-caption">
              {marginPct}% margin · billed less {opexStr} costs
            </p>
            <div className="mt-2">
              <MonthlyBars
                label={`Monthly profit · ${activeCurrency}`}
                points={monthlyStats.map((month) => ({
                  ...month,
                  value: month.profitCents,
                }))}
                formatValue={(value) => formatCents(value, activeCurrency)}
              />
            </div>
          </div>
          <AnalyticsCardFooter
            left={`${marginPct}% net margin`}
            href="/analytics"
            actionLabel="Open Analytics"
          />
        </div>
      );

    case "pending-receivables":
      if (isDashboard) {
        return (
          <DotMatrixCard
            title="Invoices"
            value={filteredInvoices.length.toLocaleString()}
            peakPrefix="Peak"
            peakLabel={invoicePeakLabel}
            deltaText={
              invoicesCountDelta >= 0
                ? `+${invoicesCountDelta}`
                : `${invoicesCountDelta}`
            }
            buckets={invoiceDotBuckets}
            tone="green"
            onOpen={() => onNavigate("/invoices")}
            onRemove={onRemove}
          />
        );
      }
      return (
        <div
          className={`ui-card receivables-card flex flex-col justify-between h-full ${
            isCompact ? "p-4 min-h-[195px]" : "p-6 min-h-[248px]"
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950 truncate">
                Pending Receivables
              </h3>
            </div>

            <div className="mt-3 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div
                  className={`${
                    isCompact ? "text-[26px]" : "text-[34px] xl:text-[36px]"
                  } dashboard-widget-value font-normal tracking-[-0.035em] text-content-neutral-950 leading-none tabular-nums truncate`}
                >
                  {pendingReceivablesStr}
                </div>
                <div className="mt-2 text-[12px] text-content-neutral-500 truncate">
                  {pendingCount}{" "}
                  {pendingCount === 1
                    ? "invoice awaiting payment"
                    : "invoices awaiting payment"}
                </div>
              </div>

              <div className="text-right shrink-0 hidden sm:block">
                <div className="text-[11px] text-content-neutral-400">
                  paid ratio
                </div>
                <div className="text-[16px] font-medium tracking-tight text-content-neutral-950 tabular-nums mt-1">
                  {paidRatioPct}%
                </div>
              </div>
            </div>

            <DataDots
              label="Open invoices by issue month"
              noun="invoices"
              tone="green"
              points={recentMonths().map((month) => ({
                ...month,
                value: filteredInvoices.filter(
                  (invoice) =>
                    invoice.currency === activeCurrency &&
                    invoice.status !== "DRAFT" &&
                    invoice.amountCents > invoice.paidCents &&
                    invoice.issueDate.startsWith(month.key),
                ).length,
              }))}
            />
          </div>

          <AnalyticsCardFooter
            left={`${pendingCount} ${pendingCount === 1 ? "invoice awaiting" : "invoices awaiting"}`}
            href="/invoices"
            actionLabel="Open Invoices"
          />
        </div>
      );

    case "active-clients":
      if (isDashboard) {
        return (
          <DotMatrixCard
            title="Clients"
            value={totalClientsCount.toLocaleString()}
            peakPrefix="Highest"
            peakLabel={clientPeakLabel}
            deltaText={
              clientsCountDelta >= 0
                ? `+${clientsCountDelta}`
                : `${clientsCountDelta}`
            }
            buckets={clientDotBuckets}
            tone="blue"
            onOpen={() => onNavigate("/clients")}
            onRemove={onRemove}
          />
        );
      }
      return (
        <div
          className={`ui-card flex flex-col justify-between h-full ${
            isCompact ? "p-4 min-h-[195px]" : "p-6 min-h-[248px]"
          }`}
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[18px] font-medium tracking-[-0.02em] text-content-neutral-950 truncate">
                Customers & Clients
              </h3>
            </div>

            <div className="mt-3 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <div
                  className={`${
                    isCompact ? "text-[26px]" : "text-[34px] xl:text-[36px]"
                  } dashboard-widget-value font-normal tracking-[-0.035em] text-content-neutral-950 leading-none tabular-nums truncate`}
                >
                  {totalClientsCount.toLocaleString()}
                </div>
                <div className="mt-2 text-[12px] text-content-neutral-500 truncate">
                  {activeClientsCount} active accounts
                </div>
              </div>

              <div className="text-right shrink-0 hidden sm:block">
                <div className="text-[11px] text-content-neutral-400">
                  active share
                </div>
                <div className="text-[16px] font-medium tracking-tight text-content-neutral-950 tabular-nums mt-1">
                  {totalClientsCount > 0
                    ? Math.round((activeClientsCount / totalClientsCount) * 100)
                    : 0}
                  %
                </div>
              </div>
            </div>

            <ActiveClientsMonthlyDots />
          </div>

          <AnalyticsCardFooter
            left={`${activeClientsCount} active accounts`}
            href="/clients"
            actionLabel="Open Clients"
          />
        </div>
      );

    case "outsourced-costs":
      return (
        <OutsourcedCostsMetric
          renderCard={(vendorCount) =>
            renderZentraMetric({
              title: "Subcontractor Payables",
              value:
                vendorCount > 0
                  ? outsourcedCostsStr
                  : formatCents(0, activeCurrency),
              badgeText: `${vendorCount} vendors`,
              subtitle: "Contractor share of gross revenue",
              barPct:
                totalRevenueCents > 0
                  ? Math.round((totalOutsourcedCents / totalRevenueCents) * 100)
                  : 0,
              stripeTone: "blue",
              href: "/outsourcing",
              actionLabel: "Open Outsourcing",
            })
          }
        />
      );

    case "operating-expenses":
      return renderZentraMetric({
        title: "Operating Expenses",
        value: opexStr,
        badgeText: `${opexRatioPct}% overhead`,
        subtitle: "Costs as a share of billed revenue",
        barPct: opexRatioPct,
        stripeTone: "pink",
        href: "/expenses",
        actionLabel: "Open Expenses",
      });

    case "paid-ratio":
      return renderZentraMetric({
        title: "Collection Rate",
        value: totalRevenueCents > 0 ? `${paidRatioPct}%` : "0%",
        badgeText: `${paidCount} of ${filteredInvoices.length} settled`,
        subtitle: "Realized collection efficiency",
        barPct: paidRatioPct,
        stripeTone: "green",
        href: "/invoices",
        actionLabel: "Open Invoices",
      });

    case "average-invoice-value": {
      const maxInvoiceCents = filteredInvoices.reduce(
        (max, inv) => Math.max(max, inv.amountCents),
        0,
      );
      return renderZentraMetric({
        title: "Average Contract Value",
        value:
          filteredInvoices.length > 0
            ? avgInvoiceStr
            : formatCents(0, activeCurrency),
        badgeText: `${filteredInvoices.length} invoices`,
        subtitle: "Share vs largest issued invoice",
        footerLabel:
          maxInvoiceCents > 0
            ? `Peak ${formatCents(maxInvoiceCents, activeCurrency)}`
            : "No issued invoices",
        barPct:
          maxInvoiceCents > 0
            ? Math.round((avgInvoiceCents / maxInvoiceCents) * 100)
            : 0,
        stripeTone: "blue",
        href: "/invoices",
        actionLabel: "Open Invoices",
      });
    }

    case "overdue-receivables":
      return renderZentraMetric({
        title: "Overdue Receivables",
        value: overdueTotalStr,
        badgeText: `${overdueInvoices.length} overdue`,
        subtitle: "Share of issued invoices overdue",
        barPct:
          currencyIssuedCount > 0
            ? Math.min(
                100,
                Math.round(
                  (overdueInvoices.length / currencyIssuedCount) * 100,
                ),
              )
            : 0,
        stripeTone: "pink",
        href: "/invoices",
        actionLabel: "Open Invoices",
      });

    case "cashflow-runway": {
      const runway = computeCashflowRunwayCard(financials, activeCurrency);
      return renderZentraMetric({
        title: "Cashflow Runway",
        value: runway.value,
        badgeText: runway.badgeText,
        subtitle: runway.subtitle,
        barPct: runway.barPct,
        stripeTone: "green",
        href: "/analytics",
        actionLabel: "Open Analytics",
      });
    }

    case "client-concentration":
      return renderZentraMetric({
        title: "Client Concentration",
        value: totalRevenueCents > 0 ? `${topClientPct}%` : "0%",
        badgeText: topClient?.name || "Portfolio",
        subtitle: "Share of revenue from top client",
        barPct: topClientPct,
        stripeTone: "blue",
        href: "/clients",
        actionLabel: "Open Clients",
      });

    case "effective-hourly-rate":
      return renderZentraMetric({
        title: "Profit per Tracked Hour",
        value:
          totalTrackedHours > 0
            ? `${getCurrencySymbol(activeCurrency)}${effectiveHourlyRate}/hr`
            : `${getCurrencySymbol(activeCurrency)}0/hr`,
        badgeText:
          totalTrackedHours > 0
            ? `${Math.round(totalTrackedHours * 10) / 10} hrs tracked`
            : "Track sprint hours",
        subtitle: "Task completion vs active time yield",
        footerLabel: `${taskCounts.done} of ${taskCounts.total} tasks done`,
        barPct: taskCounts.donePct,
        stripeTone: "green",
        href: "/tasks",
        actionLabel: "Open Sprint Board",
      });

    default:
      return undefined;
  }
}
