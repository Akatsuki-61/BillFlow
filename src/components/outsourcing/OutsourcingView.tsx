"use client";
/**
 * OutsourcingView — Subcontractor Delegation, Payable Vouchers & Vendor Ledger
 *
 * Linked BillFlow workflows:
 * - Tasks (`/tasks`): Delegates Kanban tasks via `?taskId=...` into work orders and syncs review status back to tasks.
 * - Invoices (`/invoices`): Tracks parent client invoice links and feeds contractor payouts into Analytics Net Profit.
 * - Settings (`/settings`): Uses the active Default Invoice Design Template for live voucher previews and PDF exports.
 * - Unified Trash (`/trash`): Soft-deletes work orders and vendors via `window.billflow.trash.move(...)` with a 6s Undo toast.
 */
import { workspaceDraft } from "@/lib/workspace-drafts";
import { getClientEmailError, validateClientEmail } from "@/lib/client-email";
import {
  useReportingData,
  ReportingGuard,
  ReportedMoney,
} from "@/context/ReportingContext";

import dynamic from "next/dynamic";
import Image from "next/image";
import { PayableForm } from "./PayableForm";
import { PhoneField } from "@/components/ui/PhoneField";
import { ImageUpload } from "@/components/ui/ImageUpload";
import {
  openMessageDraft,
  smsDraft,
  whatsAppDraft,
  type WhatsAppTarget,
} from "@/lib/message-drafts";
import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { remainingPayout } from "@/lib/cashflow-forecast";
import { PayoutLedger } from "./PayoutLedger";
import { Dialog } from "@/components/ui/Dialog";
import { ReviewDeliverableModal } from "./ReviewDeliverableModal";

import { DataBreakdown, MonthlyBars } from "@/components/ui/DataGraphic";
import { localDateKey, recentMonths } from "@/lib/visual-metrics";

import React, { useEffect, useState, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Code2,
  Download,
  ExternalLink,
  FileText,
  GitFork,
  Plus,
  Search,
  SlidersHorizontal,
  UserPlus,
  Users,
  FileCheck,
  RotateCcw,
  MessageCircle,
  Copy,
  Trash2,
  Eye,
} from "@/components/icons";
import { formatWorkOrderPaymentSummary } from "@/lib/payment-summary";

import { Button, PageHeader, EmptyState } from "@/components/ui/Workspace";

import { MotionPresence } from "@/components/ui/MotionSurface";
import { useToast } from "@/context/ToastContext";
import { m, useReducedMotion } from "motion/react";
import {
  SPRING_NAV_GLIDE,
  SPRING_MENU_POPOVER,
  listRowTransition,
} from "@/lib/motion";
import {
  useClients,
  useInvoices,
  useVendors,
  useWorkOrders,
  useActiveCurrency,
  useData,
} from "@/lib/data/DataProvider";
import { formatCents } from "@/lib/format";
import {
  resolveDeliveryUrl,
  openExternalLink,
} from "@/lib/deliveryUrl";
import type { VendorItem, WorkOrderItem } from "@/types/outsourcing";
import type {
  Currency,
  InvoiceTemplateId,
  InvoiceWithClient,
} from "@/types/billing";
import {
  buildContractorWhatsAppMessage,
  createWhatsAppPayloadFromWorkOrder,
  normalizeWhatsAppPhone,
} from "@/lib/whatsapp";
import "./outsourcing.css";

// Lazy-load the shared Invoice/Proposal/Voucher live preview modal so template
// rendering code is only pulled when the user opens a voucher preview.
const InvoiceDocumentSheet = dynamic(
  () => import("@/components/invoices/InvoiceDocumentSheet"),
  { ssr: false },
);

/**
 * Adapts a WorkOrderItem into the InvoiceWithClient shape expected by
 * `InvoiceDocumentSheet` (rendered with `documentKind="voucher"`).
 * Synthesizes a single line item from `wo.scope` when no itemized rows exist.
 */
function toPreviewInvoiceFromWorkOrder(wo: WorkOrderItem): InvoiceWithClient {
  const discountCents = wo.discountCents ?? 0;
  const items =
    wo.items && wo.items.length > 0
      ? wo.items.map((item, idx) => ({
          id: `${wo.id}-item-${idx}`,
          invoiceId: wo.id,
          catalogId: null,
          description: item.description,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          position: idx,
        }))
      : [
          {
            id: `${wo.id}-item-0`,
            invoiceId: wo.id,
            catalogId: null,
            description: wo.scope?.trim() || "Contractor Deliverable",
            quantity: 1,
            unitPriceCents: wo.feeCents + discountCents,
            position: 0,
          },
        ];

  const noteLines: string[] = [];
  if (wo.invoiceCode) {
    noteLines.push(
      `Client Invoice: ${wo.invoiceCode}${wo.clientName ? ` (${wo.clientName})` : ""}`,
    );
  }
  if (wo.taskTitle && wo.taskTitle !== wo.scope) {
    noteLines.push(`Task: ${wo.taskTitle}`);
  }
  if (wo.deliveryUrl) {
    noteLines.push(`Delivery: ${wo.deliveryUrl}`);
  }
  if (wo.paypalUrl && wo.stripeUrl) {
    noteLines.push(`Stripe: ${wo.stripeUrl}`);
  }
  if (wo.vendorPaymentDetails?.trim()) {
    noteLines.push(
      `Vendor Payment Details:\n${wo.vendorPaymentDetails.trim()}`,
    );
  }
  if (wo.notes?.trim()) {
    noteLines.push(wo.notes.trim());
  }

  const issueDate = (
    wo.paidAt ||
    wo.completedAt ||
    wo.createdAt ||
    new Date().toISOString()
  ).slice(0, 10);

  return {
    id: wo.id,
    code: `VND-INV-${wo.id.slice(-8).toUpperCase()}`,
    clientId: null,
    clientName: wo.vendorName || "Contractor",
    clientEmail: wo.vendorEmail ?? undefined,
    clientPhone: wo.vendorPhone ?? undefined,
    clientBillingAddress: wo.vendorBillingAddress ?? null,
    clientContactPerson: wo.vendorService ?? undefined,
    title: wo.scope,
    amountCents: wo.feeCents,
    paidCents: wo.payoutAmountCents ?? 0,
    discountCents,
    taxCents: 0,
    advanceCents: 0,
    currency: wo.currency,
    issueDate,
    dueDate: wo.payoutDueDate || wo.dueDate || null,
    status: wo.payoutStatus === "PAID" ? "PAID" : "UNPAID",
    deliveryUrl: wo.deliveryUrl ?? null,
    paymentUrl: wo.paypalUrl || wo.stripeUrl || null,
    notes: noteLines.length > 0 ? noteLines.join("\n") : null,
    createdAt: wo.createdAt || new Date().toISOString(),
    updatedAt: wo.createdAt || new Date().toISOString(),
    items,
    payments: [],
  };
}

export type { VendorItem, WorkOrderItem };

export default function OutsourcingView() {
  const reporting = useReportingData();
  const searchParams = useSearchParams();
  const { clients, createClient } = useClients();
  const { invoices } = useInvoices();
  const { tasks, isElectron, isLoading, settings, refresh } = useData();
  const { vendors, createVendor, updateVendor, setVendorStatus } = useVendors();
  const {
    workOrders,
    createWorkOrder,
    updateWorkOrder,
    reviewWorkOrder,
    recordWorkOrderPayout,
    exportWorkOrderPdf,
    openWorkOrderPdf,
  } = useWorkOrders();
  const { activeCurrency } = useActiveCurrency();

  // Active view tab: Work Orders (payables) vs Reusable Vendor Directory
  const [activeTab, setActiveTab] = useState<"work-orders" | "vendors">(
    "work-orders",
  );
  const reducedMotion = Boolean(useReducedMotion());

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [showArchivedVendors, setShowArchivedVendors] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "PAID">(
    "ALL",
  );

  // Modal dialog states (derived against live arrays so open modals never go stale)
  const [selectedWorkOrderState, setSelectedWorkOrder] =
    useState<WorkOrderItem | null>(null);
  const selectedWorkOrder = useMemo(
    () =>
      selectedWorkOrderState
        ? (workOrders.find((wo) => wo.id === selectedWorkOrderState.id) ??
          selectedWorkOrderState)
        : null,
    [selectedWorkOrderState, workOrders],
  );
  const [previewWorkOrder, setPreviewWorkOrder] =
    useState<WorkOrderItem | null>(null);
  const [selectedVendorState, setSelectedVendor] = useState<VendorItem | null>(
    null,
  );
  const selectedVendor = useMemo(
    () =>
      selectedVendorState
        ? (vendors.find((v) => v.id === selectedVendorState.id) ??
          selectedVendorState)
        : null,
    [selectedVendorState, vendors],
  );
  const [payableForm, setPayableForm] = useState<"new" | WorkOrderItem | null>(
    null,
  );
  const [editingVendor, setEditingVendor] = useState<VendorItem | null>(null);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [isVendorModalOpen, setIsVendorModalOpen] = useState(false);
  const [isWorkOrderModalOpen, setIsWorkOrderModalOpen] = useState(false);
  const [deletingWorkOrder, setDeletingWorkOrder] =
    useState<WorkOrderItem | null>(null);
  const [deletingVendor, setDeletingVendor] = useState<VendorItem | null>(
    null,
  );
  const [movingToTrash, setMovingToTrash] = useState(false);
  // Portal-rendered hover/focus tooltip state for "+ New Payable" & "+ New Work Order"
  const [headerTooltip, setHeaderTooltip] = useState<{
    kind: "payable" | "workorder";
    top: number;
    left: number;
  } | null>(null);

  /**
   * Computes viewport-clamped fixed coordinates directly below the hovered/focused
   * header button so the tooltip renders cleanly via document.body portal.
   */
  const openHeaderTooltip = (
    kind: "payable" | "workorder",
    el: HTMLElement,
  ) => {
    const rect = el.getBoundingClientRect();
    const tooltipHalfWidth = 144;
    const center = rect.left + rect.width / 2;
    setHeaderTooltip({
      kind,
      top: rect.bottom + 10,
      left: Math.max(
        tooltipHalfWidth + 12,
        Math.min(center, window.innerWidth - tooltipHalfWidth - 12),
      ),
    });
  };

  // Review Contractor Deliverable Dialog states
  const [reviewingWorkOrder, setReviewingWorkOrder] =
    useState<WorkOrderItem | null>(null);
  const [reviewStatus, setReviewStatus] = useState<
    "todo" | "in-progress" | "review" | "done"
  >("todo");
  const [reviewDeliveryUrl, setReviewDeliveryUrl] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewUpdateTask, setReviewUpdateTask] = useState(true);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Quick Pay Advance / Record Vendor Payout Dialog states
  const [payingWorkOrder, setPayingWorkOrder] = useState<WorkOrderItem | null>(
    null,
  );
  const [quickPayAmount, setQuickPayAmount] = useState("");
  const [quickPayDate, setQuickPayDate] = useState(() => localDateKey());
  const [isRecordingQuickPay, setIsRecordingQuickPay] = useState(false);

  // Popup prompt when clicking WhatsApp without a saved vendor mobile number
  const [whatsappPrompt, setWhatsappPrompt] = useState<{
    order: WorkOrderItem;
    target: WhatsAppTarget;
    vendor?: VendorItem;
  } | null>(null);
  const [whatsappPromptPhone, setWhatsappPromptPhone] = useState("");
  const [whatsappPromptError, setWhatsappPromptError] = useState("");
  const [isSavingWhatsappPhone, setIsSavingWhatsappPhone] = useState(false);

  const openQuickPayModal = (wo: WorkOrderItem) => {
    const remaining = remainingPayout(wo);
    const hasPaidSome = (wo.payoutAmountCents ?? 0) > 0;
    const defaultCents = hasPaidSome ? remaining : Math.round(remaining / 2);
    setQuickPayAmount(defaultCents > 0 ? (defaultCents / 100).toFixed(2) : "");
    setQuickPayDate(localDateKey());
    setPayingWorkOrder(wo);
  };

  const handleRecordQuickPay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingWorkOrder || isRecordingQuickPay) return;
    const remaining = remainingPayout(payingWorkOrder);
    const parsed = parseFloat(quickPayAmount);
    const amountCents = Math.round(parsed * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      showToast("Enter a positive payment amount.", "error");
      return;
    }
    if (amountCents > remaining) {
      showToast(
        `Amount cannot exceed remaining balance (${formatCents(remaining, payingWorkOrder.currency)}).`,
        "error",
      );
      return;
    }
    setIsRecordingQuickPay(true);
    try {
      const wasUnpaid = (payingWorkOrder.payoutAmountCents ?? 0) === 0;
      const updated = await recordWorkOrderPayout({
        workOrderId: payingWorkOrder.id,
        amountCents,
        paidAt: quickPayDate || localDateKey(),
      });
      if (selectedWorkOrder?.id === updated.id) {
        setSelectedWorkOrder(updated);
      }
      setPayingWorkOrder(null);
      showToast(
        wasUnpaid && amountCents < remaining
          ? "Vendor advance payment recorded."
          : "Vendor payout recorded.",
      );
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Could not record vendor payout.",
        "error",
      );
    } finally {
      setIsRecordingQuickPay(false);
    }
  };

  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Add Client Form States with explicit validation
  const [clientName, setClientName] = useState("");
  const clientCategory = "Enterprise";
  const [clientContactPerson, setClientContactPerson] = useState("");
  const clientContactRole = "";
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientCurrency, setClientCurrency] = useState<Currency>(
    activeCurrency || "USD",
  );
  const [clientDriveUrl, setClientDriveUrl] = useState("");
  const [clientFormErrors, setClientFormErrors] = useState<
    Record<string, string>
  >({});
  const [isSubmittingClient, setIsSubmittingClient] = useState(false);

  // Add Reusable Vendor Form States
  const [vendorName, setVendorName] = useState("");
  const [vendorService, setVendorService] = useState("");
  const [vendorIconType, setVendorIconType] =
    useState<VendorItem["iconType"]>("devops");
  const [vendorEmail, setVendorEmail] = useState("");
  const [vendorPhone, setVendorPhone] = useState("");
  const [vendorAddress, setVendorAddress] = useState("");
  const [vendorPaymentDetails, setVendorPaymentDetails] = useState("");
  const [vendorPhoto, setVendorPhoto] = useState<string | null>(null);
  const [vendorNotes, setVendorNotes] = useState("");
  const [vendorFormErrors, setVendorFormErrors] = useState<
    Record<string, string>
  >({});
  const [isSubmittingVendor, setIsSubmittingVendor] = useState(false);

  // New Work Order Form States
  const [woVendorId, setWoVendorId] = useState("");
  const [isCreatingNewVendorInline, setIsCreatingNewVendorInline] =
    useState(false);
  const [newVendorInlineName, setNewVendorInlineName] = useState("");
  const [newVendorInlineService, setNewVendorInlineService] = useState("");
  const [newVendorInlineCategory, setNewVendorInlineCategory] =
    useState<VendorItem["iconType"]>("development");
  const [newVendorInlineEmail, setNewVendorInlineEmail] = useState("");
  const [newVendorInlinePhone, setNewVendorInlinePhone] = useState("");
  const [newVendorInlinePaymentDetails, setNewVendorInlinePaymentDetails] =
    useState("");

  const [woTaskId, setWoTaskId] = useState("");
  const [woTaskTitle, setWoTaskTitle] = useState("");
  const [woInvoiceId, setWoInvoiceId] = useState("");
  const [woInvoiceCode, setWoInvoiceCode] = useState("");
  const [woClientId, setWoClientId] = useState("");
  const [woClientName, setWoClientName] = useState("");
  const [woScope, setWoScope] = useState("");
  const [woFee, setWoFee] = useState("");
  const [woAdvanceAmount, setWoAdvanceAmount] = useState("");
  const [woAdvanceDate, setWoAdvanceDate] = useState(() => localDateKey());
  const [woCurrency, setWoCurrency] = useState<Currency>(
    activeCurrency || "LKR",
  );
  const [woDueDate, setWoDueDate] = useState("");
  const [woPayoutDue, setWoPayoutDue] = useState("");
  const [woDeliveryUrl, setWoDeliveryUrl] = useState("");
  const [woNotes, setWoNotes] = useState("");
  const [woFormErrors, setWoFormErrors] = useState<Record<string, string>>({});
  const [isSubmittingWorkOrder, setIsSubmittingWorkOrder] = useState(false);
  const [hasWorkOrderDraft, setHasWorkOrderDraft] = useState(false);

  const isWorkOrderFormDirty = () => {
    return Boolean(
      woScope.trim() ||
      woFee.trim() ||
      woAdvanceAmount.trim() ||
      woNotes.trim() ||
      woDeliveryUrl.trim() ||
      newVendorInlineName.trim() ||
      newVendorInlinePaymentDetails.trim(),
    );
  };

  const saveWorkOrderDraft = async () => {
    if (!isWorkOrderFormDirty()) return;
    const draft = {
      woVendorId,
      isCreatingNewVendorInline,
      newVendorInlineName,
      newVendorInlineService,
      newVendorInlineCategory,
      newVendorInlineEmail,
      newVendorInlinePhone,
      newVendorInlinePaymentDetails,
      woTaskId,
      woTaskTitle,
      woInvoiceId,
      woInvoiceCode,
      woClientId,
      woClientName,
      woScope,
      woFee,
      woAdvanceAmount,
      woAdvanceDate,
      woCurrency,
      woDueDate,
      woPayoutDue,
      woDeliveryUrl,
      woNotes,
    };
    try {
      await workspaceDraft("billflow_draft_workorder", JSON.stringify(draft));
      setHasWorkOrderDraft(true);
    } catch {}
  };

  const clearWorkOrderDraft = async () => {
    try {
      await workspaceDraft("billflow_draft_workorder", null);
    } catch {}
    setHasWorkOrderDraft(false);
  };

  const handleRestoreWorkOrderDraft = async () => {
    try {
      const saved = await workspaceDraft("billflow_draft_workorder");
      if (!saved) return;
      const draft = JSON.parse(saved);
      if (draft.woVendorId !== undefined) setWoVendorId(draft.woVendorId);
      if (draft.isCreatingNewVendorInline !== undefined)
        setIsCreatingNewVendorInline(draft.isCreatingNewVendorInline);
      if (draft.newVendorInlineName !== undefined)
        setNewVendorInlineName(draft.newVendorInlineName);
      if (draft.newVendorInlineService !== undefined)
        setNewVendorInlineService(draft.newVendorInlineService);
      if (draft.newVendorInlineCategory !== undefined)
        setNewVendorInlineCategory(draft.newVendorInlineCategory);
      if (draft.newVendorInlineEmail !== undefined)
        setNewVendorInlineEmail(draft.newVendorInlineEmail);
      if (draft.newVendorInlinePhone !== undefined)
        setNewVendorInlinePhone(draft.newVendorInlinePhone);
      if (draft.newVendorInlinePaymentDetails !== undefined)
        setNewVendorInlinePaymentDetails(draft.newVendorInlinePaymentDetails);
      if (draft.woTaskId !== undefined) setWoTaskId(draft.woTaskId);
      if (draft.woTaskTitle !== undefined) setWoTaskTitle(draft.woTaskTitle);
      if (draft.woInvoiceId !== undefined) setWoInvoiceId(draft.woInvoiceId);
      if (draft.woInvoiceCode !== undefined)
        setWoInvoiceCode(draft.woInvoiceCode);
      if (draft.woClientId !== undefined) setWoClientId(draft.woClientId);
      if (draft.woClientName !== undefined) setWoClientName(draft.woClientName);
      if (draft.woScope !== undefined) setWoScope(draft.woScope);
      if (draft.woFee !== undefined) setWoFee(draft.woFee);
      if (draft.woAdvanceAmount !== undefined)
        setWoAdvanceAmount(draft.woAdvanceAmount);
      if (draft.woAdvanceDate !== undefined)
        setWoAdvanceDate(draft.woAdvanceDate);
      if (draft.woCurrency !== undefined) setWoCurrency(draft.woCurrency);
      if (draft.woDueDate !== undefined) setWoDueDate(draft.woDueDate);
      if (draft.woPayoutDue !== undefined) setWoPayoutDue(draft.woPayoutDue);
      if (draft.woDeliveryUrl !== undefined)
        setWoDeliveryUrl(draft.woDeliveryUrl);
      if (draft.woNotes !== undefined) setWoNotes(draft.woNotes);
      showToast("Draft restored");
    } catch {}
  };

  const closeWorkOrderModal = (saveDraft = true) => {
    if (saveDraft) {
      saveWorkOrderDraft();
    }
    setIsWorkOrderModalOpen(false);
  };

  const openWorkOrderModal = async () => {
    try {
      const saved = await workspaceDraft("billflow_draft_workorder");
      setHasWorkOrderDraft(Boolean(saved));
    } catch {
      setHasWorkOrderDraft(false);
    }
    setIsWorkOrderModalOpen(true);
  };

  // Shared stacked toast notifications
  const { showToast: pushToast } = useToast();

  // Show auto-dismissing toast feedback
  const showToast = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    pushToast(message, { type, durationMs: 3500 });
  };

  /**
   * Moves the selected Work Order or Contractor Vendor to the unified Trash
   * (soft-delete) and displays a 6-second Undo toast that restores it in place.
   */
  const confirmMoveToTrash = async () => {
    if (movingToTrash || !window.billflow?.trash) return;
    if (deletingWorkOrder) {
      const target = deletingWorkOrder;
      setMovingToTrash(true);
      try {
        await window.billflow.trash.move("workOrder", [target.id]);
        await refresh();
        setDeletingWorkOrder(null);
        let undone = false;
        pushToast(`Moved work order "${target.scope}" to Trash.`, {
          type: "success",
          durationMs: 6000,
          action: {
            label: "Undo",
            onClick: () => {
              if (undone) return;
              undone = true;
              void (async () => {
                try {
                  await window.billflow!.trash!.restore("workOrder", [target.id]);
                  await refresh();
                  showToast(`Restored work order "${target.scope}" from Trash.`);
                } catch (err) {
                  showToast(
                    err instanceof Error
                      ? err.message
                      : "Could not restore work order from Trash.",
                    "error",
                  );
                }
              })();
            },
          },
        });
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : "Could not move work order to Trash.",
          "error",
        );
      } finally {
        setMovingToTrash(false);
      }
      return;
    }

    if (deletingVendor) {
      const target = deletingVendor;
      setMovingToTrash(true);
      try {
        await window.billflow.trash.move("vendor", [target.id]);
        await refresh();
        setDeletingVendor(null);
        let undone = false;
        pushToast(`Moved contractor "${target.name}" to Trash.`, {
          type: "success",
          durationMs: 6000,
          action: {
            label: "Undo",
            onClick: () => {
              if (undone) return;
              undone = true;
              void (async () => {
                try {
                  await window.billflow!.trash!.restore("vendor", [target.id]);
                  await refresh();
                  showToast(`Restored contractor "${target.name}" from Trash.`);
                } catch (err) {
                  showToast(
                    err instanceof Error
                      ? err.message
                      : "Could not restore contractor from Trash.",
                    "error",
                  );
                }
              })();
            },
          },
        });
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : "Could not move contractor to Trash.",
          "error",
        );
      } finally {
        setMovingToTrash(false);
      }
    }
  };

  // Handle task redirection deep link / query params from Sprint Board (/tasks)
  // Waits until DataProvider finishes loading so existing vendors & invoices match accurately.
  const voucherQueryKey = searchParams.toString();
  const handledVoucherQueryRef = useRef<string | null>(null);
  useEffect(() => {
    if (isLoading) return;
    if (handledVoucherQueryRef.current === voucherQueryKey) return;
    handledVoucherQueryRef.current = voucherQueryKey;
    const action = searchParams.get("action");
    if (action !== "create-voucher") return;

    const paramTaskId = searchParams.get("taskId") || "";
    const paramTaskTitle = searchParams.get("taskTitle") || "";
    const paramScope = searchParams.get("scope") || "";
    const paramInvoiceId = searchParams.get("invoiceId") || "";
    const paramClientId = searchParams.get("clientId") || "";
    const paramClientName = searchParams.get("clientName") || "";
    const paramDeliveryUrl = searchParams.get("deliveryUrl") || "";
    const paramCurrency =
      (searchParams.get("currency") as Currency) || activeCurrency || "LKR";
    const paramVendor = searchParams.get("vendor") || "";
    const paramBudget = searchParams.get("budget") || "";
    const inv = invoices.find((i) => i.id === paramInvoiceId);
    const activeVendors = vendors.filter((v) => !v.archivedAt);
    const matchedVendor = paramVendor
      ? activeVendors.find(
          (v) => v.name.toLowerCase() === paramVendor.trim().toLowerCase(),
        )
      : undefined;

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setWoTaskId(paramTaskId);
      setWoTaskTitle(paramTaskTitle);
      setWoScope(paramScope || paramTaskTitle);
      setWoInvoiceId(paramInvoiceId);
      setWoClientId(paramClientId);
      setWoClientName(paramClientName);
      setWoDeliveryUrl(paramDeliveryUrl);
      setWoCurrency(paramCurrency);

      if (paramBudget) {
        const num = parseFloat(paramBudget);
        setWoFee(Number.isFinite(num) && num > 0 ? String(num) : "");
      } else {
        setWoFee("");
      }

      if (paramVendor) {
        if (matchedVendor) {
          setWoVendorId(matchedVendor.id);
          setIsCreatingNewVendorInline(false);
        } else {
          setWoVendorId("__new__");
          setIsCreatingNewVendorInline(true);
          setNewVendorInlineName(paramVendor);
          setNewVendorInlineService(paramTaskTitle || "Outsourced Development");
        }
      } else if (activeVendors.length > 0) {
        setWoVendorId(activeVendors[0].id);
        setIsCreatingNewVendorInline(false);
      } else {
        setWoVendorId("__new__");
        setIsCreatingNewVendorInline(true);
      }

      setWoInvoiceCode(inv?.code || "");
      setActiveTab("work-orders");
      setWoFormErrors({});
      setIsWorkOrderModalOpen(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isLoading, voucherQueryKey, searchParams, activeCurrency, vendors, invoices]);

  const openNewWorkOrder = () => {
    if (tasks.length > 0 && !woTaskId) {
      const firstTask = tasks[0];
      setWoTaskId(firstTask.id);
      setWoTaskTitle(firstTask.title);
      setWoScope(firstTask.title);
      setWoInvoiceId(firstTask.invoiceId || "");
      setWoInvoiceCode(
        invoices.find((invoice) => invoice.id === firstTask.invoiceId)?.code ||
          "",
      );
      setWoClientId(firstTask.clientId || "");
      setWoClientName(firstTask.clientName || "");
      setWoDeliveryUrl(firstTask.deliveryUrl || "");
      setWoCurrency(
        (firstTask.currency as Currency) || activeCurrency || "LKR",
      );
    }
    if (vendors.some((vendor) => !vendor.archivedAt) && !woVendorId) {
      setWoVendorId(vendors.find((vendor) => !vendor.archivedAt)!.id);
      setIsCreatingNewVendorInline(false);
    } else if (!vendors.some((vendor) => !vendor.archivedAt)) {
      setWoVendorId("__new__");
      setIsCreatingNewVendorInline(true);
    }
    setWoFormErrors({});
    openWorkOrderModal();
  };
  useWorkspaceCommand("create", (target) => {
    if (target === "vendor") {
      setVendorFormErrors({});
      setIsVendorModalOpen(true);
    } else {
      openNewWorkOrder();
    }
    return true;
  });
  useWorkspaceCommand("order", (id) => {
    const order = workOrders.find((record) => record.id === id);
    if (!order) return false;
    setActiveTab("work-orders");
    setSelectedVendor(null);
    setSelectedWorkOrder(order);
    return true;
  });
  useWorkspaceCommand("vendor", (id) => {
    const vendor = vendors.find((record) => record.id === id);
    if (!vendor) return false;
    setActiveTab("vendors");
    setSelectedWorkOrder(null);
    setSelectedVendor(vendor);
    return true;
  });

  const exportVendorStatement = async (id: string) => {
    setIsExportingPdf(true);
    try {
      const result = await window.billflow?.vendors.exportStatement(id);
      if (result?.success) showToast("Vendor statement saved.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not export the vendor statement.",
        "error",
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Toggle vendor settlement status in local SQLite database
  const handleToggleVendorStatus = async (id: string) => {
    try {
      const current = vendors.find((v) => v.id === id);
      if (!current) return;
      const nextStatus = current.status === "PENDING" ? "PAID" : "PENDING";
      await setVendorStatus(id, nextStatus);
      showToast("Vendor settlement status updated");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to update vendor status";
      showToast(msg, "error");
    }
  };

  // Open review deliverable modal
  const handleOpenReviewModal = (wo: WorkOrderItem) => {
    const resolved = resolveDeliveryUrl(wo, { tasks, invoices, clients });
    setReviewingWorkOrder(wo);
    setReviewStatus(wo.status || "todo");
    setReviewDeliveryUrl(wo.deliveryUrl || resolved.url || "");
    setReviewNotes(wo.notes || "");
    setReviewUpdateTask(Boolean(wo.taskId));
  };

  // Submit handler for contractor work review and delivery
  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingWorkOrder) return;
    setIsSubmittingReview(true);
    try {
      const updated = await reviewWorkOrder({
        workOrderId: reviewingWorkOrder.id,
        status: reviewStatus,
        deliveryUrl: reviewDeliveryUrl.trim() || null,
        notes: reviewNotes.trim() || null,
        updateTask: reviewUpdateTask,
      });
      if (selectedWorkOrder?.id === updated.id) {
        setSelectedWorkOrder(updated);
      }
      showToast(
        reviewStatus === "done" && reviewUpdateTask
          ? "Deliverable accepted, work order completed, and original task updated."
          : "Contractor deliverable review saved.",
      );
      setReviewingWorkOrder(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save review";
      showToast(msg, "error");
    } finally {
      setIsSubmittingReview(false);
    }
  };

  /**
   * Exports a formal vector PDF voucher for the given work order using either
   * the template selected in the live preview sheet or Settings' default template,
   * then opens the generated PDF in the OS viewer.
   */
  const handleExportWorkOrderPdf = async (
    workOrderId: string,
    templateId?: InvoiceTemplateId,
  ): Promise<{ success: boolean; filePath?: string } | undefined> => {
    try {
      setIsExportingPdf(true);
      const res = await exportWorkOrderPdf(workOrderId, templateId);
      if (res?.filePath) {
        showToast("Work Order PDF Voucher generated successfully!");
        await openWorkOrderPdf(workOrderId, false);
        return { success: true, filePath: res.filePath };
      } else {
        if (typeof window !== "undefined") window.print();
        return { success: false };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to export PDF";
      showToast(msg, "error");
      return { success: false };
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Send Task to Contractor via WhatsApp (always linked to the vendor's mobile number with country code)
  const handleSendToWhatsApp = async (
    order: WorkOrderItem,
    target: WhatsAppTarget = "web",
  ) => {
    const linkedVendor = order.vendorId
      ? vendors.find((v) => v.id === order.vendorId)
      : undefined;
    const rawPhone = linkedVendor?.phone?.trim() || order.vendorPhone?.trim() || "";
    const normalizedPhone = normalizeWhatsAppPhone(rawPhone);
    if (!normalizedPhone || normalizedPhone.length < 7) {
      setWhatsappPromptPhone(rawPhone);
      setWhatsappPromptError("");
      setWhatsappPrompt({ order, target, vendor: linkedVendor });
      return;
    }

    const payload = createWhatsAppPayloadFromWorkOrder(
      { ...order, vendorPhone: `+${normalizedPhone}` },
      settings?.businessName,
    );
    try {
      await openMessageDraft(
        whatsAppDraft(
          normalizedPhone,
          buildContractorWhatsAppMessage(payload),
          target,
        ),
      );
      showToast(`WhatsApp draft opened for +${normalizedPhone}.`);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not open WhatsApp.",
        "error",
      );
    }
  };
  const handlePayableSms = async (order: WorkOrderItem) => {
    const message = `Hi ${order.vendorName || "there"}, here are the details for payable ${order.id.slice(-8).toUpperCase()}: ${order.scope}. Agreed fee ${formatCents(order.feeCents, order.currency)}. Remaining ${formatCents(remainingPayout(order), order.currency)}.`;
    try {
      await openMessageDraft(smsDraft(order.vendorPhone, message));
      showToast("SMS draft opened.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not open the SMS draft.",
        "error",
      );
    }
  };

  // Submit handler for adding a new client
  const handleAddClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    setClientFormErrors({});
    const errors: Record<string, string> = {};

    if (!clientName.trim()) {
      errors.name = "Client name cannot be blank or contain only spaces";
    }
    const emailError = validateClientEmail(clientEmail);
    if (emailError) errors.email = emailError;

    if (Object.keys(errors).length > 0) {
      setClientFormErrors(errors);
      requestAnimationFrame(() =>
        form
          .querySelector<HTMLInputElement>(errors.name ? '[name="name"]' : '[name="email"]')
          ?.focus(),
      );
      return;
    }
    if (!form.reportValidity()) return;

    setIsSubmittingClient(true);
    try {
      await createClient({
        name: clientName.trim(),
        category: clientCategory,
        contactPerson: clientContactPerson.trim() || clientName.trim(),
        contactRole: clientContactRole.trim() || undefined,
        email: clientEmail.trim(),
        phone: clientPhone.trim() || undefined,
        currency: clientCurrency,
        driveUrl: clientDriveUrl.trim() || undefined,
      });

      showToast("Saved client profile");
      setClientName("");
      setClientEmail("");
      setClientPhone("");
      setClientDriveUrl("");
      setClientFormErrors({});
      setIsClientModalOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save client";
      const emailError = getClientEmailError(msg);
      if (emailError) {
        setClientFormErrors({ email: emailError });
        requestAnimationFrame(() =>
          form.querySelector<HTMLInputElement>('[name="email"]')?.focus(),
        );
      } else {
        showToast(msg, "error");
      }
    } finally {
      setIsSubmittingClient(false);
    }
  };

  // Submit handler for adding a reusable vendor profile
  const handleAddVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setVendorFormErrors({});
    const errors: Record<string, string> = {};

    if (!vendorName.trim()) {
      errors.name = "Vendor name cannot be blank or contain only spaces";
    }
    if (!vendorService.trim()) {
      errors.service = "Primary service/specialty cannot be blank";
    }
    if (vendorEmail.trim() && !vendorEmail.includes("@")) {
      errors.email = "Email must contain an '@' sign (e.g. vendor@company.com)";
    }

    if (Object.keys(errors).length > 0) {
      setVendorFormErrors(errors);
      showToast("Please fix the form errors.", "error");
      return;
    }

    setIsSubmittingVendor(true);
    try {
      await createVendor({
        name: vendorName.trim(),
        service: vendorService.trim(),
        iconType: vendorIconType,
        email: vendorEmail.trim() || undefined,
        phone: vendorPhone.trim() || undefined,
        billingAddress: vendorAddress.trim() || null,
        paymentDetails: vendorPaymentDetails.trim() || null,
        photoData: vendorPhoto,
        notes: vendorNotes.trim() || undefined,
        balanceCents: 0,
        currentBalance: 0,
        status: "PENDING",
      });

      showToast("Saved reusable vendor profile");
      setVendorName("");
      setVendorService("");
      setVendorEmail("");
      setVendorPhone("");
      setVendorAddress("");
      setVendorPaymentDetails("");
      setVendorPhoto(null);
      setVendorNotes("");
      setVendorFormErrors({});
      setIsVendorModalOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save vendor";
      showToast(msg, "error");
    } finally {
      setIsSubmittingVendor(false);
    }
  };

  // Submit handler for creating a per-job Work Order
  const handleCreateWorkOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setWoFormErrors({});
    const errors: Record<string, string> = {};

    let targetVendorId = woVendorId;

    if (isCreatingNewVendorInline || targetVendorId === "__new__") {
      if (!newVendorInlineName.trim()) {
        errors.newVendorName = "Contractor name is required";
      }
      if (!newVendorInlineService.trim()) {
        errors.newVendorService = "Service description is required";
      }
      if (newVendorInlineEmail.trim() && !newVendorInlineEmail.includes("@")) {
        errors.newVendorEmail = "Valid email with '@' sign is required";
      }
    } else if (!targetVendorId) {
      errors.vendor = "Please select a subcontractor or create a new profile";
    }

    if (!woTaskId) {
      errors.task = "Source task is required to link this work order";
    }
    if (!woScope.trim()) {
      errors.scope = "Scope description cannot be blank";
    }

    const numFee = parseFloat(woFee);
    if (isNaN(numFee) || numFee < 0) {
      errors.fee = "Please enter a valid non-negative contractor fee";
    }

    const trimmedAdvance = woAdvanceAmount.trim();
    const numAdvance = trimmedAdvance ? parseFloat(trimmedAdvance) : 0;
    const feeCents = !isNaN(numFee) && numFee >= 0 ? Math.round(numFee * 100) : 0;
    const advanceCents =
      trimmedAdvance && !isNaN(numAdvance) ? Math.round(numAdvance * 100) : 0;
    if (trimmedAdvance && (isNaN(numAdvance) || numAdvance < 0)) {
      errors.advance = "Please enter a valid non-negative advance amount";
    } else if (advanceCents > feeCents) {
      errors.advance = "Advance payment cannot exceed the agreed contractor fee";
    }

    if (Object.keys(errors).length > 0) {
      setWoFormErrors(errors);
      showToast("Please fix the validation errors before saving.", "error");
      return;
    }

    setIsSubmittingWorkOrder(true);
    try {
      // 1. Create vendor profile if created inline, then immediately bind its ID so retries never duplicate it
      if (isCreatingNewVendorInline || targetVendorId === "__new__") {
        const createdV = await createVendor({
          name: newVendorInlineName.trim(),
          service: newVendorInlineService.trim(),
          iconType: newVendorInlineCategory,
          email: newVendorInlineEmail.trim() || undefined,
          phone: newVendorInlinePhone.trim() || undefined,
          paymentDetails: newVendorInlinePaymentDetails.trim() || null,
          balanceCents: 0,
          currentBalance: 0,
          status: "PENDING",
          linkedClientId: woClientId || undefined,
          linkedClientName: woClientName || undefined,
        });
        targetVendorId = createdV.id;
        setWoVendorId(createdV.id);
        setIsCreatingNewVendorInline(false);
      }

      // 2. Create persistent work order + optional initial advance atomically in SQLite
      await createWorkOrder({
        vendorId: targetVendorId,
        taskId: woTaskId,
        invoiceId: woInvoiceId || undefined,
        scope: woScope.trim(),
        feeCents,
        currency: woCurrency,
        dueDate: woDueDate.trim() || undefined,
        payoutDueDate: woPayoutDue || undefined,
        deliveryUrl: woDeliveryUrl.trim() || undefined,
        notes: woNotes.trim() || undefined,
        status: "todo",
        ...(advanceCents > 0
          ? {
              initialAdvanceCents: advanceCents,
              initialAdvancePaidAt: woAdvanceDate || localDateKey(),
            }
          : {}),
      });

      clearWorkOrderDraft();
      closeWorkOrderModal(false);
      showToast(
        advanceCents > 0
          ? "Work order created and advance payment recorded."
          : "Work order created and linked to task.",
      );

      // Reset work order form states
      setWoVendorId("");
      setIsCreatingNewVendorInline(false);
      setNewVendorInlineName("");
      setNewVendorInlineService("");
      setNewVendorInlineEmail("");
      setNewVendorInlinePhone("");
      setNewVendorInlinePaymentDetails("");
      setWoTaskId("");
      setWoTaskTitle("");
      setWoInvoiceId("");
      setWoInvoiceCode("");
      setWoClientId("");
      setWoClientName("");
      setWoScope("");
      setWoFee("");
      setWoAdvanceAmount("");
      setWoAdvanceDate(localDateKey());
      setWoDueDate("");
      setWoPayoutDue("");
      setWoDeliveryUrl("");
      setWoNotes("");
      setWoFormErrors({});
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to create work order";
      showToast(msg, "error");
    } finally {
      setIsSubmittingWorkOrder(false);
    }
  };

  // Render vector icon based on vendor category
  const renderVendorIcon = (type?: VendorItem["iconType"]) => {
    switch (type) {
      case "design":
        return <SlidersHorizontal className="text-text-body text-[13px]" />;
      case "devops":
        return <Code2 className="text-text-body text-[13px]" />;
      case "legal":
        return <FileText className="text-text-body text-[13px]" />;
      case "development":
      default:
        return <Code2 className="text-text-body text-[13px]" />;
    }
  };

  // Filter work orders
  const filteredWorkOrders = useMemo(() => {
    return workOrders.filter((wo) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        wo.scope.toLowerCase().includes(q) ||
        (wo.vendorName && wo.vendorName.toLowerCase().includes(q)) ||
        (wo.taskTitle && wo.taskTitle.toLowerCase().includes(q)) ||
        (wo.clientName && wo.clientName.toLowerCase().includes(q)) ||
        (wo.invoiceCode && wo.invoiceCode.toLowerCase().includes(q));

      const matchesStatus =
        statusFilter === "ALL" ? true : wo.payoutStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [workOrders, searchQuery, statusFilter]);

  // Filter vendors (deriving PAID/PENDING from linked work orders when present)
  const filteredVendors = useMemo(() => {
    return vendors.filter((v) => {
      if (Boolean(v.archivedAt) !== showArchivedVendors) return false;
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.service.toLowerCase().includes(q) ||
        (v.linkedClientName && v.linkedClientName.toLowerCase().includes(q));

      const linked = workOrders.filter((w) => w.vendorId === v.id);
      const effectiveStatus: "PENDING" | "PAID" =
        linked.length > 0
          ? linked.every((o) => remainingPayout(o) === 0)
            ? "PAID"
            : "PENDING"
          : v.status;

      const matchesStatus =
        statusFilter === "ALL" ? true : effectiveStatus === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [vendors, workOrders, searchQuery, statusFilter, showArchivedVendors]);

  return (
    <div className="workspace-page motion-page outsourcing-page-container">
      {/* Top Header */}
      <PageHeader title="Outsourcing">
        <div className="outsourcing-header-actions">
          <Button
            variant="secondary"
            title="Standalone Contractor Payable: Create an itemized payout voucher with line items, discounts, and payment links without needing a linked task."
            aria-describedby={
              headerTooltip?.kind === "payable"
                ? "outsourcing-header-tooltip"
                : undefined
            }
            onPointerEnter={(e) =>
              openHeaderTooltip("payable", e.currentTarget)
            }
            onMouseEnter={(e) => openHeaderTooltip("payable", e.currentTarget)}
            onPointerLeave={() => setHeaderTooltip(null)}
            onMouseLeave={() => setHeaderTooltip(null)}
            onFocus={(e) => openHeaderTooltip("payable", e.currentTarget)}
            onBlur={() => setHeaderTooltip(null)}
            onClick={() => {
              setHeaderTooltip(null);
              setActiveTab("work-orders");
              setPayableForm("new");
            }}
          >
            <Plus className="w-3.5 h-3.5" /> New Payable
          </Button>

          {/* New Work Order button (Primary) */}
          <Button
            variant="primary"
            type="button"
            title="Task-Linked Work Order: Delegate an active task from your Kanban board to a subcontractor with milestone due date and deliverable review tracking."
            aria-describedby={
              headerTooltip?.kind === "workorder"
                ? "outsourcing-header-tooltip"
                : undefined
            }
            onPointerEnter={(e) =>
              openHeaderTooltip("workorder", e.currentTarget)
            }
            onMouseEnter={(e) =>
              openHeaderTooltip("workorder", e.currentTarget)
            }
            onPointerLeave={() => setHeaderTooltip(null)}
            onMouseLeave={() => setHeaderTooltip(null)}
            onFocus={(e) => openHeaderTooltip("workorder", e.currentTarget)}
            onBlur={() => setHeaderTooltip(null)}
            onClick={() => {
              setHeaderTooltip(null);
              openNewWorkOrder();
            }}
          >
            <Plus className="text-[12px]" />
            <span>New Work Order</span>
          </Button>

          {/* Add Vendor Profile button */}
          <Button
            variant="secondary"
            type="button"
            onClick={() => {
              setVendorFormErrors({});
              setIsVendorModalOpen(true);
            }}
          >
            <UserPlus className="outsourcing-action-icon" />
            <span>Add Vendor</span>
          </Button>

          {/* Link Client button */}
          <Link href="/clients">
            <Button
              variant="secondary"
              type="button"
              title="Open Clients Directory"
            >
              <Users className="outsourcing-action-icon" />
              <span>Clients</span>
            </Button>
          </Link>
        </div>
      </PageHeader>

      {/* =====================================================================
          ZENTRA 3-CARD OUTSOURCING & PAYABLES BENTO HEADER ROW
         ===================================================================== */}
      <ReportingGuard>
        {(() => {
          const orders = reporting.workOrders;
          const committed = orders.reduce(
            (sum, order) => sum + order.feeCents,
            0,
          );
          const paid = orders.reduce(
            (sum, order) => sum + (order.payoutAmountCents ?? 0),
            0,
          );
          const pending = orders.reduce(
            (sum, order) => sum + remainingPayout(order),
            0,
          );
          const done = orders.filter((order) => order.status === "done").length;
          const money = (value: number) => formatCents(value, activeCurrency);
          return (
            <div className="kpi-strip grid grid-cols-1 lg:grid-cols-3 gap-3">
              <section className="ui-card kpi-strip-card">
                <h2>Subcontractor Payables</h2>
                <div>
                  <div className="summary-value">{money(committed)}</div>
                  <p className="summary-caption">
                    Agreed fees across {orders.length} work orders ·{" "}
                    {activeCurrency}
                  </p>
                </div>
                <DataBreakdown
                  label="Contractor fee settlement"
                  total={committed}
                  rows={[
                    {
                      label: "Paid out",
                      value: paid,
                      display: money(paid),
                      tone: "green",
                    },
                    {
                      label: "Still payable",
                      value: pending,
                      display: money(pending),
                      tone: "pink",
                    },
                  ]}
                />
              </section>
              <section className="ui-card kpi-strip-card">
                <h2>Contractor Delivery</h2>
                <div>
                  <div className="summary-value">
                    {done}/{orders.length}
                  </div>
                  <p className="summary-caption">
                    Completed work orders · payouts tracked separately
                  </p>
                </div>
                <DataBreakdown
                  label="Work order delivery status"
                  total={orders.length}
                  rows={[
                    {
                      label: "In delivery or review",
                      value: orders.length - done,
                      display: `${orders.length - done} orders`,
                    },
                    {
                      label: "Complete",
                      value: done,
                      display: `${done} orders`,
                      tone: "green",
                    },
                  ]}
                />
              </section>
              <section className="ui-card kpi-strip-card">
                <div>
                  <h2>Scheduled Contractor Fees</h2>
                  <p className="summary-caption">
                    Agreed fees by contractor due month
                  </p>
                </div>
                <MonthlyBars
                  label="Fees due · last six months"
                  formatValue={money}
                  points={recentMonths().map((month) => ({
                    ...month,
                    value: orders
                      .filter((order) =>
                        (order.dueDate || order.payoutDueDate)?.startsWith(
                          month.key,
                        ),
                      )
                      .reduce((sum, order) => sum + order.feeCents, 0),
                  }))}
                />
              </section>
            </div>
          );
        })()}
      </ReportingGuard>

      {/* Main Directory & Payables Card */}
      <div className="ui-card vendor-directory-card">
        {/* Section Header with Tab Switcher */}
        <div className="vendor-directory-header">
          <div className="space-y-1">
            {/* View Switcher Tabs */}
            <div className="ui-segmented ui-segmented--compact" role="group" aria-label="Outsourcing section">
              {(
                [
                  {
                    id: "work-orders",
                    label: `Payable Work Orders (${workOrders.length})`,
                  },
                  {
                    id: "vendors",
                    label: `Vendor Directory (${vendors.filter((v) => !v.archivedAt).length})`,
                  },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    aria-pressed={isActive}
                    data-has-pill="true"
                  >
                    {isActive && (
                      <m.span
                        layoutId="outsourcing-main-tab-pill"
                        transition={SPRING_NAV_GLIDE}
                        className="ui-segmented-pill"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="vendor-directory-subtitle">
              {activeTab === "work-orders"
                ? "Track contractor delivery and payments separately."
                : "Reusable profiles for independent contractors, development partners, and design agencies."}
            </p>
          </div>

          {/* Search and status filters */}
          <div className="vendor-controls-group">
            <div className="vendor-search-wrapper">
              <Search className="vendor-search-icon" />
              <input
                type="text"
                placeholder={
                  activeTab === "work-orders"
                    ? "Search work orders..."
                    : "Search vendors..."
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="vendor-search-input"
              />
            </div>

            {activeTab === "vendors" && (
              <button
                type="button"
                className="zentra-control-pill"
                onClick={() => setShowArchivedVendors(!showArchivedVendors)}
              >
                {showArchivedVendors ? "Active vendors" : "Archived vendors"}
              </button>
            )}

            <div className="ui-segmented ui-segmented--compact" role="group" aria-label="Payout status filter">
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "PENDING", label: "Pending" },
                  { id: "PAID", label: "Paid" },
                ] as const
              ).map((item) => {
                const isActive = statusFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setStatusFilter(item.id)}
                    aria-pressed={isActive}
                    data-has-pill="true"
                  >
                    {isActive && (
                      <m.span
                        layoutId="outsourcing-status-pill"
                        transition={SPRING_NAV_GLIDE}
                        className="ui-segmented-pill"
                      />
                    )}
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className="record-list-body">
          {activeTab === "work-orders" ? (
            /* TAB 1: WORK ORDERS */
            filteredWorkOrders.length === 0 ? (
              <EmptyState
                title={
                  workOrders.length === 0
                    ? "No payable work orders recorded"
                    : "No matching work orders found"
                }
                description={
                  workOrders.length === 0
                    ? "Outsource deliverables from sprint tasks or create a work order linking a subcontractor to a client invoice."
                    : "Try adjusting your search query or status filter."
                }
              >
                {workOrders.length === 0 && (
                  <div className="mt-4 flex items-center justify-center gap-2">
                    <Button
                      variant="primary"
                      onClick={() => {
                        setWoFormErrors({});
                        openNewWorkOrder();
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Work Order</span>
                    </Button>
                  </div>
                )}
              </EmptyState>
            ) : (
              <div className="record-table-scroll">
                <table className="record-table work-order-table">
                  <caption className="sr-only">
                    Payable work orders, delivery progress and contractor
                    payments
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Work order</th>
                      <th scope="col">Delivery</th>
                      <th scope="col">Due date</th>
                      <th scope="col" className="record-align-right">
                        Contractor fee
                      </th>
                      <th scope="col">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredWorkOrders.map((wo, idx) => {
                      const resolved = resolveDeliveryUrl(wo, {
                        tasks,
                        invoices,
                        clients,
                      });
                      return (
                        <m.tr
                          key={wo.id}
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={listRowTransition(idx, reducedMotion)}
                        >
                          <td className="work-order-scope">
                            <div className="record-identity">
                              <div className="record-avatar">
                                {renderVendorIcon(wo.vendorIconType)}
                              </div>
                              <div className="min-w-0">
                                <p
                                  className="record-title"
                                  title={wo.notes || wo.scope}
                                >
                                  {wo.scope}
                                </p>
                                <p className="record-secondary">
                                  {wo.vendorName}
                                </p>
                                {(wo.invoiceCode || wo.clientName) && (
                                  <p className="record-meta">
                                    {[wo.invoiceCode, wo.clientName]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </p>
                                )}
                                {resolved.hasLink && (
                                  <button
                                    type="button"
                                    className="record-link"
                                    onClick={(e) =>
                                      openExternalLink(resolved.formattedUrl, e)
                                    }
                                    title={`${resolved.label}: ${resolved.url}`}
                                  >
                                    {resolved.label}
                                    <ExternalLink className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <span
                              className="record-status"
                              data-status={wo.status || "todo"}
                            >
                              <span
                                className="record-status-dot"
                                aria-hidden="true"
                              />
                              {wo.status === "in-progress"
                                ? "In progress"
                                : wo.status === "review"
                                  ? "In review"
                                  : wo.status === "done"
                                    ? "Completed"
                                    : "Assigned"}
                            </span>
                          </td>
                          <td className="record-date">
                            {(() => {
                              const rawDate = wo.dueDate || wo.payoutDueDate;
                              if (!rawDate) return "No due date";
                              const isoMatch = rawDate.match(/^(\d{4}-\d{2}-\d{2})/);
                              if (!isoMatch) return rawDate;
                              const parsed = new Date(`${isoMatch[1]}T12:00:00`);
                              return Number.isNaN(parsed.getTime())
                                ? rawDate
                                : parsed.toLocaleDateString("en-US", {
                                    month: "short",
                                    day: "numeric",
                                    year: "numeric",
                                  });
                            })()}
                          </td>
                          <td className="record-align-right">
                            <strong className="record-amount">
                              <ReportedMoney
                                cents={wo.feeCents}
                                currency={wo.currency}
                              />
                            </strong>
                            <button
                              type="button"
                              className="record-settlement ml-auto block text-right leading-snug"
                              data-paid={wo.payoutStatus === "PAID"}
                              onClick={() => setSelectedWorkOrder(wo)}
                              title="View contractor payments and receipts"
                            >
                              {wo.payoutStatus === "PAID" ? (
                                "Paid in full"
                              ) : (wo.payoutAmountCents ?? 0) > 0 ? (
                                <span className="inline-flex flex-col items-end tabular-nums">
                                  <span className="whitespace-nowrap">
                                    Advance paid:{" "}
                                    {formatCents(
                                      wo.payoutAmountCents ?? 0,
                                      wo.currency,
                                    )}
                                  </span>
                                  <span className="whitespace-nowrap opacity-80">
                                    Left:{" "}
                                    {formatCents(
                                      remainingPayout(wo),
                                      wo.currency,
                                    )}
                                  </span>
                                </span>
                              ) : (
                                "Payment pending"
                              )}
                            </button>
                          </td>
                          <td>
                            <div className="record-actions">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleSendToWhatsApp(wo)}
                                title={(() => {
                                  const dirPhone = wo.vendorId
                                    ? vendors.find((v) => v.id === wo.vendorId)
                                        ?.phone
                                    : undefined;
                                  const normalized = normalizeWhatsAppPhone(
                                    dirPhone || wo.vendorPhone,
                                  );
                                  return normalized
                                    ? `Send task to ${wo.vendorName || "contractor"} (+${normalized}) on WhatsApp`
                                    : `Add mobile number with country code for ${wo.vendorName || "contractor"} to send on WhatsApp`;
                                })()}
                                className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                              >
                                <MessageCircle className="w-4 h-4" />
                              </Button>
                              {wo.payoutStatus !== "PAID" && (
                                <Button
                                  variant="secondary"
                                  size="small"
                                  onClick={() => openQuickPayModal(wo)}
                                  title={
                                    (wo.payoutAmountCents ?? 0) > 0
                                      ? `Record remaining payout for ${wo.scope}`
                                      : `Record advance payment to ${wo.vendorName || "vendor"}`
                                  }
                                >
                                  {(wo.payoutAmountCents ?? 0) > 0
                                    ? "Pay Balance"
                                    : "Pay Advance"}
                                </Button>
                              )}
                              <Button
                                variant="secondary"
                                size="small"
                                onClick={() => handleOpenReviewModal(wo)}
                                title={`Review ${wo.scope}`}
                              >
                                Review
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setSelectedWorkOrder(wo)}
                                title={`View voucher for ${wo.scope}`}
                              >
                                <FileText className="w-4 h-4" />
                              </Button>
                              {isElectron && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => {
                                    setDeletingVendor(null);
                                    setDeletingWorkOrder(wo);
                                  }}
                                  title={`Move work order "${wo.scope}" to Trash`}
                                >
                                  <Trash2 className="w-4 h-4 text-content-rose-500" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </m.tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : /* TAB 2: REUSABLE VENDOR DIRECTORY */
          filteredVendors.length === 0 ? (
            <EmptyState
              title={
                !vendors.some((vendor) => !vendor.archivedAt)
                  ? "No vendor profiles registered"
                  : "No matching vendors found"
              }
              description={
                !vendors.some((vendor) => !vendor.archivedAt)
                  ? "Add reusable profiles for contractors and agencies you collaborate with."
                  : "Try adjusting your search query or status filter."
              }
            >
              {!vendors.some((vendor) => !vendor.archivedAt) && (
                <div className="mt-4 flex items-center justify-center gap-2">
                  <Button
                    variant="primary"
                    onClick={() => {
                      setVendorFormErrors({});
                      setIsVendorModalOpen(true);
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add First Vendor</span>
                  </Button>
                </div>
              )}
            </EmptyState>
          ) : (
            filteredVendors.map((vendor, idx) => {
              const linkedOrders = workOrders.filter(
                (w) => w.vendorId === vendor.id,
              );
              const totalsByCurrency = new Map<
                string,
                { agreed: number; paid: number; remaining: number }
              >();
              for (const order of linkedOrders) {
                const entry = totalsByCurrency.get(order.currency) ?? {
                  agreed: 0,
                  paid: 0,
                  remaining: 0,
                };
                const rem = remainingPayout(order);
                entry.agreed += order.feeCents;
                entry.paid += order.payoutAmountCents ?? 0;
                entry.remaining += rem;
                totalsByCurrency.set(order.currency, entry);
              }
              const currencySummaries = [...totalsByCurrency.entries()].sort(
                ([a], [b]) => a.localeCompare(b),
              );
              return (
                <m.div
                  key={vendor.id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={listRowTransition(idx, reducedMotion)}
                  className="vendor-list-row"
                >
                  <div className="vendor-info-group">
                    <div className="vendor-avatar-icon">
                      {vendor.photoData ? (
                        <Image
                          unoptimized
                          src={vendor.photoData}
                          alt=""
                          width={36}
                          height={36}
                          className="size-full rounded-[inherit] object-cover"
                        />
                      ) : (
                        renderVendorIcon(vendor.iconType)
                      )}
                    </div>
                    <div>
                      <div className="vendor-name-row">
                        <h3 className="vendor-name-heading">{vendor.name}</h3>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab("work-orders");
                            setSearchQuery(vendor.name);
                          }}
                          title={`View ${linkedOrders.length} linked project${linkedOrders.length === 1 ? "" : "s"} for ${vendor.name}`}
                          className="record-count hover:underline cursor-pointer"
                        >
                          {linkedOrders.length}{" "}
                          {linkedOrders.length === 1 ? "project" : "projects"}
                        </button>
                      </div>
                      <p className="vendor-service-desc">{vendor.service}</p>
                      <div className="text-[11px] text-content-neutral-400 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        {vendor.email && <span>Email: {vendor.email}</span>}
                        {vendor.phone && <span>Phone: {vendor.phone}</span>}
                        {vendor.paymentDetails && (
                          <span
                            className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium"
                            title={vendor.paymentDetails}
                          >
                            Payment details saved
                          </span>
                        )}
                      </div>
                      {currencySummaries.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] tabular-nums">
                          {currencySummaries.map(([curr, totals]) => (
                            <span
                              key={curr}
                              className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-line-neutral-200 bg-surface-neutral-50 px-2 py-0.5"
                            >
                              <span className="text-content-neutral-500">
                                Total:{" "}
                                <strong className="font-mono text-content-neutral-900">
                                  {formatCents(totals.agreed, curr)}
                                </strong>
                              </span>
                              <span className="text-content-neutral-300">·</span>
                              <span className="text-content-neutral-500">
                                Paid:{" "}
                                <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                                  {formatCents(totals.paid, curr)}
                                </strong>
                              </span>
                              <span className="text-content-neutral-300">·</span>
                              <span className="text-content-neutral-500">
                                To pay:{" "}
                                <strong
                                  className={
                                    totals.remaining > 0
                                      ? "font-mono text-amber-700 dark:text-amber-400"
                                      : "font-mono text-emerald-700 dark:text-emerald-400"
                                  }
                                >
                                  {totals.remaining > 0
                                    ? formatCents(totals.remaining, curr)
                                    : "Settled"}
                                </strong>
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="vendor-actions-group">
                    <Button
                      variant="secondary"
                      size="small"
                      type="button"
                      onClick={() => setEditingVendor(vendor)}
                      title={`Edit details for ${vendor.name}`}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      size="small"
                      type="button"
                      onClick={async () => {
                        try {
                          await window.billflow?.workspace?.archive?.(
                            "vendors",
                            vendor.id,
                            !vendor.archivedAt,
                          );
                          await refresh();
                        } catch (failure) {
                          showToast(
                            failure instanceof Error
                              ? failure.message
                              : "Could not update vendor.",
                            "error",
                          );
                        }
                      }}
                    >
                      {vendor.archivedAt ? "Restore" : "Archive"}
                    </Button>
                    {!vendor.archivedAt && (
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() => {
                          setWoVendorId(vendor.id);
                          setIsCreatingNewVendorInline(false);
                          setWoFormErrors({});
                          openWorkOrderModal();
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Work Order</span>
                      </Button>
                    )}

                    {(() => {
                      const hasLinkedOrders = linkedOrders.length > 0;
                      const effectiveVendorStatus: "PENDING" | "PAID" =
                        hasLinkedOrders
                          ? linkedOrders.every((o) => remainingPayout(o) === 0)
                            ? "PAID"
                            : "PENDING"
                          : vendor.status;
                      if (hasLinkedOrders) {
                        return (
                          <span
                            title="Calculated automatically from linked work order payments"
                            className="record-status cursor-default"
                            data-status={effectiveVendorStatus.toLowerCase()}
                          >
                            <span
                              className="record-status-dot"
                              aria-hidden="true"
                            />
                            <span>
                              {effectiveVendorStatus === "PAID"
                                ? "Paid"
                                : "Pending"}
                            </span>
                          </span>
                        );
                      }
                      return (
                        <button
                          type="button"
                          onClick={() => handleToggleVendorStatus(vendor.id)}
                          title="Click to toggle status"
                          className="record-status"
                          data-status={effectiveVendorStatus.toLowerCase()}
                        >
                          <span
                            className="record-status-dot"
                            aria-hidden="true"
                          />
                          <span>
                            {effectiveVendorStatus === "PAID"
                              ? "Paid"
                              : "Pending"}
                          </span>
                        </button>
                      );
                    })()}

                    <Button
                      variant="secondary"
                      size="icon"
                      type="button"
                      onClick={() => setSelectedVendor(vendor)}
                      title="View Vendor Statement"
                      className="shrink-0"
                    >
                      <Download className="text-[11px]" />
                    </Button>
                    {isElectron && (
                      <Button
                        variant="secondary"
                        size="icon"
                        type="button"
                        onClick={() => {
                          setDeletingWorkOrder(null);
                          setDeletingVendor(vendor);
                        }}
                        title={`Move "${vendor.name}" to Trash`}
                        className="shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-content-rose-500" />
                      </Button>
                    )}
                  </div>
                </m.div>
              );
            })
          )}
        </div>
      </div>

      <MotionPresence>
        {payableForm && (
          <PayableForm
            order={payableForm === "new" ? undefined : payableForm}
            onClose={() => setPayableForm(null)}
            onSave={(order) => {
              setPayableForm(null);
              setSelectedWorkOrder(order);
              showToast("Payable saved.");
            }}
          />
        )}
      </MotionPresence>
      <MotionPresence>
        {editingVendor && (
          <Dialog width={620} onClose={() => setEditingVendor(null)}>
            <form
              className="app-dialog-form"
              onSubmit={async (event) => {
                event.preventDefault();
                if (!editingVendor.name.trim()) {
                  showToast("Vendor name cannot be blank.", "error");
                  return;
                }
                if (!editingVendor.service.trim()) {
                  showToast("Primary service cannot be blank.", "error");
                  return;
                }
                try {
                  const vendor = await updateVendor(editingVendor.id, {
                    name: editingVendor.name.trim(),
                    service: editingVendor.service.trim(),
                    iconType: editingVendor.iconType,
                    email: editingVendor.email?.trim() || null,
                    phone: editingVendor.phone?.trim() || null,
                    billingAddress: editingVendor.billingAddress?.trim() || null,
                    paymentDetails: editingVendor.paymentDetails?.trim() || null,
                    notes: editingVendor.notes?.trim() || null,
                    photoData: editingVendor.photoData ?? null,
                  });
                  if (selectedVendor?.id === vendor.id) {
                    setSelectedVendor(vendor);
                  }
                  setEditingVendor(null);
                  showToast("Vendor details saved.");
                } catch (error) {
                  showToast(
                    error instanceof Error
                      ? error.message
                      : "Could not update the vendor.",
                    "error",
                  );
                }
              }}
            >
              <div className="app-dialog-header">
                <h3>Edit vendor details</h3>
              </div>
              <div className="app-dialog-body">
                <div className="app-dialog-section space-y-3 p-5">
                  <label className="block space-y-1 text-xs">
                    <span>
                      Vendor / Contractor Name{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      className="ui-field w-full"
                      value={editingVendor.name}
                      onChange={(event) =>
                        setEditingVendor({
                          ...editingVendor,
                          name: event.target.value,
                        })
                      }
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs">
                      <span>
                        Primary Service / Specialty{" "}
                        <span className="text-content-rose-500 font-bold">*</span>
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={160}
                        className="ui-field w-full"
                        value={editingVendor.service}
                        onChange={(event) =>
                          setEditingVendor({
                            ...editingVendor,
                            service: event.target.value,
                          })
                        }
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span>Category</span>
                      <select
                        className="ui-field w-full"
                        value={editingVendor.iconType}
                        onChange={(event) =>
                          setEditingVendor({
                            ...editingVendor,
                            iconType: event.target
                              .value as VendorItem["iconType"],
                          })
                        }
                      >
                        <option value="development">Software Development</option>
                        <option value="design">UI/UX Design</option>
                        <option value="devops">DevOps &amp; Cloud</option>
                        <option value="legal">Legal &amp; Compliance</option>
                      </select>
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs">
                      <span>Contractor Email</span>
                      <input
                        type="email"
                        maxLength={120}
                        placeholder="vendor@company.com"
                        className="ui-field w-full"
                        value={editingVendor.email || ""}
                        onChange={(event) =>
                          setEditingVendor({
                            ...editingVendor,
                            email: event.target.value,
                          })
                        }
                      />
                    </label>
                    <PhoneField
                      label="Vendor phone"
                      value={editingVendor.phone || ""}
                      onChange={(phone) =>
                        setEditingVendor({ ...editingVendor, phone })
                      }
                    />
                  </div>
                  <label className="block space-y-1 text-xs">
                    <span>Billing address</span>
                    <textarea
                      className="ui-field w-full"
                      rows={2}
                      maxLength={1000}
                      value={editingVendor.billingAddress || ""}
                      onChange={(event) =>
                        setEditingVendor({
                          ...editingVendor,
                          billingAddress: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span>Payment / Bank Details</span>
                    <textarea
                      className="ui-field w-full"
                      rows={3}
                      maxLength={2000}
                      placeholder="Bank name, account number, branch, SWIFT/IBAN, Wise or PayPal..."
                      value={editingVendor.paymentDetails || ""}
                      onChange={(event) =>
                        setEditingVendor({
                          ...editingVendor,
                          paymentDetails: event.target.value,
                        })
                      }
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span>Notes &amp; Capabilities</span>
                    <textarea
                      className="ui-field w-full"
                      rows={2}
                      maxLength={1000}
                      value={editingVendor.notes || ""}
                      onChange={(event) =>
                        setEditingVendor({
                          ...editingVendor,
                          notes: event.target.value,
                        })
                      }
                    />
                  </label>
                  <ImageUpload
                    label="Vendor photo"
                    value={editingVendor.photoData}
                    onChange={(photoData) =>
                      setEditingVendor({ ...editingVendor, photoData })
                    }
                  />
                </div>
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  onClick={() => setEditingVendor(null)}
                >
                  Cancel
                </Button>
                <Button variant="primary" type="submit">
                  Save vendor
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* Payable or vendor details */}
      <MotionPresence>
        {!payableForm &&
          !editingVendor &&
          (selectedWorkOrder || selectedVendor) && (
            <Dialog
              width={690}
              onClose={() => {
                setSelectedWorkOrder(null);
                setSelectedVendor(null);
              }}
            >
              <div className="app-dialog-header">
                <div className="flex items-center gap-2">
                  <GitFork className="w-4 h-4 text-accent" />
                  <h3 className="outsourcing-modal-title">
                    {selectedWorkOrder
                      ? selectedWorkOrder.taskId
                        ? "Payable Work Order Voucher"
                        : "Vendor Payable"
                      : "Vendor Statement Voucher"}
                  </h3>
                </div>
              </div>
              <div className="app-dialog-body">
                <div className="app-dialog-section outsourcing-modal-body space-y-4 p-6 text-xs">
                  {selectedWorkOrder &&
                    (() => {
                      const order = selectedWorkOrder;
                      const delivery = resolveDeliveryUrl(order, {
                        tasks,
                        invoices,
                        clients,
                      });
                      const workStatus = {
                        todo: "Assigned",
                        "in-progress": "In progress",
                        review: "Under review",
                        done: "Completed",
                      }[order.status];
                      return (
                        <>
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-mono text-content-neutral-500">
                                VND-INV-{order.id.slice(-8).toUpperCase()}
                              </p>
                              <p className="text-base font-semibold text-content-neutral-950">
                                {order.scope}
                              </p>
                              <p className="mt-1 text-content-neutral-600">
                                {order.vendorName}
                              </p>
                            </div>
                            <span
                              className="record-status"
                              data-status={(
                                order.payoutStatus || "PENDING"
                              ).toLowerCase()}
                            >
                              <span
                                className="record-status-dot"
                                aria-hidden="true"
                              />
                              {order.payoutStatus === "PAID"
                                ? "Paid"
                                : (order.payoutAmountCents ?? 0) > 0
                                  ? "Advance paid"
                                  : "Pending"}
                            </span>
                          </div>

                          {(order.invoiceId ||
                            order.dueDate ||
                            delivery.hasLink) && (
                            <dl className="space-y-2 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3">
                              {order.invoiceId && (
                                <div className="flex justify-between gap-2">
                                  <dt>Parent client invoice</dt>
                                  <dd>
                                    {order.invoiceCode} · {order.clientName}
                                  </dd>
                                </div>
                              )}
                              {order.taskId && (
                                <div className="flex justify-between gap-2">
                                  <dt>Linked deliverable</dt>
                                  <dd>{order.taskTitle}</dd>
                                </div>
                              )}
                              {order.dueDate && (
                                <div className="flex justify-between gap-2">
                                  <dt>Agreed delivery date</dt>
                                  <dd>{order.dueDate}</dd>
                                </div>
                              )}
                              {delivery.hasLink && (
                                <div className="flex justify-between gap-2">
                                  <dt>{delivery.label}</dt>
                                  <dd>
                                    <button
                                      type="button"
                                      className="text-accent underline"
                                      onClick={(event) =>
                                        openExternalLink(
                                          delivery.formattedUrl,
                                          event,
                                        )
                                      }
                                    >
                                      Open URL
                                    </button>
                                  </dd>
                                </div>
                              )}
                            </dl>
                          )}

                          <div className="space-y-2 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span>Work status</span>
                              <span
                                className="record-status"
                                data-status={order.status}
                              >
                                <span
                                  className="record-status-dot"
                                  aria-hidden="true"
                                />
                                {workStatus}
                              </span>
                            </div>
                            {order.completedAt && (
                              <p>Completed {order.completedAt.slice(0, 10)}</p>
                            )}
                            {order.notes && (
                              <p className="whitespace-pre-wrap">
                                {order.notes}
                              </p>
                            )}
                            <Button
                              variant="secondary"
                              size="small"
                              onClick={() => {
                                setSelectedWorkOrder(null);
                                handleOpenReviewModal(order);
                              }}
                            >
                              <FileCheck className="w-3.5 h-3.5" />
                              {order.taskId
                                ? "Review & sync deliverable"
                                : "Update work status"}
                            </Button>
                          </div>

                          {order.items?.length ? (
                            <div className="space-y-2 rounded-xl border border-line-neutral-200 p-3">
                              <table className="w-full text-left text-xs">
                                <caption className="mb-2 text-left font-semibold">
                                  Payable items
                                </caption>
                                <thead>
                                  <tr>
                                    <th scope="col">Item</th>
                                    <th scope="col" className="text-right">
                                      Quantity
                                    </th>
                                    <th scope="col" className="text-right">
                                      Unit price
                                    </th>
                                    <th scope="col" className="text-right">
                                      Total
                                    </th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {order.items.map((item, index) => (
                                    <tr
                                      key={index}
                                      className="border-t border-line-neutral-200"
                                    >
                                      <td className="py-2">
                                        {item.description}
                                      </td>
                                      <td className="text-right">
                                        {item.quantity}
                                      </td>
                                      <td className="text-right tabular-nums">
                                        {formatCents(
                                          item.unitPriceCents,
                                          order.currency,
                                        )}
                                      </td>
                                      <td className="text-right tabular-nums">
                                        {formatCents(
                                          item.unitPriceCents * item.quantity,
                                          order.currency,
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                              {Boolean(order.discountCents) && (
                                <p className="text-right">
                                  Discount{" "}
                                  {formatCents(
                                    order.discountCents ?? 0,
                                    order.currency,
                                  )}
                                </p>
                              )}
                            </div>
                          ) : null}
                          <div className="flex items-center justify-between rounded-xl border border-line-purple-200 bg-surface-purple-50/50 p-3">
                            <span className="font-medium text-content-purple-900">
                              Agreed fee
                            </span>
                            <span className="font-mono font-semibold text-content-purple-900">
                              {formatCents(order.feeCents, order.currency)}
                            </span>
                          </div>
                          {order.vendorBillingAddress && (
                            <p className="whitespace-pre-line">
                              <strong>Billing address</strong>
                              <br />
                              {order.vendorBillingAddress}
                            </p>
                          )}
                          {order.vendorPaymentDetails ? (
                            <div className="space-y-1.5 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3">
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
                                        order.vendorPaymentDetails || "",
                                      );
                                      showToast("Copied vendor payment details");
                                    } catch {
                                      showToast(
                                        "Could not copy payment details",
                                        "error",
                                      );
                                    }
                                  }}
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  Copy
                                </Button>
                              </div>
                              <p className="whitespace-pre-line text-content-neutral-700 font-mono text-[11.5px]">
                                {order.vendorPaymentDetails}
                              </p>
                            </div>
                          ) : order.vendorId &&
                            vendors.some((item) => item.id === order.vendorId) ? (
                            <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-line-neutral-300 px-3 py-2 text-content-neutral-500">
                              <span>
                                No payment / bank details saved for this vendor.
                              </span>
                              <Button
                                variant="ghost"
                                size="small"
                                type="button"
                                onClick={() => {
                                  const v = vendors.find(
                                    (item) => item.id === order.vendorId,
                                  );
                                  if (v) {
                                    setSelectedWorkOrder(null);
                                    setEditingVendor(v);
                                  }
                                }}
                              >
                                Add details
                              </Button>
                            </div>
                          ) : null}
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="secondary"
                              size="small"
                              onClick={() => setPayableForm(order)}
                            >
                              Edit payable
                            </Button>
                            <Button
                              variant="secondary"
                              size="small"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(
                                    formatWorkOrderPaymentSummary(
                                      order,
                                      settings,
                                    ),
                                  );
                                  showToast("Copied work order summary");
                                } catch {
                                  showToast("Could not copy summary", "error");
                                }
                              }}
                            >
                              <Copy className="w-3.5 h-3.5" />
                              Copy summary
                            </Button>
                            {order.paypalUrl && (
                              <Button
                                variant="secondary"
                                size="small"
                                onClick={() =>
                                  openExternalLink(order.paypalUrl)
                                }
                              >
                                Open PayPal
                              </Button>
                            )}
                            {order.stripeUrl && (
                              <Button
                                variant="secondary"
                                size="small"
                                onClick={() =>
                                  openExternalLink(order.stripeUrl)
                                }
                              >
                                Open Stripe
                              </Button>
                            )}
                          </div>
                          <PayoutLedger
                            key={order.id}
                            order={order}
                            onChange={setSelectedWorkOrder}
                          />
                        </>
                      );
                    })()}

                  {selectedVendor &&
                    (() => {
                      const vendor = selectedVendor;
                      const orders = workOrders.filter(
                        (order) => order.vendorId === vendor.id,
                      );
                      return (
                        <>
                          <div className="flex items-center gap-3">
                            {vendor.photoData && (
                              <Image
                                unoptimized
                                src={vendor.photoData}
                                alt=""
                                width={44}
                                height={44}
                                className="size-11 rounded-lg object-cover"
                              />
                            )}
                            <div>
                              <p className="text-base font-semibold text-content-neutral-950">
                                {vendor.name}
                              </p>
                              <p className="text-content-neutral-600">
                                {vendor.service}
                              </p>
                              {vendor.email && (
                                <p className="text-content-neutral-600">
                                  {vendor.email}
                                </p>
                              )}
                            </div>
                          </div>
                          {vendor.billingAddress && (
                            <p className="whitespace-pre-line">
                              <strong>Billing address</strong>
                              <br />
                              {vendor.billingAddress}
                            </p>
                          )}
                          {vendor.paymentDetails && (
                            <div className="space-y-1.5 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-content-neutral-900">
                                  Payment / Bank Details
                                </span>
                                <Button
                                  variant="ghost"
                                  size="small"
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(
                                        vendor.paymentDetails || "",
                                      );
                                      showToast("Copied vendor payment details");
                                    } catch {
                                      showToast(
                                        "Could not copy payment details",
                                        "error",
                                      );
                                    }
                                  }}
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                  Copy
                                </Button>
                              </div>
                              <p className="whitespace-pre-line text-content-neutral-700 font-mono text-[11.5px]">
                                {vendor.paymentDetails}
                              </p>
                            </div>
                          )}
                          <Button
                            variant="secondary"
                            size="small"
                            onClick={() => setEditingVendor(vendor)}
                          >
                            Edit vendor contact &amp; payment
                          </Button>
                          <div className="space-y-2 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="font-semibold">
                                Projects &amp; payout summary ({orders.length}{" "}
                                {orders.length === 1 ? "project" : "projects"})
                              </h4>
                              {orders.length > 0 && (
                                <button
                                  type="button"
                                  className="text-[11px] font-medium text-accent hover:underline"
                                  onClick={() => {
                                    setSelectedVendor(null);
                                    setActiveTab("work-orders");
                                    setSearchQuery(vendor.name);
                                  }}
                                >
                                  View in Work Orders
                                </button>
                              )}
                            </div>
                            {(() => {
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
                              return [...byCurrency.entries()]
                                .sort(([a], [b]) => a.localeCompare(b))
                                .map(([currency, totals]) => (
                                  <div
                                    key={currency}
                                    className="grid grid-cols-3 gap-2 rounded-lg border border-line-neutral-200 bg-surface px-2.5 py-2 tabular-nums"
                                  >
                                    <div>
                                      <p className="text-[10.5px] text-content-neutral-500">
                                        Total agreed ({currency})
                                      </p>
                                      <p className="font-mono font-semibold text-content-neutral-900">
                                        {formatCents(totals.agreed, currency)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10.5px] text-content-neutral-500">
                                        Paid / Advance
                                      </p>
                                      <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                                        {formatCents(totals.paid, currency)}
                                      </p>
                                    </div>
                                    <div>
                                      <p className="text-[10.5px] text-content-neutral-500">
                                        Still to pay
                                      </p>
                                      <p className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                                        {formatCents(totals.remaining, currency)}
                                      </p>
                                    </div>
                                  </div>
                                ));
                            })()}
                            {orders.length > 0 ? (
                              <div className="space-y-1.5 pt-1">
                                {orders.map((order) => {
                                  const rem = remainingPayout(order);
                                  const paid = order.payoutAmountCents ?? 0;
                                  return (
                                    <div
                                      key={order.id}
                                      className="flex items-center justify-between gap-2 rounded-lg border border-line-neutral-200 bg-surface px-2.5 py-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="truncate font-medium text-content-neutral-900">
                                          {order.scope}
                                        </p>
                                        <p className="text-[11px] text-content-neutral-500 tabular-nums">
                                          Fee:{" "}
                                          {formatCents(
                                            order.feeCents,
                                            order.currency,
                                          )}{" "}
                                          · Paid:{" "}
                                          {formatCents(paid, order.currency)} ·
                                          Left:{" "}
                                          {formatCents(rem, order.currency)}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {rem > 0 ? (
                                          <Button
                                            variant="secondary"
                                            size="small"
                                            type="button"
                                            onClick={() => {
                                              setSelectedVendor(null);
                                              openQuickPayModal(order);
                                            }}
                                          >
                                            {paid > 0
                                              ? "Pay Balance"
                                              : "Pay Advance"}
                                          </Button>
                                        ) : (
                                          <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                                            Paid
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p>No linked projects yet.</p>
                            )}
                          </div>
                        </>
                      );
                    })()}
                </div>
              </div>
              <div className="app-dialog-footer flex-wrap">
                {selectedWorkOrder && (
                  <>
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() =>
                        void handleSendToWhatsApp(selectedWorkOrder, "desktop")
                      }
                    >
                      WhatsApp Desktop
                    </Button>
                    <Button
                      variant="secondary"
                      size="small"
                      onClick={() =>
                        void handleSendToWhatsApp(selectedWorkOrder, "web")
                      }
                    >
                      WhatsApp Web
                    </Button>
                    <Button
                      variant="secondary"
                      size="small"
                      disabled={!selectedWorkOrder.vendorPhone}
                      onClick={() => void handlePayableSms(selectedWorkOrder)}
                    >
                      SMS draft
                    </Button>
                    <Button
                      variant="secondary"
                      size="small"
                      disabled={isExportingPdf}
                      onClick={() => setPreviewWorkOrder(selectedWorkOrder)}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview &amp; Download PDF</span>
                    </Button>
                  </>
                )}
                {selectedVendor && isElectron && (
                  <Button
                    variant="secondary"
                    size="small"
                    disabled={isExportingPdf}
                    onClick={() =>
                      void exportVendorStatement(selectedVendor.id)
                    }
                  >
                    Export Statement PDF
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="small"
                  onClick={() => window.print()}
                >
                  Print
                </Button>
                <Button
                  variant="primary"
                  size="small"
                  onClick={() => {
                    setSelectedWorkOrder(null);
                    setSelectedVendor(null);
                  }}
                >
                  Close
                </Button>
              </div>
            </Dialog>
          )}
      </MotionPresence>

      {/* Modal Dialog: Review Contractor Deliverable & Sync to Task */}
      <MotionPresence>
        {reviewingWorkOrder && (
          <ReviewDeliverableModal
            workOrder={reviewingWorkOrder}
            reviewStatus={reviewStatus}
            setReviewStatus={setReviewStatus}
            reviewDeliveryUrl={reviewDeliveryUrl}
            setReviewDeliveryUrl={setReviewDeliveryUrl}
            reviewNotes={reviewNotes}
            setReviewNotes={setReviewNotes}
            reviewUpdateTask={reviewUpdateTask}
            setReviewUpdateTask={setReviewUpdateTask}
            isSubmittingReview={isSubmittingReview}
            onSubmit={handleSaveReview}
            onClose={() => setReviewingWorkOrder(null)}
          />
        )}
      </MotionPresence>

      {/* Modal Dialog: New Work Order (Prefilled from saved IDs or manually configured) */}
      <MotionPresence>
        {isWorkOrderModalOpen && (
          <Dialog onClose={() => closeWorkOrderModal()} width={620}>
            <div className="app-dialog-header">
              <div className="flex items-center gap-2">
                <GitFork className="w-4 h-4 text-accent" />
                <h3 className="outsourcing-modal-title">New work order</h3>
              </div>
              <div className="flex items-center gap-2">
                {hasWorkOrderDraft && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={handleRestoreWorkOrderDraft}
                    className="text-xs gap-1.5 font-medium border-accent/40 text-accent hover:bg-accent/10"
                    title="Restore previously typed work order draft"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </Button>
                )}
              </div>
            </div>
            <form onSubmit={handleCreateWorkOrder} className="app-dialog-form">
              <div className="app-dialog-body">
                {/* Linked Task & Invoice Banner if prefilled */}
                {woTaskId && (
                  <div className="p-3 rounded-xl bg-surface-purple-50/50 border border-line-purple-200 flex items-start gap-2.5">
                    <GitFork className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                    <div className="text-xs space-y-0.5">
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
                    <label className="text-[12px] font-semibold text-text-secondary">
                      Assigned Subcontractor{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const nextInline = !isCreatingNewVendorInline;
                        setIsCreatingNewVendorInline(nextInline);
                        if (!nextInline && woVendorId === "__new__") {
                          const firstActive = vendors.find(
                            (v) => !v.archivedAt,
                          );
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

                  {!isCreatingNewVendorInline ? (
                    <select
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
                  ) : (
                    <m.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        scale: 1,
                        transition: SPRING_MENU_POPOVER,
                      }}
                      className="p-3.5 rounded-xl bg-surface-neutral-50 border border-line-neutral-200 space-y-3"
                    >
                      <div>
                        <label className="block text-[11px] font-semibold text-content-neutral-700 mb-1">
                          Contractor / Agency Name{" "}
                          <span className="text-content-rose-500 font-bold">
                            *
                          </span>
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Alex WebCraft Labs"
                          value={newVendorInlineName}
                          onChange={(e) =>
                            setNewVendorInlineName(e.target.value)
                          }
                          className="ui-field w-full text-xs px-3 py-1.5 rounded-lg border border-line-neutral-300"
                        />
                        {woFormErrors.newVendorName && (
                          <p className="text-content-rose-600 text-[10.5px] mt-0.5">
                            {woFormErrors.newVendorName}
                          </p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-content-neutral-700 mb-1">
                            Primary Specialty{" "}
                            <span className="text-content-rose-500 font-bold">
                              *
                            </span>
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Frontend Development"
                            value={newVendorInlineService}
                            onChange={(e) =>
                              setNewVendorInlineService(e.target.value)
                            }
                            className="ui-field w-full text-xs px-3 py-1.5 rounded-lg border border-line-neutral-300"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-content-neutral-700 mb-1">
                            Category
                          </label>
                          <select
                            value={newVendorInlineCategory}
                            onChange={(e) =>
                              setNewVendorInlineCategory(
                                e.target.value as VendorItem["iconType"],
                              )
                            }
                            className="ui-field w-full text-xs px-2 py-1.5 rounded-lg border border-line-neutral-300"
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
                          <label className="block text-[11px] font-medium text-content-neutral-600 mb-1">
                            Email
                          </label>
                          <input
                            type="email"
                            placeholder="alex@webcraft.io"
                            value={newVendorInlineEmail}
                            onChange={(e) =>
                              setNewVendorInlineEmail(e.target.value)
                            }
                            className="ui-field w-full text-xs px-3 py-1.5 rounded-lg border border-line-neutral-300"
                          />
                        </div>
                        <PhoneField
                          label="Vendor phone"
                          value={newVendorInlinePhone}
                          onChange={setNewVendorInlinePhone}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-content-neutral-600 mb-1">
                          Payment / Bank Details (Optional)
                        </label>
                        <textarea
                          rows={2}
                          maxLength={2000}
                          placeholder="Bank name, account number, branch, SWIFT/IBAN, or PayPal/Wise..."
                          value={newVendorInlinePaymentDetails}
                          onChange={(e) =>
                            setNewVendorInlinePaymentDetails(e.target.value)
                          }
                          className="ui-field w-full text-xs px-3 py-1.5 rounded-lg border border-line-neutral-300"
                        />
                      </div>
                    </m.div>
                  )}
                  {!isCreatingNewVendorInline &&
                    woVendorId &&
                    woVendorId !== "__new__" &&
                    (() => {
                      const linkedVendor = vendors.find(
                        (v) => v.id === woVendorId,
                      );
                      if (!linkedVendor?.paymentDetails) return null;
                      return (
                        <div className="mt-2 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 px-3 py-2 text-[11.5px]">
                          <p className="font-semibold text-content-neutral-800">
                            Linked Vendor Payment Details
                          </p>
                          <p className="mt-0.5 whitespace-pre-line font-mono text-content-neutral-600">
                            {linkedVendor.paymentDetails}
                          </p>
                        </div>
                      );
                    })()}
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
                    This task has not been invoiced. Contractor costs will be
                    tracked now and linked when you invoice the completed task.
                  </p>
                )}
                {/* If opened manually, allow selecting Task or guide user when no tasks exist */}
                {!searchParams.get("taskId") &&
                  (tasks.length > 0 ? (
                    <div>
                      <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                        Sprint Deliverable Task{" "}
                        <span className="text-content-rose-500 font-bold">*</span>
                      </label>
                      <select
                        value={woTaskId}
                        onChange={(e) => {
                          const t = tasks.find(
                            (item) => item.id === e.target.value,
                          );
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
                            const inv = invoices.find(
                              (i) => i.id === t.invoiceId,
                            );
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
                        No tasks exist yet. Work orders link to a Kanban task —
                        create a task first, or use{" "}
                        <strong className="text-content-neutral-900">
                          New Payable
                        </strong>{" "}
                        for a standalone vendor payout without a task.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href="/tasks"
                          className="text-accent font-medium hover:underline"
                          onClick={() => closeWorkOrderModal(false)}
                        >
                          Go to Tasks →
                        </Link>
                        <button
                          type="button"
                          className="text-accent font-medium hover:underline"
                          onClick={() => {
                            closeWorkOrderModal(false);
                            setPayableForm("new");
                          }}
                        >
                          Open New Payable →
                        </button>
                      </div>
                    </div>
                  ))}

                {/* Scope Description */}
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Deliverable Scope & Task Description{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <textarea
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
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                      Agreed Contractor Fee{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <input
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
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                      Payable Currency{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <select
                      value={woCurrency}
                      onChange={(e) =>
                        setWoCurrency(e.target.value as Currency)
                      }
                      className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus font-semibold"
                    >
                      <option value="LKR">LKR (Rs.)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="CAD">CAD (CA$)</option>
                    </select>
                  </div>
                </div>

                {/* Optional Vendor Advance Payment Given */}
                <div className="rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-text-secondary">
                      Vendor Advance Payment Given (Optional)
                    </span>
                    {parseFloat(woFee) > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setWoAdvanceAmount(
                            (
                              Math.round(parseFloat(woFee) * 50) / 100
                            ).toFixed(2),
                          )
                        }
                        className="text-[11px] font-medium text-accent hover:underline"
                      >
                        Fill 50% advance
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-content-neutral-600 mb-1">
                        Advance Amount ({woCurrency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={woAdvanceAmount}
                        onChange={(e) => setWoAdvanceAmount(e.target.value)}
                        className="ui-field w-full text-[12.5px] px-3 py-1.5 border border-border-muted rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-content-neutral-600 mb-1">
                        Advance Paid Date
                      </label>
                      <input
                        type="date"
                        value={woAdvanceDate}
                        onChange={(e) => setWoAdvanceDate(e.target.value)}
                        className="ui-field w-full text-[12.5px] px-3 py-1.5 border border-border-muted rounded-xl"
                      />
                    </div>
                  </div>
                  {woFormErrors.advance && (
                    <p className="text-content-rose-600 text-[11px]">
                      {woFormErrors.advance}
                    </p>
                  )}
                  {!woFormErrors.advance &&
                    parseFloat(woAdvanceAmount) > 0 &&
                    parseFloat(woFee) >= parseFloat(woAdvanceAmount) && (
                      <p className="text-[11px] text-content-neutral-500">
                        Remaining balance after advance:{" "}
                        <strong className="font-mono text-content-neutral-800">
                          {formatCents(
                            Math.max(
                              0,
                              Math.round(parseFloat(woFee) * 100) -
                                Math.round(parseFloat(woAdvanceAmount) * 100),
                            ),
                            woCurrency,
                          )}
                        </strong>
                      </p>
                    )}
                </div>

                {/* Target Due Date & Delivery URL */}
                <div className="grid grid-cols-2 gap-3.5">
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
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                      Delivery Location URL
                    </label>
                    <input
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
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Initial Delivery Notes / Deliverable Specifications
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Specific repository branches, deliverables checklist, or acceptance requirements..."
                    value={woNotes}
                    onChange={(e) => setWoNotes(e.target.value)}
                    className="ui-field w-full text-[12.5px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                </div>
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => closeWorkOrderModal()}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isSubmittingWorkOrder}
                >
                  {isSubmittingWorkOrder ? "Creating..." : "Save Work Order"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* Modal Dialog: Add Reusable Vendor Profile */}
      <MotionPresence>
        {isVendorModalOpen && (
          <Dialog onClose={() => setIsVendorModalOpen(false)} width={620}>
            <div className="app-dialog-header">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-accent" />
                <h3 className="outsourcing-modal-title">
                  Add Reusable Vendor Profile
                </h3>
              </div>
            </div>
            <form onSubmit={handleAddVendor} className="app-dialog-form">
              <div className="app-dialog-body">
                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Vendor / Contractor Name{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. PixelCraft Studio"
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    className="ui-field w-full text-[13px] px-3.5 py-2.5 rounded-xl border border-border-muted focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                  {vendorFormErrors.name && (
                    <p className="text-content-rose-600 text-[11px] mt-1">
                      {vendorFormErrors.name}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                      Primary Service / Specialty{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. UI/UX Design & Branding"
                      value={vendorService}
                      onChange={(e) => setVendorService(e.target.value)}
                      className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                    />
                    {vendorFormErrors.service && (
                      <p className="text-content-rose-600 text-[11px] mt-1">
                        {vendorFormErrors.service}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                      Category
                    </label>
                    <select
                      value={vendorIconType}
                      onChange={(e) =>
                        setVendorIconType(
                          e.target.value as VendorItem["iconType"],
                        )
                      }
                      className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                    >
                      <option value="development">Software Development</option>
                      <option value="design">UI/UX Design</option>
                      <option value="devops">DevOps & Cloud</option>
                      <option value="legal">Legal & Compliance</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                      Contractor Email
                    </label>
                    <input
                      type="email"
                      placeholder="vendor@company.com"
                      value={vendorEmail}
                      onChange={(e) => setVendorEmail(e.target.value)}
                      className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                    />
                  </div>

                  <PhoneField
                    label="Vendor phone"
                    value={vendorPhone}
                    onChange={setVendorPhone}
                  />
                  <label className="block space-y-1 text-xs">
                    <span>Billing address</span>
                    <textarea
                      className="ui-field w-full"
                      rows={2}
                      maxLength={1000}
                      value={vendorAddress}
                      onChange={(event) => setVendorAddress(event.target.value)}
                    />
                  </label>
                  <ImageUpload
                    label="Vendor photo"
                    value={vendorPhoto}
                    onChange={setVendorPhoto}
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Payment / Bank Details (Optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={2000}
                    placeholder="Bank name, account number, branch, SWIFT/IBAN, Wise or PayPal..."
                    value={vendorPaymentDetails}
                    onChange={(e) => setVendorPaymentDetails(e.target.value)}
                    className="ui-field w-full text-[12.5px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Notes & Capabilities (Optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Reliable React Native developer; fast turnaround on responsive styling."
                    value={vendorNotes}
                    onChange={(e) => setVendorNotes(e.target.value)}
                    className="ui-field w-full text-[12.5px] p-3 border border-border-muted rounded-xl focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                </div>
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => setIsVendorModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isSubmittingVendor}
                >
                  {isSubmittingVendor ? "Saving..." : "Save Profile"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* Modal Dialog: Add Client */}
      <MotionPresence>
        {isClientModalOpen && (
          <Dialog onClose={() => setIsClientModalOpen(false)} width={620}>
            <div className="app-dialog-header">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-accent" />
                <h3 className="outsourcing-modal-title">Add Client Profile</h3>
              </div>
            </div>
            <form
              onSubmit={handleAddClient}
              noValidate
              className="app-dialog-form"
            >
              <div className="app-dialog-body">
                <div>
                  <label
                    htmlFor="outsourcing-client-name"
                    className="block text-[12px] font-semibold text-text-secondary mb-1"
                  >
                    Client Organization Name{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    id="outsourcing-client-name"
                    name="name"
                    required
                    aria-invalid={Boolean(clientFormErrors.name)}
                    aria-describedby={clientFormErrors.name ? "outsourcing-client-name-error" : undefined}
                    placeholder="e.g. Apex Global Solutions"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="ui-field w-full text-[13px] px-3.5 py-2.5 rounded-xl border border-border-muted focus:outline-none focus:ring-2 focus:ring-focus"
                  />
                  {clientFormErrors.name && (
                    <p
                      id="outsourcing-client-name-error"
                      className="text-content-rose-600 text-[11px] mt-1"
                    >
                      {clientFormErrors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="outsourcing-client-email"
                    className="block text-[12px] font-semibold text-text-secondary mb-1"
                  >
                    Email Address{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="email"
                    id="outsourcing-client-email"
                    name="email"
                    required
                    aria-invalid={Boolean(clientFormErrors.email)}
                    aria-describedby={clientFormErrors.email ? "outsourcing-client-email-error" : undefined}
                    placeholder="alex@fintechlabs.com"
                    value={clientEmail}
                    onChange={(e) => {
                      const email = e.target.value;
                      setClientEmail(email);
                      if (clientFormErrors.email && !validateClientEmail(email))
                        setClientFormErrors((previous) => ({ ...previous, email: "" }));
                    }}
                    className="ui-field w-full text-[13px] px-3.5 py-2.5 rounded-xl border border-border-muted focus:outline-none focus:ring-2 focus:ring-focus aria-invalid:border-line-rose-400! aria-invalid:bg-surface-rose-50/20!"
                  />
                  {clientFormErrors.email && (
                    <p
                      id="outsourcing-client-email-error"
                      className="text-content-rose-600 text-[11px] mt-1"
                    >
                      {clientFormErrors.email}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                      Billing Currency
                    </label>
                    <select
                      value={clientCurrency}
                      onChange={(e) =>
                        setClientCurrency(e.target.value as Currency)
                      }
                      className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="LKR">LKR (Rs.)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="CAD">CAD (CA$)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                      Contact Person
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Sarah Jenkins"
                      value={clientContactPerson}
                      onChange={(e) => setClientContactPerson(e.target.value)}
                      className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-text-secondary mb-1">
                    Client Resource Link / Drive Folder
                  </label>
                  <input
                    type="url"
                    placeholder="https://drive.google.com/drive/folders/..."
                    value={clientDriveUrl}
                    onChange={(e) => setClientDriveUrl(e.target.value)}
                    className="ui-field w-full text-[12.5px] px-3 py-2 border border-border-muted rounded-xl"
                  />
                </div>
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => setIsClientModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isSubmittingClient}
                >
                  {isSubmittingClient ? "Saving..." : "Save Client"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      <MotionPresence>
        {(deletingWorkOrder || deletingVendor) && (
          <Dialog
            onClose={() => {
              if (movingToTrash) return;
              setDeletingWorkOrder(null);
              setDeletingVendor(null);
            }}
            width={460}
            compact
          >
            <div className="app-dialog-body app-dialog-confirmation">
              <div className="w-11 h-11 rounded-xl bg-surface-rose-50 text-content-rose-600 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-content-neutral-900">
                {deletingWorkOrder
                  ? "Move Work Order to Trash?"
                  : `Move "${deletingVendor!.name}" to Trash?`}
              </h3>
              <p className="text-sm text-content-neutral-600 mt-2">
                {deletingWorkOrder
                  ? `Move "${deletingWorkOrder.scope}" to Trash? You can restore or permanently delete it from Trash at any time.`
                  : "This contractor will be hidden from the directory. You can restore or permanently delete them from Trash at any time."}
              </p>
            </div>
            <div className="app-dialog-footer">
              <Button
                variant="secondary"
                disabled={movingToTrash}
                onClick={() => {
                  setDeletingWorkOrder(null);
                  setDeletingVendor(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={movingToTrash}
                onClick={() => void confirmMoveToTrash()}
              >
                {movingToTrash ? "Moving…" : "Move to Trash"}
              </Button>
            </div>
          </Dialog>
        )}
      </MotionPresence>
      {/* Quick Pay Vendor / Record Advance Payment Modal */}
      <MotionPresence>
        {payingWorkOrder && (
          <Dialog
            width={520}
            onClose={() => {
              if (!isRecordingQuickPay) setPayingWorkOrder(null);
            }}
          >
            <form onSubmit={handleRecordQuickPay} className="app-dialog-form">
              <div className="app-dialog-header">
                <div className="flex items-center gap-2">
                  <GitFork className="w-4 h-4 text-accent" />
                  <h3 className="outsourcing-modal-title">
                    {(payingWorkOrder.payoutAmountCents ?? 0) > 0
                      ? "Record Vendor Payout"
                      : "Pay Vendor Advance"}
                  </h3>
                </div>
              </div>
              <div className="app-dialog-body">
                <div className="app-dialog-section space-y-4 p-5 text-xs">
                  <div>
                    <p className="text-sm font-semibold text-content-neutral-950">
                      {payingWorkOrder.vendorName || "Contractor"}
                    </p>
                    <p className="text-content-neutral-600 mt-0.5">
                      {payingWorkOrder.scope}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3 tabular-nums">
                    <div>
                      <p className="text-[10.5px] text-content-neutral-500">
                        Agreed fee
                      </p>
                      <p className="font-mono font-semibold text-content-neutral-900">
                        {formatCents(
                          payingWorkOrder.feeCents,
                          payingWorkOrder.currency,
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-content-neutral-500">
                        Paid so far
                      </p>
                      <p className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatCents(
                          payingWorkOrder.payoutAmountCents ?? 0,
                          payingWorkOrder.currency,
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10.5px] text-content-neutral-500">
                        Remaining
                      </p>
                      <p className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                        {formatCents(
                          remainingPayout(payingWorkOrder),
                          payingWorkOrder.currency,
                        )}
                      </p>
                    </div>
                  </div>

                  {payingWorkOrder.vendorPaymentDetails ? (
                    <div className="space-y-1.5 rounded-xl border border-line-neutral-200 bg-surface-neutral-50 p-3">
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
                                payingWorkOrder.vendorPaymentDetails || "",
                              );
                              showToast("Copied vendor payment details");
                            } catch {
                              showToast(
                                "Could not copy payment details",
                                "error",
                              );
                            }
                          }}
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Copy
                        </Button>
                      </div>
                      <p className="whitespace-pre-line font-mono text-[11.5px] text-content-neutral-700">
                        {payingWorkOrder.vendorPaymentDetails}
                      </p>
                    </div>
                  ) : payingWorkOrder.vendorId &&
                    vendors.some(
                      (item) => item.id === payingWorkOrder.vendorId,
                    ) ? (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-line-neutral-300 px-3 py-2 text-content-neutral-500">
                      <span>No bank/payment details saved for this vendor.</span>
                      <Button
                        variant="ghost"
                        size="small"
                        type="button"
                        onClick={() => {
                          const v = vendors.find(
                            (item) => item.id === payingWorkOrder.vendorId,
                          );
                          if (v) {
                            setPayingWorkOrder(null);
                            setEditingVendor(v);
                          }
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
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { label: "25%", ratio: 0.25 },
                            { label: "50% Advance", ratio: 0.5 },
                            { label: "Full Balance", ratio: 1 },
                          ] as const
                        ).map((preset) => {
                          const rem = remainingPayout(payingWorkOrder);
                          const targetCents =
                            preset.ratio === 1
                              ? rem
                              : Math.round(rem * preset.ratio);
                          return (
                            <Button
                              key={preset.label}
                              type="button"
                              size="small"
                              variant="secondary"
                              onClick={() =>
                                setQuickPayAmount(
                                  (targetCents / 100).toFixed(2),
                                )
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
                          Payment amount ({payingWorkOrder.currency})
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={remainingPayout(payingWorkOrder) / 100}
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

                    {parseFloat(quickPayAmount) > 0 && (
                      <p className="text-[11.5px] text-content-neutral-500">
                        Remaining after this payment:{" "}
                        <strong className="font-mono text-content-neutral-900">
                          {formatCents(
                            Math.max(
                              0,
                              remainingPayout(payingWorkOrder) -
                                Math.round(parseFloat(quickPayAmount) * 100),
                            ),
                            payingWorkOrder.currency,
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
                  disabled={isRecordingQuickPay}
                  onClick={() => setPayingWorkOrder(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isRecordingQuickPay}
                >
                  {isRecordingQuickPay
                    ? "Recording..."
                    : (payingWorkOrder.payoutAmountCents ?? 0) > 0
                      ? "Record Payout"
                      : "Record Advance"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* Popup Prompt: Enter Vendor WhatsApp Number Before Sending */}
      <MotionPresence>
        {whatsappPrompt && (
          <Dialog
            width={480}
            onClose={() => {
              if (!isSavingWhatsappPhone) setWhatsappPrompt(null);
            }}
          >
            <form
              className="app-dialog-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (isSavingWhatsappPhone) return;
                const normalized = normalizeWhatsAppPhone(whatsappPromptPhone);
                if (!normalized || normalized.length < 7) {
                  setWhatsappPromptError(
                    "Please enter a valid WhatsApp number with country code (e.g. +94 77 123 4567).",
                  );
                  return;
                }
                setWhatsappPromptError("");
                setIsSavingWhatsappPhone(true);
                try {
                  const formattedPhone = `+${normalized}`;
                  if (whatsappPrompt.vendor) {
                    await updateVendor(whatsappPrompt.vendor.id, {
                      phone: formattedPhone,
                    });
                  } else if (!whatsappPrompt.order.vendorId) {
                    await updateWorkOrder(whatsappPrompt.order.id, {
                      vendorSnapshot: {
                        ...(whatsappPrompt.order.vendorSnapshot ?? {
                          name:
                            whatsappPrompt.order.vendorName || "Contractor",
                        }),
                        phone: formattedPhone,
                      },
                    });
                  }
                  const payload = createWhatsAppPayloadFromWorkOrder(
                    { ...whatsappPrompt.order, vendorPhone: formattedPhone },
                    settings?.businessName,
                  );
                  await openMessageDraft(
                    whatsAppDraft(
                      normalized,
                      buildContractorWhatsAppMessage(payload),
                      whatsappPrompt.target,
                    ),
                  );
                  setWhatsappPrompt(null);
                  setWhatsappPromptPhone("");
                  showToast(`WhatsApp draft opened for ${formattedPhone}.`);
                } catch (err: unknown) {
                  setWhatsappPromptError(
                    err instanceof Error
                      ? err.message
                      : "Could not save number or open WhatsApp.",
                  );
                } finally {
                  setIsSavingWhatsappPhone(false);
                }
              }}
            >
              <div className="app-dialog-header">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-emerald-500" />
                  <h3 className="outsourcing-modal-title">
                    Please enter WhatsApp number
                  </h3>
                </div>
              </div>
              <div className="app-dialog-body">
                <div className="app-dialog-section space-y-3 p-5 text-xs">
                  <p className="text-sm text-content-neutral-600">
                    No WhatsApp mobile number is saved for{" "}
                    <strong className="text-content-neutral-950">
                      {whatsappPrompt.order.vendorName || "this vendor"}
                    </strong>
                    . Please enter their WhatsApp number with country code to
                    continue.
                  </p>
                  <PhoneField
                    label="Vendor WhatsApp number"
                    value={whatsappPromptPhone}
                    onChange={(val) => {
                      setWhatsappPromptPhone(val);
                      if (whatsappPromptError) setWhatsappPromptError("");
                    }}
                  />
                  {whatsappPromptError && (
                    <p role="alert" className="text-xs text-content-rose-600">
                      {whatsappPromptError}
                    </p>
                  )}
                </div>
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  type="button"
                  disabled={isSavingWhatsappPhone}
                  onClick={() => setWhatsappPrompt(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={isSavingWhatsappPhone}
                >
                  {isSavingWhatsappPhone
                    ? "Opening..."
                    : "Save & Send on WhatsApp"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* Live Voucher Preview Sheet (linked to all 5 Invoice Design Templates) */}
      <MotionPresence>
        {previewWorkOrder && (
          <InvoiceDocumentSheet
            invoice={toPreviewInvoiceFromWorkOrder(previewWorkOrder)}
            documentKind="voucher"
            initialTemplate={
              (settings?.defaultInvoiceTemplate as InvoiceTemplateId) ||
              "geometric-teal"
            }
            onSavePdfAs={(templateId) =>
              handleExportWorkOrderPdf(previewWorkOrder.id, templateId)
            }
            onClose={() => setPreviewWorkOrder(null)}
          />
        )}
      </MotionPresence>

      {/* Floating body-portal tooltip explaining New Payable vs New Work Order */}
      {headerTooltip &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            id="outsourcing-header-tooltip"
            role="tooltip"
            style={{
              position: "fixed",
              top: `${headerTooltip.top}px`,
              left: `${headerTooltip.left}px`,
              transform: "translateX(-50%)",
              zIndex: 99999,
              width: "288px",
              backgroundColor: "var(--ui-surface)",
              border: "1px solid var(--ui-border)",
              color: "var(--ui-text)",
              boxShadow: "0 14px 36px rgba(0, 0, 0, 0.32)",
            }}
            className="pointer-events-none rounded-xl px-3.5 py-2.5 text-left text-xs leading-snug"
          >
            <p className="font-semibold text-content-neutral-900">
              {headerTooltip.kind === "payable"
                ? "Standalone Contractor Payable"
                : "Task-Linked Work Order"}
            </p>
            <p className="mt-1 text-[11.5px] text-content-neutral-500">
              {headerTooltip.kind === "payable"
                ? "Create an itemized payout voucher with line items, discounts, and payment links without needing a linked task."
                : "Delegate an active task from your Kanban board to a subcontractor with milestone due date and deliverable review tracking."}
            </p>
          </div>,
          document.body,
        )}
    </div>
  );
}
