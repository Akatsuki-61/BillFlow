"use client";

import { m, useReducedMotion } from "motion/react";
import { FloatingMenu } from "@/components/ui/FloatingMenu";
import {
  CheckCircle2,
  Eye,
  FileText,
  FolderOpen,
  CreditCard,
  Paperclip,
  UserPlus,
  Receipt,
  Pencil,
  Trash2,
} from "@/components/icons";
import { listRowTransition } from "@/lib/motion";
import type { InvoiceStatus, InvoiceWithClient } from "@/types/billing";

export interface InvoiceMenu {
  invoice: InvoiceWithClient;
  trigger: HTMLButtonElement;
}

const INVOICE_STATUS_META: Record<
  InvoiceStatus,
  { dot: string; activeText: string }
> = {
  DRAFT: {
    dot: "bg-neutral-400",
    activeText: "text-content-neutral-800",
  },
  UNPAID: {
    dot: "bg-blue-500",
    activeText: "text-blue-600 dark:text-blue-400",
  },
  ADVANCE_PAID: {
    dot: "bg-amber-500",
    activeText: "text-amber-600 dark:text-amber-400",
  },
  PAID: {
    dot: "bg-emerald-500",
    activeText: "text-emerald-600 dark:text-emerald-400",
  },
  OVERDUE: {
    dot: "bg-rose-500",
    activeText: "text-rose-600 dark:text-rose-400",
  },
};

export function InvoiceStatusMenu({
  statusMenu,
  onClose,
  onChange,
}: {
  statusMenu: InvoiceMenu;
  onClose: () => void;
  onChange: (id: string, status: InvoiceStatus) => void;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <FloatingMenu
      label={"Change status for " + statusMenu.invoice.code}
      anchor={statusMenu.trigger}
      onClose={onClose}
    >
      <div className="px-3 py-1 text-[10px] uppercase font-bold text-content-neutral-400 tracking-wider border-b border-line-neutral-100 mb-1">
        Change Status · {statusMenu.invoice.code}
      </div>
      {[
        {
          value: "DRAFT" as InvoiceStatus,
          label: "Draft",
          desc: "Estimate or unfinalized invoice",
        },
        {
          value: "UNPAID" as InvoiceStatus,
          label: "Unpaid",
          desc: "Balance still outstanding",
        },
        {
          value: "ADVANCE_PAID" as InvoiceStatus,
          label: "Advance Paid",
          desc: "Deposit received, ready to track",
        },
        {
          value: "PAID" as InvoiceStatus,
          label: "Paid",
          desc: "Fully settled invoice",
        },
        {
          value: "OVERDUE" as InvoiceStatus,
          label: "Overdue",
          desc: "Past agreed payment date",
        },
      ].map((opt, idx) => {
        const isCurrent = statusMenu.invoice.status === opt.value;
        const statusMeta = INVOICE_STATUS_META[opt.value];
        const paidCents = statusMenu.invoice.paidCents || 0;
        const advanceCents = statusMenu.invoice.advanceCents || 0;
        const isFullyPaid =
          paidCents > 0 && paidCents >= statusMenu.invoice.amountCents;
        const hasAdvanceCovered = advanceCents > 0 && paidCents >= advanceCents;
        const blockedReason =
          opt.value === "ADVANCE_PAID" && !advanceCents && !isFullyPaid
            ? "Set an advance in Edit Details first"
            : !isCurrent &&
                ((opt.value === "DRAFT" && paidCents > 0) ||
                  (isFullyPaid && opt.value !== "PAID") ||
                  (hasAdvanceCovered &&
                    (opt.value === "UNPAID" || opt.value === "OVERDUE")))
              ? "Reverse recorded payments first"
              : null;
        return (
          <m.button
            data-motion-control="true"
            key={opt.value}
            disabled={!!blockedReason}
            type="button"
            role="menuitem"
            initial={{ opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={listRowTransition(idx, Boolean(reducedMotion))}
            onClick={() => void onChange(statusMenu.invoice.id, opt.value)}
            className={`w-full px-3 py-2 hover:bg-surface-neutral-50 flex items-center justify-between text-left cursor-pointer transition-colors ${
              isCurrent
                ? `bg-surface-neutral-50/80 font-semibold ${statusMeta.activeText}`
                : blockedReason
                  ? "opacity-65"
                  : ""
            }`}
          >
            <div className="flex items-center gap-2">
              <span
                className={`inline-block w-2 h-2 rounded-full shrink-0 ${statusMeta.dot}`}
              />
              <div>
                <div className="text-xs leading-none">{opt.label}</div>
                <div className="text-[10px] text-content-neutral-400 mt-1 leading-tight">
                  {blockedReason ?? opt.desc}
                </div>
              </div>
            </div>
            {isCurrent && (
              <CheckCircle2
                className={`w-3.5 h-3.5 shrink-0 ml-2 ${statusMeta.activeText}`}
              />
            )}
          </m.button>
        );
      })}
    </FloatingMenu>
  );
}

type Action = (invoice: InvoiceWithClient) => void;
type InvoiceActions = Record<
  | "preview"
  | "openPdf"
  | "revealPdf"
  | "payment"
  | "receipts"
  | "promote"
  | "duplicate"
  | "edit"
  | "trash",
  Action
>;

export function InvoiceActionsMenu({
  menu: { invoice, trigger },
  onClose,
  actions,
}: {
  menu: InvoiceMenu;
  onClose: () => void;
  actions: InvoiceActions;
}) {
  const canPay =
    invoice.status !== "PAID" &&
    invoice.status !== "DRAFT" &&
    invoice.amountCents > invoice.paidCents;
  const payments = invoice.payments?.length ?? 0;
  function item(
    action: Action,
    Icon: typeof Eye,
    label: string,
    danger = false,
  ) {
    return (
      <button
        type="button"
        role="menuitem"
        data-tone={danger ? "danger" : undefined}
        onClick={() => {
          onClose();
          action(invoice);
        }}
      >
        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{label}</span>
      </button>
    );
  }
  return (
    <FloatingMenu
      label={"Actions for " + invoice.code}
      align="right"
      anchor={trigger}
      onClose={onClose}
    >
      {item(actions.preview, Eye, "View Invoice Design")}
      {item(actions.openPdf, FileText, "Open PDF")}
      {item(actions.revealPdf, FolderOpen, "Reveal PDF in folder")}
      {(canPay || payments > 0) && (
        <>
          <div role="separator" />
          {canPay && item(actions.payment, CreditCard, "Record Payment")}
          {payments > 0 &&
            item(
              actions.receipts,
              Paperclip,
              "Payments & Receipts (" + payments + ")",
            )}
        </>
      )}
      <div role="separator" />
      {!invoice.clientId &&
        item(actions.promote, UserPlus, "Save as Permanent Client")}
      {item(actions.duplicate, Receipt, "Duplicate as Draft")}
      {item(actions.edit, Pencil, "Edit Details")}
      <div role="separator" />
      {item(actions.trash, Trash2, "Move to Trash", true)}
    </FloatingMenu>
  );
}
