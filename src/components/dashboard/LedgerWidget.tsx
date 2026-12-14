import { useMemo, useState } from "react";
import { Check } from "@/components/icons";
import { useReportingData } from "@/context/ReportingContext";
import { formatCents, getCurrencySymbol } from "@/lib/format";
import { recentMonths, sharePercent } from "@/lib/visual-metrics";
import { buildAudienceGrowthData } from "@/lib/widgets/chartData";
import type { Currency } from "@/types/billing";
import { useDashboardMetrics } from "./DashboardMetricsContext";

function amount(cents: number, currency: Currency) {
  return formatCents(cents, currency).replace(/\.00$/, "");
}

const compactNumber = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

function CashFlow({ currency }: { currency: Currency }) {
  const { invoices, expenses, workOrders } = useReportingData();
  const months = useMemo(() => {
    const now = new Date();
    const { chartData } = buildAudienceGrowthData(
      invoices,
      expenses,
      workOrders,
      currency,
      now,
    );
    const cashMonths = chartData.slice(-6);
    return recentMonths(now).map(({ key, label }, index) => {
      const { collections, profit } = cashMonths[index];
      return {
        key,
        label,
        collected: Math.round(collections * 100),
        costs: Math.round((collections - profit) * 100),
      };
    });
  }, [invoices, expenses, workOrders, currency]);
  const [selectedKey, setSelectedKey] = useState<string>();
  const selected =
    months.find((month) => month.key === selectedKey) ??
    months[months.length - 1];
  const max = Math.max(
    0,
    ...months.flatMap((month) => [month.collected, month.costs]),
  );
  const increment = 2 * 10 ** Math.floor(Math.log10(Math.max(1, max) / 10));
  const tick = max > 0 ? Math.ceil(max / (3 * increment)) * increment : 0;
  const top = tick * 3;
  const scaleLabel = (cents: number) =>
    `${getCurrencySymbol(currency)}${compactNumber.format(cents / 100)}`;

  return (
    <article className="ledger-widget">
      <div className="ledger-heading">
        <div>
          <h3>Cash flow</h3>
          <p className="ledger-note">Payments received and expenses paid</p>
        </div>
        <div className="ledger-legend" aria-hidden="true">
          <span>
            <i className="ledger-swatch" />
            Collected
          </span>
          <span>
            <i className="ledger-swatch ledger-swatch--secondary" />
            Expenses
          </span>
        </div>
      </div>
      <div className="ledger-chart" role="group" aria-label="Cash flow by month">
        <div className="ledger-axis" aria-hidden="true">
          {[3, 2, 1, 0].map((step) => (
            <span key={step}>
              {tick || step === 0 ? scaleLabel(tick * step) : "\u00a0"}
            </span>
          ))}
        </div>
        <div className="ledger-plot">
          <div className="ledger-gridlines" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="ledger-months">
            {months.map(({ key, label, collected, costs }) => (
              <button
                key={key}
                type="button"
                className="ledger-month"
                aria-label={`${label}, ${amount(collected, currency)} collected, ${amount(costs, currency)} expenses`}
                aria-pressed={key === selected.key}
                onClick={() => setSelectedKey(key)}
              >
                <span className="ledger-bar-pair" aria-hidden="true">
                  <i
                    className="ledger-bar"
                    style={{ blockSize: `${sharePercent(collected, top)}%` }}
                  />
                  <i
                    className="ledger-bar"
                    style={{ blockSize: `${sharePercent(costs, top)}%` }}
                  />
                </span>
                <span className="ledger-month-label">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="ledger-detail" aria-live="polite">
        <strong>
          {selected.label} {selected.key.slice(0, 4)}
        </strong>
        <span>{amount(selected.collected, currency)} collected</span>
        <span>{amount(selected.costs, currency)} expenses</span>
      </div>
    </article>
  );
}

export function LedgerWidget({
  widgetId,
}: {
  widgetId: "cash-flow" | "collected-revenue";
}) {
  const metrics = useDashboardMetrics();
  const { activeCurrency } = metrics;

  if (widgetId === "cash-flow") {
    return <CashFlow currency={activeCurrency} />;
  }

  return (
    <article className="ledger-widget ledger-widget--metric">
      <h3>
        <Check className="ledger-mark ledger-mark--green" aria-hidden="true" />
        Collected
      </h3>
      <strong className="ledger-value">
        {amount(metrics.paidCents, activeCurrency)}
      </strong>
      <p className="ledger-note">
        {metrics.paidRatioPct}% of gross invoiced
      </p>
    </article>
  );
}
