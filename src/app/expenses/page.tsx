"use client";
import { useWorkspaceDraft } from "@/lib/useWorkspaceDraft";
import {
  useReportingData,
  ReportingGuard,
} from "@/context/ReportingContext";

import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { useTrashWithUndo } from "@/lib/use-trash-with-undo";
import { downloadBlobFile } from "@/lib/utils";
import { ConfirmTrashDialog } from "@/components/ui/ConfirmTrashDialog";
import { ExportReportDialog } from "@/components/ui/ExportReportDialog";
import { ExpenseFormModal } from "@/components/expenses/ExpenseFormModal";
import { ExpensesTable } from "@/components/expenses/ExpensesTable";

import { DataBreakdown, MonthlyBars } from "@/components/ui/DataGraphic";
import { recentMonths, localDateKey } from "@/lib/visual-metrics";

import {
  Button,
  PageHeader,
} from "@/components/ui/Workspace";

import { MotionPresence } from "@/components/ui/MotionSurface";
import { useReducedMotion } from "motion/react";
import { useToast } from "@/context/ToastContext";

import React, { useState, useMemo, useEffect, useRef, Suspense } from "react";
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Plus,
  Plane,
  Code2,
  Utensils,
  Package,
  X,
  DollarSign,
  Cpu,
  Server,
  Search,
  Upload,
  Loader2,
} from "@/components/icons";
import { preprocessScreenshotForOcr } from "@/lib/image-preprocess";
import type { AiExpenseReceiptScanResult } from "@/types/ai";
import { useExpenses, useInvoices, useActiveCurrency, useDesktop } from "@/lib/data/DataProvider";
import type { ExpenseItem } from "@/types/expenses";
import type { Currency } from "@/types/billing";
import type { ChosenAttachmentFile } from "@/types/workflow";
import { formatCents } from "@/lib/format";
import { generateExpensesCsv, downloadCsvFile } from "@/lib/csv-export";
import { createMinimalPdf, sanitizePdfText } from "@/lib/minimal-pdf";
import {
  AdobeBrandIcon,
  AnthropicBrandIcon,
  OpenAIBrandIcon,
  VercelBrandIcon,
} from "@/components/expenses/VendorBrandIcons";
import { SelectDropdown, SelectOption } from "@/components/ui/SelectDropdown";

const EXPENSE_CATEGORIES = [
  "SOFTWARE",
  "AI INFRASTRUCTURE",
  "HOSTING",
  "TRAVEL",
  "MEALS",
  "OFFICE",
  "HARDWARE",
] as const;

const EXPENSE_CATEGORY_OPTIONS: SelectOption[] = [
  { value: "All Categories", label: "All Categories" },
  ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c })),
];

const EXPENSE_PRESETS: ReadonlyArray<{
  label: string;
  merchant: string;
  description: string;
  category: string;
  amount: string;
  currency: Currency;
  Icon: React.ComponentType<{ className?: string }>;
  iconClassName: string;
}> = [
  {
    label: "Adobe CC ($54.99)",
    merchant: "Adobe Creative Cloud",
    description: "Creative Cloud All Apps Subscription",
    category: "SOFTWARE",
    amount: "54.99",
    currency: "USD",
    Icon: AdobeBrandIcon,
    iconClassName: "w-4 h-4",
  },
  {
    label: "Claude AI API ($42.50)",
    merchant: "Anthropic",
    description: "Claude AI API Tokens",
    category: "AI INFRASTRUCTURE",
    amount: "42.50",
    currency: "USD",
    Icon: AnthropicBrandIcon,
    iconClassName: "w-4 h-4",
  },
  {
    label: "OpenAI API ($30.00)",
    merchant: "OpenAI",
    description: "GPT-4o API Tokens & Platform",
    category: "AI INFRASTRUCTURE",
    amount: "30.00",
    currency: "USD",
    Icon: OpenAIBrandIcon,
    iconClassName: "w-4 h-4",
  },
  {
    label: "Vercel Pro ($20.00)",
    merchant: "Vercel Inc.",
    description: "Vercel Pro Team Hosting",
    category: "HOSTING",
    amount: "20.00",
    currency: "USD",
    Icon: VercelBrandIcon,
    iconClassName: "w-3.5 h-3.5",
  },
];

export default function ExpensesPage() {
  return (
    <Suspense fallback={null}>
      <ExpensesContent />
    </Suspense>
  );
}

function ExpensesContent() {
  const reducedMotion = useReducedMotion();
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
  const [isDeletingExpense, setIsDeletingExpense] = useState(false);
  const { showToast } = useToast();
  const trashWithUndo = useTrashWithUndo();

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

  const { workflow, isElectron, refresh } = useDesktop();
  const { activeCurrency } = useActiveCurrency();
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
  const draftStore = useWorkspaceDraft("expense");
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
    return draftStore.save(formData);
  };

  const handleRestoreExpenseDraft = async () => {
    const draft = await draftStore.read();
    if (!draft) return;
    setFormData((prev) => ({ ...prev, ...draft }));
    showToast("Draft restored");
  };

  const closeLogExpenseModal = async (saveDraft = true) => {
    if (saveDraft && savingExpense.current) return;
    if (saveDraft && !editingExpense && !receiptRetryId) {
      if (await saveExpenseDraft() === false) return;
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
    await draftStore.read();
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

  const openEditExpenseModal = (item: ExpenseItem) => {
    setEditingExpense(item);
    setStagedReceipt(null);
    setIsDraggingModalReceipt(false);
    draftStore.setAvailable(false);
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

  const handleModalReceiptFile = async (file: File) => {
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
  const handleModalReceiptFileRef = useRef(handleModalReceiptFile);
  useEffect(() => {
    handleModalReceiptFileRef.current = handleModalReceiptFile;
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
    if (!deletingExpense || isDeletingExpense) return;
    const target = deletingExpense;
    const canTrash = Boolean(isElectron && window.billflow?.trash);
    setIsDeletingExpense(true);
    try {
      await trashWithUndo({
        kind: "expense",
        ids: target.id,
        label: `expense for ${target.merchant}`,
        remove: async () => {
          if (canTrash) {
            await window.billflow!.trash!.move("expense", [target.id]);
          } else {
            await deleteExpense(target.id);
          }
        },
        refresh: canTrash ? () => refresh(["expenses"]) : undefined,
        onAfterRemove: () => setDeletingExpense(null),
        undoable: canTrash,
        movedMessage: canTrash
          ? `Moved expense for ${target.merchant} to Trash.`
          : `Expense for ${target.merchant} deleted.`,
        errorFallback: "Failed to delete expense.",
        restoreErrorFallback: "Could not restore expense from Trash.",
      });
    } finally {
      setIsDeletingExpense(false);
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
      if (!editingExpense) await draftStore.clear();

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
      const pageWidth = 595.28;
      const pageHeight = 841.89;
      const marginX = 44;
      const rowHeight = 20;
      const todayStr = localDateKey();
      const pdfDoc = createMinimalPdf(pageWidth, pageHeight);

      let page = pdfDoc.addPage();
      let y = pageHeight - 52;

      const drawHeader = (currentPage: typeof page) => {
        currentPage.drawText("BillFlow - Expenses Report", {
          x: marginX,
          y,
          size: 18,
          bold: true,
          color: [0.08, 0.09, 0.12],
        });
        y -= 18;
        currentPage.drawText(
          `Generated ${todayStr}  |  Category: ${sanitizePdfText(selectedCategory, 28)}  |  Records: ${searchedExpenses.length}`,
          {
            x: marginX,
            y,
            size: 9.5,
            color: [0.42, 0.44, 0.49],
          },
        );
        y -= 24;

        // Table header
        currentPage.drawRectangle({
          x: marginX,
          y: y - 4,
          width: pageWidth - marginX * 2,
          height: 20,
          color: [0.95, 0.95, 0.97],
        });
        currentPage.drawText("Date", { x: marginX + 6, y: y + 2, size: 9, bold: true, color: [0.25, 0.27, 0.32] });
        currentPage.drawText("Merchant / Description", { x: marginX + 76, y: y + 2, size: 9, bold: true, color: [0.25, 0.27, 0.32] });
        currentPage.drawText("Category", { x: marginX + 290, y: y + 2, size: 9, bold: true, color: [0.25, 0.27, 0.32] });
        currentPage.drawText("Deductible", { x: marginX + 382, y: y + 2, size: 9, bold: true, color: [0.25, 0.27, 0.32] });
        currentPage.drawText("Amount", { x: marginX + 448, y: y + 2, size: 9, bold: true, color: [0.25, 0.27, 0.32] });
        y -= 22;
      };

      drawHeader(page);

      if (searchedExpenses.length === 0) {
        page.drawText("No expenses recorded in this selection.", {
          x: marginX + 6,
          y,
          size: 10,
          color: [0.45, 0.47, 0.52],
        });
      } else {
        for (const item of searchedExpenses) {
          if (y < 64) {
            page = pdfDoc.addPage();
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
            color: [0.18, 0.2, 0.25],
          });
          page.drawText(sanitizePdfText(desc, 36), {
            x: marginX + 76,
            y,
            size: 8.8,
            color: [0.1, 0.11, 0.14],
          });
          page.drawText(sanitizePdfText(item.category, 16), {
            x: marginX + 290,
            y,
            size: 8.5,
            color: [0.32, 0.34, 0.4],
          });
          page.drawText(item.deductible ? "Yes" : "No", {
            x: marginX + 394,
            y,
            size: 8.8,
            color: [0.25, 0.27, 0.32],
          });
          page.drawText(
            sanitizePdfText(formatCents(item.amountCents, item.currency), 16),
            {
              x: marginX + 448,
              y,
              size: 8.8,
              bold: true,
              color: [0.08, 0.09, 0.12],
            },
          );
          page.drawLine({
            start: { x: marginX, y: y - 5 },
            end: { x: pageWidth - marginX, y: y - 5 },
            thickness: 0.5,
            color: [0.9, 0.91, 0.93],
          });
          y -= rowHeight;
        }
      }

      const bytes = pdfDoc.save();
      const isFiltered =
        Boolean(openedExpenseId) ||
        selectedCategory !== "All Categories" ||
        Boolean(searchQuery.trim());
      const filename = isFiltered
        ? `expenses-report-filtered-${todayStr}.pdf`
        : `expenses-report-${todayStr}.pdf`;
      downloadBlobFile(filename, bytes, "application/pdf");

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
              style={{ paddingLeft: "var(--space-10)" }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-content-neutral-400 hover:text-content-neutral-700 p-1 cursor-pointer"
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
            <Upload className="w-4 h-4" strokeWidth={2} />
            <span>Export Report</span>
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
      <ExpensesTable
        totalExpenseCount={expenses.length}
        searchedExpenseCount={searchedExpenses.length}
        paginatedExpenses={paginatedExpenses}
        invoiceMap={invoiceMap}
        reducedMotion={Boolean(reducedMotion)}
        dragOverExpenseId={dragOverExpenseId}
        setDragOverExpenseId={setDragOverExpenseId}
        getCategoryIcon={getCategoryIcon}
        safePage={safePage}
        totalPages={totalPages}
        itemsPerPage={itemsPerPage}
        onPageChange={setCurrentPage}
        onOpenLogModal={openLogExpenseModal}
        onClearSearch={() => setSearchQuery("")}
        onToggleDeductible={toggleDeductible}
        onDropReceiptToRow={async (item, file) => {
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
        onAttachReceiptClick={handleAttachReceiptToRow}
        onEditExpense={openEditExpenseModal}
        onDeleteExpense={setDeletingExpense}
      />

      {/* Log / Edit Expense Modal */}
      <MotionPresence>
        {isLogModalOpen && (
          <ExpenseFormModal
            editingExpense={editingExpense}
            formData={formData}
            setFormData={setFormData}
            categories={EXPENSE_CATEGORIES}
            presets={EXPENSE_PRESETS}
            allInvoices={allInvoices}
            draftAvailable={draftStore.available}
            onRestoreDraft={handleRestoreExpenseDraft}
            onApplyPreset={applyPreset}
            stagedReceipt={stagedReceipt}
            onClearReceipt={() => {
              setStagedReceipt(null);
              setReceiptScanResult(null);
              setReceiptScanError(null);
            }}
            isDraggingReceipt={isDraggingModalReceipt}
            onDraggingReceiptChange={setIsDraggingModalReceipt}
            onChooseReceipt={async () => {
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
            onDropReceiptFile={async (file) => {
              await handleModalReceiptFileRef.current(file);
            }}
            onRescanReceipt={async () => {
              if (!stagedReceipt) return;
              void runExpenseReceiptScan({
                stagedToken: stagedReceipt.path,
                fileName: stagedReceipt.name,
              });
            }}
            isScanningReceipt={isScanningReceipt}
            receiptScanResult={receiptScanResult}
            receiptScanError={receiptScanError}
            isSavingExpense={isSavingExpense}
            receiptRetryId={receiptRetryId}
            onSubmit={handleSaveExpense}
            onClose={() => closeLogExpenseModal()}
          />
        )}
      </MotionPresence>

      {/* Unified Export Expenses Report Dialog (Export as PDF / Print / CSV) */}
      <MotionPresence>
        {isExportDialogOpen && (
          <ExportReportDialog
            title="Export Expenses Report"
            subtitle={
              <>
                {searchedExpenses.length}{" "}
                {searchedExpenses.length === 1 ? "expense" : "expenses"} in
                current selection ({selectedCategory})
              </>
            }
            onClose={() => setIsExportDialogOpen(false)}
            options={[
              {
                id: "pdf",
                tone: "accent",
                disabled: isExportingPdf,
                title: "Export as PDF",
                description: "Save a formatted vector PDF report to disk",
                icon: isExportingPdf ? (
                  <Loader2 className="w-4.5 h-4.5 animate-spin" />
                ) : (
                  <FileText className="w-4.5 h-4.5" strokeWidth={1.9} />
                ),
                onClick: handleExportPdfReport,
              },
              {
                id: "print",
                title: "Print",
                description: "Send the current expenses ledger to your printer",
                icon: <Printer className="w-4.5 h-4.5" strokeWidth={1.9} />,
                onClick: handlePrintReport,
              },
              {
                id: "csv",
                title: "Export as CSV",
                description: "Download spreadsheet data (.csv) for bookkeeping",
                icon: (
                  <FileSpreadsheet className="w-4.5 h-4.5" strokeWidth={1.9} />
                ),
                onClick: handleExportCsvReport,
              },
            ]}
          />
        )}
      </MotionPresence>

      {/* Delete Expense Confirmation Modal */}
      <MotionPresence>
        {deletingExpense && (
          <ConfirmTrashDialog
            onClose={() => setDeletingExpense(null)}
            onConfirm={handleConfirmDelete}
            title={isElectron ? "Move Expense to Trash?" : "Delete Expense?"}
            description={
              isElectron ? (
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
              )
            }
            isElectron={isElectron}
            isBusy={isDeletingExpense}
          />
        )}
      </MotionPresence>
    </div>
  );
}
