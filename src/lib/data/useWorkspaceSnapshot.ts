"use client";
import { usePathname } from "next/navigation";
import { activeProfileScope } from "@/lib/profile-scope";
import type { WorkspaceDataset, WorkspaceSnapshot } from "@/types/workspace";
import { hydrateTaskTimeSlots } from "@/lib/local-calendar";

import { useEffect, useState, useRef, useCallback } from "react";
import type {
  ClientWithStats,
  InvoiceWithClient,
  DashboardSummary,
  CatalogItem,
} from "@/types/billing";
import type { AppSettings, BackupStatus } from "@/types/settings";
import type { VendorItem, WorkOrderItem } from "@/types/outsourcing";

import type { TaskItem } from "@/types/tasks";
import type { TrackingOffer } from "@/types/workflow";
import type { ExpenseItem } from "@/types/expenses";
import type { CalendarEventItem } from "@/types/calendar";
import type { RecurringRuleItem } from "@/types/recurring";
import type { QuoteWithClient } from "@/types/quotes";

function checkIsElectron(): boolean {
  return typeof window !== "undefined" && Boolean(window.billflow?.isElectron);
}

export function requireDesktop() {
  if (!checkIsElectron() || !window.billflow) {
    throw new Error("Open the BillFlow desktop app to save workflow records.");
  }
  return window.billflow;
}

const sharedWorkspaceDatasets: WorkspaceDataset[] = [
  "clients",
  "invoices",
  "settings",
  "vendors",
  "catalogItems",
  "tasks",
  "trackingOffers",
  "expenses",
  "workOrders",
];

function routeWorkspaceDatasets(pathname: string): WorkspaceDataset[] {
  const route = pathname
    .split("/")
    .filter(Boolean)[0]
    ?.replace(/\.html$/, "");
  if (route === "invoices") return ["recurringRules", "quotes"];
  if (route === "tasks" || route === "calendar") return ["events"];
  if (route === "settings") return ["backupStatus"];
  if (!route || route === "index" || route === "analytics")
    return ["dashboard"];
  return [];
}

function currentWorkspaceDatasets() {
  return [
    ...sharedWorkspaceDatasets,
    ...routeWorkspaceDatasets(window.location.pathname),
  ];
}

export function useWorkspaceSnapshot() {
  const pathname = usePathname();
  const snapshotRequest = useRef(0);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [trackingOffers, setTrackingOffers] = useState<TrackingOffer[]>([]);
  const [clients, setClients] = useState<ClientWithStats[]>([]);
  const [invoices, setInvoices] = useState<InvoiceWithClient[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [vendors, setVendors] = useState<VendorItem[]>([]);
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);
  const [workOrders, setWorkOrders] = useState<WorkOrderItem[]>([]);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRuleItem[]>([]);
  const [quotes, setQuotes] = useState<QuoteWithClient[]>([]);
  const [dashboard, setDashboard] = useState<DashboardSummary | null>(null);
  const [backupStatus, setBackupStatus] = useState<BackupStatus | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isElectron, setIsElectron] = useState<boolean>(false);

  const loadSnapshot = useCallback(
    async (
      datasets?: WorkspaceDataset[],
    ): Promise<Partial<WorkspaceSnapshot> & { isElectron: boolean }> => {
      if (checkIsElectron() && window.billflow) {
        if (window.billflow.workspace) {
          return {
            ...(await window.billflow.workspace.snapshot(datasets, true)),
            isElectron: true,
          };
        }
        const [
          clients,
          invoices,
          dashboard,
          settings,
          vendors,
          catalogItems,
          tasks,
          trackingOffers,
          expensesList,
          workOrdersList,
          eventsList,
        ] = await Promise.all([
          window.billflow.clients.list(),
          window.billflow.invoices.list(),
          window.billflow.dashboard.summary(),
          window.billflow.settings.get(),
          window.billflow.vendors.list(),
          window.billflow.catalog.list(),
          window.billflow.tasks.list(),
          window.billflow.tracking.pending(),
          window.billflow.expenses.list(),
          window.billflow.workOrders.list().catch(() => [] as WorkOrderItem[]),
          window.billflow.events.list().catch(() => [] as CalendarEventItem[]),
        ]);
        hydrateTaskTimeSlots(
          Object.fromEntries(
            tasks.map((task) => [
              task.id,
              {
                startTime: task.startTime ?? null,
                endTime: task.endTime ?? null,
              },
            ]),
          ),
        );
        return {
          clients,
          invoices,
          dashboard,
          settings,
          vendors,
          catalogItems,
          tasks,
          trackingOffers,
          expenses: expensesList || [],
          workOrders: workOrdersList || [],
          events: eventsList || [],
          isElectron: true,
        };
      }
      return {
        clients: [],
        invoices: [],
        vendors: [],
        expenses: [],
        catalogItems: [],
        tasks: [],
        workOrders: [],
        events: [],
        recurringRules: [],
        quotes: [],
        trackingOffers: [],
        isElectron: false,
      };
    },
    [],
  );

  const refreshQueue = useRef<Promise<void>>(Promise.resolve());
  const pendingRefresh = useRef<{
    promise: Promise<void>;
    resolve: () => void;
    datasets: Set<WorkspaceDataset>;
    scope: string;
  } | null>(null);
  const clearSnapshot = useCallback(() => {
    snapshotRequest.current++;
    setTasks([]);
    setTrackingOffers([]);
    setClients([]);
    setInvoices([]);
    setVendors([]);
    setExpenses([]);
    setWorkOrders([]);
    setEvents([]);
    setRecurringRules([]);
    setQuotes([]);
    setCatalogItems([]);
    setSettings(null);
    setBackupStatus(null);
    setDashboard(null);
  }, []);
  const refresh = useCallback(
    (datasets?: WorkspaceDataset[]) => {
      datasets ??= currentWorkspaceDatasets();
      const scope = activeProfileScope();
      if (pendingRefresh.current && pendingRefresh.current.scope === scope) {
        datasets.forEach((d) => pendingRefresh.current!.datasets.add(d));
        return pendingRefresh.current.promise;
      }
      let resolve!: () => void;
      const promise = new Promise<void>((r) => {
        resolve = r;
      });
      const pending = {
        promise,
        resolve,
        datasets: new Set(datasets),
        scope,
      };
      pendingRefresh.current = pending;
      setTimeout(() => {
        if (pendingRefresh.current === pending) pendingRefresh.current = null;
        refreshQueue.current = refreshQueue.current
          .catch(() => {})
          .then(() => {
            if (scope !== activeProfileScope()) {
              resolve();
              return;
            }
            const request = ++snapshotRequest.current;
            return loadSnapshot([...pending.datasets])
              .then((snapshot) => {
                if (
                  request !== snapshotRequest.current ||
                  scope !== activeProfileScope() ||
                  (snapshot.profileId && snapshot.profileId !== scope)
                )
                  return;
                setIsElectron(snapshot.isElectron);
                if (snapshot.tasks) {
                  setTasks(snapshot.tasks);
                  hydrateTaskTimeSlots(
                    Object.fromEntries(
                      snapshot.tasks.map((task) => [
                        task.id,
                        {
                          startTime: task.startTime ?? null,
                          endTime: task.endTime ?? null,
                        },
                      ]),
                    ),
                  );
                }
                if (snapshot.trackingOffers)
                  setTrackingOffers(snapshot.trackingOffers);
                if (snapshot.clients) setClients(snapshot.clients);
                if (snapshot.invoices) setInvoices(snapshot.invoices);
                if (snapshot.vendors) setVendors(snapshot.vendors);
                if (snapshot.expenses) setExpenses(snapshot.expenses);
                if (snapshot.workOrders) setWorkOrders(snapshot.workOrders);
                if (snapshot.events) setEvents(snapshot.events);
                if (snapshot.recurringRules)
                  setRecurringRules(snapshot.recurringRules);
                if (snapshot.quotes) setQuotes(snapshot.quotes);
                if (snapshot.catalogItems)
                  setCatalogItems(snapshot.catalogItems);
                if (snapshot.backupStatus)
                  setBackupStatus(snapshot.backupStatus);
                if (!snapshot.isElectron) {
                  setSettings(null);
                  setDashboard(null);
                }
                if (snapshot.settings) setSettings(snapshot.settings);
                if (snapshot.dashboard) setDashboard(snapshot.dashboard);
                setError(null);
              })
              .catch((err: unknown) => {
                if (
                  request === snapshotRequest.current &&
                  scope === activeProfileScope()
                )
                  setError(
                    err instanceof Error ? err.message : "Failed to load data",
                  );
              })
              .finally(() => {
                if (request === snapshotRequest.current) setIsLoading(false);
                resolve();
              });
          });
      }, 0);
      return promise;
    },
    [loadSnapshot],
  );
  useEffect(() => {
    void refresh();
    const clear = () => clearSnapshot();
    const switched = () => {
      clearSnapshot();
      void refresh();
    };
    window.addEventListener("billflow:workspace-locked", clear);
    window.addEventListener("billflow:profile-switched", switched);
    const unsubscribe = window.billflow?.onDataChanged((change) => {
      if (change && change.profileId !== activeProfileScope()) return;
      const available = currentWorkspaceDatasets();
      const affected = change?.datasets.filter((dataset) =>
        available.includes(dataset),
      );
      if (!affected || affected.length) void refresh(affected);
    });
    return () => {
      unsubscribe?.();
      window.removeEventListener("billflow:workspace-locked", clear);
      window.removeEventListener("billflow:profile-switched", switched);
    };
  }, [refresh, clearSnapshot]);

  useEffect(() => {
    const needed = routeWorkspaceDatasets(pathname ?? "");
    if (needed.length) void refresh(needed);
  }, [pathname, refresh]);

  return {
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
  };
}
