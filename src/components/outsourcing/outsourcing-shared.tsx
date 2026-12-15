"use client";

import { Copy } from "@/components/icons";
import { Button } from "@/components/ui/Workspace";
import { remainingPayout } from "@/lib/cashflow-forecast";
import { formatCents } from "@/lib/format";
import {
  openMessageDraft,
  whatsAppDraft,
  type WhatsAppTarget,
} from "@/lib/message-drafts";
import {
  buildContractorWhatsAppMessage,
  createWhatsAppPayloadFromWorkOrder,
} from "@/lib/whatsapp";
import type { Currency } from "@/types/billing";
import type { WorkOrderItem } from "@/types/outsourcing";

export function summarizeVendorOrdersByCurrency(orders: WorkOrderItem[]) {
  const byCurrency = new Map<
    string,
    { agreed: number; paid: number; remaining: number }
  >();
  for (const order of orders) {
    const entry = byCurrency.get(order.currency) ?? {
      agreed: 0,
      paid: 0,
      remaining: 0,
    };
    entry.agreed += order.feeCents;
    entry.paid += order.payoutAmountCents ?? 0;
    entry.remaining += remainingPayout(order);
    byCurrency.set(order.currency, entry);
  }
  return [...byCurrency.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export async function openWorkOrderWhatsApp(
  order: WorkOrderItem,
  normalizedPhone: string,
  target: WhatsAppTarget,
  businessName?: string | null,
) {
  const payload = createWhatsAppPayloadFromWorkOrder(
    { ...order, vendorPhone: `+${normalizedPhone}` },
    businessName ?? undefined,
  );
  await openMessageDraft(
    whatsAppDraft(
      normalizedPhone,
      buildContractorWhatsAppMessage(payload),
      target,
    ),
  );
}

export function VendorPaymentDetailsCard({
  paymentDetails,
  title = "Linked vendor payment details",
  onCopy,
  className = "",
}: {
  paymentDetails?: string | null;
  title?: string;
  onCopy?: (details: string) => void;
  className?: string;
}) {
  if (!paymentDetails) return null;
  return (
    <div
      className={`rounded-xl border border-line-neutral-200 bg-surface-neutral-50 ${
        onCopy ? "p-3 space-y-1.5" : "px-3 py-2 text-xs"
      } ${className}`.trim()}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-content-neutral-800">{title}</span>
        {onCopy && (
          <Button
            variant="ghost"
            size="small"
            type="button"
            onClick={() => onCopy(paymentDetails)}
          >
            <Copy className="w-3.5 h-3.5" />
            Copy
          </Button>
        )}
      </div>
      <p className="mt-0.5 whitespace-pre-line font-mono text-[11.5px] text-content-neutral-600">
        {paymentDetails}
      </p>
    </div>
  );
}

interface AdvancePaymentSectionProps {
  title: string;
  currency: Currency;
  amount: string;
  onAmountChange: (value: string) => void;
  date: string;
  onDateChange: (value: string) => void;
  totalCents: number | null;
  error?: string;
  showRemainingSummary?: boolean;
  amountInputId?: string;
  dateInputId?: string;
  amountLabel?: string;
  dateLabel?: string;
}

export function AdvancePaymentSection({
  title,
  currency,
  amount,
  onAmountChange,
  date,
  onDateChange,
  totalCents,
  error,
  showRemainingSummary = false,
  amountInputId,
  dateInputId,
  amountLabel = `Advance amount (${currency})`,
  dateLabel = "Advance paid on",
}: AdvancePaymentSectionProps) {
  const parsedAdvance = parseFloat(amount);
  const advanceCents =
    !Number.isNaN(parsedAdvance) && parsedAdvance > 0
      ? Math.round(parsedAdvance * 100)
      : 0;

  return (
    <div className="rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text-secondary">
          {title}
        </span>
        {totalCents !== null && totalCents > 0 && (
          <button
            type="button"
            className="text-[11px] font-medium text-accent hover:underline cursor-pointer"
            onClick={() =>
              onAmountChange((Math.round(totalCents / 2) / 100).toFixed(2))
            }
          >
            Fill 50% advance
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor={amountInputId}
            className="block text-[11px] font-medium text-content-neutral-600 mb-1"
          >
            {amountLabel}
          </label>
          <input
            id={amountInputId}
            className="ui-field w-full font-mono text-[12.5px]"
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={amount}
            onChange={(event) => onAmountChange(event.target.value)}
          />
        </div>
        <div>
          <label
            htmlFor={dateInputId}
            className="block text-[11px] font-medium text-content-neutral-600 mb-1"
          >
            {dateLabel}
          </label>
          <input
            id={dateInputId}
            className="ui-field w-full text-[12.5px]"
            type="date"
            value={date}
            onChange={(event) => onDateChange(event.target.value)}
          />
        </div>
      </div>
      {error && <p className="text-content-rose-600 text-[11px]">{error}</p>}
      {showRemainingSummary &&
        !error &&
        advanceCents > 0 &&
        totalCents !== null &&
        totalCents >= advanceCents && (
          <p className="text-[11px] text-content-neutral-500">
            Remaining balance after advance:{" "}
            <strong className="font-mono text-content-neutral-800">
              {formatCents(Math.max(0, totalCents - advanceCents), currency)}
            </strong>
          </p>
        )}
    </div>
  );
}
