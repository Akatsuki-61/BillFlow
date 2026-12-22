"use client";
import { useInvoiceRegister, type FilterTab } from "./useInvoiceRegister";
import {
  paymentDue,
  invoiceTotals,
  percentForCents,
} from "@/lib/invoice-editor";
import { PDF_BATCH_LIMIT } from "@/lib/invoice-limits";
import { FloatingMenu, openMenuOnArrow } from "@/components/ui/FloatingMenu";
import {
  InvoiceActionsMenu,
  InvoiceStatusMenu,
  type InvoiceMenu,
} from "./InvoiceMenus";
import { DEFAULT_INVOICE_DUE_DAYS } from "@/lib/invoice-terms";
import { useWorkspaceDraft } from "@/lib/useWorkspaceDraft";
import {
  useReportingData,
  ReportingGuard,
} from "@/context/ReportingContext";

import { InvoiceStatusBulk } from "./InvoiceStatusBulk";

import { buildSampleInvoice } from "./sample-invoice";
import { useTrashWithUndo } from "@/lib/use-trash-with-undo";
import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { ExportReportDialog } from "@/components/ui/ExportReportDialog";
import { ConfirmTrashDialog } from "@/components/ui/ConfirmTrashDialog";
import { RecordPaymentModal } from "./RecordPaymentModal";
import { InvoiceEditorModal } from "./InvoiceEditorModal";
import { InvoicesTable } from "./InvoicesTable";

import { DataBreakdown, MonthlyBars } from "@/components/ui/DataGraphic";
import { recentMonths, isPastDue, localDateKey } from "@/lib/visual-metrics";
import { buildDuplicateInvoiceDraft } from "@/lib/invoice-duplicate";

import {
  Button,
  PageHeader,
  SegmentedControl,
} from "@/components/ui/Workspace";

import {
  SelectDropdown,
  type SelectOption,
} from "@/components/ui/SelectDropdown";
import { MotionPresence } from "@/components/ui/MotionSurface";
import {
  useToast,
  type ToastOptions,
  type ToastVariant,
} from "@/context/ToastContext";
import { AnimatePresence, useReducedMotion } from "motion/react";
import React, { useState, useEffect, useRef, useId, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Plus,
  X,
  AlertCircle,
  Search,
  ChevronDown,
  Upload,
  Download,
  AlertTriangle,
  FileSpreadsheet,
} from "@/components/icons";
import { useAiCapture } from "@/context/AiCaptureContext";
import { preprocessScreenshotForOcr } from "@/lib/image-preprocess";
import type { AiPaymentSlipScanResult } from "@/types/ai";
import dynamic from "next/dynamic";
import {
  generateInvoicesCsv,
  generateInvoicesExcelWorkbook,
  generateOverdueSummaryCsv,
  generateOverdueExcelWorkbook,
  downloadCsvFile,
  downloadExcelFile,
  type ExportFileFormat,
} from "@/lib/csv-export";
import {
  useInvoices,
  useClients,
  useCatalog,
  useSettings,
  useTasks,
  useDesktop,
} from "@/lib/data/DataProvider";
import {
  formatCents,
  parseAmountToCents,
} from "@/lib/format";
import {
  type InvoiceWithClient,
  type InvoiceStatus,
  type InvoiceWorkflowStage,
  type Currency,
} from "@/types/billing";
import type { AttachmentItem } from "@/types/workflow";
import type { TaskItem } from "@/types/tasks";

function isDeletedClientSnapshot(snapshot?: string | null): boolean {
  if (!snapshot) return false;
  try {
    const parsed = JSON.parse(snapshot) as { deletedClient?: unknown };
    return parsed?.deletedClient === true;
  } catch {
    return false;
  }
}

const OverdueSummaryDialog = dynamic(
  () => import("./OverdueSummaryDialog").then((m) => m.OverdueSummaryDialog),
  { ssr: false, loading: () => null },
);

const InvoiceDocumentSheet = dynamic(() => import("./InvoiceDocumentSheet"), {
  ssr: false,
  loading: () => null,
});
const QuotesTab = dynamic(
  () => import("./QuotesTab").then((m) => m.QuotesTab),
  { ssr: false, loading: () => null },
);
const RecurringRulesTab = dynamic(
  () => import("./RecurringRulesTab").then((m) => m.RecurringRulesTab),
  { ssr: false, loading: () => null },
);
const ImportCompletedTasksModal = dynamic(
  () =>
    import("./ImportCompletedTasksModal").then(
      (m) => m.ImportCompletedTasksModal,
    ),
  { ssr: false, loading: () => null },
);
const PaymentInspectionModal = dynamic(
  () =>
    import("./PaymentInspectionModal").then((m) => m.PaymentInspectionModal),
  { ssr: false, loading: () => null },
);
const InvoiceBulkImportControl = dynamic(
  () =>
    import("./InvoiceBulkImport").then((m) => m.InvoiceBulkImportControl),
  { ssr: false, loading: () => null },
);
const WorkspaceActivityPanel = dynamic(
  () =>
    import("@/components/ui/WorkspaceActivityPanel").then(
      (m) => m.WorkspaceActivityPanel,
    ),
  { ssr: false, loading: () => null },
);

const ACCENT_ICON_CLASS = "text-accent-deep-solid dark:text-accent";

const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  DRAFT: "Draft",
  UNPAID: "Unpaid",
  ADVANCE_PAID: "Advance Paid",
  PAID: "Paid",
  OVERDUE: "Overdue",
};

function paymentAmountForShare(
  amountCents: number,
  percentStr: string,
): number {
  const parsed = Number.parseFloat(percentStr);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  const clamped = Math.min(100, Math.max(0, parsed));
  return Math.round((amountCents * clamped) / 100);
}

function computePercentFromAmount(
  amountStr: string,
  totalCents: number,
): string {
  if (totalCents <= 0 || !amountStr.trim()) return "";
  const amountCents = parseAmountToCents(amountStr);
  if (amountCents <= 0) return "";
  const pct = Math.min(100, Math.max(0, (amountCents / totalCents) * 100));
  return String(Number(pct.toFixed(2)));
}

const INVOICE_STATUS_FILTER_OPTIONS: SelectOption<FilterTab>[] = [
  { value: "All Invoices", label: "All Invoices" },
  { value: "Advance Paid", label: "Advance Paid" },
  { value: "Drafts", label: "Drafts" },
  { value: "Overdue", label: "Overdue" },
  { value: "Paid", label: "Paid" },
];

interface LineItemDraft {
  id: string;
  catalogId?: string;
  sourceTaskId?: string;
  description: string;
  quantity: number;
  unitPrice: string;
}

export default function InvoicesView() {
  const reporting = useReportingData();
  const invoiceToolsId = useId();
  const [toolsMenuOpen, setToolsMenuOpen] = useState<HTMLButtonElement | null>(
    null,
  );
  const [importTrigger, setImportTrigger] = useState<HTMLButtonElement | null>(
    null,
  );
  const [hasOpenedBulkImport, setHasOpenedBulkImport] = useState(false);
  if (importTrigger && !hasOpenedBulkImport) {
    setHasOpenedBulkImport(true);
  }
  const reducedMotion = useReducedMotion();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pendingInvoiceDraft, consumePendingInvoiceDraft } = useAiCapture();

  const {
    invoices: allInvoices,
    activeCurrency,
    createInvoice,
    updateInvoice,
    promoteClient,
    setInvoiceStatus,
    recordPayment,
    exportInvoicePdf,
    openInvoicePdf,
    deleteInvoice,
    getNextInvoiceCode,
    refresh,
  } = useInvoices();

  const { clients } = useClients();
  const { catalogItems } = useCatalog();
  const { settings } = useSettings();
  const { tasks, workflow, trackingOffers, getUnbilledCompletedTasks } =
    useTasks();
  const { isElectron } = useDesktop();

  const [clientMode, setClientMode] = useState<"existing" | "new">("existing");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientContact, setClientContact] = useState("");
  const [clientWhatsApp, setClientWhatsApp] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientCategory, setClientCategory] = useState("Enterprise");
  const [saveAsPermanentClient, setSaveAsPermanentClient] = useState(true);
  const requestId = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<FilterTab>("All Invoices");
  const [searchQuery, setSearchQuery] = useState("");
  const [bulkStatusIds, setBulkStatusIds] = useState<string[]>([]);
  const [actionMenu, setActionMenu] = useState<InvoiceMenu | null>(null);
  const [statusMenu, setStatusMenu] = useState<InvoiceMenu | null>(null);
  const [expiredInvoiceHighlight, setExpiredInvoiceHighlight] = useState<
    string | null
  >(null);

  // Document Design Preview Sheet Modal
  const [previewInvoice, setPreviewInvoice] =
    useState<InvoiceWithClient | null>(null);

  const requestedViewParam = searchParams.get("view");
  const resolvedViewMode =
    requestedViewParam === "quotes"
      ? "quotes"
      : requestedViewParam === "recurring"
        ? "recurring"
        : "invoices";
  const [viewMode, setViewMode] = useState<"invoices" | "quotes" | "recurring">(
    resolvedViewMode,
  );
  const [prevRequestedViewParam, setPrevRequestedViewParam] =
    useState(requestedViewParam);
  if (prevRequestedViewParam !== requestedViewParam) {
    setPrevRequestedViewParam(requestedViewParam);
    setViewMode(resolvedViewMode);
  }

  const getSampleInvoice = (): InvoiceWithClient =>
    buildSampleInvoice(settings);

  // Add Invoice Modal state
  const [showAddInvoiceModal, setShowAddInvoiceModal] =
    useState<boolean>(false);
  const [newCode, setNewCode] = useState("");
  const editedInvoiceFields = useRef(false);
  const [newClientId, setNewClientId] = useState("");
  const [newCurrency, setNewCurrency] = useState<Currency>(
    settings?.defaultCurrency || activeCurrency || "USD",
  );
  const [newDueDate, setNewDueDate] = useState("");
  const [newStatus, setNewStatus] = useState<"DRAFT" | "UNPAID">("UNPAID");
  const [newLineItems, setNewLineItems] = useState<LineItemDraft[]>([
    { id: "1", description: "", quantity: 1, unitPrice: "" },
  ]);
  const [newDiscount, setNewDiscount] = useState("");
  const [newTaxRate, setNewTaxRate] = useState("");
  const [requireAdvance, setRequireAdvance] = useState(true);
  const [advancePercent, setAdvancePercent] = useState(50);
  const [newDeliveryUrl, setNewDeliveryUrl] = useState("");
  const [newPaymentUrl, setNewPaymentUrl] = useState("");
  const [newWorkflowStage, setNewWorkflowStage] =
    useState<InvoiceWorkflowStage | null>(null);
  const [newNotes, setNewNotes] = useState("");
  const [isSubmittingNew, setIsSubmittingNew] = useState(false);
  const draftStore = useWorkspaceDraft("invoice");
  const { setAvailable: setHasInvoiceDraft } = draftStore;
  const [linkedTaskIds, setLinkedTaskIds] = useState<string[]>([]);

  // Import Completed Tasks Dialog state
  const [showImportTasksModal, setShowImportTasksModal] = useState(false);
  const [importTasksShowAllClients, setImportTasksShowAllClients] =
    useState(false);
  const [selectedImportTaskIds, setSelectedImportTaskIds] = useState<string[]>(
    [],
  );
  const [importTaskFees, setImportTaskFees] = useState<Record<string, string>>(
    {},
  );

  // Edit Invoice Modal state
  const [editingInvoice, setEditingInvoice] =
    useState<InvoiceWithClient | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editClientId, setEditClientId] = useState("");
  const [editCurrency, setEditCurrency] = useState<Currency>("LKR");
  const [editDueDate, setEditDueDate] = useState("");
  const [editStatus, setEditStatus] = useState<InvoiceStatus>("UNPAID");
  const [editDeliveryUrl, setEditDeliveryUrl] = useState("");
  const [editPaymentUrl, setEditPaymentUrl] = useState("");
  const [editWorkflowStage, setEditWorkflowStage] =
    useState<InvoiceWorkflowStage | null>(null);
  const [editNotes, setEditNotes] = useState("");
  const [editLineItems, setEditLineItems] = useState<LineItemDraft[]>([]);
  const [editDiscount, setEditDiscount] = useState("");
  const [editTaxRate, setEditTaxRate] = useState("");
  const [editRequireAdvance, setEditRequireAdvance] = useState(true);
  const [editAdvancePercent, setEditAdvancePercent] = useState(50);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Delete Confirm Modal state
  const [trashTargets, setTrashTargets] = useState<string[]>([]);
  const [movingToTrash, setMovingToTrash] = useState(false);
  const [exportingBatch, setExportingBatch] = useState(false);

  // Record Payment Modal state
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentInvoice, setPaymentInvoice] =
    useState<InvoiceWithClient | null>(null);
  const paymentRequest = useRef<string | null>(null);
  const [paymentShare, setPaymentShare] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState("");
  const [paymentReference, setPaymentReference] = useState("");
  const [selectedSlip, setSelectedSlip] = useState<{
    path: string;
    name: string;
    size: number;
  } | null>(null);
  const [isDraggingSlip, setIsDraggingSlip] = useState(false);
  const slipFileInputRef = useRef<HTMLInputElement>(null);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [isScanningSlip, setIsScanningSlip] = useState(false);
  const [slipScanResult, setSlipScanResult] =
    useState<AiPaymentSlipScanResult | null>(null);
  const [slipScanError, setSlipScanError] = useState<string | null>(null);

  // Payment Inspection Modal state
  const [inspectingInvoice, setInspectingInvoice] =
    useState<InvoiceWithClient | null>(null);
  const [paymentAttachments, setPaymentAttachments] = useState<
    Record<string, AttachmentItem[]>
  >({});
  const [isLoadingAttachments, setIsLoadingAttachments] = useState(false);

  // Shared stacked toast notifications
  const { showToast: pushToast } = useToast();
  const trashWithUndo = useTrashWithUndo();

  const showToast = React.useCallback(
    (
      message: string,
      variantOrOptions: ToastVariant | ToastOptions = "success",
    ) => {
      const opts: ToastOptions =
        typeof variantOrOptions === "string"
          ? { type: variantOrOptions }
          : variantOrOptions;
      pushToast(message, { durationMs: 3800, ...opts });
    },
    [pushToast],
  );

  // URL search parameters
  const clientFilterParam = searchParams.get("client");
  const isNewParam = searchParams.get("new");
  const actionParam = searchParams.get("action");
  const importTaskIdsParam = searchParams.get("importTaskIds");
  const previewParam = searchParams.get("preview");
  const invoiceHighlightParam = searchParams.get("invoice");

  const [previousHighlightParam, setPreviousHighlightParam] = useState(
    invoiceHighlightParam,
  );
  if (previousHighlightParam !== invoiceHighlightParam) {
    setPreviousHighlightParam(invoiceHighlightParam);
    setExpiredInvoiceHighlight(null);
  }
  const highlightedInvoiceId =
    expiredInvoiceHighlight === invoiceHighlightParam
      ? null
      : invoiceHighlightParam;
  useEffect(() => {
    if (!invoiceHighlightParam) return;
    const timer = setTimeout(
      () => setExpiredInvoiceHighlight(invoiceHighlightParam),
      2500,
    );
    return () => clearTimeout(timer);
  }, [invoiceHighlightParam]);

  // Overdue Summary Modal & Unified Export Dialog state
  const [showOverdueSummary, setShowOverdueSummary] = useState(false);
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);

  // Check URL search parameters for overdue summary view
  const viewParam = searchParams.get("view");
  const summaryParam = searchParams.get("summary");
  const overdueQueryKey = `${viewParam ?? ""}:${summaryParam ?? ""}`;
  const [prevOverdueQueryKey, setPrevOverdueQueryKey] = useState<string | null>(
    null,
  );
  if (prevOverdueQueryKey !== overdueQueryKey) {
    setPrevOverdueQueryKey(overdueQueryKey);
    if (viewParam === "overdue-summary" || summaryParam === "overdue") {
      setShowOverdueSummary(true);
    }
  }

  // Export Invoices CSV / Excel handler using Convert Engine
  const handleExportInvoicesCsv = (
    type: "current" | "selected" | "overdue",
    formatOverride: ExportFileFormat = "csv",
  ) => {
    const isExcel = formatOverride === "excel";
    try {
      const todayStr = localDateKey();
      if (type === "overdue") {
        if (isExcel) {
          if (!reporting.ready) {
            showToast(
              "Load exchange rates before exporting a converted summary.",
              "error",
            );
            return;
          }
          downloadExcelFile(
            `overdue-invoices-summary-${todayStr}.xls`,
            generateOverdueExcelWorkbook(reporting.invoices, {
              includeClientRollup: true,
            }),
          );
          showToast(
            "Converted & exported Overdue Aging Workbook to Excel (.xls).",
          );
        } else {
          downloadCsvFile(
            `overdue-invoices-summary-${todayStr}.csv`,
            generateOverdueSummaryCsv(allInvoices),
          );
          showToast("Exported overdue invoices summary to CSV (.csv).");
        }
        return;
      }

      const rows =
        type === "selected"
          ? allInvoices.filter((inv) => selectedSet.has(inv.id))
          : filteredInvoices;
      if (type === "selected" && rows.length === 0) {
        showToast("No invoices selected for export", "error");
        return;
      }
      const slug = type === "selected" ? "selected" : "filtered";
      const sheetName =
        type === "selected" ? "Selected Invoices" : "Filtered Invoices";
      const label =
        type === "selected"
          ? `${rows.length} selected invoices`
          : `${rows.length} invoices`;
      if (isExcel) {
        downloadExcelFile(
          `invoices-${slug}-${todayStr}.xls`,
          generateInvoicesExcelWorkbook(rows, {
            includeSummaryRow: true,
            sheetName,
          }),
        );
        showToast(`Converted & exported ${label} to Excel (.xls).`);
      } else {
        downloadCsvFile(
          `invoices-${slug}-${todayStr}.csv`,
          generateInvoicesCsv(rows, { includeSummaryRow: true }),
        );
        showToast(`Exported ${label} to CSV (.csv).`);
      }
    } catch {
      showToast(
        `Failed to generate ${isExcel ? "Excel" : "CSV"} export file`,
        "error",
      );
    }
  };

  const isNewActive =
    isNewParam === "1" ||
    isNewParam === "true" ||
    actionParam === "new" ||
    Boolean(importTaskIdsParam);
  const modalQueryKey = JSON.stringify([
    isNewActive,
    searchParams.get("t"),
    clientFilterParam,
    importTaskIdsParam,
  ]);
  const handledNewQueryRef = useRef<string | null>(null);

  // Handle ?invoice=ID&preview=1 to automatically open the InvoiceDocumentSheet preview
  const openPreview = useCallback(
    async (invoice: InvoiceWithClient) => {
      try {
        const detail =
          invoice.items !== undefined
            ? invoice
            : (await window.billflow?.invoices.details([invoice.id]))?.[0];
        if (detail) setPreviewInvoice(detail);
      } catch {
        showToast("Could not load the invoice. Try again.", "error");
      }
    },
    [showToast],
  );

  const previewTargetInv =
    invoiceHighlightParam && previewParam === "1"
      ? allInvoices.find((inv) => inv.id === invoiceHighlightParam)
      : undefined;
  const previewQueryKey = previewTargetInv
    ? `${invoiceHighlightParam}:${previewParam}`
    : null;
  const previewedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!previewQueryKey) {
      previewedRef.current = null;
      return;
    }
    if (previewedRef.current === previewQueryKey || !previewTargetInv) return;
    previewedRef.current = previewQueryKey;
    void openPreview(previewTargetInv);
  }, [previewQueryKey, previewTargetInv, openPreview]);

  useWorkspaceCommand("trash", () => {
    if (!isElectron) return false;
    router.push("/trash");
    return true;
  });
  useWorkspaceCommand("record", (id) => {
    const invoice = allInvoices.find((item) => item.id === id);
    if (!invoice) return false;
    void openPreview(invoice);
    return true;
  });

  // Helper to resolve default fee for an imported task
  const getTaskDefaultFee = React.useCallback(
    (task: TaskItem, targetCurrency?: Currency): string => {
      const currency = targetCurrency || task.currency;
      const budgetCents =
        task.outsourceBudget && task.outsourceBudget > 0
          ? Math.round(task.outsourceBudget * 100)
          : task.outsourceBudgetCents && task.outsourceBudgetCents > 0
            ? task.outsourceBudgetCents
            : 0;
      if (budgetCents > 0) {
        if (task.currency && task.currency !== currency) {
          const converted = reporting.convert(
            budgetCents,
            task.currency,
            currency,
          );
          if (converted !== null) return (converted / 100).toFixed(2);
        }
        return (budgetCents / 100).toFixed(2);
      }
      const matchingCatalog = catalogItems.find(
        (ci) =>
          ci.title.toLowerCase() === task.title.toLowerCase() ||
          ci.category?.toLowerCase() === task.category.toLowerCase(),
      );
      if (matchingCatalog && matchingCatalog.price) {
        const converted = reporting.convert(
          matchingCatalog.priceCents,
          matchingCatalog.currency,
          currency,
        );
        return converted === null ? "" : (converted / 100).toFixed(2);
      }
      return "";
    },
    [catalogItems, reporting],
  );

  // Auto-populate New Invoice modal when redirected with ?action=new&importTaskIds=id1,id2...
  const importedFromQueryRef = useRef<string | null>(null);
  const importQueryTimestamp = searchParams.get("t") || "";
  const importQueryKey = importTaskIdsParam
    ? `${importTaskIdsParam}:${importQueryTimestamp}`
    : null;
  useEffect(() => {
    if (!importQueryKey || !importTaskIdsParam) {
      importedFromQueryRef.current = null;
      return;
    }
    if (tasks.length === 0) return;
    if (importedFromQueryRef.current === importQueryKey) return;

    const requestedIds = importTaskIdsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (requestedIds.length === 0) return;

    const matchedTasks = tasks.filter(
      (t) =>
        requestedIds.includes(t.id) &&
        (!t.invoiceId || t.invoiceId.trim() === ""),
    );
    if (matchedTasks.length === 0) return;

    importedFromQueryRef.current = importQueryKey;

    const due = new Date();
    due.setDate(
      due.getDate() + (settings?.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS),
    );
    const defaultDueStr = localDateKey(due);

    const activeClients = clients.filter((c) => !c.archivedAt);
    // Pre-populate client from first task with a clientId or clientName
    const taskWithClient = matchedTasks.find((t) => t.clientId || t.clientName);
    const matchedClient = taskWithClient
      ? activeClients.find(
          (c) =>
            (taskWithClient.clientId && c.id === taskWithClient.clientId) ||
            (taskWithClient.clientName &&
              c.name.toLowerCase() === taskWithClient.clientName.toLowerCase()),
        )
      : undefined;

    const resolvedCurrency: Currency =
      matchedClient?.currency ||
      matchedTasks[0]?.currency ||
      settings?.defaultCurrency ||
      activeCurrency ||
      "USD";

    // Pre-populate delivery URL from task if available
    const taskWithDelivery = matchedTasks.find((t) => t.deliveryUrl);

    // Build line items from matched tasks
    const generatedItems: LineItemDraft[] = matchedTasks.map((t) => {
      const completedSubtaskTitles = t.subtasks
        .filter((st) => st.completed)
        .map((st) => st.title.trim())
        .filter(Boolean);
      const detailsSuffix =
        completedSubtaskTitles.length > 0
          ? ` (${completedSubtaskTitles.join(", ")})`
          : "";
      return {
        id: `task-item-${t.id}`,
        sourceTaskId: t.id,
        description: `${t.title}${detailsSuffix}`.slice(0, 300),
        quantity: 1,
        unitPrice: getTaskDefaultFee(t, resolvedCurrency),
      };
    });

    queueMicrotask(() => {
      requestId.current = null;
      setHasInvoiceDraft(false);
      setNewStatus("UNPAID");
      setNewPaymentUrl("");
      setNewWorkflowStage(null);
      setNewDiscount("");
      setNewTaxRate("");
      setRequireAdvance(true);
      setAdvancePercent(50);
      setSaveAsPermanentClient(true);
      setNewNotes("");
      setNewDueDate(defaultDueStr);
      setClientName("");
      setClientEmail("");
      setClientContact("");
      setClientPhone("");
      setClientWhatsApp("");
      setClientCategory("Enterprise");
      setNewCurrency(resolvedCurrency);

      if (matchedClient) {
        setClientMode("existing");
        setNewClientId(matchedClient.id);
        setNewDeliveryUrl(
          taskWithDelivery?.deliveryUrl || matchedClient.driveUrl || "",
        );
      } else if (taskWithClient?.clientName) {
        setClientMode("new");
        setNewClientId("");
        setClientName(taskWithClient.clientName);
        setNewDeliveryUrl(taskWithDelivery?.deliveryUrl || "");
      } else {
        setClientMode(activeClients.length > 0 ? "existing" : "new");
        setNewClientId("");
        setNewDeliveryUrl(taskWithDelivery?.deliveryUrl || "");
      }

      setNewLineItems(generatedItems);
      setLinkedTaskIds(matchedTasks.map((t) => t.id));
      setShowAddInvoiceModal(true);
    });

    void getNextInvoiceCode()
      .then((code) => setNewCode(code))
      .catch(() => setNewCode(`INV-${new Date().getFullYear()}-001`));
  }, [
    setHasInvoiceDraft,
    importQueryKey,
    importTaskIdsParam,
    tasks,
    clients,
    settings?.defaultDueDays,
    settings?.defaultCurrency,
    activeCurrency,
    getNextInvoiceCode,
    getTaskDefaultFee,
  ]);

  const isInvoiceFormDirty = () => {
    const hasItems = newLineItems.some(
      (it) => it.description.trim() || it.unitPrice.trim(),
    );
    const hasClient =
      clientMode === "new"
        ? Boolean(clientName.trim() || clientEmail.trim())
        : false;
    const hasNotes = Boolean(
      newNotes.trim() ||
        newDiscount.trim() ||
        newDeliveryUrl.trim() ||
        newPaymentUrl.trim() ||
        newWorkflowStage,
    );
    return editedInvoiceFields.current || hasItems || hasClient || hasNotes;
  };

  const saveInvoiceDraft = async () => {
    if (!isInvoiceFormDirty()) return;
    const draft = {
      newStatus,
      newCode,
      clientMode,
      newClientId,
      clientName,
      clientEmail,
      clientContact,
      clientWhatsApp,
      clientPhone,
      clientCategory,
      newCurrency,
      newDueDate,
      newLineItems,
      newDiscount,
      newTaxRate,
      requireAdvance,
      advancePercent,
      saveAsPermanentClient,
      newDeliveryUrl,
      newPaymentUrl,
      newWorkflowStage,
      newNotes,
    };
    return draftStore.save(draft);
  };

  const handleRestoreInvoiceDraft = async () => {
    const draft = await draftStore.read();
    if (!draft) return;
    const savedCode = draft.newCode?.trim();
    let conflict = false;
    if (savedCode) {
      try {
        // Trashed invoices reserve their codes and are absent from the register.
        conflict = window.billflow
          ? !(await window.billflow.invoices.codeAvailable(savedCode))
          : allInvoices.some((invoice) => invoice.code === savedCode);
        setNewCode(conflict ? await getNextInvoiceCode() : savedCode);
      } catch {
        showToast(
          "Could not check the invoice code. Try restoring again.",
          "error",
        );
        return;
      }
    }
    editedInvoiceFields.current = true;
    setNewStatus(draft.newStatus);
    setLinkedTaskIds(
      draft.newLineItems.flatMap((item) =>
        item.sourceTaskId ? [item.sourceTaskId] : [],
      ),
    );
    setClientMode(draft.clientMode);
    setNewClientId(draft.newClientId);
    setClientName(draft.clientName);
    setClientEmail(draft.clientEmail);
    setClientPhone(draft.clientPhone);
    setClientWhatsApp(draft.clientWhatsApp);
    setClientContact(draft.clientContact);
    setClientCategory(draft.clientCategory);
    setNewCurrency(draft.newCurrency);
    setNewDueDate(draft.newDueDate);
    setNewLineItems(draft.newLineItems);
    setNewDiscount(draft.newDiscount);
    setNewTaxRate(draft.newTaxRate);
    setRequireAdvance(draft.requireAdvance);
    setAdvancePercent(draft.advancePercent);
    setSaveAsPermanentClient(draft.saveAsPermanentClient);
    setNewPaymentUrl(draft.newPaymentUrl);
    setNewWorkflowStage(draft.newWorkflowStage);
    setNewDeliveryUrl(draft.newDeliveryUrl);
    setNewNotes(draft.newNotes);
    if (conflict) {
      showToast(
        "Draft restored with a new invoice code. The original code is in use.",
        "info",
      );
    } else showToast("Draft restored");
  };

  const closeAddInvoiceModal = async (saveDraft = true) => {
    if (saveDraft && (isSubmittingNew || (await saveInvoiceDraft()) === false))
      return;
    setNewStatus("UNPAID");
    editedInvoiceFields.current = false;
    setShowAddInvoiceModal(false);
    setShowImportTasksModal(false);
    if (
      typeof window !== "undefined" &&
      (window.location.search.includes("new=") ||
        window.location.search.includes("action=new") ||
        window.location.search.includes("importTaskIds="))
    ) {
      const url = new URL(window.location.href);
      url.searchParams.delete("new");
      url.searchParams.delete("action");
      url.searchParams.delete("importTaskIds");
      url.searchParams.delete("t");
      const nextUrl = url.pathname + (url.search ? url.search : "");
      router.replace(nextUrl, { scroll: false });
    }
  };

  const [receiptLoadFailed, setReceiptLoadFailed] = useState(false);
  const [receiptAttempt, retryReceipts] = useState(0);
  // Load attachments when inspecting payments
  useEffect(() => {
    if (!inspectingInvoice || !workflow) return;
    let active = true;
    const fetchAttachments = async () => {
      setIsLoadingAttachments(true);
      setReceiptLoadFailed(false);
      try {
        const receipts = await workflow.attachments.invoiceReceipts(
          inspectingInvoice.id,
        );
        if (active) setPaymentAttachments(receipts);
      } catch {
        if (active) setReceiptLoadFailed(true);
      } finally {
        if (active) setIsLoadingAttachments(false);
      }
    };
    void fetchAttachments();
    return () => {
      active = false;
    };
  }, [inspectingInvoice, workflow, receiptAttempt]);

  // When opening Add Invoice modal, prefill the next code
  const handleOpenAddModal = async () => {
    requestId.current = null;
    const activeClients = clients.filter((record) => !record.archivedAt);
    setClientMode(
      clientFilterParam || activeClients.length ? "existing" : "new",
    );
    setClientName("");
    setClientEmail("");
    setClientContact("");
    setClientPhone("");
    setClientWhatsApp("");
    setClientCategory("Enterprise");
    setNewStatus("UNPAID");
    setNewCurrency(settings?.defaultCurrency || activeCurrency || "USD");
    const due = new Date();
    due.setDate(
      due.getDate() + (settings?.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS),
    );
    setNewDueDate(localDateKey(due));
    setNewLineItems([{ id: "1", description: "", quantity: 1, unitPrice: "" }]);
    setLinkedTaskIds([]);
    setNewDiscount("");
    setNewTaxRate("");
    setRequireAdvance(true);
    setAdvancePercent(50);
    setSaveAsPermanentClient(true);
    setNewDeliveryUrl("");
    setNewPaymentUrl("");
    setNewWorkflowStage(null);
    setNewNotes("");

    try {
      const code = await getNextInvoiceCode();
      setNewCode(code);
    } catch {
      setNewCode(`INV-${new Date().getFullYear()}-001`);
    }

    if (clientFilterParam) {
      setClientMode("existing");
      setNewClientId(clientFilterParam);
      const match = clients.find((c) => c.id === clientFilterParam);
      if (match) {
        setNewCurrency(match.currency);
        if (match.driveUrl) setNewDeliveryUrl(match.driveUrl);
      }
    } else {
      const currentClient = activeClients.find(
        (record) => record.id === newClientId,
      );
      const targetClient = currentClient ?? activeClients[0];
      if (targetClient) {
        setNewClientId(targetClient.id);
        setNewCurrency(targetClient.currency);
        if (targetClient.driveUrl) setNewDeliveryUrl(targetClient.driveUrl);
      } else {
        setNewClientId("");
      }
    }

    await draftStore.read();

    setShowAddInvoiceModal(true);
  };

  const handleOpenAddModalRef = useRef(handleOpenAddModal);
  useEffect(() => {
    handleOpenAddModalRef.current = handleOpenAddModal;
  });

  useEffect(() => {
    if (!isNewActive) {
      handledNewQueryRef.current = null;
      return;
    }
    if (importTaskIdsParam) return;
    if (handledNewQueryRef.current === modalQueryKey) return;
    handledNewQueryRef.current = modalQueryKey;
    queueMicrotask(() => {
      void handleOpenAddModalRef.current();
    });
  }, [isNewActive, importTaskIdsParam, modalQueryKey]);

  // Auto-populate and open the default New Invoice modal when handed off from Smart Capture
  useEffect(() => {
    if (!pendingInvoiceDraft) return;
    const draft = consumePendingInvoiceDraft();
    if (!draft) return;

    requestId.current = null;
    const activeClients = clients.filter((record) => !record.archivedAt);
    const matchedClient = draft.matchedClientId
      ? activeClients.find((c) => c.id === draft.matchedClientId)
      : undefined;

    const due = new Date();
    due.setDate(
      due.getDate() + (settings?.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS),
    );
    const fallbackDueDate = localDateKey(due);

    const mappedItems: LineItemDraft[] =
      draft.items.length > 0
        ? draft.items.map((item, idx) => ({
            id: `ai-${Date.now()}-${idx}`,
            ...(item.catalogId ? { catalogId: item.catalogId } : {}),
            description: item.description,
            quantity: Math.max(1, item.quantity || 1),
            unitPrice: item.unitPrice ?? "",
          }))
        : [{ id: "1", description: "", quantity: 1, unitPrice: "" }];

    queueMicrotask(() => {
      setNewStatus("UNPAID");
      setLinkedTaskIds([]);
      setNewDiscount("");
      setNewTaxRate("");
      setRequireAdvance(true);
      setAdvancePercent(50);
      setNewPaymentUrl("");
      setNewWorkflowStage(null);
      setHasInvoiceDraft(false);

      if (matchedClient) {
        setClientMode("existing");
        setNewClientId(matchedClient.id);
        setClientName("");
        setClientEmail("");
        setClientContact("");
        setClientPhone("");
        setClientWhatsApp("");
        setNewCurrency(
          draft.currency ||
            matchedClient.currency ||
            settings?.defaultCurrency ||
            activeCurrency ||
            "USD",
        );
        setNewDeliveryUrl(draft.deliveryUrl || matchedClient.driveUrl || "");
      } else if (draft.suggestedClient) {
        setClientMode("new");
        setNewClientId("");
        setClientName(draft.suggestedClient.name || "");
        setClientEmail(draft.suggestedClient.email || "");
        setClientContact(draft.suggestedClient.contactPerson || "");
        setClientPhone(draft.suggestedClient.phone || "");
        setClientWhatsApp(draft.suggestedClient.whatsappPhone || "");
        setClientCategory("Enterprise");
        setSaveAsPermanentClient(true);
        setNewCurrency(
          draft.currency ||
            settings?.defaultCurrency ||
            activeCurrency ||
            "USD",
        );
        setNewDeliveryUrl(draft.deliveryUrl || "");
      } else {
        setClientMode(activeClients.length ? "existing" : "new");
        setNewClientId("");
        setClientName("");
        setClientEmail("");
        setClientContact("");
        setClientPhone("");
        setClientWhatsApp("");
        setNewCurrency(
          draft.currency ||
            settings?.defaultCurrency ||
            activeCurrency ||
            "USD",
        );
        setNewDeliveryUrl(draft.deliveryUrl || "");
      }

      setNewDueDate(draft.dueDate || fallbackDueDate);
      setNewLineItems(mappedItems);
      setNewNotes(draft.notes || "");
      setShowAddInvoiceModal(true);
      showToast(
        `Auto-filled ${draft.items.length || 1} deliverable${draft.items.length === 1 ? "" : "s"} from Smart Capture. Review pricing and save.`,
      );
    });

    void getNextInvoiceCode()
      .then((code) => setNewCode(code))
      .catch(() => setNewCode(`INV-${new Date().getFullYear()}-001`));
  }, [
    setHasInvoiceDraft,
    pendingInvoiceDraft,
    consumePendingInvoiceDraft,
    clients,
    settings?.defaultDueDays,
    settings?.defaultCurrency,
    activeCurrency,
    getNextInvoiceCode,
    showToast,
  ]);

  const handleDuplicateInvoice = async (inv: InvoiceWithClient) => {
    requestId.current = null;
    const draft = buildDuplicateInvoiceDraft(
      inv,
      clients,
      settings?.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS,
    );
    setClientMode(draft.clientMode);
    setNewClientId(draft.clientId);
    setClientName(draft.clientName);
    setClientEmail(draft.clientEmail);
    setClientContact(draft.clientContact);
    setClientPhone(draft.clientPhone);
    setClientWhatsApp(draft.clientWhatsApp);
    setClientCategory(draft.clientCategory);
    setSaveAsPermanentClient(draft.saveAsPermanentClient);
    setNewCurrency(draft.currency);
    setNewDueDate(draft.dueDate);
    setNewStatus(draft.status);
    setNewLineItems(draft.items);
    setLinkedTaskIds([]);
    setNewDiscount(draft.discount);
    setNewTaxRate(draft.taxRate);
    setRequireAdvance(draft.requireAdvance);
    setAdvancePercent(draft.advancePercent);
    setNewDeliveryUrl(draft.deliveryUrl);
    setNewPaymentUrl(draft.paymentUrl);
    setNewWorkflowStage(null);
    setNewNotes(draft.notes);
    setHasInvoiceDraft(false);

    try {
      const code = await getNextInvoiceCode();
      setNewCode(code);
    } catch {
      setNewCode(`INV-${new Date().getFullYear()}-001`);
    }
    setShowAddInvoiceModal(true);
  };

  const {
    filteredInvoices,
    selectedIds,
    selectedSet,
    setSelectedIds,
    matchingIds,
    visibleInvoicePage,
    invoicePageCount,
    setInvoicePage,
    visibleInvoices,
    currentPage,
    loadingInvoiceRows,
    retryInvoicePage,
    handleSelectAll,
    handleToggleSelect,
    isAllSelected,
  } = useInvoiceRegister(
    allInvoices,
    viewMode,
    searchQuery,
    activeTab,
    clientFilterParam,
    isElectron,
  );

  const activeClientFilterObj = clientFilterParam
    ? clients.find((c) => c.id === clientFilterParam)
    : null;

  // Compute live totals for metric cards
  const primaryCurrency =
    activeCurrency ||
    settings?.defaultCurrency ||
    clients[0]?.currency ||
    "USD";

  // Quick Change Status
  const handleChangeStatus = async (id: string, nextStatus: InvoiceStatus) => {
    try {
      const inv = allInvoices.find((i) => i.id === id);
      if (!inv) return;

      setStatusMenu(null);
      setActionMenu(null);

      if (inv.status === nextStatus) {
        showToast(
          `${inv.code} is already marked as ${INVOICE_STATUS_LABELS[nextStatus]}.`,
          { type: "info", dedupeKey: "invoice-status-change" },
        );
        return;
      }

      if (nextStatus === "PAID") {
        const currentPaid = inv.paidCents || 0;
        const needed = inv.amountCents - currentPaid;
        if (needed <= 0 && currentPaid > 0) {
          showToast(`${inv.code} is already fully paid.`, {
            type: "info",
            dedupeKey: "invoice-status-change",
          });
          return;
        }
        if (needed > 0) {
          handleOpenPayment(inv, "full");
          return;
        }
      }

      if (nextStatus === "ADVANCE_PAID") {
        const currentPaid = inv.paidCents || 0;
        if (currentPaid >= inv.amountCents && currentPaid > 0) {
          showToast(
            `Cannot change ${inv.code} to Advance Paid because it is already fully paid. Reverse or correct recorded payments first.`,
            { type: "error", dedupeKey: "invoice-status-change" },
          );
          return;
        }
        const targetAdvance = inv.advanceCents ?? 0;
        if (!targetAdvance) {
          showToast("Set an agreed advance in Edit Details first.", "error");
          return;
        }
        if (currentPaid >= targetAdvance && currentPaid > 0) {
          showToast(
            `Advance payment has already been recorded for ${inv.code}.`,
            { type: "info", dedupeKey: "invoice-status-change" },
          );
          return;
        }
        handleOpenPayment(inv, "advance");
        return;
      }

      const updated = await setInvoiceStatus(id, nextStatus);
      const actualStatus = updated?.status ?? nextStatus;
      if (actualStatus !== nextStatus) {
        showToast(
          `Could not change ${inv.code} to ${INVOICE_STATUS_LABELS[nextStatus]}. Status remains ${INVOICE_STATUS_LABELS[actualStatus]}.`,
          { type: "error", dedupeKey: "invoice-status-change" },
        );
        return;
      }
      showToast(
        `${inv.code} marked as ${INVOICE_STATUS_LABELS[actualStatus]}.`,
        { type: "success", dedupeKey: "invoice-status-change" },
      );
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to update status";
      showToast(msg, { type: "error", dedupeKey: "invoice-status-change" });
    }
  };

  const handlePromoteClient = async (inv: InvoiceWithClient) => {
    try {
      await promoteClient(inv.id);
      setActionMenu(null);
      showToast(`Saved "${inv.clientName}" to permanent clients directory.`);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to save client";
      showToast(msg, "error");
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (inv: InvoiceWithClient) => {
    setActionMenu(null);
    setStatusMenu(null);
    setEditingInvoice(inv);
    setEditCode(inv.code);
    setEditClientId(inv.clientId || "");
    setEditCurrency(inv.currency);
    setEditDueDate(inv.dueDate || "");
    setEditStatus(inv.status);
    setEditDeliveryUrl(inv.deliveryUrl || "");
    setEditPaymentUrl(inv.paymentUrl || "");
    setEditWorkflowStage(inv.workflowStage ?? null);
    setEditNotes(inv.notes || "");

    const items: LineItemDraft[] =
      inv.items && inv.items.length > 0
        ? inv.items.map((it) => ({
            id: it.id || String(Math.random()),
            catalogId: it.catalogId || undefined,
            description: it.description,
            quantity: it.quantity,
            unitPrice: (it.unitPriceCents / 100).toFixed(2),
          }))
        : [
            {
              id: "1",
              description: inv.title || "Custom software freelancing work",
              quantity: 1,
              unitPrice: (
                (inv.amountCents +
                  (inv.discountCents ?? 0) -
                  (inv.taxCents ?? 0)) /
                100
              ).toFixed(2),
            },
          ];
    setEditLineItems(items);

    setEditDiscount(
      inv.discountCents ? (inv.discountCents / 100).toFixed(2) : "",
    );
    const baseBeforeTax = Math.max(
      0,
      (inv.amountCents || 0) - (inv.taxCents || 0),
    );
    setEditTaxRate(
      inv.taxCents && baseBeforeTax > 0
        ? String(percentForCents(inv.taxCents, baseBeforeTax))
        : "",
    );
    if (inv.advanceCents && inv.advanceCents > 0) {
      setEditRequireAdvance(true);
      const pct =
        inv.amountCents > 0
          ? percentForCents(inv.advanceCents, inv.amountCents)
          : 50;
      setEditAdvancePercent(pct);
    } else {
      setEditRequireAdvance(false);
      setEditAdvancePercent(50);
    }

    setActionMenu(null);
  };

  const handleAddEditLineItem = () => {
    setEditLineItems((prev) => [
      ...prev,
      { id: String(Date.now()), description: "", quantity: 1, unitPrice: "" },
    ]);
  };

  const handleRemoveEditLineItem = (id: string) => {
    setEditLineItems((prev) =>
      prev.length > 1 ? prev.filter((it) => it.id !== id) : prev,
    );
  };

  const handleUpdateEditLineItem = (
    id: string,
    updates: Partial<LineItemDraft>,
  ) => {
    setEditLineItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...updates } : it)),
    );
  };

  const handleEditCatalogSelect = (catalogId: string) => {
    const item = catalogItems.find((ci) => ci.id === catalogId);
    if (!item) return;
    const convertedPrice = reporting.convert(
      item.priceCents,
      item.currency,
      editCurrency,
    );
    const resolvedPrice =
      convertedPrice === null ? "" : (convertedPrice / 100).toFixed(2);
    if (convertedPrice === null) {
      showToast(
        `Added "${item.title}" — enter the rate in ${editCurrency} (exchange rates unavailable offline).`,
        "info",
      );
    }
    setEditLineItems((prev) => {
      if (prev.length === 1 && !prev[0].description && !prev[0].unitPrice) {
        return [
          {
            id: prev[0].id,
            catalogId: item.id,
            description: item.title,
            quantity: 1,
            unitPrice: resolvedPrice,
          },
        ];
      }
      return [
        ...prev,
        {
          id: String(Date.now()),
          catalogId: item.id,
          description: item.title,
          quantity: 1,
          unitPrice: resolvedPrice,
        },
      ];
    });
  };

  // Math for Edit Invoice Modal
  const editTotals = invoiceTotals(
    editLineItems,
    editDiscount,
    editTaxRate,
    editRequireAdvance ? editAdvancePercent : 0,
  );

  // Save Edit Changes
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoice) return;

    const validItems = editLineItems.filter((it) => it.description.trim());
    if (validItems.length === 0) {
      showToast("Please specify at least one service deliverable", "error");
      return;
    }

    setIsSubmittingEdit(true);
    try {
      const itemsPayload = validItems.map((it) => ({
        id: it.id && !it.id.includes(".") ? it.id : undefined,
        catalogId: it.catalogId || undefined,
        description: it.description.trim(),
        quantity: it.quantity > 0 ? it.quantity : 1,
        unitPriceCents: parseAmountToCents(it.unitPrice || "0"),
      }));

      const {
        amountCents: finalAmountCents,
        discountCents,
        taxCents,
        advanceCents,
      } = editTotals;

      await updateInvoice(editingInvoice.id, {
        code: editCode.trim(),
        clientId: editClientId || undefined,
        title: validItems[0]?.description || undefined,
        items: itemsPayload,
        amountCents: finalAmountCents,
        discountCents,
        taxCents,
        advanceCents,
        currency: editCurrency,
        dueDate: editDueDate || null,
        status: editStatus,
        deliveryUrl: editDeliveryUrl.trim() || null,
        paymentUrl: editPaymentUrl.trim() || null,
        workflowStage: editWorkflowStage,
        notes: editNotes.trim() || null,
      });

      setEditingInvoice(null);
      showToast(`Invoice ${editCode} updated successfully.`);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to save invoice";
      showToast(msg, "error");
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!trashTargets.length || movingToTrash) return;
    const targets = [...trashTargets];
    setMovingToTrash(true);
    try {
      const movedIds = new Set(targets);
      await trashWithUndo({
        kind: "invoice",
        ids: targets,
        label: targets.length === 1 ? "invoice" : `${targets.length} invoices`,
        undoable: isElectron,
        movedMessage: !isElectron
          ? targets.length === 1
            ? "Invoice deleted."
            : `Deleted ${targets.length} invoices.`
          : targets.length === 1
            ? "Moved to Invoice Trash."
            : `Moved ${targets.length} invoices to Invoice Trash.`,
        restoredMessage:
          targets.length === 1
            ? "Invoice restored from Trash."
            : `Restored ${targets.length} invoices from Trash.`,
        remove: async () => {
          if (isElectron) {
            await window.billflow!.invoices.trash(targets);
          } else {
            for (const id of targets) {
              await deleteInvoice(id);
            }
          }
        },
        refresh: isElectron ? () => refresh() : undefined,
        restore: (ids) => window.billflow!.invoices.restore(ids),
        onAfterRemove: () => {
          setSelectedIds((ids) => ids.filter((id) => !movedIds.has(id)));
          setTrashTargets([]);
        },
        errorFallback: "Could not move the selected invoices to Trash.",
        restoreErrorFallback: "Could not restore invoices from Trash.",
      });
    } finally {
      setMovingToTrash(false);
    }
  };

  const exportSelectedPdfs = async () => {
    setExportingBatch(true);
    try {
      const result = await window.billflow!.invoices.exportBatch(selectedIds);
      if (result.success)
        showToast(
          `Exported ${result.filePaths.length} invoice PDFs to the selected folder.`,
        );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not export invoice PDFs.",
        "error",
      );
    } finally {
      setExportingBatch(false);
    }
  };

  // Line Items Handlers for Add Invoice
  const handleAddLineItem = () => {
    setNewLineItems((prev) => [
      ...prev,
      { id: String(Date.now()), description: "", quantity: 1, unitPrice: "" },
    ]);
  };

  const handleRemoveLineItem = (id: string) => {
    const target = newLineItems.find((it) => it.id === id);
    if (target?.sourceTaskId) {
      setLinkedTaskIds((prev) =>
        prev.filter((taskId) => taskId !== target.sourceTaskId),
      );
    }
    setNewLineItems((prev) =>
      prev.length > 1 ? prev.filter((it) => it.id !== id) : prev,
    );
  };

  const handleUpdateLineItem = (
    id: string,
    updates: Partial<LineItemDraft>,
  ) => {
    setNewLineItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, ...updates } : it)),
    );
  };

  const handleCatalogSelect = (catalogId: string) => {
    const item = catalogItems.find((ci) => ci.id === catalogId);
    if (!item) return;
    const convertedPrice = reporting.convert(
      item.priceCents,
      item.currency,
      newCurrency,
    );
    const resolvedPrice =
      convertedPrice === null ? "" : (convertedPrice / 100).toFixed(2);
    if (convertedPrice === null) {
      showToast(
        `Added "${item.title}" — enter the rate in ${newCurrency} (exchange rates unavailable offline).`,
        "info",
      );
    }
    setNewLineItems((prev) => {
      if (prev.length === 1 && !prev[0].description && !prev[0].unitPrice) {
        return [
          {
            id: prev[0].id,
            catalogId: item.id,
            description: item.title,
            quantity: 1,
            unitPrice: resolvedPrice,
          },
        ];
      }
      return [
        ...prev,
        {
          id: String(Date.now()),
          catalogId: item.id,
          description: item.title,
          quantity: 1,
          unitPrice: resolvedPrice,
        },
      ];
    });
  };

  // Unbilled completed tasks eligible for import (excluding any already added in the current draft)
  const alreadyDraftedTaskIds = React.useMemo(() => {
    const ids = new Set<string>(linkedTaskIds);
    for (const item of newLineItems) {
      if (item.sourceTaskId) ids.add(item.sourceTaskId);
    }
    return ids;
  }, [linkedTaskIds, newLineItems]);

  const activeDraftClientObj = React.useMemo(() => {
    if (clientMode === "existing" && newClientId) {
      return clients.find((c) => c.id === newClientId) || null;
    }
    return null;
  }, [clientMode, newClientId, clients]);

  const allUnbilledTasks = React.useMemo(() => {
    return getUnbilledCompletedTasks({ includeAllClients: true }).filter(
      (t) => !alreadyDraftedTaskIds.has(t.id),
    );
  }, [getUnbilledCompletedTasks, alreadyDraftedTaskIds]);

  const clientFilteredUnbilledTasks = React.useMemo(() => {
    const targetClientId =
      clientMode === "existing" ? newClientId || null : null;
    const targetClientName =
      clientMode === "existing"
        ? activeDraftClientObj?.name || null
        : clientName.trim() || null;
    return getUnbilledCompletedTasks({
      clientId: targetClientId,
      clientName: targetClientName,
      includeAllClients: false,
      includeUnassigned: true,
    }).filter((t) => !alreadyDraftedTaskIds.has(t.id));
  }, [
    getUnbilledCompletedTasks,
    clientMode,
    newClientId,
    activeDraftClientObj,
    clientName,
    alreadyDraftedTaskIds,
  ]);

  const displayedImportTasks = importTasksShowAllClients
    ? allUnbilledTasks
    : clientFilteredUnbilledTasks;

  const handleOpenImportTasksModal = () => {
    const nextFees: Record<string, string> = {};
    for (const t of allUnbilledTasks) {
      nextFees[t.id] =
        importTaskFees[t.id] !== undefined && importTaskFees[t.id] !== ""
          ? importTaskFees[t.id]
          : getTaskDefaultFee(t, newCurrency);
    }
    setImportTaskFees(nextFees);

    // If the currently selected client (plus unassigned) has no tasks, default to showing all clients so the dialog isn't empty
    const hasClientTasks = clientFilteredUnbilledTasks.length > 0;
    setImportTasksShowAllClients(!hasClientTasks);
    setSelectedImportTaskIds([]);
    setShowImportTasksModal(true);
  };

  const applyClientFromImportedTask = (task: TaskItem, forceSwitch = false) => {
    if (!task.clientId && !task.clientName) return;
    const activeClients = clients.filter((c) => !c.archivedAt);
    const matchedClient = activeClients.find(
      (c) =>
        (task.clientId && c.id === task.clientId) ||
        (task.clientName &&
          c.name.toLowerCase() === task.clientName.toLowerCase()),
    );
    if (matchedClient && (!newClientId || forceSwitch)) {
      setClientMode("existing");
      setNewClientId(matchedClient.id);
      setNewCurrency(matchedClient.currency || task.currency);
      if (matchedClient.driveUrl && !newDeliveryUrl) {
        setNewDeliveryUrl(matchedClient.driveUrl);
      }
    } else if (
      !matchedClient &&
      task.clientName &&
      ((clientMode === "new" && !clientName.trim()) || forceSwitch)
    ) {
      setClientMode("new");
      setNewClientId("");
      setClientName(task.clientName);
    }
  };

  const handleToggleImportTask = (task: TaskItem) => {
    const isRemoving = selectedImportTaskIds.includes(task.id);
    setSelectedImportTaskIds((prev) => {
      const next = isRemoving
        ? prev.filter((id) => id !== task.id)
        : [...prev, task.id];

      if (!isRemoving && (task.clientId || task.clientName)) {
        applyClientFromImportedTask(task, false);
      }

      return next;
    });
  };

  const handleSelectAllImportTasks = () => {
    const ids = displayedImportTasks.map((t) => t.id);
    setSelectedImportTaskIds(ids);
    const firstWithClient = displayedImportTasks.find(
      (t) => ids.includes(t.id) && (t.clientId || t.clientName),
    );
    if (firstWithClient) {
      applyClientFromImportedTask(firstWithClient, false);
    }
  };

  const handleDeselectAllImportTasks = () => {
    setSelectedImportTaskIds([]);
  };

  const handleImportSelectedTasks = () => {
    const selectedTasks = allUnbilledTasks.filter((t) =>
      selectedImportTaskIds.includes(t.id),
    );
    if (selectedTasks.length === 0) {
      showToast("Select at least one task to import", "error");
      return;
    }

    const firstWithClient = selectedTasks.find(
      (t) => t.clientId || t.clientName,
    );
    if (firstWithClient) {
      applyClientFromImportedTask(firstWithClient, false);
    }

    const importedLines: LineItemDraft[] = selectedTasks.map((t) => {
      const completedSubtaskTitles = t.subtasks
        .filter((st) => st.completed)
        .map((st) => st.title.trim())
        .filter(Boolean);
      const noteSuffix =
        completedSubtaskTitles.length > 0
          ? ` (${completedSubtaskTitles.join(", ")})`
          : "";
      return {
        id: `task-item-${t.id}`,
        sourceTaskId: t.id,
        description: `${t.title}${noteSuffix}`.slice(0, 300),
        quantity: 1,
        unitPrice: importTaskFees[t.id] ?? getTaskDefaultFee(t, newCurrency),
      };
    });

    setNewLineItems((prev) => {
      if (
        prev.length === 1 &&
        !prev[0].description.trim() &&
        !prev[0].unitPrice.trim()
      ) {
        return importedLines;
      }
      return [...prev, ...importedLines];
    });

    setLinkedTaskIds((prev) =>
      Array.from(new Set([...prev, ...selectedTasks.map((t) => t.id)])),
    );

    const taskWithDelivery = selectedTasks.find((t) => t.deliveryUrl);
    if (taskWithDelivery?.deliveryUrl && !newDeliveryUrl) {
      setNewDeliveryUrl(taskWithDelivery.deliveryUrl);
    }

    setShowImportTasksModal(false);
    setSelectedImportTaskIds([]);
    showToast(
      `Imported ${selectedTasks.length} ${selectedTasks.length === 1 ? "task" : "tasks"} into invoice draft.`,
    );
  };

  // Math for Add Invoice Modal
  const newTotals = invoiceTotals(
    newLineItems,
    newDiscount,
    newTaxRate,
    requireAdvance ? advancePercent : 0,
  );

  // Add Invoice Form Submit
  const handleAddInvoiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clientMode === "existing" && !newClientId) {
      showToast("Please select a client", "error");
      return;
    }

    const validItems = newLineItems.filter((it) => it.description.trim());
    if (validItems.length === 0) {
      showToast("Please specify at least one service deliverable", "error");
      return;
    }

    setIsSubmittingNew(true);
    try {
      const today = localDateKey(new Date());
      const itemsPayload = validItems.map((it) => ({
        catalogId: it.catalogId || undefined,
        sourceTaskId: it.sourceTaskId || undefined,
        description: it.description.trim(),
        quantity: it.quantity > 0 ? it.quantity : 1,
        unitPriceCents: parseAmountToCents(it.unitPrice || "0"),
      }));
      const allLinkedTaskIds = Array.from(
        new Set([
          ...linkedTaskIds,
          ...(validItems
            .map((it) => it.sourceTaskId)
            .filter(Boolean) as string[]),
        ]),
      );

      const {
        amountCents: finalAmountCents,
        discountCents,
        taxCents,
        advanceCents,
      } = newTotals;

      requestId.current ||= crypto.randomUUID();
      const created = await createInvoice({
        requestId: requestId.current,
        ...(clientMode === "new"
          ? {
              newClient: {
                name: clientName,
                email: clientEmail,
                currency: newCurrency,
                contactPerson: clientContact || clientName,
                phone: clientPhone.trim() || undefined,
                whatsappPhone: clientWhatsApp.trim() || null,
                category: clientCategory,
                driveUrl: newDeliveryUrl.trim() || undefined,
              },
              saveAsPermanentClient,
            }
          : { clientId: newClientId }),
        code: newCode.trim() || undefined,
        title: validItems[0]?.description.slice(0, 160) || undefined,
        items: itemsPayload,
        linkedTaskIds:
          allLinkedTaskIds.length > 0 ? allLinkedTaskIds : undefined,
        amountCents: finalAmountCents,
        discountCents,
        taxCents,
        advanceCents,
        deliveryUrl: newDeliveryUrl.trim() || undefined,
        paymentUrl: newPaymentUrl.trim() || null,
        workflowStage: newWorkflowStage,
        notes: newNotes.trim() || undefined,
        currency: newCurrency,
        issueDate: today,
        dueDate: newDueDate || null,
        status: newStatus,
      });

      await draftStore.clear();
      closeAddInvoiceModal(false);
      requestId.current = null;
      setNewLineItems([
        { id: "1", description: "", quantity: 1, unitPrice: "" },
      ]);
      setLinkedTaskIds([]);
      setNewDiscount("");
      setNewTaxRate("");
      setNewDeliveryUrl("");
      setNewPaymentUrl("");
      setNewWorkflowStage(null);
      setClientWhatsApp("");
      setClientPhone("");
      setNewNotes("");
      setNewDueDate("");
      setNewStatus("UNPAID");
      showToast(`Invoice ${created.code} created.`);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to create invoice";
      showToast(msg, "error");
    } finally {
      setIsSubmittingNew(false);
    }
  };

  // Open Record Payment Modal
  const handleOpenPayment = (
    inv: InvoiceWithClient,
    targetType?: "advance" | "full",
  ) => {
    setPaymentInvoice(inv);
    const today = localDateKey(new Date());
    setPaymentDate(today);

    const due = paymentDue(inv);
    const initial =
      targetType === "full" ? due.balance : due.advance || due.balance;
    const amount = (initial / 100).toFixed(2);
    paymentRequest.current = null;
    setPaymentAmount(amount);
    setPaymentShare(computePercentFromAmount(amount, inv.amountCents));

    setPaymentReference(
      `SLIP-${crypto.randomUUID().slice(0, 4).toUpperCase()}`,
    );
    setSelectedSlip(null);
    setSlipScanResult(null);
    setSlipScanError(null);
    setIsScanningSlip(false);
    setShowPaymentModal(true);
    setActionMenu(null);
    setStatusMenu(null);
  };

  const runSlipOcrScan = async (options: {
    file?: File | Blob;
    stagedToken?: string;
    fileName?: string;
  }) => {
    const api = window.billflow?.ai?.scanPaymentSlip;
    if (!api || !paymentInvoice) return;
    const isPdf = Boolean(
      options.fileName?.toLowerCase().endsWith(".pdf") ||
        (options.file && options.file.type === "application/pdf"),
    );
    if (isPdf) {
      setSlipScanResult(null);
      setSlipScanError(null);
      return;
    }

    setIsScanningSlip(true);
    setSlipScanError(null);
    try {
      const remainingCents = Math.max(
        0,
        paymentInvoice.amountCents - (paymentInvoice.paidCents || 0),
      );
      const advanceRemainingCents =
        paymentInvoice.advanceCents &&
        (paymentInvoice.paidCents || 0) < paymentInvoice.advanceCents
          ? paymentInvoice.advanceCents - (paymentInvoice.paidCents || 0)
          : 0;

      let imageBase64: string | undefined;
      if (options.file && options.file.type.startsWith("image/")) {
        const processed = await preprocessScreenshotForOcr(options.file, {
          autoInvertDark: true,
        });
        imageBase64 = processed.dataUrl;
      }

      const scanned = await api({
        ...(imageBase64
          ? { imageBase64 }
          : options.stagedToken
            ? { stagedToken: options.stagedToken }
            : {}),
        expectedAmountCents: remainingCents,
        expectedAdvanceCents: advanceRemainingCents,
        expectedCurrency: paymentInvoice.currency,
      });

      setSlipScanResult(scanned);
      if (scanned.amount) {
        setPaymentAmount(scanned.amount);
        setPaymentShare(
          computePercentFromAmount(scanned.amount, paymentInvoice.amountCents),
        );
      }
      if (scanned.paymentDate) setPaymentDate(scanned.paymentDate);
      if (scanned.reference) setPaymentReference(scanned.reference);
      if (scanned.matchLabel) {
        showToast(`Bank slip verified: ${scanned.matchLabel}.`);
      } else if (scanned.amount) {
        showToast("Auto-filled payment details from bank slip.");
      }
    } catch (err) {
      setSlipScanResult(null);
      setSlipScanError(
        err instanceof Error
          ? err.message
          : "Could not read text from this payment slip.",
      );
    } finally {
      setIsScanningSlip(false);
    }
  };

  const handlePickReceipt = async () => {
    if (workflow?.attachments?.chooseFile) {
      try {
        const file = await workflow.attachments.chooseFile();
        if (file) {
          setSelectedSlip(file);
          void runSlipOcrScan({
            stagedToken: file.path,
            fileName: file.name,
          });
          return;
        }
      } catch {
        // Fallback to HTML input
      }
    }
    slipFileInputRef.current?.click();
  };

  const stageBrowserFile = async (file: File) => {
    const maxReceiptBytes = 20 * 1024 * 1024;
    if (file.size <= 0 || file.size > maxReceiptBytes) {
      showToast(
        "Receipt must be a non-empty file smaller than 20 MB.",
        "error",
      );
      return;
    }
    if (workflow?.attachments?.stageFile) {
      try {
        const staged = await workflow.attachments.stageFile(file);
        if (staged) {
          setSelectedSlip(staged);
          void runSlipOcrScan({ file, fileName: file.name });
        }
        return;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Could not attach receipt file.",
          "error",
        );
        return;
      }
    }
    if (!workflow?.attachments?.stageDroppedFile) {
      showToast("Receipt staging is unavailable in this environment.", "error");
      return;
    }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const staged = await workflow.attachments.stageDroppedFile(
        file.name,
        bytes,
      );
      if (staged) {
        setSelectedSlip(staged);
        void runSlipOcrScan({ file, fileName: file.name });
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not attach receipt file.",
        "error",
      );
    }
  };

  const stageBrowserFileRef = useRef(stageBrowserFile);
  useEffect(() => {
    stageBrowserFileRef.current = stageBrowserFile;
  });

  // Allow pasting a bank transfer slip screenshot directly inside the Record Payment modal
  useEffect(() => {
    if (!showPaymentModal || !paymentInvoice) return;
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            event.preventDefault();
            const ext = blob.type.split("/")[1] || "png";
            const file = new File([blob], `bank-slip-${Date.now()}.${ext}`, {
              type: blob.type,
            });
            void stageBrowserFileRef.current(file);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [showPaymentModal, paymentInvoice]);

  const handleSlipInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void stageBrowserFile(file);
  };

  // Submit Payment
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentInvoice) return;

    const amountCents = parseAmountToCents(paymentAmount);
    if (amountCents <= 0) {
      showToast("Enter a valid payment amount greater than 0.", "error");
      return;
    }

    setIsSubmittingPayment(true);
    try {
      // A receipt never changes invoice terms. Keep one key across retries.
      const reqId = (paymentRequest.current ??= crypto.randomUUID());
      const res = await recordPayment({
        invoiceId: paymentInvoice.id,
        amountCents,
        currency: paymentInvoice.currency,
        receivedAt: paymentDate
          ? new Date(paymentDate).toISOString()
          : new Date().toISOString(),
        reference: paymentReference.trim() || undefined,
        requestId: reqId,
      });

      if (selectedSlip && workflow) {
        try {
          const slip = await workflow.attachments.select(
            { type: "payment", id: res.payment.id },
            crypto.randomUUID(),
            selectedSlip.path,
          );
          if (slip) {
            showToast(
              `Recorded payment of ${formatCents(amountCents, paymentInvoice.currency)} with receipt "${slip.originalName}".`,
            );
          } else {
            showToast(
              `Recorded payment of ${formatCents(amountCents, paymentInvoice.currency)} for ${paymentInvoice.code}.`,
            );
          }
        } catch (err: unknown) {
          const msg =
            err instanceof Error
              ? err.message
              : "Payment recorded, but receipt attachment failed.";
          showToast(msg, "error");
        }
      } else {
        showToast(
          `Recorded payment of ${formatCents(amountCents, paymentInvoice.currency)} for ${paymentInvoice.code}.`,
        );
      }

      setShowPaymentModal(false);
      setSelectedSlip(null);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String(err.message)
          : "Failed to record payment";
      showToast(msg, "error");
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  // Open PDF
  const handleOpenPdf = async (inv: InvoiceWithClient) => {
    try {
      await exportInvoicePdf(inv.id);
      await openInvoicePdf(inv.id);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not open invoice PDF";
      showToast(msg, "error");
    }
  };

  // Reveal PDF in folder
  const handleRevealPdf = async (inv: InvoiceWithClient) => {
    try {
      await exportInvoicePdf(inv.id);
      await openInvoicePdf(inv.id, true);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not reveal PDF in folder";
      showToast(msg, "error");
    }
  };

  // Open Payment Inspector
  const handleOpenInspector = (inv: InvoiceWithClient) => {
    setInspectingInvoice(inv);
    setActionMenu(null);
  };

  // Attach receipt to an existing payment
  const handleAttachReceiptToPayment = async (paymentId: string) => {
    if (!workflow) return;
    try {
      const slip = await workflow.attachments.select(
        { type: "payment", id: paymentId },
        crypto.randomUUID(),
      );
      if (slip) {
        showToast(`Receipt "${slip.originalName}" attached.`);
        const list = await workflow.attachments.list({
          type: "payment",
          id: paymentId,
        });
        setPaymentAttachments((prev) => ({ ...prev, [paymentId]: list }));
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to attach receipt";
      showToast(msg, "error");
    }
  };

  // Replace an existing payment slip if the wrong file was uploaded
  const handleReplaceReceiptOnPayment = async (
    paymentId: string,
    attachmentId: string,
  ) => {
    if (!workflow) return;
    try {
      const slip = await workflow.attachments.replace(attachmentId);
      if (slip) {
        showToast(`Payment slip updated to "${slip.originalName}".`);
        const list = await workflow.attachments.list({
          type: "payment",
          id: paymentId,
        });
        setPaymentAttachments((prev) => ({ ...prev, [paymentId]: list }));
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to update payment slip";
      showToast(msg, "error");
    }
  };

  return (
    <div className="workspace-page motion-page">
      {/* Zentra Top Header */}
      <PageHeader title="Invoices">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" type="button" onClick={handleOpenAddModal}>
            <Plus className="w-4 h-4" strokeWidth={2.2} />
            <span>New Invoice</span>
          </Button>
        </div>
      </PageHeader>
      {(hasOpenedBulkImport || Boolean(importTrigger)) && (
        <InvoiceBulkImportControl
          open={Boolean(importTrigger)}
          returnFocusTo={importTrigger}
          onOpenChange={(open) => {
            if (!open) setImportTrigger(null);
          }}
          clients={clients}
          defaultCurrency={
            (settings?.defaultCurrency || activeCurrency || "USD") as Currency
          }
          defaultDueDays={settings?.defaultDueDays ?? 7}
          createInvoice={createInvoice}
          onImported={async (count) => {
            await refresh();
            showToast(
              `Imported ${count} invoice${count === 1 ? "" : "s"} from CSV.`,
            );
          }}
          onError={(msg) => showToast(msg, "error")}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 w-full">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl
            label="Billing section switcher"
            value={viewMode}
            onChange={(val) =>
              setViewMode(val as "invoices" | "quotes" | "recurring")
            }
            options={[
              { value: "invoices", label: "Invoices" },
              { value: "quotes", label: "Proposals & Quotes" },
              { value: "recurring", label: "Recurring Retainers" },
            ]}
          />
          {viewMode === "invoices" && activeClientFilterObj && (
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-accent-faint dark:bg-accent-soft border border-border-accent dark:border-border-accent text-accent dark:text-accent text-xs font-semibold rounded-full">
              <span>Client: {activeClientFilterObj.name}</span>
              <Button
                variant="ghost"
                size="icon"
                type="button"
                onClick={() => router.push("/invoices")}
                title="Clear filter"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}
        </div>

        {viewMode === "invoices" && (
          <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-content-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search invoices and clients"
                placeholder="Search invoices, clients..."
                className="ui-field ui-search-input w-full pl-9 pr-8 text-xs !rounded-full"
                style={{ paddingLeft: "var(--space-10)" }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-content-neutral-400 hover:text-content-neutral-700 p-1"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <SelectDropdown<FilterTab>
              value={activeTab}
              onChange={setActiveTab}
              options={INVOICE_STATUS_FILTER_OPTIONS}
              ariaLabel="Invoice status"
              renderValue={(opt) =>
                opt?.value === "All Invoices"
                  ? "Status: All"
                  : `Status: ${opt?.label}`
              }
              buttonClassName="zentra-control-pill--white min-w-[144px]"
              menuClassName="w-48"
            />

            <div className="relative inline-block">
              <button
                onKeyDown={openMenuOnArrow}
                type="button"
                onClick={(e) =>
                  setToolsMenuOpen(toolsMenuOpen ? null : e.currentTarget)
                }
                aria-haspopup="menu"
                aria-expanded={!!toolsMenuOpen}
                aria-controls={toolsMenuOpen ? invoiceToolsId : undefined}
                className="zentra-control-pill--white"
              >
                <span>Tools</span>
                <ChevronDown
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-200 ${
                    toolsMenuOpen ? "" : ""
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {toolsMenuOpen && (
                  <FloatingMenu
                    id={invoiceToolsId}
                    anchor={toolsMenuOpen}
                    label="Invoice tools"
                    align="right"
                    onClose={() => setToolsMenuOpen(null)}
                  >
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(null);
                          setImportTrigger(toolsMenuOpen);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-[10px] text-[12.5px] font-medium text-left text-content-neutral-700 hover:bg-surface-neutral-100 hover:text-content-neutral-950 transition-colors cursor-pointer outline-none"
                      >
                        <Download
                          className={`w-3.5 h-3.5 shrink-0 ${ACCENT_ICON_CLASS}`}
                          aria-hidden="true"
                        />
                        <span>Bulk Import CSV</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(null);
                          setIsExportDialogOpen(true);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-[10px] text-[12.5px] font-medium text-left text-content-neutral-700 hover:bg-surface-neutral-100 hover:text-content-neutral-950 transition-colors cursor-pointer outline-none"
                      >
                        <Upload
                          className="w-3.5 h-3.5 shrink-0 opacity-75"
                          aria-hidden="true"
                        />
                        <span>Export invoices</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(null);
                          setShowOverdueSummary(true);
                        }}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-[10px] text-[12.5px] font-medium text-left text-content-neutral-700 hover:bg-surface-neutral-100 hover:text-content-neutral-950 transition-colors cursor-pointer outline-none"
                      >
                        <FileSpreadsheet
                          className="w-3.5 h-3.5 shrink-0 opacity-75"
                          aria-hidden="true"
                        />
                        <span>Overdue summary and CSV</span>
                      </button>
                    </div>
                  </FloatingMenu>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          ZENTRA 3-CARD INVOICES BENTO HEADER ROW
         ===================================================================== */}
      {viewMode === "quotes" ? (
        <QuotesTab onConvertedToInvoice={() => setViewMode("invoices")} />
      ) : viewMode === "recurring" ? (
        <RecurringRulesTab onInvoiceGenerated={() => setViewMode("invoices")} />
      ) : (
        <>
          {/* Invoice register */}
          <details open className="ui-card group/billing-summary px-4 py-2">
            <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
              <ChevronDown
                size={16}
                aria-hidden="true"
                className="shrink-0 -rotate-90 text-content-neutral-500 group-open/billing-summary:rotate-0 motion-safe:transition-transform rtl:rotate-90"
              />
              <span>Billing summary and export status</span>
            </summary>
            <div className="mt-3 space-y-3">
              <WorkspaceActivityPanel exportsOnly />
              <ReportingGuard>
                {(() => {
                  const issued = reporting.invoices.filter(
                    (inv) => inv.status !== "DRAFT",
                  );
                  const billed = issued.reduce(
                    (sum, inv) => sum + inv.amountCents,
                    0,
                  );
                  const collected = issued.reduce(
                    (sum, inv) => sum + (inv.paidCents ?? 0),
                    0,
                  );
                  const balance = (inv: (typeof issued)[number]) =>
                    Math.max(0, inv.amountCents - (inv.paidCents ?? 0));
                  const open = issued.filter((inv) => balance(inv) > 0);
                  const overdue = open.filter((inv) => isPastDue(inv));
                  const outstanding = open.reduce(
                    (sum, inv) => sum + balance(inv),
                    0,
                  );
                  const pastDue = overdue.reduce(
                    (sum, inv) => sum + balance(inv),
                    0,
                  );
                  const money = (value: number) =>
                    formatCents(value, primaryCurrency);
                  return (
                    <div className="kpi-strip grid grid-cols-1 lg:grid-cols-12 gap-3">
                      <section className="lg:col-span-5 ui-card kpi-strip-card">
                        <h2>Billed & Collected</h2>
                        <div>
                          <div className="summary-value">{money(billed)}</div>
                          <p className="summary-caption">
                            {issued.length} issued invoice
                            {issued.length === 1 ? "" : "s"} · {primaryCurrency}
                          </p>
                        </div>
                        <DataBreakdown
                          label="Share of total billed"
                          total={billed}
                          rows={[
                            {
                              label: "Collected",
                              value: collected,
                              display: money(collected),
                              tone: "green",
                            },
                            {
                              label: "Remaining balance",
                              value: outstanding,
                              display: money(outstanding),
                              tone: "blue",
                            },
                          ]}
                        />
                      </section>
                      <section className="lg:col-span-4 ui-card kpi-strip-card">
                        <div className="flex items-center justify-between gap-2">
                          <h2>Total Outstanding</h2>
                          <span className="zentra-pill-badge">
                            {open.length} open
                          </span>
                        </div>
                        <div>
                          <div className="summary-value">
                            {money(outstanding)}
                          </div>
                          <p className="summary-caption">
                            {open.length
                              ? "Balances still to collect"
                              : "All issued invoices are settled"}
                          </p>
                        </div>
                        <DataBreakdown
                          label="Outstanding balance by due status"
                          total={outstanding}
                          rows={[
                            {
                              label: "Within payment terms",
                              value: outstanding - pastDue,
                              display: money(outstanding - pastDue),
                              tone: "blue",
                            },
                            {
                              label: "Past due",
                              value: pastDue,
                              display: money(pastDue),
                              tone: "pink",
                            },
                          ]}
                        />
                      </section>
                      <section className="lg:col-span-3 ui-card kpi-strip-card">
                        <div className="flex items-center justify-between gap-2">
                          <h2>Overdue</h2>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleExportInvoicesCsv("overdue", "csv")
                              }
                              className="zentra-circle-btn zentra-circle-btn--sm text-content-neutral-600 hover:text-content-neutral-900"
                              aria-label="Export overdue invoices to CSV"
                              title="Export Overdue Invoices to CSV (.csv)"
                            >
                              <Upload className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleExportInvoicesCsv("overdue", "excel")
                              }
                              className="zentra-circle-btn zentra-circle-btn--sm hover:!border-accent/50 !text-accent-deep-solid dark:!text-accent"
                              aria-label="Export overdue invoices to Excel"
                              title="Convert & Export Overdue Invoices to Excel (.xls)"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowOverdueSummary(true)}
                              className="zentra-circle-btn zentra-circle-btn--sm text-rose-600 hover:text-rose-700 dark:text-rose-400"
                              aria-label="View Overdue Summary and Aging"
                              title="View Overdue Summary and Aging Breakdown"
                            >
                              <AlertCircle className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div>
                          <div className="summary-value">{money(pastDue)}</div>
                          <p className="summary-caption mt-1">
                            {overdue.length} past-due invoice
                            {overdue.length === 1 ? "" : "s"}
                          </p>
                        </div>
                        <MonthlyBars
                          label={`Unpaid by due month · ${primaryCurrency}`}
                          formatValue={money}
                          points={recentMonths().map((month) => ({
                            ...month,
                            value: overdue
                              .filter((inv) =>
                                inv.dueDate?.startsWith(month.key),
                              )
                              .reduce((sum, inv) => sum + balance(inv), 0),
                          }))}
                        />
                      </section>
                    </div>
                  );
                })()}
              </ReportingGuard>
            </div>
          </details>

          <div className="ui-card record-list-card">
            <div className="record-list-heading">
              <div className="flex items-center gap-3">
                <h3 className="text-[16px] font-medium tracking-[-0.02em] text-content-neutral-950">
                  Invoices
                </h3>
                <span className="record-count">
                  {filteredInvoices.length}{" "}
                  {filteredInvoices.length === 1 ? "record" : "records"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedIds.length > 0 && (
                  <div className="flex items-center flex-wrap gap-2">
                    {isAllSelected &&
                      selectedIds.length < filteredInvoices.length && (
                        <Button
                          size="small"
                          variant="secondary"
                          onClick={() => setSelectedIds([...matchingIds])}
                        >
                          Select all {filteredInvoices.length} matching
                        </Button>
                      )}
                    <Button
                      variant="ghost"
                      size="small"
                      onClick={() => setSelectedIds([])}
                    >
                      Clear selection
                    </Button>
                    <span className="text-[12px] font-medium text-accent">
                      {selectedIds.length} selected ·{" "}
                      {selectedIds.length -
                        visibleInvoices.filter((i) => selectedSet.has(i.id))
                          .length}{" "}
                      on other pages
                    </span>
                    {isElectron && (
                      <>
                        <Button
                          variant="secondary"
                          size="small"
                          disabled={
                            exportingBatch ||
                            selectedIds.length > PDF_BATCH_LIMIT
                          }
                          onClick={() => void exportSelectedPdfs()}
                        >
                          {exportingBatch
                            ? "Exporting PDFs…"
                            : selectedIds.length > PDF_BATCH_LIMIT
                              ? `Export PDFs (max ${PDF_BATCH_LIMIT})`
                              : "Export PDFs"}
                        </Button>
                        <Button
                          variant="secondary"
                          size="small"
                          type="button"
                          aria-haspopup="dialog"
                          onClick={() => setBulkStatusIds(selectedIds)}
                        >
                          Change status
                        </Button>
                        <Button
                          variant="secondary"
                          size="small"
                          onClick={() => setTrashTargets(selectedIds)}
                        >
                          Move to Trash
                        </Button>
                      </>
                    )}
                    <Button
                      variant="secondary"
                      size="small"
                      type="button"
                      onClick={() => handleExportInvoicesCsv("selected", "csv")}
                      title="Export selected invoices to CSV (.csv)"
                    >
                      <Upload className="w-3.5 h-3.5 text-accent" />
                      <span>Export CSV</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="small"
                      type="button"
                      onClick={() =>
                        handleExportInvoicesCsv("selected", "excel")
                      }
                      title="Convert & export selected invoices to Excel (.xls)"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-accent" />
                      <span>Export Excel</span>
                    </Button>
                  </div>
                )}
                {activeTab === "Overdue" && (
                  <Button
                    variant="secondary"
                    size="small"
                    type="button"
                    onClick={() => setShowOverdueSummary(true)}
                    className="text-rose-700 bg-rose-50 border-rose-200 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900"
                    title="Open Overdue Summary & Aging Analysis"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Overdue Summary</span>
                  </Button>
                )}
              </div>
            </div>

            <InvoicesTable
              allInvoiceCount={allInvoices.length}
              filteredInvoiceCount={filteredInvoices.length}
              visibleInvoices={visibleInvoices}
              clients={clients}
              trackingOffers={trackingOffers}
              statusLabels={INVOICE_STATUS_LABELS}
              isDeletedClientSnapshot={isDeletedClientSnapshot}
              page={visibleInvoicePage}
              pageCount={invoicePageCount}
              onPageChange={setInvoicePage}
              selectedSet={selectedSet}
              isAllSelected={isAllSelected}
              highlightedInvoiceId={highlightedInvoiceId}
              loadingRows={loadingInvoiceRows}
              hasLoadError={Boolean(currentPage?.error)}
              onRetryRows={() => retryInvoicePage((value) => value + 1)}
              reducedMotion={Boolean(reducedMotion)}
              statusMenu={statusMenu}
              setStatusMenu={setStatusMenu}
              actionMenu={actionMenu}
              setActionMenu={setActionMenu}
              onSelectAll={handleSelectAll}
              onToggleSelect={handleToggleSelect}
              onOpenAddModal={handleOpenAddModal}
              onPreviewSample={() => setPreviewInvoice(getSampleInvoice())}
              onNavigateClient={(clientId) =>
                router.push(`/clients?client=${clientId}`)
              }
              onPreviewInvoice={setPreviewInvoice}
              onOpenPayment={handleOpenPayment}
              onOpenPdf={handleOpenPdf}
            />
          </div>
        </>
      )}

      {/* Add Invoice Modal with Itemized Services, Advance & PDF Export */}
      <MotionPresence>
        {showAddInvoiceModal && (
          <InvoiceEditorModal
            mode="create"
            code={newCode}
            setCode={setNewCode}
            status={newStatus}
            clientMode={clientMode}
            setClientMode={setClientMode}
            clientId={newClientId}
            setClientId={setNewClientId}
            clientName={clientName}
            setClientName={setClientName}
            clientEmail={clientEmail}
            setClientEmail={setClientEmail}
            clientContact={clientContact}
            setClientContact={setClientContact}
            clientCategory={clientCategory}
            setClientCategory={setClientCategory}
            clientPhone={clientPhone}
            setClientPhone={setClientPhone}
            clientWhatsApp={clientWhatsApp}
            setClientWhatsApp={setClientWhatsApp}
            saveAsPermanentClient={saveAsPermanentClient}
            setSaveAsPermanentClient={setSaveAsPermanentClient}
            clients={clients}
            currency={newCurrency}
            setCurrency={setNewCurrency}
            dueDate={newDueDate}
            setDueDate={setNewDueDate}
            lineItems={newLineItems}
            catalogItems={catalogItems}
            onUpdateItem={handleUpdateLineItem}
            onAddItem={handleAddLineItem}
            onRemoveItem={handleRemoveLineItem}
            onSelectCatalogItem={handleCatalogSelect}
            unbilledTasksCount={allUnbilledTasks.length}
            onOpenImportTasks={handleOpenImportTasksModal}
            deliveryUrl={newDeliveryUrl}
            setDeliveryUrl={setNewDeliveryUrl}
            defaultDeliveryUrl={settings?.defaultDeliveryUrl}
            paymentUrl={newPaymentUrl}
            setPaymentUrl={setNewPaymentUrl}
            workflowStage={newWorkflowStage}
            setWorkflowStage={setNewWorkflowStage}
            discount={newDiscount}
            setDiscount={setNewDiscount}
            taxRate={newTaxRate}
            setTaxRate={setNewTaxRate}
            totals={newTotals}
            requireAdvance={requireAdvance}
            setRequireAdvance={setRequireAdvance}
            advancePercent={advancePercent}
            setAdvancePercent={setAdvancePercent}
            notes={newNotes}
            setNotes={setNewNotes}
            draftAvailable={draftStore.available}
            onRestoreDraft={handleRestoreInvoiceDraft}
            onFormChangeCapture={() => {
              editedInvoiceFields.current = true;
            }}
            onPreviewDesign={() => {
              const targetClient =
                clientMode === "existing"
                  ? clients.find((c) => c.id === newClientId)
                  : undefined;
              const issueDate = new Date();
              const defaultDueDate = new Date(issueDate);
              defaultDueDate.setDate(
                defaultDueDate.getDate() +
                  (settings?.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS),
              );
              const draftPreview: InvoiceWithClient = {
                id: "draft-preview",
                code: newCode || "INV-DRAFT",
                clientName:
                  targetClient?.name || clientName || "Client Name",
                clientEmail: targetClient?.email || clientEmail || "",
                clientContactPerson:
                  targetClient?.contactPerson || clientContact,
                clientId: targetClient?.id ?? null,
                currency: newCurrency,
                status: newStatus,
                issueDate: localDateKey(issueDate),
                dueDate: newDueDate || localDateKey(defaultDueDate),
                amountCents: newTotals.amountCents,
                advanceCents: requireAdvance ? newTotals.advanceCents : 0,
                paidCents: 0,
                taxCents: newTotals.taxCents,
                discountCents: newTotals.discountCents,
                notes: newNotes,
                deliveryUrl: newDeliveryUrl || settings?.defaultDeliveryUrl,
                paymentUrl: newPaymentUrl || null,
                workflowStage: newWorkflowStage,
                items: newLineItems.map((li, idx) => ({
                  id: li.id || `it-${idx}`,
                  invoiceId: "draft-preview",
                  description: li.description || "Service item",
                  quantity: li.quantity || 1,
                  unitPriceCents: parseAmountToCents(li.unitPrice),
                  position: idx,
                })),
                payments: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              };
              setPreviewInvoice(draftPreview);
            }}
            isSubmitting={isSubmittingNew}
            onSubmit={handleAddInvoiceSubmit}
            onClose={closeAddInvoiceModal}
          />
        )}
      </MotionPresence>

      {/* Import Completed Tasks Modal */}
      <MotionPresence>
        {showImportTasksModal && (
          <ImportCompletedTasksModal
            activeDraftClientObj={activeDraftClientObj}
            clientMode={clientMode}
            clientName={clientName}
            newCurrency={newCurrency}
            allUnbilledTasks={allUnbilledTasks}
            clientFilteredUnbilledTasks={clientFilteredUnbilledTasks}
            displayedImportTasks={displayedImportTasks}
            importTasksShowAllClients={importTasksShowAllClients}
            setImportTasksShowAllClients={setImportTasksShowAllClients}
            selectedImportTaskIds={selectedImportTaskIds}
            importTaskFees={importTaskFees}
            setImportTaskFees={setImportTaskFees}
            getTaskDefaultFee={(task) => getTaskDefaultFee(task, newCurrency)}
            onToggleTask={handleToggleImportTask}
            onSelectAll={handleSelectAllImportTasks}
            onDeselectAll={handleDeselectAllImportTasks}
            onImportSelected={handleImportSelectedTasks}
            onClose={() => setShowImportTasksModal(false)}
          />
        )}
      </MotionPresence>

      {/* Record Payment Modal */}
      <MotionPresence>
        {showPaymentModal && paymentInvoice && (
          <RecordPaymentModal
            invoice={paymentInvoice}
            paymentAmount={paymentAmount}
            paymentShare={paymentShare}
            paymentDate={paymentDate}
            paymentReference={paymentReference}
            selectedSlip={selectedSlip}
            isDraggingSlip={isDraggingSlip}
            isScanningSlip={isScanningSlip}
            slipScanResult={slipScanResult}
            slipScanError={slipScanError}
            isElectron={isElectron}
            isSubmitting={isSubmittingPayment}
            slipFileInputRef={slipFileInputRef}
            onPaymentAmountChange={(amount) => {
              setPaymentAmount(amount);
              setPaymentShare(
                computePercentFromAmount(amount, paymentInvoice.amountCents),
              );
            }}
            onPaymentShareChange={(percent) => {
              setPaymentShare(percent);
              const cents = paymentAmountForShare(
                paymentInvoice.amountCents,
                percent,
              );
              setPaymentAmount(cents ? (cents / 100).toFixed(2) : "");
            }}
            onPaymentDateChange={setPaymentDate}
            onPaymentReferenceChange={setPaymentReference}
            onDraggingSlipChange={setIsDraggingSlip}
            onSlipFileDrop={stageBrowserFile}
            onSlipInputChange={handleSlipInputChange}
            onPickReceipt={handlePickReceipt}
            onRescanSlip={runSlipOcrScan}
            onClearSlip={() => {
              setSelectedSlip(null);
              setSlipScanResult(null);
              setSlipScanError(null);
            }}
            onSubmit={handlePaymentSubmit}
            onClose={() => {
              setShowPaymentModal(false);
              setSelectedSlip(null);
            }}
          />
        )}
      </MotionPresence>

      {/* Payment Inspection & Receipts Modal */}
      <MotionPresence>
        {inspectingInvoice && (
          <PaymentInspectionModal
            invoice={inspectingInvoice}
            error={receiptLoadFailed}
            onRetry={() => retryReceipts((n) => n + 1)}
            paymentAttachments={paymentAttachments}
            isLoadingAttachments={isLoadingAttachments}
            isElectron={isElectron}
            workflow={workflow}
            onClose={() => setInspectingInvoice(null)}
            onUpdateInvoice={(updated) => setInspectingInvoice(updated)}
            onRefresh={refresh}
            onAttachReceipt={(paymentId) =>
              handleAttachReceiptToPayment(paymentId)
            }
            onReplaceReceipt={(paymentId, attachmentId) =>
              handleReplaceReceiptOnPayment(paymentId, attachmentId)
            }
            onToast={(msg) => showToast(msg)}
          />
        )}
      </MotionPresence>

      {/* Edit Invoice Modal */}
      <MotionPresence>
        {editingInvoice && (
          <InvoiceEditorModal
            mode="edit"
            invoice={editingInvoice}
            deletedClientSnapshot={isDeletedClientSnapshot(
              editingInvoice.clientSnapshot,
            )}
            code={editCode}
            setCode={setEditCode}
            status={editStatus}
            setStatus={setEditStatus}
            clientId={editClientId}
            setClientId={setEditClientId}
            clients={clients}
            currency={editCurrency}
            setCurrency={setEditCurrency}
            dueDate={editDueDate}
            setDueDate={setEditDueDate}
            lineItems={editLineItems}
            catalogItems={catalogItems}
            onUpdateItem={handleUpdateEditLineItem}
            onAddItem={handleAddEditLineItem}
            onRemoveItem={handleRemoveEditLineItem}
            onSelectCatalogItem={handleEditCatalogSelect}
            deliveryUrl={editDeliveryUrl}
            setDeliveryUrl={setEditDeliveryUrl}
            defaultDeliveryUrl={settings?.defaultDeliveryUrl}
            paymentUrl={editPaymentUrl}
            setPaymentUrl={setEditPaymentUrl}
            workflowStage={editWorkflowStage}
            setWorkflowStage={setEditWorkflowStage}
            discount={editDiscount}
            setDiscount={setEditDiscount}
            taxRate={editTaxRate}
            setTaxRate={setEditTaxRate}
            totals={editTotals}
            requireAdvance={editRequireAdvance}
            setRequireAdvance={setEditRequireAdvance}
            advancePercent={editAdvancePercent}
            setAdvancePercent={setEditAdvancePercent}
            notes={editNotes}
            setNotes={setEditNotes}
            isSubmitting={isSubmittingEdit}
            onSubmit={handleEditSubmit}
            onClose={() => setEditingInvoice(null)}
          />
        )}
      </MotionPresence>

      <MotionPresence>
        {trashTargets.length > 0 && (
          <ConfirmTrashDialog
            onClose={() => setTrashTargets([])}
            onConfirm={confirmDelete}
            title={isElectron ? "Move invoices to Trash?" : "Delete invoice?"}
            description={
              isElectron
                ? `${trashTargets.length} selected, including ${trashTargets.filter((id) => !visibleInvoices.some((row) => row.id === id)).length} on other pages. Moved invoices will be hidden from the register and financial totals. You can restore or permanently delete them from Trash at any time.`
                : "This removes the invoice from the browser preview."
            }
            isElectron={isElectron}
            isBusy={movingToTrash}
            showIcon={false}
          />
        )}
      </MotionPresence>

      {/* Overdue Invoices Summary & Collections Modal */}
      <MotionPresence>
        {showOverdueSummary && (
          <OverdueSummaryDialog
            isOpen={showOverdueSummary}
            onClose={() => setShowOverdueSummary(false)}
            invoices={allInvoices}
            primaryCurrency={primaryCurrency}
            freelancerName={settings?.businessName || ""}
            paymentInstructions={settings?.paymentDetails}
            onFilterToOverdue={() => setActiveTab("Overdue")}
            onInspectInvoice={(inv) => {
              void (async () => {
                const detail = (
                  await window.billflow?.invoices.details([inv.id])
                )?.[0];
                if (detail) setInspectingInvoice(detail);
              })().catch(() =>
                showToast("Could not load invoice details.", "error"),
              );
            }}
            showToast={showToast}
          />
        )}
      </MotionPresence>

      {/* Floating Status Menu */}
      <AnimatePresence initial={false}>
        {statusMenu && (
          <InvoiceStatusMenu
            statusMenu={statusMenu}
            onClose={() => setStatusMenu(null)}
            onChange={handleChangeStatus}
          />
        )}
      </AnimatePresence>

      {/* Bulk payment confirmation */}
      <MotionPresence>
        {bulkStatusIds.length > 0 && (
          <InvoiceStatusBulk
            ids={bulkStatusIds}
            hiddenCount={
              bulkStatusIds.filter(
                (id) => !visibleInvoices.some((row) => row.id === id),
              ).length
            }
            onClose={() => setBulkStatusIds([])}
            onSaved={async () => {
              setBulkStatusIds([]);
              setSelectedIds([]);
              await refresh();
              showToast("Invoice statuses updated.");
            }}
          />
        )}
      </MotionPresence>

      {/* Floating Actions Menu */}
      <AnimatePresence initial={false}>
        {actionMenu && (
          <InvoiceActionsMenu
            menu={actionMenu}
            onClose={() => setActionMenu(null)}
            actions={{
              preview: setPreviewInvoice,
              openPdf: handleOpenPdf,
              revealPdf: handleRevealPdf,
              payment: handleOpenPayment,
              receipts: handleOpenInspector,
              promote: handlePromoteClient,
              duplicate: handleDuplicateInvoice,
              edit: handleOpenEdit,
              trash: (invoice) => setTrashTargets([invoice.id]),
            }}
          />
        )}
      </AnimatePresence>

      {/* Visual Invoice Document Sheet Modal (from EPS template) */}
      <MotionPresence>
        {previewInvoice && (
          <InvoiceDocumentSheet
            invoice={previewInvoice}
            onClose={() => setPreviewInvoice(null)}
            onRecordPayment={() => {
              const inv = previewInvoice;
              setPreviewInvoice(null);
              if (inv.id !== "sample-preview" && inv.id !== "draft-preview") {
                handleOpenPayment(inv);
              }
            }}
          />
        )}
      </MotionPresence>
      <MotionPresence>
        {isExportDialogOpen && (
          <ExportReportDialog
            width={420}
            title={
              activeTab === "Overdue"
                ? "Export Overdue Report"
                : "Export Invoices"
            }
            subtitle={
              activeTab === "Overdue"
                ? "Choose a format for your overdue aging summary"
                : `${filteredInvoices.length} ${
                    filteredInvoices.length === 1 ? "invoice" : "invoices"
                  } in current view (${activeTab})`
            }
            onClose={() => setIsExportDialogOpen(false)}
            options={[
              {
                id: "csv",
                tone: "accent",
                title: "Export as CSV (.csv)",
                description:
                  "Standard RFC 4180 spreadsheet format for bookkeeping",
                icon: <Upload className="w-4.5 h-4.5" strokeWidth={1.9} />,
                onClick: () => {
                  handleExportInvoicesCsv(
                    activeTab === "Overdue" ? "overdue" : "current",
                    "csv",
                  );
                  setIsExportDialogOpen(false);
                },
              },
              {
                id: "excel",
                title: "Export as Excel (.xls)",
                description:
                  "Formatted Microsoft Excel workbook with summary totals",
                icon: (
                  <FileSpreadsheet className="w-4.5 h-4.5" strokeWidth={1.9} />
                ),
                onClick: () => {
                  handleExportInvoicesCsv(
                    activeTab === "Overdue" ? "overdue" : "current",
                    "excel",
                  );
                  setIsExportDialogOpen(false);
                },
              },
            ]}
          />
        )}
      </MotionPresence>
    </div>
  );
}
