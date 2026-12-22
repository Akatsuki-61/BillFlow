"use client";

import type { Dispatch, FormEvent, SetStateAction } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  DollarSign,
  Loader2,
} from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { DraftRestoreButton } from "@/components/ui/DraftRestoreButton";
import { ReceiptDropzone } from "@/components/ui/ReceiptDropzone";
import { Button } from "@/components/ui/Workspace";
import { CURRENCY_CODES } from "@/lib/options";
import type { AiExpenseReceiptScanResult } from "@/types/ai";
import type { Currency, InvoiceWithClient } from "@/types/billing";
import type { ExpenseItem } from "@/types/expenses";
import type { ChosenAttachmentFile } from "@/types/workflow";

export interface ExpenseFormData {
  merchant: string;
  category: string;
  amount: string;
  currency: Currency;
  date: string;
  description: string;
  deductible: boolean;
  invoiceId: string;
}

export interface ExpensePresetItem {
  label: string;
  merchant: string;
  description: string;
  category: string;
  amount: string;
  currency: Currency;
  Icon: React.ComponentType<{ className?: string }>;
  iconClassName: string;
}

interface ExpenseFormModalProps {
  editingExpense: ExpenseItem | null;
  formData: ExpenseFormData;
  setFormData: Dispatch<SetStateAction<ExpenseFormData>>;
  categories: readonly string[];
  presets: readonly ExpensePresetItem[];
  allInvoices: InvoiceWithClient[];
  draftAvailable: boolean;
  onRestoreDraft: () => void;
  onApplyPreset: (preset: Omit<ExpensePresetItem, "label" | "Icon" | "iconClassName">) => void;
  stagedReceipt: ChosenAttachmentFile | null;
  onClearReceipt: () => void;
  isDraggingReceipt: boolean;
  onDraggingReceiptChange: (dragging: boolean) => void;
  onChooseReceipt: () => void | Promise<void>;
  onDropReceiptFile: (file: File) => void | Promise<void>;
  onRescanReceipt: () => void | Promise<void>;
  isScanningReceipt: boolean;
  receiptScanResult: AiExpenseReceiptScanResult | null;
  receiptScanError: string | null;
  isSavingExpense: boolean;
  receiptRetryId: string | null;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export function ExpenseFormModal({
  editingExpense,
  formData,
  setFormData,
  categories,
  presets,
  allInvoices,
  draftAvailable,
  onRestoreDraft,
  onApplyPreset,
  stagedReceipt,
  onClearReceipt,
  isDraggingReceipt,
  onDraggingReceiptChange,
  onChooseReceipt,
  onDropReceiptFile,
  onRescanReceipt,
  isScanningReceipt,
  receiptScanResult,
  receiptScanError,
  isSavingExpense,
  receiptRetryId,
  onSubmit,
  onClose,
}: ExpenseFormModalProps) {
  const receiptPrompt = editingExpense?.attachments?.length
    ? `${editingExpense.attachments.length} receipt attached (${editingExpense.attachments.map((a) => a.originalName).join(", ")})`
    : "Drop or paste receipt image here";

  return (
    <Dialog onClose={onClose} width={620}>
      <div className="app-dialog-header">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center">
            <DollarSign className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-content-neutral-900">
              {editingExpense ? "Edit Business Expense" : "Log Business Expense"}
            </h3>
            <p className="text-xs text-content-neutral-400">
              {editingExpense
                ? "Update details, amount, date, or deductibility."
                : "Track a business cost and keep its receipt."}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <DraftRestoreButton
            visible={!editingExpense && draftAvailable}
            onRestore={onRestoreDraft}
            label="Restore"
          />
        </div>
      </div>
      <form onSubmit={onSubmit} className="app-dialog-form">
        <div className="app-dialog-body">
          <fieldset
            className="min-w-0 space-y-5"
            disabled={isSavingExpense || Boolean(receiptRetryId)}
          >
            {!editingExpense && (
              <div className="space-y-2">
                <div>
                  <span className="block text-[11px] font-semibold text-content-neutral-400 uppercase tracking-wider mb-2">
                    Quick expense presets
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {presets.map(({ label, Icon, iconClassName, ...preset }) => (
                      <Button
                        key={label}
                        variant="secondary"
                        type="button"
                        onClick={() => onApplyPreset(preset)}
                        className="justify-start gap-3 px-3"
                      >
                        <Icon className={iconClassName} />
                        <span>{label}</span>
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {/* Row 1: Merchant & Category */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="expenses-content-payee-merchant"
                  className="block mb-1 text-content-neutral-700 font-semibold"
                >
                  Payee / Merchant{" "}
                  <span className="text-content-rose-500 font-bold">*</span>
                </label>
                <input
                  id="expenses-content-payee-merchant"
                  type="text"
                  required
                  placeholder="e.g. Dialog Business / GitHub"
                  value={formData.merchant}
                  onChange={(e) =>
                    setFormData({ ...formData, merchant: e.target.value })
                  }
                  className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </div>

              <div>
                <label
                  htmlFor="expenses-content-category"
                  className="block mb-1 text-content-neutral-700 font-semibold"
                >
                  Category
                </label>
                <select
                  id="expenses-content-category"
                  value={formData.category}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      category: e.target.value,
                    })
                  }
                  className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                >
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Amount & Date */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="expense-amount"
                  className="block mb-1 text-content-neutral-700 font-semibold"
                >
                  Amount{" "}
                  <span className="text-content-rose-500 font-bold">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Expense currency"
                    value={formData.currency}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        currency: e.target.value as Currency,
                      })
                    }
                    className="ui-field h-10 w-24 shrink-0 pl-3 pr-6 border border-line-neutral-200 font-mono font-medium focus:outline-none focus:ring-2 focus:ring-accent/40"
                  >
                    {CURRENCY_CODES.map((code) => (
                      <option key={code} value={code}>
                        {code}
                      </option>
                    ))}
                  </select>
                  <input
                    id="expense-amount"
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={formData.amount}
                    onChange={(e) =>
                      setFormData({ ...formData, amount: e.target.value })
                    }
                    className="ui-field h-10 w-full flex-1 px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40 font-mono"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="expenses-content-expense-date"
                  className="block mb-1 text-content-neutral-700 font-semibold"
                >
                  Expense Date
                </label>
                <input
                  id="expenses-content-expense-date"
                  type="date"
                  value={formData.date}
                  onChange={(e) =>
                    setFormData({ ...formData, date: e.target.value })
                  }
                  className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40 cursor-pointer"
                />
              </div>
            </div>

            {/* Row 3: Description & Linked Invoice */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="expenses-content-expense-description"
                  className="block mb-1 text-content-neutral-700 font-semibold"
                >
                  Expense Description
                </label>
                <input
                  id="expenses-content-expense-description"
                  type="text"
                  placeholder="e.g. Monthly developer tools subscription"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      description: e.target.value,
                    })
                  }
                  className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                />
              </div>

              <div>
                <label
                  htmlFor="expense-linked-invoice"
                  className="block mb-1 text-content-neutral-700 font-semibold"
                >
                  Linked Invoice / Project (Optional)
                </label>
                <select
                  id="expense-linked-invoice"
                  value={formData.invoiceId}
                  onChange={(e) =>
                    setFormData({ ...formData, invoiceId: e.target.value })
                  }
                  className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                >
                  <option value="">Overhead (No linked invoice)</option>
                  {allInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.code} · {inv.clientName}
                      {inv.title ? ` (${inv.title})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-4 bg-surface-neutral-50 rounded-xl border border-line-neutral-100 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-semibold text-content-neutral-800 block text-xs">
                    Tax Deductible
                  </span>
                  <span className="text-content-neutral-400 text-[11px] font-normal">
                    Include in business tax write-offs
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={formData.deductible}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      deductible: e.target.checked,
                    })
                  }
                  className="w-4 h-4 text-accent rounded-sm focus:ring-accent"
                />
              </div>

              <div className="pt-3 border-t border-line-neutral-200/60 space-y-2">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-content-neutral-800 block text-xs">
                      Receipt Proof (Optional)
                    </span>
                    <span className="block text-content-neutral-400 text-[11px] font-normal leading-snug">
                      Choose, drop or paste an image to fill in details offline.
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    className="shrink-0"
                    onClick={() => void onChooseReceipt()}
                  >
                    Choose Receipt
                  </Button>
                </div>

                <ReceiptDropzone
                  variant="compact"
                  isDragging={isDraggingReceipt}
                  onDraggingChange={onDraggingReceiptChange}
                  onFileDrop={onDropReceiptFile}
                  file={stagedReceipt}
                  onClear={onClearReceipt}
                  onRescan={onRescanReceipt}
                  isScanning={isScanningReceipt}
                  prompt={receiptPrompt}
                  clearLabel="Clear staged receipt"
                >
                  {isScanningReceipt && (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border-accent bg-accent-faint/40 text-xs text-accent">
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>
                        Scanning receipt &amp; classifying category locally…
                      </span>
                    </div>
                  )}

                  {!isScanningReceipt && receiptScanResult && (
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/75 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                      <div className="flex items-center justify-between gap-2 font-medium">
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            Auto-filled ·{" "}
                            {receiptScanResult.categorySource === "neural"
                              ? "MiniLM AI category"
                              : "Merchant category"}
                            : <strong>{receiptScanResult.category}</strong> (
                            {Math.round(
                              receiptScanResult.categoryConfidence * 100,
                            )}
                            %)
                          </span>
                        </span>
                        <span className="text-[10.5px] opacity-75 tabular-nums">
                          {(receiptScanResult.durationMs / 1000).toFixed(1)}s
                        </span>
                      </div>
                      {receiptScanResult.warnings.map((w, idx) => (
                        <p key={idx} className="text-[11px] opacity-85">
                          {w}
                        </p>
                      ))}
                    </div>
                  )}

                  {!isScanningReceipt && receiptScanError && (
                    <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/25 px-3 py-2 text-[11.5px] text-amber-800 dark:text-amber-200 flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{receiptScanError}</span>
                    </div>
                  )}
                </ReceiptDropzone>
              </div>
            </div>
          </fieldset>
        </div>
        {receiptRetryId && (
          <p role="status" className="px-5 pb-3 text-sm text-content-amber-700">
            The expense was saved. Choose the receipt again to attach it.
          </p>
        )}
        <div className="app-dialog-footer">
          <Button
            variant="secondary"
            type="button"
            disabled={isSavingExpense}
            onClick={onClose}
          >
            {receiptRetryId ? "Close" : "Cancel"}
          </Button>
          <Button variant="primary" type="submit" disabled={isSavingExpense}>
            {isSavingExpense
              ? "Saving…"
              : receiptRetryId
                ? "Retry Attachment"
                : editingExpense
                  ? "Save Changes"
                  : "Save Expense"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
