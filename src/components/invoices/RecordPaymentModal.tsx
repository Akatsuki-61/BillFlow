"use client";

import type { FormEvent, RefObject } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
} from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { ReceiptDropzone } from "@/components/ui/ReceiptDropzone";
import { Button } from "@/components/ui/Workspace";
import type { AiPaymentSlipScanResult } from "@/types/ai";
import type { InvoiceWithClient } from "@/types/billing";
import { PaymentFields } from "./PaymentFields";

interface SelectedSlip {
  name: string;
  size: number;
  path: string;
}

interface RecordPaymentModalProps {
  invoice: InvoiceWithClient;
  paymentAmount: string;
  paymentShare: string;
  paymentDate: string;
  paymentReference: string;
  selectedSlip: SelectedSlip | null;
  isDraggingSlip: boolean;
  isScanningSlip: boolean;
  slipScanResult: AiPaymentSlipScanResult | null;
  slipScanError: string | null;
  isElectron: boolean;
  isSubmitting: boolean;
  slipFileInputRef: RefObject<HTMLInputElement | null>;
  onPaymentAmountChange: (amount: string) => void;
  onPaymentShareChange: (percent: string) => void;
  onPaymentDateChange: (date: string) => void;
  onPaymentReferenceChange: (reference: string) => void;
  onDraggingSlipChange: (dragging: boolean) => void;
  onSlipFileDrop: (file: File) => void | Promise<void>;
  onSlipInputChange: React.ChangeEventHandler<HTMLInputElement>;
  onPickReceipt: () => void | Promise<void>;
  onRescanSlip: (input: { stagedToken: string; fileName: string }) => void | Promise<void>;
  onClearSlip: () => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export function RecordPaymentModal({
  invoice,
  paymentAmount,
  paymentShare,
  paymentDate,
  paymentReference,
  selectedSlip,
  isDraggingSlip,
  isScanningSlip,
  slipScanResult,
  slipScanError,
  isElectron,
  isSubmitting,
  slipFileInputRef,
  onPaymentAmountChange,
  onPaymentShareChange,
  onPaymentDateChange,
  onPaymentReferenceChange,
  onDraggingSlipChange,
  onSlipFileDrop,
  onSlipInputChange,
  onPickReceipt,
  onRescanSlip,
  onClearSlip,
  onSubmit,
  onClose,
}: RecordPaymentModalProps) {
  return (
    <Dialog onClose={onClose} width={560}>
      <div className="app-dialog-header">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-surface-emerald-100 text-content-emerald-800 flex items-center justify-center">
            <CreditCard className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-content-neutral-900">
              Record Payment
            </h3>
            <p className="text-xs text-content-neutral-400">
              {invoice.code} · {invoice.clientName}
            </p>
          </div>
        </div>
      </div>
      <form onSubmit={onSubmit} className="app-dialog-form">
        <div className="app-dialog-body">
          <PaymentFields
            invoice={invoice}
            amount={paymentAmount}
            percent={paymentShare}
            onAmount={onPaymentAmountChange}
            onPercent={onPaymentShareChange}
          />

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="invoices-view-payment-date"
                className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500"
              >
                Payment Date{" "}
                <span className="text-content-rose-500 font-bold">*</span>
              </label>
              <input
                id="invoices-view-payment-date"
                type="date"
                required
                value={paymentDate}
                onChange={(e) => onPaymentDateChange(e.target.value)}
                className="ui-field w-full px-3 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="invoices-view-reference-slip"
                className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500"
              >
                Reference / Slip #
              </label>
              <input
                id="invoices-view-reference-slip"
                type="text"
                value={paymentReference}
                onChange={(e) => onPaymentReferenceChange(e.target.value)}
                placeholder="e.g. SLIP-2026-001"
                className="ui-field w-full px-3"
              />
            </div>
          </div>

          <div className="space-y-1 pt-1">
            <div className="flex items-center justify-between">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500">
                Payment Slip / Receipt Proof{" "}
                <span className="text-content-neutral-400 font-normal lowercase">
                  (optional)
                </span>
              </span>
              {selectedSlip && (
                <span className="text-[11px] font-medium text-content-emerald-600 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ready to attach
                </span>
              )}
            </div>

            <input
              ref={slipFileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp"
              onChange={onSlipInputChange}
              className="hidden"
            />

            <ReceiptDropzone
              variant="large"
              isDragging={isDraggingSlip}
              onDraggingChange={onDraggingSlipChange}
              onFileDrop={onSlipFileDrop}
              onPick={onPickReceipt}
              file={selectedSlip}
              onClear={onClearSlip}
              onRescan={
                isElectron && selectedSlip
                  ? () =>
                      onRescanSlip({
                        stagedToken: selectedSlip.path,
                        fileName: selectedSlip.name,
                      })
                  : undefined
              }
              isScanning={isScanningSlip}
              prompt="Click, drag & drop, or paste (Cmd/Ctrl+V) payment slip"
              hint="Images auto-scan via local OCR to fill amount, date & reference"
              clearLabel="Remove attached file"
            >
              {isScanningSlip && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-border-accent bg-accent-faint/40 text-xs text-accent">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>Reading bank transfer slip with offline OCR…</span>
                </div>
              )}

              {!isScanningSlip && slipScanResult && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs space-y-1 ${
                    slipScanResult.mismatch
                      ? "border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200"
                      : "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-medium">
                    <span className="flex items-center gap-2">
                      {slipScanResult.mismatch ? (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {slipScanResult.bankName
                          ? `${slipScanResult.bankName} · `
                          : ""}
                        {slipScanResult.matchLabel ||
                          (slipScanResult.mismatch
                            ? "Amount / currency check warning"
                            : "Slip scanned & fields updated")}
                      </span>
                    </span>
                    <span className="text-[10.5px] opacity-75 tabular-nums">
                      {(slipScanResult.durationMs / 1000).toFixed(1)}s
                    </span>
                  </div>
                  {slipScanResult.mismatch && (
                    <p className="text-[11.5px]">
                      {slipScanResult.mismatch.message}
                    </p>
                  )}
                  {slipScanResult.warnings.map((w, idx) => (
                    <p key={idx} className="text-[11px] opacity-85">
                      {w}
                    </p>
                  ))}
                </div>
              )}

              {!isScanningSlip && slipScanError && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 px-3 py-2 text-[11.5px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{slipScanError}</span>
                </div>
              )}
            </ReceiptDropzone>
          </div>
        </div>
        <div className="app-dialog-footer">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Recording..." : "Record Payment"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
