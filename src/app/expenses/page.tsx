"use client";
import { workspaceDraft } from "@/lib/workspace-drafts";
import {
  useReportingData,
  ReportingGuard,
  ReportedMoney,
} from "@/context/ReportingContext";

import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { Dialog } from "@/components/ui/Dialog";

import { DataBreakdown, MonthlyBars } from "@/components/ui/DataGraphic";
import { recentMonths, localDateKey } from "@/lib/visual-metrics";

import {
  Button,
  PageHeader,
  Switch,
  EmptyState,
} from "@/components/ui/Workspace";

import { MotionPresence } from "@/components/ui/MotionSurface";
import { m } from "motion/react";
import { SPRING_NAV_GLIDE, listRowTransition } from "@/lib/motion";
import { useToast } from "@/context/ToastContext";

import React, { useState, useMemo, useEffect, useRef, Suspense } from "react";
import {
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Plus,
  Plane,
  Code2,
  Utensils,
  Package,
  Paperclip,
  ChevronLeft,
  ChevronRight,
  X,
  DollarSign,
  Cpu,
  Server,
  Search,
  Receipt,
  Pencil,
  Trash2,
  RotateCcw,
  Upload,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "@/components/icons";
import { preprocessScreenshotForOcr } from "@/lib/image-preprocess";
import type { AiExpenseReceiptScanResult } from "@/types/ai";
import { useExpenses, useInvoices, useData } from "@/lib/data/DataProvider";
import type { ExpenseItem } from "@/types/expenses";
import type { Currency, InvoiceWithClient } from "@/types/billing";
import type { ChosenAttachmentFile } from "@/types/workflow";
import { formatCents, formatDateDisplay } from "@/lib/format";
import {
  escapeCsvField,
  centsToDecimalString,
  downloadCsvFile,
} from "@/lib/csv-export";
import { SelectDropdown, SelectOption } from "@/components/ui/SelectDropdown";

function AdobeBrandIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <path
        d="M14.86 3H22v18l-7.14-18ZM9.14 3H2v18L9.14 3ZM12 9.66 16.57 21h-3.12l-1.38-3.6H8.95L12 9.66Z"
        fill="#EB1000"
      />
    </svg>
  );
}

function AnthropicBrandIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <path
        d="M13.827 3.52h3.603L24 20.48h-3.603l-6.57-16.96Zm-7.258 0h3.767L16.906 20.48h-3.674l-1.343-3.461H5.017l-1.344 3.46H0L6.57 3.522Zm4.132 10.595L8.453 7.687l-2.248 6.428h4.496Z"
        fill="#D97757"
      />
    </svg>
  );
}

function OpenAIBrandIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <path
        d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729Zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944Zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464ZM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872Zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667Zm2.0107-3.0231-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66ZM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3975.6813Zm1.0976-2.3654 2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"
        fill="#10A37F"
      />
    </svg>
  );
}

function VercelBrandIcon({
  className = "w-3.5 h-3.5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <path d="M12 2 24 22.7846H0L12 2Z" fill="currentColor" />
    </svg>
  );
}

const EXPENSE_CATEGORY_OPTIONS: SelectOption[] = [
  { value: "All Categories", label: "All Categories" },
  { value: "SOFTWARE", label: "SOFTWARE" },
  { value: "AI INFRASTRUCTURE", label: "AI INFRASTRUCTURE" },
  { value: "HOSTING", label: "HOSTING" },
  { value: "TRAVEL", label: "TRAVEL" },
  { value: "MEALS", label: "MEALS" },
  { value: "OFFICE", label: "OFFICE" },
  { value: "HARDWARE", label: "HARDWARE" },
];

/** Builds an RFC 4180 CSV report for expenses with per-currency totals. */
function generateExpensesCsv(
  items: ExpenseItem[],
  invoiceMap: Map<string, InvoiceWithClient>,
): string {
  const headers = [
    "Date",
    "Merchant",
    "Description",
    "Category",
    "Linked Invoice",
    "Currency",
    "Amount",
    "Tax Deductible",
    "Receipt Attached",
    "Receipt File",
  ];

  const rows = items.map((item) => {
    const hasReceipt = Boolean(item.attachments && item.attachments.length > 0);
    const receiptFiles = (item.attachments ?? [])
      .map((attachment) => attachment.originalName)
      .filter(Boolean)
      .join("; ");
    const linked = item.invoiceId ? invoiceMap.get(item.invoiceId) : undefined;
    const linkedLabel = linked ? `${linked.code} (${linked.clientName})` : "";

    return [
      escapeCsvField(item.incurredAt || ""),
      escapeCsvField(item.merchant),
      escapeCsvField(item.description || ""),
      escapeCsvField(item.category),
      escapeCsvField(linkedLabel),
      escapeCsvField(item.currency),
      escapeCsvField(centsToDecimalString(item.amountCents)),
      escapeCsvField(item.deductible ? "Yes" : "No"),
      escapeCsvField(hasReceipt ? "Yes" : "No"),
      escapeCsvField(receiptFiles),
    ].join(",");
  });

  const currencies = [...new Set(items.map((item) => item.currency))];
  for (const currency of currencies) {
    const currencyItems = items.filter((item) => item.currency === currency);
    const totalCents = currencyItems.reduce(
      (sum, item) => sum + item.amountCents,
      0,
    );
    const deductibleCents = currencyItems
      .filter((item) => item.deductible)
      .reduce((sum, item) => sum + item.amountCents, 0);
    const receiptCount = currencyItems.filter(
      (item) => (item.attachments?.length ?? 0) > 0,
    ).length;

    rows.push(
      [
        escapeCsvField("TOTALS"),
        escapeCsvField(
          `${currencyItems.length} ${currencyItems.length === 1 ? "expense" : "expenses"}`,
        ),
        escapeCsvField(
          `Deductible: ${centsToDecimalString(deductibleCents)} ${currency}`,
        ),
        "",
        "",
        escapeCsvField(currency),
        escapeCsvField(centsToDecimalString(totalCents)),
        "",
        escapeCsvField(`${receiptCount} with receipts`),
        "",
      ].join(","),
    );
  }

  return [headers.map(escapeCsvField).join(","), ...rows].join("\r\n");
}

export default function ExpensesPage() {
  return (
    <Suspense fallback={null}>
      <ExpensesContent />
    </Suspense>
  );
}

function ExpensesContent() {
  const [selectedCategory, setSelectedCategory] =
    useState<string>("All Categories");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(
    null,
  );
  const [deletingExpense, setDeletingExpense] = useState<{
    id: string;
    merchant: string;
  } | null>(null);
  const { showToast } = useToast();

  const {
    expenses,
    allExpenses,
    createExpense,
    updateExpense,
    deleteExpense,
    attachExpenseReceipt,
  } = useExpenses({ category: selectedCategory });
  const { allInvoices } = useInvoices();
  const invoiceMap = useMemo(
    () => new Map(allInvoices.map((inv) => [inv.id, inv])),
    [allInvoices],
  );

  const { workflow, activeCurrency, isElectron, refresh } = useData();
  const reporting = useReportingData();

  const [formData, setFormData] = useState({
    merchant: "",
    description: "",
    category: "SOFTWARE",
    amount: "",
    currency: activeCurrency || ("LKR" as Currency),
    date: localDateKey(new Date()),
    deductible: true,
    invoiceId: "",
  });
  const [stagedReceipt, setStagedReceipt] =
    useState<ChosenAttachmentFile | null>(null);
  const [isDraggingModalReceipt, setIsDraggingModalReceipt] = useState(false);
  const [dragOverExpenseId, setDragOverExpenseId] = useState<string | null>(
    null,
  );
  const [hasExpenseDraft, setHasExpenseDraft] = useState(false);
  const savingExpense = useRef(false);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const expenseRequest = useRef<{ id: string; details: string } | null>(null);
  const [receiptRetryId, setReceiptRetryId] = useState<string | null>(null);
  const [isScanningReceipt, setIsScanningReceipt] = useState(false);
  const [receiptScanResult, setReceiptScanResult] =
    useState<AiExpenseReceiptScanResult | null>(null);
  const [receiptScanError, setReceiptScanError] = useState<string | null>(null);

  const isExpenseFormDirty = () => {
    return Boolean(
      formData.merchant.trim() ||
      formData.description.trim() ||
      formData.amount.trim(),
    );
  };

  const saveExpenseDraft = async () => {
    if (!isExpenseFormDirty()) return;
    try {
      await workspaceDraft("billflow_draft_expense", JSON.stringify(formData));
      setHasExpenseDraft(true);
    } catch {}
  };

  const clearExpenseDraft = async () => {
    try {
      await workspaceDraft("billflow_draft_expense", null);
    } catch {}
    setHasExpenseDraft(false);
  };

  const handleRestoreExpenseDraft = async () => {
    try {
      const saved = await workspaceDraft("billflow_draft_expense");
      if (!saved) return;
      const draft = JSON.parse(saved);
      setFormData((prev) => ({ ...prev, ...draft }));
      showToast("Draft restored");
    } catch {}
  };

  const closeLogExpenseModal = (saveDraft = true) => {
    if (saveDraft && savingExpense.current) return;
    if (saveDraft && !editingExpense && !receiptRetryId) {
      saveExpenseDraft();
    }
    setIsLogModalOpen(false);
    expenseRequest.current = null;
    setReceiptRetryId(null);
    setEditingExpense(null);
    setStagedReceipt(null);
    setIsDraggingModalReceipt(false);
    setReceiptScanResult(null);
    setReceiptScanError(null);
    setIsScanningReceipt(false);
  };

  const openLogExpenseModal = async () => {
    setEditingExpense(null);
    setStagedReceipt(null);
    setIsDraggingModalReceipt(false);
    setReceiptScanResult(null);
    setReceiptScanError(null);
    setIsScanningReceipt(false);
    setFormData({
      merchant: "",
      description: "",
      category: "SOFTWARE",
      amount: "",
      currency: activeCurrency || ("LKR" as Currency),
      date: localDateKey(new Date()),
      deductible: true,
      invoiceId: "",
    });
    try {
      const saved = await workspaceDraft("billflow_draft_expense");
      setHasExpenseDraft(Boolean(saved));
    } catch {
      setHasExpenseDraft(false);
    }
    setIsLogModalOpen(true);
  };

  const runExpenseReceiptScan = async (options: {
    file?: File | Blob;
    stagedToken?: string;
    fileName?: string;
  }) => {
    const api = window.billflow?.ai?.scanExpenseReceipt;
    if (!api) return;
    const isPdf = Boolean(
      options.fileName?.toLowerCase().endsWith(".pdf") ||
        (options.file && options.file.type === "application/pdf"),
    );
    if (isPdf) {
      setReceiptScanResult(null);
      setReceiptScanError(null);
      return;
    }

    setIsScanningReceipt(true);
    setReceiptScanError(null);
    try {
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
      });

      setReceiptScanResult(scanned);
      setFormData((prev) => ({
        ...prev,
        ...(scanned.merchant ? { merchant: scanned.merchant } : {}),
        ...(scanned.description ? { description: scanned.description } : {}),
        ...(scanned.amount ? { amount: scanned.amount } : {}),
        ...(scanned.currency ? { currency: scanned.currency } : {}),
        ...(scanned.incurredAt ? { date: scanned.incurredAt } : {}),
        category: scanned.category || prev.category,
      }));
      showToast(
        `Receipt scanned: ${scanned.merchant || "Expense"} classified as ${scanned.category}.`,
      );
    } catch (err) {
      setReceiptScanResult(null);
      setReceiptScanError(
        err instanceof Error
          ? err.message
          : "Could not scan text from this receipt.",
      );
    } finally {
      setIsScanningReceipt(false);
    }
  };

  const handleOpenScanReceiptFlow = async () => {
    await openLogExpenseModal();
    if (workflow.attachments.chooseFile) {
      try {
        const chosen = await workflow.attachments.chooseFile();
        if (chosen) {
          setStagedReceipt(chosen);
          void runExpenseReceiptScan({
            stagedToken: chosen.path,
            fileName: chosen.name,
          });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Could not select receipt.",
          "error",
        );
      }
    }
  };

  const openEditExpenseModal = (item: ExpenseItem) => {
    setEditingExpense(item);
    setStagedReceipt(null);
    setIsDraggingModalReceipt(false);
    setHasExpenseDraft(false);
    setFormData({
      merchant: item.merchant,
      description: item.description || "",
      category: item.category || "SOFTWARE",
      amount: (item.amountCents / 100).toFixed(2),
      currency: item.currency,
      date: item.incurredAt || localDateKey(new Date()),
      deductible: Boolean(item.deductible),
      invoiceId: item.invoiceId || "",
    });
    setIsLogModalOpen(true);
  };

  const [openedExpenseId, setOpenedExpenseId] = useState<string | null>(null);
  useWorkspaceCommand("create", () => {
    openLogExpenseModal();
    return true;
  });
  useWorkspaceCommand("expense", (id) => {
    if (!allExpenses.some((expense) => expense.id === id)) return false;
    setOpenedExpenseId(id);
    setCurrentPage(1);
    return true;
  });

  const stageExpenseReceiptFile = async (file: File) => {
    if (file.size <= 0 || file.size > 20 * 1024 * 1024) {
      showToast("Receipt must be a non-empty file smaller than 20 MB.", "error");
      return null;
    }
    if (workflow.attachments.stageFile) {
      return workflow.attachments.stageFile(file);
    }
    if (workflow.attachments.stageDroppedFile) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      return workflow.attachments.stageDroppedFile(file.name, bytes);
    }
    showToast("Receipt staging is unavailable in this environment.", "error");
    return null;
  };

  const handleModalReceiptFileRef = useRef(async (file: File) => {
    try {
      const staged = await stageExpenseReceiptFile(file);
      if (staged) {
        setStagedReceipt(staged);
        void runExpenseReceiptScan({ file, fileName: file.name });
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not stage receipt file.",
        "error",
      );
    }
  });
  useEffect(() => {
    handleModalReceiptFileRef.current = async (file: File) => {
      try {
        const staged = await stageExpenseReceiptFile(file);
        if (staged) {
          setStagedReceipt(staged);
          void runExpenseReceiptScan({ file, fileName: file.name });
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Could not stage receipt file.",
          "error",
        );
      }
    };
  });

  // Allow pasting a receipt screenshot directly inside the Log Expense modal
  useEffect(() => {
    if (!isLogModalOpen) return;
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            event.preventDefault();
            const ext = blob.type.split("/")[1] || "png";
            const file = new File([blob], `expense-receipt-${Date.now()}.${ext}`, {
              type: blob.type,
            });
            void handleModalReceiptFileRef.current(file);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [isLogModalOpen]);

  const toggleDeductible = async (item: ExpenseItem) => {
    try {
      await updateExpense(item.id, { deductible: !item.deductible });
      showToast(`Updated tax deductible status for ${item.merchant}`);
    } catch (err) {
      console.error(err);
      showToast("Failed to update expense", "error");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingExpense) return;
    const target = deletingExpense;
    const canTrash = Boolean(isElectron && window.billflow?.trash);
    try {
      if (canTrash) {
        await window.billflow!.trash!.move("expense", [target.id]);
        await refresh(["expenses"]);
      } else {
        await deleteExpense(target.id);
      }
      setDeletingExpense(null);
      if (canTrash) {
        let undone = false;
        showToast(`Moved expense for ${target.merchant} to Trash.`, {
          type: "success",
          durationMs: 6000,
          action: {
            label: "Undo",
            onClick: () => {
              if (undone) return;
              undone = true;
              void (async () => {
                try {
                  await window.billflow!.trash!.restore("expense", [target.id]);
                  await refresh(["expenses"]);
                  showToast(`Restored expense for ${target.merchant} from Trash.`);
                } catch (err) {
                  showToast(
                    err instanceof Error
                      ? err.message
                      : "Could not restore expense from Trash.",
                    "error",
                  );
                }
              })();
            },
          },
        });
      } else {
        showToast(`Expense for ${target.merchant} deleted.`);
      }
    } catch (err) {
      console.error(err);
      showToast("Failed to delete expense.", "error");
    }
  };

  const applyPreset = (preset: {
    merchant: string;
    description: string;
    category: string;
    amount: string;
    currency?: Currency;
  }) => {
    setFormData((prev) => ({
      ...prev,
      merchant: preset.merchant,
      description: preset.description,
      category: preset.category,
      amount: preset.amount,
      currency: preset.currency || activeCurrency || "LKR",
      deductible: true,
    }));
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingExpense.current || !formData.merchant.trim() || !formData.amount) return;
    const parsedAmount = Number(formData.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    savingExpense.current = true;
    setIsSavingExpense(true);
    try {
      if (receiptRetryId) {
        const attached = await workflow.attachments.select(
          { type: "expense", id: receiptRetryId },
          crypto.randomUUID(),
        );
        if (!attached) return;
        closeLogExpenseModal(false);
        showToast("Receipt attached.");
        return;
      }

      const input = {
        merchant: formData.merchant.trim(),
        description: formData.description.trim() || "General operational expense",
        category: formData.category,
        amountCents: Math.round(parsedAmount * 100),
        currency: (formData.currency as Currency) || activeCurrency || "LKR",
        incurredAt: formData.date,
        deductible: formData.deductible,
        invoiceId: formData.invoiceId || null,
      };
      const details = JSON.stringify(input);
      if (expenseRequest.current?.details !== details) {
        expenseRequest.current = { id: crypto.randomUUID(), details };
      }
      const saved = editingExpense
        ? await updateExpense(editingExpense.id, input)
        : await createExpense({ ...input, requestId: expenseRequest.current.id });
      if (!editingExpense) await clearExpenseDraft();

      if (stagedReceipt) {
        try {
          const attached = await workflow.attachments.select(
            { type: "expense", id: saved.id },
            crypto.randomUUID(),
            stagedReceipt.path,
          );
          if (!attached) throw new Error("Could not attach the receipt.");
        } catch {
          setReceiptRetryId(saved.id);
          return;
        }
      }

      closeLogExpenseModal(false);
      showToast(`Saved expense of ${formatCents(input.amountCents, input.currency)} for ${saved.merchant}.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save expense",
        "error",
      );
    } finally {
      savingExpense.current = false;
      setIsSavingExpense(false);
    }
  };

  const handleAttachReceiptToRow = async (item: ExpenseItem) => {
    if (item.attachments && item.attachments.length > 0) {
      try {
        await workflow.attachments.open(item.attachments[0].id);
      } catch (err) {
        console.error(err);
        showToast(
          err instanceof Error ? err.message : "Could not open receipt file",
          "error",
        );
      }
    } else {
      try {
        const requestId = crypto.randomUUID();
        const attached = await attachExpenseReceipt(item.id, requestId);
        if (attached) {
          showToast(`Attached receipt ${attached.originalName}`);
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  const getCategoryIcon = (category: string, merchant?: string) => {
    const m = (merchant || "").toLowerCase();
    if (m.includes("adobe")) return <AdobeBrandIcon className="w-4 h-4" />;
    if (m.includes("anthropic") || m.includes("claude"))
      return <AnthropicBrandIcon className="w-4 h-4" />;
    if (m.includes("openai") || m.includes("chatgpt"))
      return <OpenAIBrandIcon className="w-4 h-4" />;
    if (m.includes("vercel"))
      return <VercelBrandIcon className="w-3.5 h-3.5" />;

    const cat = category.toUpperCase();
    if (cat.includes("TRAVEL")) return <Plane className="w-4.5 h-4.5" />;
    if (cat.includes("MEALS") || cat.includes("FOOD"))
      return <Utensils className="w-4.5 h-4.5" />;
    if (cat.includes("OFFICE") || cat.includes("HARDWARE"))
      return <Package className="w-4.5 h-4.5" />;
    if (cat.includes("AI")) return <Cpu className="w-4.5 h-4.5 text-accent" />;
    if (cat.includes("HOSTING") || cat.includes("SERVER"))
      return <Server className="w-4.5 h-4.5" />;
    if (cat.includes("SOFTWARE") || cat.includes("DEV"))
      return <Code2 className="w-4.5 h-4.5" />;
    return <DollarSign className="w-4.5 h-4.5" />;
  };

  const searchedExpenses = useMemo(() => {
    if (openedExpenseId)
      return allExpenses.filter((expense) => expense.id === openedExpenseId);
    if (!searchQuery.trim()) return expenses;
    const q = searchQuery.toLowerCase().trim();
    return expenses.filter((e) => {
      const linked = e.invoiceId ? invoiceMap.get(e.invoiceId) : undefined;
      return (
        e.merchant.toLowerCase().includes(q) ||
        (e.description && e.description.toLowerCase().includes(q)) ||
        e.category.toLowerCase().includes(q) ||
        Boolean(linked?.code.toLowerCase().includes(q)) ||
        Boolean(linked?.clientName.toLowerCase().includes(q))
      );
    });
  }, [expenses, searchQuery, openedExpenseId, allExpenses, invoiceMap]);

  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const handleExportCsvReport = () => {
    try {
      const todayStr = localDateKey();
      const csv = generateExpensesCsv(searchedExpenses, invoiceMap);
      const isFiltered =
        Boolean(openedExpenseId) ||
        selectedCategory !== "All Categories" ||
        Boolean(searchQuery.trim());
      const filename = isFiltered
        ? `expenses-report-filtered-${todayStr}.csv`
        : `expenses-report-${todayStr}.csv`;
      downloadCsvFile(filename, csv);
      const count = searchedExpenses.length;
      setIsExportDialogOpen(false);
      showToast(
        `Exported ${count} ${count === 1 ? "expense" : "expenses"} to ${filename}.`,
      );
    } catch (err) {
      console.error(err);
      showToast("Failed to export expenses report.", "error");
    }
  };

  const handleExportPdfReport = async () => {
    setIsExportingPdf(true);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const pdfDoc = await PDFDocument.create();
      const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

      const pageWidth = 595.28;
      const pageHeight = 841.89;
      const marginX = 44;
      const rowHeight = 20;
      const todayStr = localDateKey();

      const sanitizePdfText = (value: string, maxLen = 42) => {
        const clean = value.replace(/[^\x20-\x7E]/g, " ").trim();
        return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}...` : clean;
      };

      let page = pdfDoc.addPage([pageWidth, pageHeight]);
      let y = pageHeight - 52;

      const drawHeader = (currentPage: typeof page) => {
        currentPage.drawText("BillFlow — Expenses Report", {
          x: marginX,
          y,
          size: 18,
          font: fontBold,
          color: rgb(0.08, 0.09, 0.12),
        });
        y -= 18;
        currentPage.drawText(
          `Generated ${todayStr}  |  Category: ${sanitizePdfText(selectedCategory, 28)}  |  Records: ${searchedExpenses.length}`,
          {
            x: marginX,
            y,
            size: 9.5,
            font: fontRegular,
            color: rgb(0.42, 0.44, 0.49),
          },
        );
        y -= 24;

        // Table header
        currentPage.drawRectangle({
          x: marginX,
          y: y - 4,
          width: pageWidth - marginX * 2,
          height: 20,
          color: rgb(0.95, 0.95, 0.97),
        });
        currentPage.drawText("Date", { x: marginX + 6, y: y + 2, size: 9, font: fontBold, color: rgb(0.25, 0.27, 0.32) });
        currentPage.drawText("Merchant / Description", { x: marginX + 76, y: y + 2, size: 9, font: fontBold, color: rgb(0.25, 0.27, 0.32) });
        currentPage.drawText("Category", { x: marginX + 290, y: y + 2, size: 9, font: fontBold, color: rgb(0.25, 0.27, 0.32) });
        currentPage.drawText("Deductible", { x: marginX + 382, y: y + 2, size: 9, font: fontBold, color: rgb(0.25, 0.27, 0.32) });
        currentPage.drawText("Amount", { x: marginX + 448, y: y + 2, size: 9, font: fontBold, color: rgb(0.25, 0.27, 0.32) });
        y -= 22;
      };

      drawHeader(page);

      if (searchedExpenses.length === 0) {
        page.drawText("No expenses recorded in this selection.", {
          x: marginX + 6,
          y,
          size: 10,
          font: fontRegular,
          color: rgb(0.45, 0.47, 0.52),
        });
      } else {
        for (const item of searchedExpenses) {
          if (y < 64) {
            page = pdfDoc.addPage([pageWidth, pageHeight]);
            y = pageHeight - 52;
            drawHeader(page);
          }
          const desc = item.description
            ? `${item.merchant} - ${item.description}`
            : item.merchant;
          page.drawText(sanitizePdfText(item.incurredAt.slice(0, 10), 12), {
            x: marginX + 6,
            y,
            size: 8.8,
            font: fontRegular,
            color: rgb(0.18, 0.2, 0.25),
          });
          page.drawText(sanitizePdfText(desc, 36), {
            x: marginX + 76,
            y,
            size: 8.8,
            font: fontRegular,
            color: rgb(0.1, 0.11, 0.14),
          });
          page.drawText(sanitizePdfText(item.category, 16), {
            x: marginX + 290,
            y,
            size: 8.5,
            font: fontRegular,
            color: rgb(0.32, 0.34, 0.4),
          });
          page.drawText(item.deductible ? "Yes" : "No", {
            x: marginX + 394,
            y,
            size: 8.8,
            font: fontRegular,
            color: rgb(0.25, 0.27, 0.32),
          });
          page.drawText(
            sanitizePdfText(formatCents(item.amountCents, item.currency), 16),
            {
              x: marginX + 448,
              y,
              size: 8.8,
              font: fontBold,
              color: rgb(0.08, 0.09, 0.12),
            },
          );
          page.drawLine({
            start: { x: marginX, y: y - 5 },
            end: { x: pageWidth - marginX, y: y - 5 },
            thickness: 0.5,
            color: rgb(0.9, 0.91, 0.93),
          });
          y -= rowHeight;
        }
      }

      const bytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const isFiltered =
        Boolean(openedExpenseId) ||
        selectedCategory !== "All Categories" ||
        Boolean(searchQuery.trim());
      const filename = isFiltered
        ? `expenses-report-filtered-${todayStr}.pdf`
        : `expenses-report-${todayStr}.pdf`;
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      setIsExportDialogOpen(false);
      showToast(`Exported PDF report to ${filename}.`);
    } catch (err) {
      console.error(err);
      showToast("Failed to generate expenses PDF report.", "error");
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrintReport = () => {
    setIsExportDialogOpen(false);
    if (typeof window !== "undefined") {
      setTimeout(() => window.print(), 180);
    }
  };

  const itemsPerPage = 8;
  const totalPages = Math.max(
    1,
    Math.ceil(searchedExpenses.length / itemsPerPage),
  );
  const safePage = Math.min(currentPage, totalPages);
  const paginatedExpenses = useMemo(() => {
    return searchedExpenses.slice(
      (safePage - 1) * itemsPerPage,
      safePage * itemsPerPage,
    );
  }, [searchedExpenses, safePage]);

  return (
    <div className="workspace-page motion-page">
      {/* Page Header */}
      <PageHeader title="Expenses">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-content-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search expenses..."
              className="ui-field ui-search-input pl-9 pr-8 text-xs font-medium w-40 sm:w-44 border border-line-neutral-200"
              style={{ paddingLeft: "38px" }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-neutral-400 hover:text-content-neutral-700 p-0.5 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <SelectDropdown
            value={selectedCategory}
            onChange={(val) => {
              setSelectedCategory(val);
              setCurrentPage(1);
            }}
            options={EXPENSE_CATEGORY_OPTIONS}
            buttonClassName="zentra-control-pill--white w-40"
            menuClassName="w-48"
          />

          <Button
            variant="secondary"
            type="button"
            onClick={() => setIsExportDialogOpen(true)}
            title="Export as PDF, print, or download CSV"
            className="group"
          >
            <Download className="w-4 h-4" strokeWidth={2} />
            <span>Export Report</span>
          </Button>

          <Button
            variant="secondary"
            type="button"
            onClick={() => void handleOpenScanReceiptFlow()}
            title="Scan a receipt image with offline OCR + AI category detection"
          >
            <Sparkles className="w-4 h-4 text-accent" />
            <span>Scan Receipt</span>
          </Button>

          <Button variant="primary" onClick={openLogExpenseModal}>
            <Plus />
            Log Expense
          </Button>
        </div>
      </PageHeader>
      {openedExpenseId && (
        <div className="flex items-center gap-3 text-sm text-content-neutral-800">
          Showing selected expense
          <Button
            variant="secondary"
            size="small"
            onClick={() => setOpenedExpenseId(null)}
          >
            Show all expenses
          </Button>
        </div>
      )}

      {/* =====================================================================
          ZENTRA 3-CARD EXPENSES BENTO HEADER ROW
         ===================================================================== */}
      <ReportingGuard>
        {(() => {
          const records = reporting.expenses;
          const total = records.reduce(
            (sum, expense) => sum + expense.amountCents,
            0,
          );
          const deductible = records
            .filter((expense) => expense.deductible)
            .reduce((sum, expense) => sum + expense.amountCents, 0);
          const receipts = records.filter(
            (expense) => expense.attachments?.length,
          ).length;
          const money = (value: number) =>
            formatCents(value, reporting.currency);
          return (
            <div className="kpi-strip grid grid-cols-1 lg:grid-cols-3 gap-3">
              <section className="ui-card kpi-strip-card">
                <h2>Operating Expenses</h2>
                <div>
                  <div className="summary-value">{money(total)}</div>
                  <p className="summary-caption">
                    {records.length} expense{records.length === 1 ? "" : "s"} ·{" "}
                    {reporting.currency}
                  </p>
                </div>
                <DataBreakdown
                  label="Expenses by deductibility"
                  total={total}
                  rows={[
                    {
                      label: "Marked deductible",
                      value: deductible,
                      display: money(deductible),
                      tone: "green",
                    },
                    {
                      label: "Other expenses",
                      value: total - deductible,
                      display: money(total - deductible),
                    },
                  ]}
                />
              </section>
              <section className="ui-card kpi-strip-card">
                <h2>Supporting Records</h2>
                <div>
                  <div className="summary-value">
                    {receipts}/{records.length}
                  </div>
                  <p className="summary-caption">
                    Expenses with an attached receipt
                  </p>
                </div>
                <DataBreakdown
                  label="Receipt coverage"
                  total={records.length}
                  rows={[
                    {
                      label: "With receipts",
                      value: receipts,
                      display: `${receipts} expense${receipts === 1 ? "" : "s"}`,
                      tone: "green",
                    },
                    {
                      label: "Without receipts",
                      value: records.length - receipts,
                      display: `${records.length - receipts} expense${records.length - receipts === 1 ? "" : "s"}`,
                      tone: "pink",
                    },
                  ]}
                />
              </section>
              <section className="ui-card kpi-strip-card">
                <div>
                  <h2>Monthly Spending</h2>
                  <p className="summary-caption">
                    Recorded by expense date · {reporting.currency}
                  </p>
                </div>
                <MonthlyBars
                  label={`Last six months · ${reporting.currency}`}
                  formatValue={money}
                  points={recentMonths().map((month) => ({
                    ...month,
                    value: records
                      .filter((expense) =>
                        expense.incurredAt.startsWith(month.key),
                      )
                      .reduce((sum, expense) => sum + expense.amountCents, 0),
                  }))}
                />
              </section>
            </div>
          );
        })()}
      </ReportingGuard>

      {/* Expenses Table */}
      <div className="ui-card !p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="record-table w-full text-left border-collapse">
            <thead>
              <tr>
                <th className="w-16"></th>
                <th>Date</th>
                <th>Merchant &amp; Description</th>
                <th>Category</th>
                <th>Amount</th>
                <th className="text-center">Deductible</th>
                <th className="text-center">Receipt</th>
                <th className="w-24"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-neutral-100 text-xs">
              {searchedExpenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-0 text-center">
                    <EmptyState
                      title={
                        expenses.length === 0
                          ? "No expenses logged"
                          : "No matching expenses"
                      }
                      description={
                        expenses.length === 0
                          ? "Track business, travel, software, and office expenses for tax deductions."
                          : "Try clearing or adjusting your search query."
                      }
                      icon={<Receipt />}
                    >
                      {expenses.length === 0 ? (
                        <Button
                          variant="primary"
                          onClick={openLogExpenseModal}
                          className="mt-4"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Log Expense</span>
                        </Button>
                      ) : (
                        <Button
                          variant="secondary"
                          onClick={() => setSearchQuery("")}
                          className="mt-4"
                        >
                          Clear search
                        </Button>
                      )}
                    </EmptyState>
                  </td>
                </tr>
              ) : (
                paginatedExpenses.map((item, idx) => {
                  const hasReceipt = Boolean(
                    item.attachments && item.attachments.length > 0,
                  );
                  const receiptName = hasReceipt
                    ? item.attachments![0].originalName
                    : null;

                  return (
                    <m.tr
                      key={item.id}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={listRowTransition(idx)}
                      className="hover:bg-surface-neutral-50/70 transition-colors group"
                    >
                      {/* Icon */}
                      <td className="py-4 px-6">
                        <div className="w-10 h-10 rounded-xl bg-surface-neutral-100/90 border border-line-neutral-200/60 flex items-center justify-center text-content-neutral-600 transition-all duration-300 group-hover:bg-accent-faint group-hover:border-border-accent group-hover:text-accent">
                          {getCategoryIcon(item.category, item.merchant)}
                        </div>
                      </td>

                      {/* Date */}
                      <td className="py-4 px-4 text-content-neutral-600 font-medium whitespace-nowrap">
                        {formatDateDisplay(item.incurredAt)}
                      </td>

                      {/* Merchant & Description */}
                      <td className="py-4 px-4">
                        <div className="font-semibold text-content-neutral-900 text-sm">
                          {item.merchant}
                        </div>
                        <div className="text-content-neutral-400 text-xs mt-0.5 max-w-md truncate font-normal">
                          {item.description || "Operational expense"}
                        </div>
                        {item.invoiceId && invoiceMap.get(item.invoiceId) && (
                          <div className="mt-1">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-accent-faint/70 text-accent border border-border-accent/40">
                              {invoiceMap.get(item.invoiceId)!.code}
                              {invoiceMap.get(item.invoiceId)!.clientName
                                ? ` · ${invoiceMap.get(item.invoiceId)!.clientName}`
                                : ""}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Category */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider text-content-neutral-600 bg-surface-neutral-100 border border-line-neutral-200 uppercase">
                          {item.category}
                        </span>
                      </td>

                      {/* Amount */}
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="font-bold text-sm text-content-neutral-900 font-mono">
                          <ReportedMoney
                            cents={item.amountCents}
                            currency={item.currency}
                          />
                        </span>
                      </td>

                      {/* Deductible Switch */}
                      <td className="py-4 px-4 text-center">
                        <Switch
                          checked={item.deductible}
                          onChange={() => toggleDeductible(item)}
                          label={`Deductible expense from ${item.merchant}`}
                        />
                      </td>

                      {/* Receipt */}
                      <td
                        className="py-4 px-6 text-center"
                        onDragOver={(e) => {
                          if (e.dataTransfer?.types?.includes("Files")) {
                            e.preventDefault();
                            setDragOverExpenseId(item.id);
                          }
                        }}
                        onDragLeave={(e) => {
                          if (
                            !e.currentTarget.contains(
                              e.relatedTarget as Node | null,
                            )
                          ) {
                            setDragOverExpenseId((cur) =>
                              cur === item.id ? null : cur,
                            );
                          }
                        }}
                        onDrop={async (e) => {
                          e.preventDefault();
                          setDragOverExpenseId(null);
                          const file = e.dataTransfer.files?.[0];
                          if (!file) return;
                          try {
                            const staged = await stageExpenseReceiptFile(file);
                            if (!staged) return;
                            await workflow.attachments.select(
                              { type: "expense", id: item.id },
                              crypto.randomUUID(),
                              staged.path,
                            );
                            showToast(`Attached receipt ${staged.name}`);
                          } catch (err) {
                            showToast(
                              err instanceof Error
                                ? err.message
                                : "Could not attach receipt file.",
                              "error",
                            );
                          }
                        }}
                      >
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleAttachReceiptToRow(item)}
                          className={
                            dragOverExpenseId === item.id
                              ? "ring-2 ring-accent bg-accent-faint/60"
                              : ""
                          }
                          title={
                            hasReceipt
                              ? `View ${receiptName}`
                              : "Click or drop PDF/image receipt"
                          }
                        >
                          <Paperclip
                            className={`w-4.5 h-4.5 ${hasReceipt ? "text-accent" : "text-content-neutral-400"}`}
                          />
                        </Button>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditExpenseModal(item)}
                            title="Edit expense"
                            aria-label={`Edit expense for ${item.merchant}`}
                          >
                            <Pencil className="w-4 h-4 text-content-neutral-400 hover:text-content-neutral-900 transition-colors" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              setDeletingExpense({
                                id: item.id,
                                merchant: item.merchant,
                              })
                            }
                            title="Delete expense"
                            aria-label={`Delete expense for ${item.merchant}`}
                          >
                            <Trash2 className="w-4 h-4 text-content-neutral-400 hover:text-red-600 transition-colors" />
                          </Button>
                        </div>
                      </td>
                    </m.tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer & Pagination */}
        <div className="py-4 px-6 border-t border-line-neutral-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-content-neutral-400">
          <div>
            Showing{" "}
            {searchedExpenses.length === 0
              ? 0
              : (safePage - 1) * itemsPerPage + 1}{" "}
            to {Math.min(safePage * itemsPerPage, searchedExpenses.length)} of{" "}
            {searchedExpenses.length} entries
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              aria-label="Previous page"
              variant="ghost"
              size="icon"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safePage === 1}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>

            {Array.from(
              {
                length: totalPages,
              },
              (_, i) => i + 1,
            ).map((pageNumber) => {
              const isActive = safePage === pageNumber;
              return (
                <button
                  key={pageNumber}
                  onClick={() => setCurrentPage(pageNumber)}
                  className={`relative w-7 h-7 rounded flex items-center justify-center text-xs font-semibold transition-colors cursor-pointer active:scale-[0.97] ${
                    isActive
                      ? "text-white"
                      : "text-content-neutral-600 hover:bg-surface-neutral-100"
                  }`}
                >
                  {isActive && (
                    <m.span
                      layoutId="expenses-page-pill"
                      transition={SPRING_NAV_GLIDE}
                      className="absolute inset-0 rounded bg-accent-deep-solid shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{pageNumber}</span>
                </button>
              );
            })}

            <Button
              aria-label="Next page"
              variant="ghost"
              size="icon"
              onClick={() =>
                setCurrentPage((p) => Math.min(totalPages, p + 1))
              }
              disabled={safePage >= totalPages}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* Log / Edit Expense Modal */}
      <MotionPresence>
        {isLogModalOpen && (
          <Dialog onClose={() => closeLogExpenseModal()} width={620}>
            <div className="app-dialog-header">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-accent-soft text-accent flex items-center justify-center">
                  <DollarSign className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-content-neutral-900">
                    {editingExpense
                      ? "Edit Business Expense"
                      : "Log Business Expense"}
                  </h3>
                  <p className="text-xs text-content-neutral-400">
                    {editingExpense
                      ? "Update details, amount, date, or deductibility."
                      : "Track a business cost and keep its receipt."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!editingExpense && hasExpenseDraft && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={handleRestoreExpenseDraft}
                    className="text-xs gap-1.5 font-medium border-accent/40 text-accent hover:bg-accent/10"
                    title="Restore previously typed expense draft"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </Button>
                )}
              </div>
            </div>
            {!editingExpense && (
              <div className="app-dialog-banner">
                {/* Presets */}
                <div>
                  <label className="block text-[11px] font-semibold text-content-neutral-400 uppercase tracking-wider mb-2">
                    Quick expense presets
                  </label>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <Button
                      variant="secondary"
                      type="button"
                      onClick={() =>
                        applyPreset({
                          merchant: "Adobe Creative Cloud",
                          description: "Creative Cloud All Apps Subscription",
                          category: "SOFTWARE",
                          amount: "54.99",
                          currency: "USD",
                        })
                      }
                      className="justify-start gap-2.5 px-3"
                    >
                      <AdobeBrandIcon className="w-4 h-4" />
                      <span>Adobe CC ($54.99)</span>
                    </Button>
                    <Button
                      variant="secondary"
                      type="button"
                      onClick={() =>
                        applyPreset({
                          merchant: "Anthropic",
                          description: "Claude AI API Tokens",
                          category: "AI INFRASTRUCTURE",
                          amount: "42.50",
                          currency: "USD",
                        })
                      }
                      className="justify-start gap-2.5 px-3"
                    >
                      <AnthropicBrandIcon className="w-4 h-4" />
                      <span>Claude AI API ($42.50)</span>
                    </Button>
                    <Button
                      variant="secondary"
                      type="button"
                      onClick={() =>
                        applyPreset({
                          merchant: "OpenAI",
                          description: "GPT-4o API Tokens & Platform",
                          category: "AI INFRASTRUCTURE",
                          amount: "30.00",
                          currency: "USD",
                        })
                      }
                      className="justify-start gap-2.5 px-3"
                    >
                      <OpenAIBrandIcon className="w-4 h-4" />
                      <span>OpenAI API ($30.00)</span>
                    </Button>
                    <Button
                      variant="secondary"
                      type="button"
                      onClick={() =>
                        applyPreset({
                          merchant: "Vercel Inc.",
                          description: "Vercel Pro Team Hosting",
                          category: "HOSTING",
                          amount: "20.00",
                          currency: "USD",
                        })
                      }
                      className="justify-start gap-2.5 px-3"
                    >
                      <VercelBrandIcon className="w-3.5 h-3.5" />
                      <span>Vercel Pro ($20.00)</span>
                    </Button>
                  </div>
                </div>
              </div>
            )}
            <form onSubmit={handleSaveExpense} className="app-dialog-form">
              <fieldset className="app-dialog-body min-w-0" disabled={isSavingExpense || Boolean(receiptRetryId)}>
                {/* Row 1: Merchant & Category */}
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Payee / Merchant{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. GitHub"
                      value={formData.merchant}
                      onChange={(e) =>
                        setFormData({ ...formData, merchant: e.target.value })
                      }
                      className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />
                  </div>

                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Category
                    </label>
                    <select
                      value={formData.category}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          category: e.target.value,
                        })
                      }
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    >
                      <option value="SOFTWARE">SOFTWARE</option>
                      <option value="AI INFRASTRUCTURE">
                        AI INFRASTRUCTURE
                      </option>
                      <option value="HOSTING">HOSTING</option>
                      <option value="TRAVEL">TRAVEL</option>
                      <option value="MEALS">MEALS</option>
                      <option value="OFFICE">OFFICE</option>
                      <option value="HARDWARE">HARDWARE</option>
                    </select>
                  </div>
                </div>

                {/* Row 2: Amount & Date */}
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Amount{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <select
                        value={formData.currency}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            currency: e.target.value as Currency,
                          })
                        }
                        className="ui-field h-10 w-24 shrink-0 pl-2.5 pr-6 border border-line-neutral-200 font-mono font-medium focus:outline-none focus:ring-2 focus:ring-accent/40"
                      >
                        <option value="LKR">LKR</option>
                        <option value="USD">USD</option>
                        <option value="EUR">EUR</option>
                        <option value="GBP">GBP</option>
                        <option value="CAD">CAD</option>
                      </select>
                      <input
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
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Expense Date
                    </label>
                    <input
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block mb-1.5 text-content-neutral-700 font-semibold">
                      Expense Description
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Monthly developer tools subscription"
                      value={formData.description}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          description: e.target.value,
                        })
                      }
                      className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:ring-2 focus:ring-accent/40"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="expense-linked-invoice"
                      className="block mb-1.5 text-content-neutral-700 font-semibold"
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

                <div className="p-3.5 bg-surface-neutral-50 rounded-xl border border-line-neutral-100 space-y-3">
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

                  <div className="pt-2.5 border-t border-line-neutral-200/60 space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-semibold text-content-neutral-800 block text-xs">
                          Receipt Proof (Optional)
                        </span>
                        <span className="text-content-neutral-400 text-[11px] font-normal">
                          Drop, pick, or paste (Cmd/Ctrl+V) a receipt image to auto-fill via local OCR &amp; AI
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="secondary"
                        size="small"
                        onClick={async () => {
                          if (!workflow.attachments.chooseFile) return;
                          try {
                            const chosen = await workflow.attachments.chooseFile();
                            if (chosen) {
                              setStagedReceipt(chosen);
                              void runExpenseReceiptScan({
                                stagedToken: chosen.path,
                                fileName: chosen.name,
                              });
                            }
                          } catch (err) {
                            showToast(
                              err instanceof Error
                                ? err.message
                                : "Could not select receipt.",
                              "error",
                            );
                          }
                        }}
                      >
                        Choose &amp; Scan
                      </Button>
                    </div>

                    <div
                      onDragOver={(e) => {
                        if (e.dataTransfer?.types?.includes("Files")) {
                          e.preventDefault();
                          setIsDraggingModalReceipt(true);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(
                            e.relatedTarget as Node | null,
                          )
                        ) {
                          setIsDraggingModalReceipt(false);
                        }
                      }}
                      onDrop={async (e) => {
                        e.preventDefault();
                        setIsDraggingModalReceipt(false);
                        const file = e.dataTransfer.files?.[0];
                        if (!file) return;
                        await handleModalReceiptFileRef.current(file);
                      }}
                      className={`rounded-lg border border-dashed px-3 py-2.5 text-xs transition-colors flex items-center justify-between gap-2 ${
                        isDraggingModalReceipt
                          ? "border-accent bg-accent-faint/50 text-accent"
                          : "border-line-neutral-200 bg-surface text-content-neutral-500"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 min-w-0 truncate">
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {stagedReceipt
                            ? `Ready to attach: ${stagedReceipt.name}`
                            : editingExpense?.attachments?.length
                              ? `${editingExpense.attachments.length} receipt attached (${editingExpense.attachments.map((a) => a.originalName).join(", ")})`
                              : "Drop or paste receipt image here to auto-scan"}
                        </span>
                      </span>
                      {stagedReceipt && (
                        <div className="flex items-center gap-1 shrink-0">
                          {!stagedReceipt.name.toLowerCase().endsWith(".pdf") && (
                            <button
                              type="button"
                              disabled={isScanningReceipt}
                              onClick={() =>
                                void runExpenseReceiptScan({
                                  stagedToken: stagedReceipt.path,
                                  fileName: stagedReceipt.name,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-accent hover:bg-accent-faint cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Re-scan</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setStagedReceipt(null);
                              setReceiptScanResult(null);
                              setReceiptScanError(null);
                            }}
                            aria-label="Clear staged receipt"
                            className="p-0.5 rounded hover:bg-surface-neutral-100 text-content-neutral-500 shrink-0 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {isScanningReceipt && (
                      <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border-accent bg-accent-faint/40 text-xs text-accent">
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        <span>Scanning receipt &amp; classifying category locally…</span>
                      </div>
                    )}

                    {!isScanningReceipt && receiptScanResult && (
                      <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/75 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                        <div className="flex items-center justify-between gap-2 font-medium">
                          <span className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Auto-filled ·{" "}
                              {receiptScanResult.categorySource === "neural"
                                ? "MiniLM AI category"
                                : "Merchant category"}
                              : <strong>{receiptScanResult.category}</strong> (
                              {Math.round(receiptScanResult.categoryConfidence * 100)}%)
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
                  </div>
                </div>
              </fieldset>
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
                  onClick={() => closeLogExpenseModal()}
                >
                  {receiptRetryId ? "Close" : "Cancel"}
                </Button>
                <Button variant="primary" type="submit" disabled={isSavingExpense}>
                  {isSavingExpense ? "Saving…" : receiptRetryId ? "Retry Attachment" : editingExpense ? "Save Changes" : "Save Expense"}
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* Unified Export Expenses Report Dialog (Export as PDF / Print / CSV) */}
      <MotionPresence>
        {isExportDialogOpen && (
          <Dialog
            onClose={() => setIsExportDialogOpen(false)}
            width={440}
            compact
          >
            <div className="app-dialog-header">
              <div>
                <h2 className="text-[17px] font-medium tracking-[-0.02em] text-content-neutral-950">
                  Export Expenses Report
                </h2>
                <p className="text-xs text-content-neutral-500 mt-0.5">
                  {searchedExpenses.length}{" "}
                  {searchedExpenses.length === 1 ? "expense" : "expenses"} in
                  current selection ({selectedCategory})
                </p>
              </div>
            </div>

            <div className="app-dialog-body space-y-2.5">
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={() => void handleExportPdfReport()}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-[16px] bg-[var(--ui-surface-pure)] border border-[var(--ui-border)] hover:border-border-accent transition-all text-left cursor-pointer disabled:opacity-60"
              >
                <span className="w-10 h-10 rounded-[12px] bg-accent/12 text-accent flex items-center justify-center shrink-0">
                  {isExportingPdf ? (
                    <Loader2 className="w-4.5 h-4.5 animate-spin" />
                  ) : (
                    <FileText className="w-4.5 h-4.5" strokeWidth={1.9} />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium text-content-neutral-950">
                    Export as PDF
                  </div>
                  <div className="text-[12px] text-content-neutral-500">
                    Save a formatted vector PDF report to disk
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handlePrintReport}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-[16px] bg-[var(--ui-surface-pure)] border border-[var(--ui-border)] hover:border-border-accent transition-all text-left cursor-pointer"
              >
                <span className="w-10 h-10 rounded-[12px] bg-surface-neutral-100 text-content-neutral-800 flex items-center justify-center shrink-0">
                  <Printer className="w-4.5 h-4.5" strokeWidth={1.9} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium text-content-neutral-950">
                    Print
                  </div>
                  <div className="text-[12px] text-content-neutral-500">
                    Send the current expenses ledger to your printer
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleExportCsvReport}
                className="w-full flex items-center gap-3.5 p-3.5 rounded-[16px] bg-[var(--ui-surface-pure)] border border-[var(--ui-border)] hover:border-border-accent transition-all text-left cursor-pointer"
              >
                <span className="w-10 h-10 rounded-[12px] bg-surface-neutral-100 text-content-neutral-800 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-4.5 h-4.5" strokeWidth={1.9} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-medium text-content-neutral-950">
                    Export as CSV
                  </div>
                  <div className="text-[12px] text-content-neutral-500">
                    Download spreadsheet data (.csv) for bookkeeping
                  </div>
                </div>
              </button>
            </div>

            <div className="app-dialog-footer">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setIsExportDialogOpen(false)}
              >
                Close
              </Button>
            </div>
          </Dialog>
        )}
      </MotionPresence>

      {/* Delete Expense Confirmation Modal */}
      <MotionPresence>
        {deletingExpense && (
          <Dialog onClose={() => setDeletingExpense(null)} width={460} compact>
            <div className="app-dialog-body app-dialog-confirmation">
              <div className="w-12 h-12 rounded-xl bg-surface-rose-50 text-content-rose-600 flex items-center justify-center mx-auto mb-3.5">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-content-neutral-900">
                {isElectron ? "Move Expense to Trash?" : "Delete Expense?"}
              </h3>
              <p className="text-xs text-content-neutral-500 mt-1">
                {isElectron ? (
                  <>
                    Move expense for{" "}
                    <strong className="text-content-neutral-900">
                      {deletingExpense.merchant}
                    </strong>{" "}
                    to Trash? You can restore or permanently delete it from Trash at any time.
                  </>
                ) : (
                  <>
                    Are you sure you want to delete expense for{" "}
                    <strong className="text-content-neutral-900">
                      {deletingExpense.merchant}
                    </strong>
                    ? This action cannot be undone.
                  </>
                )}
              </p>
            </div>
            <div className="app-dialog-footer">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setDeletingExpense(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                type="button"
                onClick={handleConfirmDelete}
              >
                {isElectron ? "Move to Trash" : "Delete"}
              </Button>
            </div>
          </Dialog>
        )}
      </MotionPresence>
    </div>
  );
}
