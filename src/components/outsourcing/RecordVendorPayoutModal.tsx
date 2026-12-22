"use client";

import type { FormEvent } from "react";
import { Copy, GitFork } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Workspace";
import { formatCents } from "@/lib/format";
import type { VendorItem, WorkOrderItem } from "@/types/outsourcing";

interface RecordVendorPayoutModalProps {
  workOrder: WorkOrderItem;
  vendors: VendorItem[];
  quickPayAmount: string;
  setQuickPayAmount: (value: string) => void;
  quickPayDate: string;
  setQuickPayDate: (value: string) => void;
  isRecording: boolean;
  remainingPayout: (order: WorkOrderItem) => number;
  onSubmit: (e: FormEvent) => void;
  onAddVendorDetails: (vendor: VendorItem) => void;
  onShowToast: (msg: string, type?: "success" | "error") => void;
  onClose: () => void;
}

export function RecordVendorPayoutModal({
  workOrder,
  vendors,
  quickPayAmount,
  setQuickPayAmount,
  quickPayDate,
  setQuickPayDate,
  isRecording,
  remainingPayout,
  onSubmit,
  onAddVendorDetails,
  onShowToast,
  onClose,
}: RecordVendorPayoutModalProps) {
  const remaining = remainingPayout(workOrder);
  const parsedAmount = parseFloat(quickPayAmount);

  return (
    <Dialog
      width={520}
      onClose={() => {
        if (!isRecording) onClose();
      }}
    >
      <form onSubmit={onSubmit} className="app-dialog-form">
        <div className="app-dialog-header">
          <div className="flex items-center gap-2">
            <GitFork className="w-4 h-4 text-accent" />
            <h3 className="outsourcing-modal-title">
              {(workOrder.payoutAmountCents ?? 0) > 0
                ? "Record Vendor Payout"
                : "Pay Vendor Advance"}
            </h3>
          </div>
        </div>
        <div className="app-dialog-body">
          <div className="app-dialog-section space-y-4 p-5 text-xs">
            <div>
              <p className="text-sm font-semibold text-content-neutral-950">
                {workOrder.vendorName || "Contractor"}
              </p>
              <p className="text-content-neutral-600 mt-1">{workOrder.scope}</p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3 tabular-nums">
              <div>
                <p className="text-[10.5px] text-content-neutral-500">
                  Agreed fee
                </p>
                <p className="font-mono font-semibold text-content-neutral-900">
                  {formatCents(workOrder.feeCents, workOrder.currency)}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-content-neutral-500">
                  Paid so far
                </p>
                <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatCents(
                    workOrder.payoutAmountCents ?? 0,
                    workOrder.currency,
                  )}
                </p>
              </div>
              <div>
                <p className="text-[10.5px] text-content-neutral-500">
                  Remaining
                </p>
                <p className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                  {formatCents(remaining, workOrder.currency)}
                </p>
              </div>
            </div>

            {workOrder.vendorPaymentDetails ? (
              <div className="space-y-1 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-content-neutral-900">
                    Vendor Payment / Bank Details
                  </span>
                  <Button
                    variant="ghost"
                    size="small"
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          workOrder.vendorPaymentDetails || "",
                        );
                        onShowToast("Copied vendor payment details");
                      } catch {
                        onShowToast("Could not copy payment details", "error");
                      }
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </Button>
                </div>
                <p className="whitespace-pre-line font-mono text-[11.5px] text-content-neutral-700">
                  {workOrder.vendorPaymentDetails}
                </p>
              </div>
            ) : workOrder.vendorId &&
              vendors.some((item) => item.id === workOrder.vendorId) ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-line-neutral-300 px-3 py-2 text-content-neutral-500">
                <span>No bank/payment details saved for this vendor.</span>
                <Button
                  variant="ghost"
                  size="small"
                  type="button"
                  onClick={() => {
                    const vendor = vendors.find(
                      (item) => item.id === workOrder.vendorId,
                    );
                    if (vendor) onAddVendorDetails(vendor);
                  }}
                >
                  Add details
                </Button>
              </div>
            ) : null}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-content-neutral-800">
                  Quick amount
                </span>
                <div className="flex items-center gap-2">
                  {(
                    [
                      { label: "25%", ratio: 0.25 },
                      { label: "50% Advance", ratio: 0.5 },
                      { label: "Full Balance", ratio: 1 },
                    ] as const
                  ).map((preset) => {
                    const targetCents =
                      preset.ratio === 1
                        ? remaining
                        : Math.round(remaining * preset.ratio);
                    return (
                      <Button
                        key={preset.label}
                        type="button"
                        size="small"
                        variant="secondary"
                        onClick={() =>
                          setQuickPayAmount((targetCents / 100).toFixed(2))
                        }
                      >
                        {preset.label}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="block font-medium text-content-neutral-700">
                    Payment amount ({workOrder.currency})
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={remaining / 100}
                    required
                    value={quickPayAmount}
                    onChange={(e) => setQuickPayAmount(e.target.value)}
                    className="ui-field w-full font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block font-medium text-content-neutral-700">
                    Paid on
                  </span>
                  <input
                    type="date"
                    required
                    value={quickPayDate}
                    onChange={(e) => setQuickPayDate(e.target.value)}
                    className="ui-field w-full"
                  />
                </label>
              </div>

              {parsedAmount > 0 && (
                <p className="text-[11.5px] text-content-neutral-500">
                  Remaining after this payment:{" "}
                  <strong className="font-mono text-content-neutral-900">
                    {formatCents(
                      Math.max(0, remaining - Math.round(parsedAmount * 100)),
                      workOrder.currency,
                    )}
                  </strong>
                </p>
              )}
            </div>
          </div>
        </div>
        <div className="app-dialog-footer">
          <Button
            variant="secondary"
            type="button"
            disabled={isRecording}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={isRecording}>
            {isRecording
              ? "Recording..."
              : (workOrder.payoutAmountCents ?? 0) > 0
                ? "Record Payout"
                : "Record Advance"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
