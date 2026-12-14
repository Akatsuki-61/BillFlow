"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
} from "react";
import { requireDesktop, useWorkspaceSnapshot } from "./useWorkspaceSnapshot";
import type { WorkspaceDataset } from "@/types/workspace";
import type {
  CatalogItem,
  CatalogItemPatchInput,
  ClientPatchInput,
  ClientWithStats,
  Currency,
  DashboardSummary,
  InvoicePatchInput,
  InvoicePayment,
  InvoiceStatus,
  InvoiceWithClient,
  NewCatalogItemInput,
  NewClientInput,
  NewInvoiceInput,
  RecordPaymentInput,
} from "@/types/billing";
import { getSystemCurrency } from "@/lib/format";
import type {
  AppSettings,
  BackupStatus,
  ExportDataPayload,
  UpdateSettingsInput,
} from "@/types/settings";
import type {
  NewVendorInput,
  NewWorkOrderInput,
  RecordWorkOrderPayoutInput,
  ReviewWorkOrderInput,
  VendorItem,
  VendorPatchInput,
  WorkOrderItem,
  WorkOrderPatchInput,
} from "@/types/outsourcing";
import type { AnalyticsSummaryPayload } from "@/types/analytics";
import type { TaskItem } from "@/types/tasks";
import type {
  AttachmentItem,
  TrackingOffer,
  WorkflowAPI,
} from "@/types/workflow";
import type {
  ExpenseItem,
  ExpensePatchInput,
  NewExpenseInput,
} from "@/types/expenses";
import type {
  CalendarEventItem,
  CalendarEventPatchInput,
  NewCalendarEventInput,
} from "@/types/calendar";
import type {
  NewRecurringRuleInput,
  RecurringRuleItem,
  RecurringRulePatchInput,
  RecurringRunResult,
} from "@/types/recurring";
import type {
  ConvertQuoteInput,
  ConvertQuoteResult,
  NewQuoteInput,
  QuotePatchInput,
  QuoteStatus,
  QuoteWithClient,
} from "@/types/quotes";

type RefreshFn = (datasets?: WorkspaceDataset[]) => Promise<void>;

interface UnbilledTaskFilterOptions {
  clientId?: string | null;
  clientName?: string | null;
  includeAllClients?: boolean;
  includeUnassigned?: boolean;
}

function createDataActions(refresh: RefreshFn) {
  const recordWorkOrderPayout = async (
    input: RecordWorkOrderPayoutInput,
  ): Promise<WorkOrderItem> => requireDesktop().workOrders.recordPayout(input);
  const removeWorkOrderPayout = async (
    workOrderId: string,
    payoutId?: string,
  ): Promise<WorkOrderItem> =>
    requireDesktop().workOrders.removePayout(workOrderId, payoutId);

  const workflow: WorkflowAPI = {
    tasks: {
      reorder: (id, target, placement) =>
        requireDesktop().tasks.reorder(id, target, placement),
      removeMany: (ids) => requireDesktop().tasks.removeMany(ids),
      undoRemove: (token) => requireDesktop().tasks.undoRemove(token),
      list: async () => requireDesktop().tasks.list(),
      create: async (input) => requireDesktop().tasks.create(input),
      update: async (id, patch) => requireDesktop().tasks.update(id, patch),
      remove: async (id) => {
        await requireDesktop().tasks.remove(id);
      },
      history: async () => [],
    },
    tracking: {
      pending: async () => requireDesktop().tracking.pending(),
      decide: async (id, choice) => {
        const result = await requireDesktop().tracking.decide(id, choice);
        await refresh();
        return result;
      },
    },
    attachments: {
      invoiceReceipts: (id) => requireDesktop().attachments.invoiceReceipts(id),
      list: async (owner) => requireDesktop().attachments.list(owner),
      select: async (owner, requestId, filePath?) => {
        const result = await requireDesktop().attachments.select(
          owner,
          requestId,
          filePath,
        );
        await refresh();
        return result;
      },
      replace: async (attachmentId, filePath?) => {
        const result = await requireDesktop().attachments.replace(
          attachmentId,
          filePath,
        );
        await refresh();
        return result;
      },
      chooseFile: async () => requireDesktop().attachments.chooseFile?.() ?? null,
      stageFile: async (file) => {
        const att = requireDesktop().attachments;
        if (att.stageFile) return att.stageFile(file);
        if (!att.stageDroppedFile) return null;
        return att.stageDroppedFile(
          file.name,
          new Uint8Array(await file.arrayBuffer()),
        );
      },
      stageDroppedFile: async (name, data) =>
        requireDesktop().attachments.stageDroppedFile?.(name, data) ?? null,
      open: async (id) => requireDesktop().attachments.open(id),
    },
    files: {
      openDraft: (link) => requireDesktop().files.openDraft(link),
      selectPdfDirectory: async () =>
        requireDesktop().files.selectPdfDirectory(),
      openInvoicePdf: async (id, reveal) =>
        requireDesktop().files.openInvoicePdf(id, reveal),
    },
  };

  return {
    workflow,
    createClient: async (input: NewClientInput): Promise<ClientWithStats> =>
      requireDesktop().clients.create(input),
    updateClient: async (
      id: string,
      patch: ClientPatchInput,
    ): Promise<ClientWithStats> => requireDesktop().clients.update(id, patch),
    deleteClient: async (id: string): Promise<void> => {
      await requireDesktop().clients.remove(id);
    },
    createInvoice: async (
      input: NewInvoiceInput,
    ): Promise<InvoiceWithClient> => requireDesktop().invoices.create(input),
    updateInvoice: async (
      id: string,
      patch: InvoicePatchInput,
    ): Promise<InvoiceWithClient> => requireDesktop().invoices.update(id, patch),
    promoteInvoiceClient: async (invoiceId: string): Promise<ClientWithStats> =>
      requireDesktop().invoices.promoteClient(invoiceId),
    setInvoiceStatus: async (
      id: string,
      status: InvoiceStatus,
    ): Promise<InvoiceWithClient> =>
      requireDesktop().invoices.setStatus(id, status),
    recordPayment: async (
      input: RecordPaymentInput,
    ): Promise<{ invoice: InvoiceWithClient; payment: InvoicePayment }> =>
      requireDesktop().invoices.recordPayment(input),
    listPayments: async (invoiceId: string): Promise<InvoicePayment[]> =>
      requireDesktop().invoices.listPayments(invoiceId),
    exportInvoicePdf: async (
      invoiceId: string,
      template?: string,
    ): Promise<{ success: boolean; filePath: string }> =>
      requireDesktop().invoices.exportPdf(invoiceId, template),
    saveInvoicePdfAs: async (
      invoiceId: string,
      template?: string,
      draft?: NewInvoiceInput,
    ): Promise<{ success: boolean; canceled?: boolean; filePath?: string }> => {
      const fn = requireDesktop().invoices.savePdfAs;
      if (!fn) {
        throw new Error("Open the BillFlow desktop app to save invoice PDFs.");
      }
      return await fn(invoiceId, template, draft);
    },
    openInvoicePdf: async (
      invoiceId: string,
      reveal?: boolean,
    ): Promise<void> => {
      await requireDesktop().files.openInvoicePdf(invoiceId, reveal);
    },
    deleteInvoice: async (id: string): Promise<void> => {
      await requireDesktop().invoices.remove(id);
    },
    getNextInvoiceCode: async (): Promise<string> =>
      requireDesktop().invoices.nextCode(),
    createCatalogItem: async (
      input: NewCatalogItemInput,
    ): Promise<CatalogItem> => requireDesktop().catalog.create(input),
    updateCatalogItem: async (
      id: string,
      patch: CatalogItemPatchInput,
    ): Promise<CatalogItem> => requireDesktop().catalog.update(id, patch),
    deleteCatalogItem: async (id: string): Promise<void> => {
      await requireDesktop().catalog.remove(id);
    },
    bulkImportCatalogItems: async (
      items: NewCatalogItemInput[],
    ): Promise<number> => (await requireDesktop().catalog.bulkImport(items)).count,
    createVendor: async (input: NewVendorInput): Promise<VendorItem> =>
      requireDesktop().vendors.create(input),
    updateVendor: async (
      id: string,
      patch: VendorPatchInput,
    ): Promise<VendorItem> => requireDesktop().vendors.update(id, patch),
    setVendorStatus: async (
      id: string,
      status: "PENDING" | "PAID",
    ): Promise<VendorItem> => requireDesktop().vendors.setStatus(id, status),
    deleteVendor: async (id: string): Promise<void> => {
      await requireDesktop().vendors.remove(id);
    },
    createExpense: async (input: NewExpenseInput): Promise<ExpenseItem> =>
      requireDesktop().expenses.create(input),
    updateExpense: async (
      id: string,
      patch: ExpensePatchInput,
    ): Promise<ExpenseItem> => requireDesktop().expenses.update(id, patch),
    deleteExpense: async (id: string): Promise<void> => {
      await requireDesktop().expenses.remove(id);
    },
    attachExpenseReceipt: async (
      expenseId: string,
      requestId: string,
    ): Promise<AttachmentItem | null> =>
      requireDesktop().attachments.select(
        { type: "expense", id: expenseId },
        requestId,
      ),
    createEvent: async (
      input: NewCalendarEventInput,
    ): Promise<CalendarEventItem> => requireDesktop().events.create(input),
    updateEvent: async (
      id: string,
      patch: CalendarEventPatchInput,
    ): Promise<CalendarEventItem> => requireDesktop().events.update(id, patch),
    deleteEvent: async (id: string): Promise<void> => {
      await requireDesktop().events.remove(id);
    },
    createWorkOrder: async (
      input: NewWorkOrderInput,
    ): Promise<WorkOrderItem> => requireDesktop().workOrders.create(input),
    updateWorkOrder: async (
      id: string,
      patch: WorkOrderPatchInput,
    ): Promise<WorkOrderItem> => requireDesktop().workOrders.update(id, patch),
    reviewWorkOrder: async (
      input: ReviewWorkOrderInput,
    ): Promise<WorkOrderItem> => requireDesktop().workOrders.review(input),
    recordWorkOrderPayout,
    removeWorkOrderPayout,
    setWorkOrderPayoutStatus: async (
      id: string,
      status: "PENDING" | "PAID",
    ): Promise<WorkOrderItem> =>
      status === "PAID"
        ? recordWorkOrderPayout({ workOrderId: id })
        : removeWorkOrderPayout(id),
    deleteWorkOrder: async (id: string): Promise<void> => {
      await requireDesktop().workOrders.remove(id);
    },
    exportWorkOrderPdf: async (
      id: string,
      template?: string,
    ): Promise<{ success: boolean; filePath: string }> =>
      requireDesktop().workOrders.exportPdf(id, template),
    openWorkOrderPdf: async (
      filePath: string,
      reveal = false,
    ): Promise<void> => {
      await requireDesktop().workOrders.openPdf(filePath, reveal);
    },
    getAnalyticsSummary: async (
      period?: string,
      currency?: string,
      accountingMethod: "accrual" | "cash" = "accrual",
    ): Promise<AnalyticsSummaryPayload> =>
      requireDesktop().analytics.summary(period, currency, accountingMethod),
    updateSettings: async (patch: UpdateSettingsInput): Promise<AppSettings> =>
      requireDesktop().settings.update(patch),
    getDbPath: async (): Promise<string> =>
      requireDesktop().settings.getDbPath(),
    revealDbFile: async (): Promise<void> => {
      await requireDesktop().settings.revealDbFile();
    },
    exportData: async (): Promise<ExportDataPayload> =>
      requireDesktop().settings.export(),
    importData: async (
      payload: ExportDataPayload,
      mode?: "replace" | "merge",
    ): Promise<{
      success: boolean;
      importedClients: number;
      importedInvoices: number;
    }> => requireDesktop().settings.import(payload, mode),
    resetData: async (): Promise<void> => {
      await requireDesktop().settings.reset();
    },
    createRecurringRule: async (
      input: NewRecurringRuleInput,
    ): Promise<RecurringRuleItem> => requireDesktop().recurring!.create(input),
    updateRecurringRule: async (
      id: string,
      patch: RecurringRulePatchInput,
    ): Promise<RecurringRuleItem> =>
      requireDesktop().recurring!.update(id, patch),
    toggleRecurringRule: async (
      id: string,
      isActive: boolean,
    ): Promise<RecurringRuleItem> =>
      requireDesktop().recurring!.toggle(id, isActive),
    deleteRecurringRule: async (id: string): Promise<void> => {
      await requireDesktop().recurring!.remove(id);
    },
    runRecurringRuleNow: async (id: string, expectedDate?: string) =>
      requireDesktop().recurring!.runNow(id, expectedDate),
    runDueRecurringRules: async (): Promise<RecurringRunResult> =>
      requireDesktop().recurring!.runDue(),
    getNextQuoteCode: async (): Promise<string> =>
      requireDesktop().quotes!.nextCode(),
    createQuote: async (input: NewQuoteInput): Promise<QuoteWithClient> =>
      requireDesktop().quotes!.create(input),
    updateQuote: async (
      id: string,
      patch: QuotePatchInput,
    ): Promise<QuoteWithClient> => requireDesktop().quotes!.update(id, patch),
    setQuoteStatus: async (
      id: string,
      status: Exclude<QuoteStatus, "CONVERTED">,
    ): Promise<QuoteWithClient> =>
      requireDesktop().quotes!.setStatus(id, status),
    deleteQuote: async (id: string): Promise<void> => {
      await requireDesktop().quotes!.remove(id);
    },
    exportQuotePdf: async (
      id: string,
      template?: string,
    ): Promise<{ success: boolean; filePath: string }> =>
      requireDesktop().quotes!.exportPdf(id, template),
    saveQuotePdfAs: async (
      id: string,
      template?: string,
    ): Promise<{ success: boolean; canceled?: boolean; filePath?: string }> =>
      requireDesktop().quotes!.savePdfAs(id, template),
    openQuotePdf: async (id: string, reveal = false): Promise<void> => {
      await requireDesktop().quotes!.openPdf(id, reveal);
    },
    convertQuoteToInvoice: async (
      input: ConvertQuoteInput,
    ): Promise<ConvertQuoteResult> =>
      requireDesktop().quotes!.convertToInvoice(input),
  };
}

type DataActions = ReturnType<typeof createDataActions>;

interface DataContextType extends DataActions {
  tasks: TaskItem[];
  trackingOffers: TrackingOffer[];
  getUnbilledCompletedTasks: (options?: UnbilledTaskFilterOptions) => TaskItem[];
  clients: ClientWithStats[];
  invoices: InvoiceWithClient[];
  vendors: VendorItem[];
  expenses: ExpenseItem[];
  workOrders: WorkOrderItem[];
  events: CalendarEventItem[];
  recurringRules: RecurringRuleItem[];
  quotes: QuoteWithClient[];
  catalogItems: CatalogItem[];
  dashboard: DashboardSummary | null;
  settings: AppSettings | null;
  backupStatus: BackupStatus | null;
  activeCurrency: Currency;
  isLoading: boolean;
  isElectron: boolean;
  error: string | null;
  refresh: RefreshFn;
}

type DesktopContextValue = Pick<
  DataContextType,
  "isElectron" | "workflow" | "refresh"
>;
type ClientsContextValue = Pick<
  DataContextType,
  | "clients"
  | "isLoading"
  | "error"
  | "createClient"
  | "updateClient"
  | "deleteClient"
  | "refresh"
>;
type InvoicesContextValue = Pick<
  DataContextType,
  | "invoices"
  | "activeCurrency"
  | "isLoading"
  | "error"
  | "createInvoice"
  | "updateInvoice"
  | "promoteInvoiceClient"
  | "setInvoiceStatus"
  | "recordPayment"
  | "listPayments"
  | "exportInvoicePdf"
  | "saveInvoicePdfAs"
  | "openInvoicePdf"
  | "deleteInvoice"
  | "getNextInvoiceCode"
  | "refresh"
> & { promoteClient: DataContextType["promoteInvoiceClient"] };
type SettingsContextValue = Pick<
  DataContextType,
  | "settings"
  | "backupStatus"
  | "isLoading"
  | "error"
  | "updateSettings"
  | "getDbPath"
  | "revealDbFile"
  | "exportData"
  | "importData"
  | "resetData"
  | "refresh"
>;
type VendorsContextValue = Pick<
  DataContextType,
  | "vendors"
  | "isLoading"
  | "error"
  | "createVendor"
  | "updateVendor"
  | "setVendorStatus"
  | "deleteVendor"
  | "refresh"
>;
type WorkOrdersContextValue = Pick<
  DataContextType,
  | "workOrders"
  | "isLoading"
  | "error"
  | "createWorkOrder"
  | "updateWorkOrder"
  | "reviewWorkOrder"
  | "recordWorkOrderPayout"
  | "removeWorkOrderPayout"
  | "setWorkOrderPayoutStatus"
  | "deleteWorkOrder"
  | "exportWorkOrderPdf"
  | "openWorkOrderPdf"
  | "refresh"
>;
type CatalogContextValue = Pick<
  DataContextType,
  | "catalogItems"
  | "createCatalogItem"
  | "updateCatalogItem"
  | "deleteCatalogItem"
  | "bulkImportCatalogItems"
  | "isLoading"
  | "isElectron"
  | "error"
>;
type ExpensesContextValue = Pick<
  DataContextType,
  | "expenses"
  | "isLoading"
  | "error"
  | "createExpense"
  | "updateExpense"
  | "deleteExpense"
  | "attachExpenseReceipt"
  | "refresh"
>;
type TasksContextValue = Pick<
  DataContextType,
  | "tasks"
  | "trackingOffers"
  | "getUnbilledCompletedTasks"
  | "isLoading"
  | "error"
  | "workflow"
  | "refresh"
>;
type RecurringContextValue = Pick<
  DataContextType,
  | "recurringRules"
  | "isLoading"
  | "error"
  | "createRecurringRule"
  | "updateRecurringRule"
  | "toggleRecurringRule"
  | "deleteRecurringRule"
  | "runRecurringRuleNow"
  | "runDueRecurringRules"
  | "refresh"
>;
type QuotesContextValue = Pick<
  DataContextType,
  | "quotes"
  | "isLoading"
  | "error"
  | "getNextQuoteCode"
  | "createQuote"
  | "updateQuote"
  | "setQuoteStatus"
  | "deleteQuote"
  | "exportQuotePdf"
  | "saveQuotePdfAs"
  | "openQuotePdf"
  | "convertQuoteToInvoice"
  | "refresh"
>;

const DataContext = createContext<DataContextType | null>(null);
const DesktopContext = createContext<DesktopContextValue | null>(null);
const RefreshContext = createContext<RefreshFn | null>(null);
const CurrencyContext = createContext<{ activeCurrency: Currency } | null>(null);
const ClientsContext = createContext<ClientsContextValue | null>(null);
const InvoicesContext = createContext<InvoicesContextValue | null>(null);
const SettingsContext = createContext<SettingsContextValue | null>(null);
const VendorsContext = createContext<VendorsContextValue | null>(null);
const WorkOrdersContext = createContext<WorkOrdersContextValue | null>(null);
const CatalogContext = createContext<CatalogContextValue | null>(null);
const ExpensesContext = createContext<ExpensesContextValue | null>(null);
const TasksContext = createContext<TasksContextValue | null>(null);
const RecurringContext = createContext<RecurringContextValue | null>(null);
const QuotesContext = createContext<QuotesContextValue | null>(null);

export function isTaskEligibleForInvoicing(task: TaskItem): boolean {
  return !task.invoiceId || task.invoiceId.trim() === "";
}

const TASK_IMPORT_STATUS_ORDER: Record<TaskItem["status"], number> = {
  done: 0,
  review: 1,
  "in-progress": 2,
  todo: 3,
};

export function filterUnbilledCompletedTasks(
  tasks: TaskItem[],
  options?: UnbilledTaskFilterOptions,
): TaskItem[] {
  const unbilled = tasks
    .filter(isTaskEligibleForInvoicing)
    .sort(
      (a, b) =>
        (TASK_IMPORT_STATUS_ORDER[a.status] ?? 9) -
        (TASK_IMPORT_STATUS_ORDER[b.status] ?? 9),
    );
  if (!options || options.includeAllClients) return unbilled;
  const targetClientId = options.clientId?.trim() || "";
  const targetClientName = options.clientName?.trim().toLowerCase() || "";
  if (!targetClientId && !targetClientName) return unbilled;
  return unbilled.filter((t) => {
    if (options.includeUnassigned && !t.clientId && !t.clientName?.trim()) {
      return true;
    }
    if (targetClientId && t.clientId === targetClientId) return true;
    if (
      targetClientName &&
      t.clientName &&
      t.clientName.trim().toLowerCase() === targetClientName
    ) {
      return true;
    }
    return false;
  });
}

// The core index feeds global search, notifications, and totals on every route.
export function DataProvider({ children }: { children: React.ReactNode }) {
  const {
    tasks,
    trackingOffers,
    clients,
    invoices,
    catalogItems,
    vendors,
    expenses,
    workOrders,
    events,
    recurringRules,
    quotes,
    dashboard,
    backupStatus,
    settings,
    isLoading,
    error,
    isElectron,
    refresh,
  } = useWorkspaceSnapshot();

  const actions = useMemo(() => createDataActions(refresh), [refresh]);

  const getUnbilledCompletedTasks = useCallback(
    (options?: UnbilledTaskFilterOptions): TaskItem[] =>
      filterUnbilledCompletedTasks(tasks, options),
    [tasks],
  );

  const activeCurrency: Currency = useMemo(
    () => getSystemCurrency(settings?.defaultCurrency, invoices, "USD"),
    [settings?.defaultCurrency, invoices],
  );

  const desktopContextValue = useMemo<DesktopContextValue>(
    () => ({ isElectron, workflow: actions.workflow, refresh }),
    [isElectron, actions, refresh],
  );

  const currencyContextValue = useMemo(
    () => ({ activeCurrency }),
    [activeCurrency],
  );

  const clientsContextValue = useMemo<ClientsContextValue>(
    () => ({
      clients,
      isLoading,
      error,
      createClient: actions.createClient,
      updateClient: actions.updateClient,
      deleteClient: actions.deleteClient,
      refresh,
    }),
    [clients, isLoading, error, actions, refresh],
  );

  const invoicesContextValue = useMemo<InvoicesContextValue>(
    () => ({
      invoices,
      activeCurrency,
      isLoading,
      error,
      createInvoice: actions.createInvoice,
      updateInvoice: actions.updateInvoice,
      promoteInvoiceClient: actions.promoteInvoiceClient,
      promoteClient: actions.promoteInvoiceClient,
      setInvoiceStatus: actions.setInvoiceStatus,
      recordPayment: actions.recordPayment,
      listPayments: actions.listPayments,
      exportInvoicePdf: actions.exportInvoicePdf,
      saveInvoicePdfAs: actions.saveInvoicePdfAs,
      openInvoicePdf: actions.openInvoicePdf,
      deleteInvoice: actions.deleteInvoice,
      getNextInvoiceCode: actions.getNextInvoiceCode,
      refresh,
    }),
    [invoices, activeCurrency, isLoading, error, actions, refresh],
  );

  const settingsContextValue = useMemo<SettingsContextValue>(
    () => ({
      settings,
      backupStatus,
      isLoading,
      error,
      updateSettings: actions.updateSettings,
      getDbPath: actions.getDbPath,
      revealDbFile: actions.revealDbFile,
      exportData: actions.exportData,
      importData: actions.importData,
      resetData: actions.resetData,
      refresh,
    }),
    [settings, backupStatus, isLoading, error, actions, refresh],
  );

  const vendorsContextValue = useMemo<VendorsContextValue>(
    () => ({
      vendors,
      isLoading,
      error,
      createVendor: actions.createVendor,
      updateVendor: actions.updateVendor,
      setVendorStatus: actions.setVendorStatus,
      deleteVendor: actions.deleteVendor,
      refresh,
    }),
    [vendors, isLoading, error, actions, refresh],
  );

  const workOrdersContextValue = useMemo<WorkOrdersContextValue>(
    () => ({
      workOrders,
      isLoading,
      error,
      createWorkOrder: actions.createWorkOrder,
      updateWorkOrder: actions.updateWorkOrder,
      reviewWorkOrder: actions.reviewWorkOrder,
      recordWorkOrderPayout: actions.recordWorkOrderPayout,
      removeWorkOrderPayout: actions.removeWorkOrderPayout,
      setWorkOrderPayoutStatus: actions.setWorkOrderPayoutStatus,
      deleteWorkOrder: actions.deleteWorkOrder,
      exportWorkOrderPdf: actions.exportWorkOrderPdf,
      openWorkOrderPdf: actions.openWorkOrderPdf,
      refresh,
    }),
    [workOrders, isLoading, error, actions, refresh],
  );

  const catalogContextValue = useMemo<CatalogContextValue>(
    () => ({
      catalogItems,
      createCatalogItem: actions.createCatalogItem,
      updateCatalogItem: actions.updateCatalogItem,
      deleteCatalogItem: actions.deleteCatalogItem,
      bulkImportCatalogItems: actions.bulkImportCatalogItems,
      isLoading,
      isElectron,
      error,
    }),
    [catalogItems, actions, isLoading, isElectron, error],
  );

  const expensesContextValue = useMemo<ExpensesContextValue>(
    () => ({
      expenses,
      isLoading,
      error,
      createExpense: actions.createExpense,
      updateExpense: actions.updateExpense,
      deleteExpense: actions.deleteExpense,
      attachExpenseReceipt: actions.attachExpenseReceipt,
      refresh,
    }),
    [expenses, isLoading, error, actions, refresh],
  );

  const tasksContextValue = useMemo<TasksContextValue>(
    () => ({
      tasks,
      trackingOffers,
      getUnbilledCompletedTasks,
      isLoading,
      error,
      workflow: actions.workflow,
      refresh,
    }),
    [
      tasks,
      trackingOffers,
      getUnbilledCompletedTasks,
      isLoading,
      error,
      actions,
      refresh,
    ],
  );

  const recurringContextValue = useMemo<RecurringContextValue>(
    () => ({
      recurringRules,
      isLoading,
      error,
      createRecurringRule: actions.createRecurringRule,
      updateRecurringRule: actions.updateRecurringRule,
      toggleRecurringRule: actions.toggleRecurringRule,
      deleteRecurringRule: actions.deleteRecurringRule,
      runRecurringRuleNow: actions.runRecurringRuleNow,
      runDueRecurringRules: actions.runDueRecurringRules,
      refresh,
    }),
    [recurringRules, isLoading, error, actions, refresh],
  );

  const quotesContextValue = useMemo<QuotesContextValue>(
    () => ({
      quotes,
      isLoading,
      error,
      getNextQuoteCode: actions.getNextQuoteCode,
      createQuote: actions.createQuote,
      updateQuote: actions.updateQuote,
      setQuoteStatus: actions.setQuoteStatus,
      deleteQuote: actions.deleteQuote,
      exportQuotePdf: actions.exportQuotePdf,
      saveQuotePdfAs: actions.saveQuotePdfAs,
      openQuotePdf: actions.openQuotePdf,
      convertQuoteToInvoice: actions.convertQuoteToInvoice,
      refresh,
    }),
    [quotes, isLoading, error, actions, refresh],
  );

  const contextValue = useMemo<DataContextType>(
    () => ({
      tasks,
      trackingOffers,
      getUnbilledCompletedTasks,
      clients,
      invoices,
      vendors,
      expenses,
      workOrders,
      events,
      recurringRules,
      quotes,
      catalogItems,
      dashboard,
      settings,
      backupStatus,
      activeCurrency,
      isLoading,
      isElectron,
      error,
      refresh,
      ...actions,
    }),
    [
      tasks,
      trackingOffers,
      getUnbilledCompletedTasks,
      clients,
      invoices,
      vendors,
      expenses,
      workOrders,
      events,
      recurringRules,
      quotes,
      catalogItems,
      dashboard,
      settings,
      backupStatus,
      activeCurrency,
      isLoading,
      isElectron,
      error,
      refresh,
      actions,
    ],
  );

  return (
    <RefreshContext.Provider value={refresh}>
      <CurrencyContext.Provider value={currencyContextValue}>
        <ClientsContext.Provider value={clientsContextValue}>
          <InvoicesContext.Provider value={invoicesContextValue}>
            <SettingsContext.Provider value={settingsContextValue}>
              <VendorsContext.Provider value={vendorsContextValue}>
                <WorkOrdersContext.Provider value={workOrdersContextValue}>
                  <CatalogContext.Provider value={catalogContextValue}>
                    <ExpensesContext.Provider value={expensesContextValue}>
                      <TasksContext.Provider value={tasksContextValue}>
                        <RecurringContext.Provider
                          value={recurringContextValue}
                        >
                          <QuotesContext.Provider value={quotesContextValue}>
                            <DataContext.Provider value={contextValue}>
                              <DesktopContext.Provider
                                value={desktopContextValue}
                              >
                                {children}
                              </DesktopContext.Provider>
                            </DataContext.Provider>
                          </QuotesContext.Provider>
                        </RecurringContext.Provider>
                      </TasksContext.Provider>
                    </ExpensesContext.Provider>
                  </CatalogContext.Provider>
                </WorkOrdersContext.Provider>
              </VendorsContext.Provider>
            </SettingsContext.Provider>
          </InvoicesContext.Provider>
        </ClientsContext.Provider>
      </CurrencyContext.Provider>
    </RefreshContext.Provider>
  );
}

function useRequiredContext<T>(
  context: React.Context<T | null>,
  hookName: string,
): T {
  const value = useContext(context);
  if (!value) {
    throw new Error(`${hookName} must be used within a DataProvider`);
  }
  return value;
}

export const useDesktop = () => useRequiredContext(DesktopContext, "useDesktop");
export const useData = () => useRequiredContext(DataContext, "useData");
export const useDataRefresh = () =>
  useRequiredContext(RefreshContext, "useDataRefresh");
export const useActiveCurrency = () =>
  useRequiredContext(CurrencyContext, "useActiveCurrency");
export const useClients = () => useRequiredContext(ClientsContext, "useClients");
export const useSettings = () =>
  useRequiredContext(SettingsContext, "useSettings");
export const useVendors = () => useRequiredContext(VendorsContext, "useVendors");
export const useWorkOrders = () =>
  useRequiredContext(WorkOrdersContext, "useWorkOrders");
export const useCatalog = () => useRequiredContext(CatalogContext, "useCatalog");
export const useTasks = () => useRequiredContext(TasksContext, "useTasks");
export const useRecurringRules = () =>
  useRequiredContext(RecurringContext, "useRecurringRules");
export const useQuotes = () => useRequiredContext(QuotesContext, "useQuotes");

export function useInvoices(filter?: { clientId?: string }) {
  const context = useRequiredContext(InvoicesContext, "useInvoices");
  const clientId = filter?.clientId;
  const filteredInvoices = useMemo(
    () =>
      clientId
        ? context.invoices.filter((i) => i.clientId === clientId)
        : context.invoices,
    [context.invoices, clientId],
  );
  return useMemo(
    () => ({
      ...context,
      invoices: filteredInvoices,
      allInvoices: context.invoices,
    }),
    [context, filteredInvoices],
  );
}

export function useExpenses(filter?: { category?: string }) {
  const context = useRequiredContext(ExpensesContext, "useExpenses");
  const category = filter?.category;
  const filteredExpenses = useMemo(() => {
    if (!category || category === "All Categories") return context.expenses;
    return context.expenses.filter((e) => e.category === category);
  }, [context.expenses, category]);
  return useMemo(
    () => ({
      ...context,
      expenses: filteredExpenses,
      allExpenses: context.expenses,
    }),
    [context, filteredExpenses],
  );
}
