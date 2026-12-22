"use client";

import React, {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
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

type DataStoreState = {
  tasks: TaskItem[];
  trackingOffers: TrackingOffer[];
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
  getUnbilledCompletedTasks: (options?: UnbilledTaskFilterOptions) => TaskItem[];
};

interface DataStore {
  getState: () => DataStoreState;
  setState: (next: DataStoreState) => void;
  subscribe: (listener: () => void) => () => void;
  actions: DataActions;
}

const DataStoreContext = createContext<DataStore | null>(null);

function createDataStore(
  initialState: DataStoreState,
  actions: DataActions,
): DataStore {
  let state = initialState;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState: (next) => {
      if (shallowEqualRecord(state, next)) return;
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    actions,
  };
}

function shallowEqualRecord<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) {
    return false;
  }
  const keysA = Object.keys(a) as Array<keyof T>;
  const keysB = Object.keys(b) as Array<keyof T>;
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!Object.is(a[key], b[key])) return false;
  }
  return true;
}

function useDataStore(): DataStore {
  const store = useContext(DataStoreContext);
  if (!store) {
    throw new Error("Data hooks must be used within a DataProvider");
  }
  return store;
}

function createSnapshotReader<T>(
  store: DataStore,
  initialSelector: (state: DataStoreState, actions: DataActions) => T,
) {
  let hasValue = false;
  let value: T;
  let currentSelector = initialSelector;
  return {
    setSelector(nextSelector: (state: DataStoreState, actions: DataActions) => T) {
      currentSelector = nextSelector;
    },
    getSnapshot(): T {
      const next = currentSelector(store.getState(), store.actions);
      if (hasValue && shallowEqualRecord(value, next)) {
        return value;
      }
      hasValue = true;
      value = next;
      return next;
    },
  };
}

function useDataSelector<T>(
  selector: (state: DataStoreState, actions: DataActions) => T,
): T {
  const store = useDataStore();
  const [reader] = useState(() => createSnapshotReader(store, selector));

  useLayoutEffect(() => {
    reader.setSelector(selector);
  }, [reader, selector]);

  return useSyncExternalStore(
    store.subscribe,
    reader.getSnapshot,
    reader.getSnapshot,
  );
}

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
  const snapshot = useWorkspaceSnapshot();
  const { tasks, invoices, settings, refresh } = snapshot;

  const activeCurrency: Currency = useMemo(
    () => getSystemCurrency(settings?.defaultCurrency, invoices, "USD"),
    [settings?.defaultCurrency, invoices],
  );

  const getUnbilledCompletedTasks = useMemo(
    () => (options?: UnbilledTaskFilterOptions) =>
      filterUnbilledCompletedTasks(tasks, options),
    [tasks],
  );

  const nextState: DataStoreState = useMemo(
    () => ({
      tasks: snapshot.tasks,
      trackingOffers: snapshot.trackingOffers,
      clients: snapshot.clients,
      invoices: snapshot.invoices,
      vendors: snapshot.vendors,
      expenses: snapshot.expenses,
      workOrders: snapshot.workOrders,
      events: snapshot.events,
      recurringRules: snapshot.recurringRules,
      quotes: snapshot.quotes,
      catalogItems: snapshot.catalogItems,
      dashboard: snapshot.dashboard,
      settings: snapshot.settings,
      backupStatus: snapshot.backupStatus,
      activeCurrency,
      isLoading: snapshot.isLoading,
      isElectron: snapshot.isElectron,
      error: snapshot.error,
      refresh: snapshot.refresh,
      getUnbilledCompletedTasks,
    }),
    [snapshot, activeCurrency, getUnbilledCompletedTasks],
  );

  const [store] = useState<DataStore>(() =>
    createDataStore(nextState, createDataActions(refresh)),
  );

  useLayoutEffect(() => {
    store.setState(nextState);
  }, [store, nextState]);

  return (
    <DataStoreContext.Provider value={store}>
      {children}
    </DataStoreContext.Provider>
  );
}

export const useDesktop = () =>
  useDataSelector((s, a) => ({
    isElectron: s.isElectron,
    workflow: a.workflow,
    refresh: s.refresh,
  }));

export const useData = (): DataContextType =>
  useDataSelector((s, a) => ({
    ...s,
    ...a,
  }));

export const useDataRefresh = (): RefreshFn =>
  useDataSelector((s) => s.refresh);

export const useActiveCurrency = () =>
  useDataSelector((s) => ({ activeCurrency: s.activeCurrency }));

export const useClients = () =>
  useDataSelector((s, a) => ({
    clients: s.clients,
    isLoading: s.isLoading,
    error: s.error,
    createClient: a.createClient,
    updateClient: a.updateClient,
    deleteClient: a.deleteClient,
    refresh: s.refresh,
  }));

export const useSettings = () =>
  useDataSelector((s, a) => ({
    settings: s.settings,
    backupStatus: s.backupStatus,
    isLoading: s.isLoading,
    error: s.error,
    updateSettings: a.updateSettings,
    getDbPath: a.getDbPath,
    revealDbFile: a.revealDbFile,
    exportData: a.exportData,
    importData: a.importData,
    resetData: a.resetData,
    refresh: s.refresh,
  }));

export const useVendors = () =>
  useDataSelector((s, a) => ({
    vendors: s.vendors,
    isLoading: s.isLoading,
    error: s.error,
    createVendor: a.createVendor,
    updateVendor: a.updateVendor,
    setVendorStatus: a.setVendorStatus,
    deleteVendor: a.deleteVendor,
    refresh: s.refresh,
  }));

export const useWorkOrders = () =>
  useDataSelector((s, a) => ({
    workOrders: s.workOrders,
    isLoading: s.isLoading,
    error: s.error,
    createWorkOrder: a.createWorkOrder,
    updateWorkOrder: a.updateWorkOrder,
    reviewWorkOrder: a.reviewWorkOrder,
    recordWorkOrderPayout: a.recordWorkOrderPayout,
    removeWorkOrderPayout: a.removeWorkOrderPayout,
    setWorkOrderPayoutStatus: a.setWorkOrderPayoutStatus,
    deleteWorkOrder: a.deleteWorkOrder,
    exportWorkOrderPdf: a.exportWorkOrderPdf,
    openWorkOrderPdf: a.openWorkOrderPdf,
    refresh: s.refresh,
  }));

export const useCatalog = () =>
  useDataSelector((s, a) => ({
    catalogItems: s.catalogItems,
    createCatalogItem: a.createCatalogItem,
    updateCatalogItem: a.updateCatalogItem,
    deleteCatalogItem: a.deleteCatalogItem,
    bulkImportCatalogItems: a.bulkImportCatalogItems,
    isLoading: s.isLoading,
    isElectron: s.isElectron,
    error: s.error,
  }));

export const useTasks = () =>
  useDataSelector((s, a) => ({
    tasks: s.tasks,
    trackingOffers: s.trackingOffers,
    getUnbilledCompletedTasks: s.getUnbilledCompletedTasks,
    isLoading: s.isLoading,
    error: s.error,
    workflow: a.workflow,
    refresh: s.refresh,
  }));

export const useRecurringRules = () =>
  useDataSelector((s, a) => ({
    recurringRules: s.recurringRules,
    isLoading: s.isLoading,
    error: s.error,
    createRecurringRule: a.createRecurringRule,
    updateRecurringRule: a.updateRecurringRule,
    toggleRecurringRule: a.toggleRecurringRule,
    deleteRecurringRule: a.deleteRecurringRule,
    runRecurringRuleNow: a.runRecurringRuleNow,
    runDueRecurringRules: a.runDueRecurringRules,
    refresh: s.refresh,
  }));

export const useQuotes = () =>
  useDataSelector((s, a) => ({
    quotes: s.quotes,
    isLoading: s.isLoading,
    error: s.error,
    getNextQuoteCode: a.getNextQuoteCode,
    createQuote: a.createQuote,
    updateQuote: a.updateQuote,
    setQuoteStatus: a.setQuoteStatus,
    deleteQuote: a.deleteQuote,
    exportQuotePdf: a.exportQuotePdf,
    saveQuotePdfAs: a.saveQuotePdfAs,
    openQuotePdf: a.openQuotePdf,
    convertQuoteToInvoice: a.convertQuoteToInvoice,
    refresh: s.refresh,
  }));

export function useInvoices(filter?: { clientId?: string }) {
  const base = useDataSelector((s, a) => ({
    invoices: s.invoices,
    activeCurrency: s.activeCurrency,
    isLoading: s.isLoading,
    error: s.error,
    createInvoice: a.createInvoice,
    updateInvoice: a.updateInvoice,
    promoteInvoiceClient: a.promoteInvoiceClient,
    promoteClient: a.promoteInvoiceClient,
    setInvoiceStatus: a.setInvoiceStatus,
    recordPayment: a.recordPayment,
    listPayments: a.listPayments,
    exportInvoicePdf: a.exportInvoicePdf,
    saveInvoicePdfAs: a.saveInvoicePdfAs,
    openInvoicePdf: a.openInvoicePdf,
    deleteInvoice: a.deleteInvoice,
    getNextInvoiceCode: a.getNextInvoiceCode,
    refresh: s.refresh,
  }));
  const clientId = filter?.clientId;
  const filteredInvoices = useMemo(
    () =>
      clientId
        ? base.invoices.filter((i) => i.clientId === clientId)
        : base.invoices,
    [base.invoices, clientId],
  );
  return useMemo(
    () => ({
      ...base,
      invoices: filteredInvoices,
      allInvoices: base.invoices,
    }),
    [base, filteredInvoices],
  );
}

export function useExpenses(filter?: { category?: string }) {
  const base = useDataSelector((s, a) => ({
    expenses: s.expenses,
    isLoading: s.isLoading,
    error: s.error,
    createExpense: a.createExpense,
    updateExpense: a.updateExpense,
    deleteExpense: a.deleteExpense,
    attachExpenseReceipt: a.attachExpenseReceipt,
    refresh: s.refresh,
  }));
  const category = filter?.category;
  const filteredExpenses = useMemo(() => {
    if (!category || category === "All Categories") return base.expenses;
    return base.expenses.filter((e) => e.category === category);
  }, [base.expenses, category]);
  return useMemo(
    () => ({
      ...base,
      expenses: filteredExpenses,
      allExpenses: base.expenses,
    }),
    [base, filteredExpenses],
  );
}
