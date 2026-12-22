"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { m } from "motion/react";
import { GitFork } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { DraftRestoreButton } from "@/components/ui/DraftRestoreButton";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { PhoneField } from "@/components/ui/PhoneField";
import { Button } from "@/components/ui/Workspace";
import { EXIT_MENU_POPOVER, SPRING_MENU_POPOVER } from "@/lib/motion";
import { CURRENCY_OPTIONS } from "@/lib/options";
import type { Currency, InvoiceWithClient } from "@/types/billing";
import type { VendorItem } from "@/types/outsourcing";
import type { TaskItem } from "@/types/tasks";
import {
  AdvancePaymentSection,
  VendorPaymentDetailsCard,
} from "./outsourcing-shared";

interface WorkOrderFormModalProps {
  reducedMotion: boolean;
  draftAvailable: boolean;
  onRestoreDraft: () => void;
  hasTaskIdParam: boolean;
  vendors: VendorItem[];
  tasks: TaskItem[];
  invoices: InvoiceWithClient[];
  activeCurrency: Currency;
  woTaskId: string;
  setWoTaskId: (value: string) => void;
  woTaskTitle: string;
  setWoTaskTitle: (value: string) => void;
  woInvoiceId: string;
  setWoInvoiceId: (value: string) => void;
  woInvoiceCode: string;
  setWoInvoiceCode: (value: string) => void;
  woClientId: string;
  setWoClientId: (value: string) => void;
  woClientName: string;
  setWoClientName: (value: string) => void;
  woVendorId: string;
  setWoVendorId: (value: string) => void;
  isCreatingNewVendorInline: boolean;
  setIsCreatingNewVendorInline: (value: boolean) => void;
  newVendorInlineName: string;
  setNewVendorInlineName: (value: string) => void;
  newVendorInlineService: string;
  setNewVendorInlineService: (value: string) => void;
  newVendorInlineCategory: VendorItem["iconType"];
  setNewVendorInlineCategory: (value: VendorItem["iconType"]) => void;
  newVendorInlineEmail: string;
  setNewVendorInlineEmail: (value: string) => void;
  newVendorInlinePhone: string;
  setNewVendorInlinePhone: (value: string) => void;
  newVendorInlinePaymentDetails: string;
  setNewVendorInlinePaymentDetails: (value: string) => void;
  woScope: string;
  setWoScope: (value: string) => void;
  woFee: string;
  setWoFee: (value: string) => void;
  woCurrency: Currency;
  setWoCurrency: (value: Currency) => void;
  woAdvanceAmount: string;
  setWoAdvanceAmount: (value: string) => void;
  woAdvanceDate: string;
  setWoAdvanceDate: (value: string) => void;
  woDueDate: string;
  setWoDueDate: (value: string) => void;
  woDeliveryUrl: string;
  setWoDeliveryUrl: (value: string) => void;
  woPayoutDue: string;
  setWoPayoutDue: (value: string) => void;
  woNotes: string;
  setWoNotes: (value: string) => void;
  woFormErrors: Record<string, string>;
  isSubmitting: boolean;
  onSubmit: (e: FormEvent) => void;
  onClose: (saveDraft?: boolean) => void;
  onOpenNewPayable: () => void;
}

export function WorkOrderFormModal({
  reducedMotion,
  draftAvailable,
  onRestoreDraft,
  hasTaskIdParam,
  vendors,
  tasks,
  invoices,
  activeCurrency,
  woTaskId,
  setWoTaskId,
  woTaskTitle,
  setWoTaskTitle,
  woInvoiceId,
  setWoInvoiceId,
  woInvoiceCode,
  setWoInvoiceCode,
  woClientId: _woClientId,
  setWoClientId,
  woClientName,
  setWoClientName,
  woVendorId,
  setWoVendorId,
  isCreatingNewVendorInline,
  setIsCreatingNewVendorInline,
  newVendorInlineName,
  setNewVendorInlineName,
  newVendorInlineService,
  setNewVendorInlineService,
  newVendorInlineCategory,
  setNewVendorInlineCategory,
  newVendorInlineEmail,
  setNewVendorInlineEmail,
  newVendorInlinePhone,
  setNewVendorInlinePhone,
  newVendorInlinePaymentDetails,
  setNewVendorInlinePaymentDetails,
  woScope,
  setWoScope,
  woFee,
  setWoFee,
  woCurrency,
  setWoCurrency,
  woAdvanceAmount,
  setWoAdvanceAmount,
  woAdvanceDate,
  setWoAdvanceDate,
  woDueDate,
  setWoDueDate,
  woDeliveryUrl,
  setWoDeliveryUrl,
  woPayoutDue,
  setWoPayoutDue,
  woNotes,
  setWoNotes,
  woFormErrors,
  isSubmitting,
  onSubmit,
  onClose,
  onOpenNewPayable,
}: WorkOrderFormModalProps) {
  void _woClientId;
  return (
    <Dialog onClose={() => onClose()} width={620}>
      <div className="app-dialog-header">
        <div className="flex items-center gap-2">
          <GitFork className="w-4 h-4 text-accent" />
          <h3 className="outsourcing-modal-title">New work order</h3>
        </div>
        <div className="flex items-center gap-2">
          <DraftRestoreButton
            visible={draftAvailable}
            onRestore={onRestoreDraft}
            label="Restore"
          />
        </div>
      </div>
      <form onSubmit={onSubmit} className="app-dialog-form">
        <div className="app-dialog-body">
          {/* Linked Task & Invoice Banner if prefilled */}
          {woTaskId && (
            <div className="p-3 rounded-xl bg-surface-purple-50/50 border border-line-purple-200 flex items-start gap-3">
              <GitFork className="w-4 h-4 text-accent shrink-0 mt-1" />
              <div className="text-xs space-y-1">
                <div className="font-semibold text-content-neutral-900">
                  Linked Task: {woTaskTitle || "Sprint Deliverable"}
                </div>
                <div className="text-content-neutral-600">
                  Invoice:{" "}
                  <span className="font-mono font-medium">
                    {woInvoiceCode || woInvoiceId}
                  </span>
                  {woClientName && <span> · Client: {woClientName}</span>}
                </div>
              </div>
            </div>
          )}

          {/* Subcontractor / Vendor Selector */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor={
                  isCreatingNewVendorInline
                    ? "outsourcing-view-contractor-agency-name"
                    : "assigned-vendor"
                }
                className="text-[12px] font-semibold text-text-secondary"
              >
                Assigned Subcontractor{" "}
                <span className="text-content-rose-500 font-bold">*</span>
              </label>
              <button
                type="button"
                onClick={() => {
                  const nextInline = !isCreatingNewVendorInline;
                  setIsCreatingNewVendorInline(nextInline);
                  if (!nextInline && woVendorId === "__new__") {
                    const firstActive = vendors.find((v) => !v.archivedAt);
                    setWoVendorId(firstActive?.id ?? "");
                  }
                }}
                className="text-[11px] text-accent hover:underline font-semibold"
              >
                {isCreatingNewVendorInline
                  ? "Select Existing Vendor"
                  : "+ Add New Vendor"}
              </button>
            </div>

            {!isCreatingNewVendorInline && (
              <select
                id="assigned-vendor"
                value={woVendorId}
                onChange={(e) => {
                  if (e.target.value === "__new__") {
                    setIsCreatingNewVendorInline(true);
                    setWoVendorId("__new__");
                  } else {
                    setWoVendorId(e.target.value);
                  }
                }}
                className="ui-field w-full text-[13px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
              >
                <option value="">-- Choose Subcontractor --</option>
                {vendors
                  .filter((v) => !v.archivedAt)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({v.service})
                    </option>
                  ))}
                <option value="__new__">
                  + Register New Subcontractor...
                </option>
              </select>
            )}
            <MotionPresence>
              {isCreatingNewVendorInline && (
                <m.div
                  key="inline-new-vendor"
                  initial={
                    reducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -6, scale: 0.98 }
                  }
                  animate={
                    reducedMotion
                      ? { opacity: 1, transition: { duration: 0 } }
                      : {
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          transition: SPRING_MENU_POPOVER,
                        }
                  }
                  exit={
                    reducedMotion
                      ? { opacity: 0, transition: { duration: 0 } }
                      : {
                          opacity: 0,
                          y: -4,
                          scale: 0.98,
                          transition: EXIT_MENU_POPOVER,
                        }
                  }
                  className="p-4 rounded-xl bg-surface-neutral-50 border border-line-neutral-200 space-y-3"
                >
                  <div>
                    <label
                      htmlFor="outsourcing-view-contractor-agency-name"
                      className="block text-[11px] font-semibold text-content-neutral-700 mb-1"
                    >
                      Contractor / Agency Name{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <input
                      id="outsourcing-view-contractor-agency-name"
                      type="text"
                      placeholder="e.g. Ruwan Jayasinghe — Dev Studio"
                      value={newVendorInlineName}
                      onChange={(e) => setNewVendorInlineName(e.target.value)}
                      className="ui-field w-full text-xs px-3 py-1 rounded-lg border border-line-neutral-300"
                    />
                    {woFormErrors.newVendorName && (
                      <p className="text-content-rose-600 text-[10.5px] mt-1">
                        {woFormErrors.newVendorName}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="outsourcing-view-primary-specialty"
                        className="block text-[11px] font-semibold text-content-neutral-700 mb-1"
                      >
                        Primary Specialty{" "}
                        <span className="text-content-rose-500 font-bold">
                          *
                        </span>
                      </label>
                      <input
                        id="outsourcing-view-primary-specialty"
                        type="text"
                        placeholder="e.g. Frontend Development"
                        value={newVendorInlineService}
                        onChange={(e) =>
                          setNewVendorInlineService(e.target.value)
                        }
                        className="ui-field w-full text-xs px-3 py-1 rounded-lg border border-line-neutral-300"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="outsourcing-view-category"
                        className="block text-[11px] font-semibold text-content-neutral-700 mb-1"
                      >
                        Category
                      </label>
                      <select
                        id="outsourcing-view-category"
                        value={newVendorInlineCategory}
                        onChange={(e) =>
                          setNewVendorInlineCategory(
                            e.target.value as VendorItem["iconType"],
                          )
                        }
                        className="ui-field w-full text-xs px-2 py-1 rounded-lg border border-line-neutral-300"
                      >
                        <option value="development">Development</option>
                        <option value="design">Design</option>
                        <option value="devops">DevOps</option>
                        <option value="legal">Legal</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="outsourcing-view-email"
                        className="block text-[11px] font-medium text-content-neutral-600 mb-1"
                      >
                        Email
                      </label>
                      <input
                        id="outsourcing-view-email"
                        type="email"
                        placeholder="ruwan@lankadev.lk"
                        value={newVendorInlineEmail}
                        onChange={(e) =>
                          setNewVendorInlineEmail(e.target.value)
                        }
                        className="ui-field w-full text-xs px-3 py-1 rounded-lg border border-line-neutral-300"
                      />
                    </div>
                    <PhoneField
                      label="Vendor phone"
                      value={newVendorInlinePhone}
                      onChange={setNewVendorInlinePhone}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="outsourcing-view-payment-bank-details-optional"
                      className="block text-[11px] font-medium text-content-neutral-600 mb-1"
                    >
                      Payment / Bank Details (Optional)
                    </label>
                    <textarea
                      id="outsourcing-view-payment-bank-details-optional"
                      rows={2}
                      maxLength={2000}
                      placeholder="Bank name, account number, branch, SWIFT/IBAN, or PayPal/Wise..."
                      value={newVendorInlinePaymentDetails}
                      onChange={(e) =>
                        setNewVendorInlinePaymentDetails(e.target.value)
                      }
                      className="ui-field w-full text-xs px-3 py-1 rounded-lg border border-line-neutral-300"
                    />
                  </div>
                </m.div>
              )}
            </MotionPresence>
            {!isCreatingNewVendorInline &&
              woVendorId &&
              woVendorId !== "__new__" && (
                <VendorPaymentDetailsCard
                  className="mt-2"
                  title="Linked Vendor Payment Details"
                  paymentDetails={
                    vendors.find((v) => v.id === woVendorId)?.paymentDetails
                  }
                />
              )}
            {woFormErrors.vendor && (
              <p className="text-content-rose-600 text-[11px] mt-1 font-medium">
                {woFormErrors.vendor}
              </p>
            )}
          </div>

          {woFormErrors.task && (
            <p role="alert" className="text-content-rose-600 text-sm">
              {woFormErrors.task}
            </p>
          )}
          {woTaskId && !woInvoiceId && (
            <p className="text-sm text-text-secondary">
              This task has not been invoiced. Contractor costs will be tracked
              now and linked when you invoice the completed task.
            </p>
          )}
          {/* If opened manually, allow selecting Task or guide user when no tasks exist */}
          {!hasTaskIdParam &&
            (tasks.length > 0 ? (
              <div>
                <label
                  htmlFor="outsourcing-view-sprint-deliverable-task"
                  className="block text-[12px] font-semibold text-text-secondary mb-1"
                >
                  Sprint Deliverable Task{" "}
                  <span className="text-content-rose-500 font-bold">*</span>
                </label>
                <select
                  id="outsourcing-view-sprint-deliverable-task"
                  value={woTaskId}
                  onChange={(e) => {
                    const t = tasks.find((item) => item.id === e.target.value);
                    if (t) {
                      setWoTaskId(t.id);
                      setWoTaskTitle(t.title);
                      setWoScope(t.title);
                      setWoInvoiceId(t.invoiceId || "");
                      setWoClientId(t.clientId || "");
                      setWoClientName(t.clientName || "");
                      setWoDeliveryUrl(t.deliveryUrl || "");
                      setWoCurrency(
                        (t.currency as Currency) || activeCurrency || "LKR",
                      );
                      const inv = invoices.find((i) => i.id === t.invoiceId);
                      setWoInvoiceCode(inv?.code || "");
                    }
                  }}
                  className="ui-field w-full text-[13px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                >
                  <option value="">-- Choose Task to Outsource --</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} {t.clientName ? `(${t.clientName})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3 text-xs text-content-neutral-600 space-y-2">
                <p>
                  No tasks exist yet. Work orders link to a Kanban task — create
                  a task first, or use{" "}
                  <strong className="text-content-neutral-900">
                    New Payable
                  </strong>{" "}
                  for a standalone vendor payout without a task.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/tasks"
                    className="text-accent font-medium hover:underline"
                    onClick={() => onClose(false)}
                  >
                    Go to Tasks →
                  </Link>
                  <button
                    type="button"
                    className="text-accent font-medium hover:underline"
                    onClick={onOpenNewPayable}
                  >
                    Open New Payable →
                  </button>
                </div>
              </div>
            ))}

          {/* Scope Description */}
          <div>
            <label
              htmlFor="work-order-scope"
              className="block text-[12px] font-semibold text-text-secondary mb-1"
            >
              Deliverable Scope & Task Description{" "}
              <span className="text-content-rose-500 font-bold">*</span>
            </label>
            <textarea
              id="work-order-scope"
              rows={2}
              value={woScope}
              onChange={(e) => setWoScope(e.target.value)}
              placeholder="e.g. Build responsive homepage and services showcase"
              className="ui-field w-full text-[13px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
            />
            {woFormErrors.scope && (
              <p className="text-content-rose-600 text-[11px] mt-1">
                {woFormErrors.scope}
              </p>
            )}
          </div>

          {/* Agreed Fee & Explicit Currency */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="outsourcing-view-agreed-contractor-fee"
                className="block text-[12px] font-semibold text-text-secondary mb-1"
              >
                Agreed Contractor Fee{" "}
                <span className="text-content-rose-500 font-bold">*</span>
              </label>
              <input
                id="outsourcing-view-agreed-contractor-fee"
                type="number"
                step="0.01"
                placeholder="30000.00"
                value={woFee}
                onChange={(e) => setWoFee(e.target.value)}
                className="ui-field w-full text-[13px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus font-mono"
              />
              {woFormErrors.fee && (
                <p className="text-content-rose-600 text-[11px] mt-1">
                  {woFormErrors.fee}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="outsourcing-view-payable-currency"
                className="block text-[12px] font-semibold text-text-secondary mb-1"
              >
                Payable Currency{" "}
                <span className="text-content-rose-500 font-bold">*</span>
              </label>
              <select
                id="outsourcing-view-payable-currency"
                value={woCurrency}
                onChange={(e) => setWoCurrency(e.target.value as Currency)}
                className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus font-semibold"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <AdvancePaymentSection
            title="Vendor Advance Payment Given (Optional)"
            currency={woCurrency}
            amount={woAdvanceAmount}
            onAmountChange={setWoAdvanceAmount}
            date={woAdvanceDate}
            onDateChange={setWoAdvanceDate}
            totalCents={
              parseFloat(woFee) > 0
                ? Math.round(parseFloat(woFee) * 100)
                : null
            }
            error={woFormErrors.advance}
            showRemainingSummary
            amountInputId="outsourcing-view-advance-amount"
            dateInputId="outsourcing-view-advance-paid-date"
            amountLabel={`Advance Amount (${woCurrency})`}
            dateLabel="Advance Paid Date"
          />

          {/* Target Due Date & Delivery URL */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="wo-due-date"
                className="block text-[12px] font-semibold text-text-secondary mb-1"
              >
                Milestone Due Date
              </label>
              <input
                id="wo-due-date"
                type="date"
                value={
                  /^\d{4}-\d{2}-\d{2}/.test(woDueDate)
                    ? woDueDate.slice(0, 10)
                    : ""
                }
                onChange={(e) => setWoDueDate(e.target.value)}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (e.clientX === 0 || e.clientX < rect.right - 28) {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {}
                  }
                }}
                className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus cursor-pointer"
              />
            </div>

            <div>
              <label
                htmlFor="outsourcing-view-delivery-location-url"
                className="block text-[12px] font-semibold text-text-secondary mb-1"
              >
                Delivery Location URL
              </label>
              <input
                id="outsourcing-view-delivery-location-url"
                type="url"
                placeholder="https://drive.google.com/... or git"
                value={woDeliveryUrl}
                onChange={(e) => setWoDeliveryUrl(e.target.value)}
                className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
              />
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-text-secondary">
              Scheduled payout date
            </span>
            <input
              type="date"
              className="ui-field w-full"
              value={woPayoutDue}
              onChange={(event) => setWoPayoutDue(event.target.value)}
            />
          </label>

          {/* Optional Handover Notes */}
          <div>
            <label
              htmlFor="work-order-notes"
              className="block text-[12px] font-semibold text-text-secondary mb-1"
            >
              Initial Delivery Notes / Deliverable Specifications
            </label>
            <textarea
              id="work-order-notes"
              rows={2}
              placeholder="Specific repository branches, deliverables checklist, or acceptance requirements..."
              value={woNotes}
              onChange={(e) => setWoNotes(e.target.value)}
              className="ui-field w-full text-[12.5px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
            />
          </div>
        </div>
        <div className="app-dialog-footer">
          <Button variant="secondary" type="button" onClick={() => onClose()}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Creating..." : "Save Work Order"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
