"use client";
/**
 * TrashView — Unified Workspace Trash Page (`/trash`)
 *
 * Linked from the Profile Dropdown Menu directly after Settings. Displays all
 * soft-deleted items across Invoices, Clients, Catalog, Expenses, Outsourcing
 * (Work Orders & Vendors), Tasks, Quotes, and Recurring Rules with section filter
 * tabs, search, bulk restore, permanent delete, and Empty Trash confirmation.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Search, Trash2, X } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { Button, EmptyState, PageHeader } from "@/components/ui/Workspace";
import { useProfiles } from "@/context/ProfileContext";
import { useToast } from "@/context/ToastContext";
import { useDesktop } from "@/lib/data/DataProvider";
import { formatCents, formatDateDisplay } from "@/lib/format";
import type {
  TrashItemKind,
  TrashTarget,
  UnifiedTrashItem,
  UnifiedTrashList,
} from "@/types/trash";

type SectionTab =
  | "all"
  | "invoices"
  | "clients"
  | "catalog"
  | "expenses"
  | "outsourcing"
  | "tasks"
  | "quotes_recurring";

const KIND_LABELS: Record<TrashItemKind, string> = {
  invoice: "Invoice",
  client: "Client",
  catalog: "Catalog",
  expense: "Expense",
  workOrder: "Work Order",
  vendor: "Vendor",
  task: "Task",
  quote: "Quote",
  recurring: "Recurring",
};

const KIND_BADGE_CLASS: Record<TrashItemKind, string> = {
  invoice:
    "bg-surface-purple-100/80 text-content-purple-700 border-border-accent/30",
  client: "bg-surface-neutral-100 text-content-neutral-700 border-line-neutral-200",
  catalog: "bg-surface-neutral-100 text-content-neutral-700 border-line-neutral-200",
  expense: "bg-surface-rose-50 text-content-rose-700 border-line-rose-200",
  workOrder: "bg-surface-neutral-100 text-content-neutral-700 border-line-neutral-200",
  vendor: "bg-surface-neutral-100 text-content-neutral-700 border-line-neutral-200",
  task: "bg-surface-emerald-50 text-content-emerald-700 border-line-emerald-200",
  quote: "bg-surface-neutral-100 text-content-neutral-700 border-line-neutral-200",
  recurring: "bg-surface-neutral-100 text-content-neutral-700 border-line-neutral-200",
};

const SECTION_TABS: ReadonlyArray<{
  id: SectionTab;
  label: string;
  kinds: readonly TrashItemKind[] | null;
}> = [
  { id: "all", label: "All", kinds: null },
  { id: "invoices", label: "Invoices", kinds: ["invoice"] },
  { id: "clients", label: "Clients", kinds: ["client"] },
  { id: "catalog", label: "Catalog", kinds: ["catalog"] },
  { id: "expenses", label: "Expenses", kinds: ["expense"] },
  { id: "outsourcing", label: "Outsourcing", kinds: ["workOrder", "vendor"] },
  { id: "tasks", label: "Tasks", kinds: ["task"] },
  {
    id: "quotes_recurring",
    label: "Quotes & Recurring",
    kinds: ["quote", "recurring"],
  },
];

function itemKey(item: Pick<UnifiedTrashItem, "kind" | "id">): string {
  return `${item.kind}:${item.id}`;
}

export default function TrashView() {
  const { activeProfile } = useProfiles();
  const activeProfileId = activeProfile?.id ?? null;
  return (
    <TrashViewContent
      key={activeProfileId ?? "default"}
      activeProfileId={activeProfileId}
    />
  );
}

function TrashViewContent({
  activeProfileId,
}: {
  activeProfileId: string | null;
}) {
  const { isElectron, refresh } = useDesktop();
  const { showToast } = useToast();

  const requestRef = useRef(0);
  const [trashData, setTrashData] = useState<UnifiedTrashList | null>(null);
  const [error, setError] = useState("");
  const loading = isElectron && trashData === null && !error;
  const [activeTab, setActiveTab] = useState<SectionTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmPurgeTargets, setConfirmPurgeTargets] = useState<
    TrashTarget[] | null
  >(null);
  const [confirmEmptyAll, setConfirmEmptyAll] = useState(false);

  const resetTrashViewState = useCallback(() => {
    setTrashData(null);
    setSelectedKeys([]);
    setConfirmPurgeTargets(null);
    setConfirmEmptyAll(false);
    setError("");
  }, []);

  const fetchTrash = useCallback(async () => {
    if (!isElectron || !window.billflow?.trash) {
      return;
    }
    const reqId = ++requestRef.current;
    try {
      const data = await window.billflow.trash.list();
      if (reqId !== requestRef.current) return;
      setError("");
      setTrashData(data);
      const validKeys = new Set(data.items.map(itemKey));
      setSelectedKeys((prev) => {
        const next = prev.filter((key) => validKeys.has(key));
        return next.length === prev.length ? prev : next;
      });
    } catch (err) {
      if (reqId !== requestRef.current) return;
      setError(
        err instanceof Error ? err.message : "Could not load Trash items.",
      );
    }
  }, [isElectron]);

  const loadTrash = fetchTrash;

  useEffect(() => {
    if (!isElectron || !window.billflow?.trash) return;
    const reqId = ++requestRef.current;
    window.billflow.trash
      .list()
      .then((data) => {
        if (reqId !== requestRef.current) return;
        setError("");
        setTrashData(data);
      })
      .catch((err: unknown) => {
        if (reqId !== requestRef.current) return;
        setError(
          err instanceof Error ? err.message : "Could not load Trash items.",
        );
      });

    const handleLocked = () => {
      requestRef.current += 1;
      resetTrashViewState();
    };
    const handleProfileSwitched = () => {
      resetTrashViewState();
      void fetchTrash();
    };

    window.addEventListener("billflow:workspace-locked", handleLocked);
    window.addEventListener("billflow:profile-switched", handleProfileSwitched);
    const unsubscribe = window.billflow.onDataChanged?.((change) => {
      if (change && activeProfileId && change.profileId !== activeProfileId) {
        return;
      }
      void fetchTrash();
    });

    return () => {
      requestRef.current += 1;
      unsubscribe?.();
      window.removeEventListener("billflow:workspace-locked", handleLocked);
      window.removeEventListener(
        "billflow:profile-switched",
        handleProfileSwitched,
      );
    };
  }, [isElectron, activeProfileId, fetchTrash, resetTrashViewState]);

  const tabCounts = useMemo(() => {
    const counts = trashData?.counts;
    const map: Record<SectionTab, number> = {
      all: trashData?.total ?? 0,
      invoices: counts?.invoice ?? 0,
      clients: counts?.client ?? 0,
      catalog: counts?.catalog ?? 0,
      expenses: counts?.expense ?? 0,
      outsourcing: (counts?.workOrder ?? 0) + (counts?.vendor ?? 0),
      tasks: counts?.task ?? 0,
      quotes_recurring: (counts?.quote ?? 0) + (counts?.recurring ?? 0),
    };
    return map;
  }, [trashData]);

  const filteredItems = useMemo(() => {
    const items = trashData?.items ?? [];
    const tabConfig = SECTION_TABS.find((t) => t.id === activeTab);
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (tabConfig?.kinds && !tabConfig.kinds.includes(item.kind)) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.subtitle || "").toLowerCase().includes(q) ||
        (item.meta || "").toLowerCase().includes(q) ||
        KIND_LABELS[item.kind].toLowerCase().includes(q)
      );
    });
  }, [trashData, activeTab, searchQuery]);

  const filteredKeySet = useMemo(
    () => new Set(filteredItems.map(itemKey)),
    [filteredItems],
  );

  const selectedVisibleItems = useMemo(
    () => filteredItems.filter((item) => selectedKeys.includes(itemKey(item))),
    [filteredItems, selectedKeys],
  );

  const isAllVisibleSelected =
    filteredItems.length > 0 &&
    filteredItems.every((item) => selectedKeys.includes(itemKey(item)));

  const toggleSelectAllVisible = () => {
    if (isAllVisibleSelected) {
      setSelectedKeys((prev) => prev.filter((key) => !filteredKeySet.has(key)));
    } else {
      setSelectedKeys((prev) => [
        ...new Set([...prev, ...filteredItems.map(itemKey)]),
      ]);
    }
  };

  const toggleSelectOne = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const restoreTargets = async (targets: TrashTarget[]) => {
    if (!targets.length || busy || !window.billflow?.trash) return;
    setBusy(true);
    setError("");
    try {
      const grouped = new Map<TrashItemKind, string[]>();
      for (const target of targets) {
        const list = grouped.get(target.kind) ?? [];
        list.push(target.id);
        grouped.set(target.kind, list);
      }
      for (const [kind, ids] of grouped.entries()) {
        await window.billflow.trash.restore(kind, ids);
      }
      const restoredKeys = new Set(targets.map((t) => `${t.kind}:${t.id}`));
      setSelectedKeys((prev) => prev.filter((k) => !restoredKeys.has(k)));
      await Promise.all([loadTrash(), refresh()]);
      showToast(
        targets.length === 1
          ? "Item restored from Trash."
          : `Restored ${targets.length} items from Trash.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not restore items.";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const confirmPermanentPurge = async () => {
    if (busy || !window.billflow?.trash) return;
    setBusy(true);
    setError("");
    try {
      let deletedCount = 0;
      if (confirmEmptyAll) {
        const res = await window.billflow.trash.empty();
        deletedCount = res.deletedCount;
        setSelectedKeys([]);
        setConfirmEmptyAll(false);
      } else if (confirmPurgeTargets?.length) {
        const res = await window.billflow.trash.purge(confirmPurgeTargets);
        deletedCount = res.deletedCount;
        const purgedKeys = new Set(
          confirmPurgeTargets.map((t) => `${t.kind}:${t.id}`),
        );
        setSelectedKeys((prev) => prev.filter((k) => !purgedKeys.has(k)));
        setConfirmPurgeTargets(null);
      }
      await Promise.all([loadTrash(), refresh()]);
      showToast(
        deletedCount === 1
          ? "Permanently deleted 1 item."
          : `Permanently deleted ${deletedCount} items.`,
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Could not permanently delete items.";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  if (!isElectron) {
    return (
      <div className="workspace-page motion-page">
        <PageHeader
          title="Trash"
          description="Restore moved items or permanently remove them across your workspace."
        />
        <EmptyState
          icon={<Trash2 className="w-6 h-6" />}
          title="Trash is available in the desktop app"
          description="Open BillFlow Desktop to review, restore, or permanently delete trashed records."
        />
      </div>
    );
  }

  return (
    <div className="workspace-page motion-page">
      <PageHeader
        title="Trash"
        description="Items deleted from any section stay here until you restore or permanently delete them."
      >
        {(trashData?.total ?? 0) > 0 && (
          <Button
            variant="danger"
            type="button"
            disabled={busy || loading}
            onClick={() => {
              setConfirmPurgeTargets(null);
              setConfirmEmptyAll(true);
            }}
          >
            <Trash2 className="w-4 h-4" />
            <span>Empty Trash</span>
          </Button>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Trash section filter"
        >
          {SECTION_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = tabCounts[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  isActive
                    ? "bg-surface text-content-neutral-950 border-line-neutral-300 shadow-xs"
                    : "bg-transparent text-content-neutral-600 border-line-neutral-200 hover:bg-surface-neutral-100"
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] text-content-neutral-400">
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-content-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search trashed items..."
            className="w-full h-9 pl-8 pr-8 rounded-full border border-line-neutral-200 bg-surface text-xs text-content-neutral-900 placeholder:text-content-neutral-400 focus:outline-none focus:border-accent"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-content-neutral-400 hover:text-content-neutral-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-line-rose-200 bg-surface-rose-50 px-4 py-3 text-sm text-content-rose-700"
        >
          {error}
        </div>
      )}

      {selectedVisibleItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-neutral-200 bg-surface px-4 py-2.5">
          <span className="text-xs font-medium text-accent">
            {selectedVisibleItems.length} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="small"
              disabled={busy}
              onClick={() =>
                void restoreTargets(
                  selectedVisibleItems.map((i) => ({ kind: i.kind, id: i.id })),
                )
              }
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore selected</span>
            </Button>
            <Button
              variant="danger"
              size="small"
              disabled={busy}
              onClick={() => {
                setConfirmEmptyAll(false);
                setConfirmPurgeTargets(
                  selectedVisibleItems.map((i) => ({ kind: i.kind, id: i.id })),
                );
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete permanently</span>
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="ui-card p-8 text-center text-sm text-content-neutral-500">
          Loading Trash…
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<Trash2 className="w-6 h-6" />}
          title={
            (trashData?.total ?? 0) === 0
              ? "Trash is empty"
              : "No matching items in Trash"
          }
          description={
            (trashData?.total ?? 0) === 0
              ? "Deleted invoices, clients, catalog items, expenses, outsourcing items, tasks, quotes, and recurring rules will appear here."
              : "Try switching section tabs or clearing your search filter."
          }
        />
      ) : (
        <div className="ui-card overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-line-neutral-200 bg-surface-neutral-50/60 text-xs text-content-neutral-500">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isAllVisibleSelected}
                disabled={busy}
                onChange={toggleSelectAllVisible}
              />
              <span>
                Select all ({filteredItems.length})
              </span>
            </label>
            <span>Newest deleted first</span>
          </div>

          <div className="divide-y divide-line-neutral-200">
            {filteredItems.map((item) => {
              const key = itemKey(item);
              const checked = selectedKeys.includes(key);
              return (
                <div
                  key={key}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-neutral-50/60 transition-colors"
                >
                  <label className="flex items-start sm:items-center gap-3 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-1 sm:mt-0 shrink-0"
                      disabled={busy}
                      checked={checked}
                      onChange={() => toggleSelectOne(key)}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${KIND_BADGE_CLASS[item.kind]}`}
                        >
                          {KIND_LABELS[item.kind]}
                        </span>
                        <span className="text-sm font-medium text-content-neutral-900 truncate">
                          {item.title}
                        </span>
                        {item.meta && (
                          <span className="text-[11px] font-medium text-content-neutral-400">
                            {item.meta}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-content-neutral-500">
                        {item.subtitle && <span>{item.subtitle}</span>}
                        <span>
                          Trashed{" "}
                          {formatDateDisplay(item.trashedAt.slice(0, 10))}
                        </span>
                      </div>
                    </div>
                  </label>

                  <div className="flex items-center gap-3 shrink-0 ml-6 sm:ml-0">
                    {typeof item.amountCents === "number" && item.currency && (
                      <span className="text-xs font-semibold text-content-neutral-800 tabular-nums">
                        {formatCents(item.amountCents, item.currency)}
                      </span>
                    )}
                    <Button
                      variant="secondary"
                      size="small"
                      disabled={busy}
                      onClick={() =>
                        void restoreTargets([{ kind: item.kind, id: item.id }])
                      }
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </Button>
                    <Button
                      variant="danger"
                      size="small"
                      disabled={busy}
                      onClick={() => {
                        setConfirmEmptyAll(false);
                        setConfirmPurgeTargets([
                          { kind: item.kind, id: item.id },
                        ]);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <MotionPresence>
        {(confirmEmptyAll || (confirmPurgeTargets?.length ?? 0) > 0) && (
          <Dialog
            onClose={() => {
              if (busy) return;
              setConfirmEmptyAll(false);
              setConfirmPurgeTargets(null);
            }}
            width={460}
            compact
          >
            <div className="app-dialog-body app-dialog-confirmation">
              <div className="w-11 h-11 rounded-xl bg-surface-rose-50 text-content-rose-600 flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-content-neutral-900">
                {confirmEmptyAll
                  ? "Empty entire Trash?"
                  : confirmPurgeTargets!.length === 1
                    ? "Permanently delete item?"
                    : `Permanently delete ${confirmPurgeTargets!.length} items?`}
              </h3>
              <p className="text-sm text-content-neutral-600 mt-2">
                {confirmEmptyAll
                  ? `This will permanently remove all ${trashData?.total ?? 0} trashed items and associated receipts. This action cannot be undone.`
                  : "This action cannot be undone. Associated receipts will be cleaned up while keeping unrelated workspace records intact."}
              </p>
            </div>
            <div className="app-dialog-footer">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setConfirmEmptyAll(false);
                  setConfirmPurgeTargets(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                disabled={busy}
                onClick={() => void confirmPermanentPurge()}
              >
                {busy
                  ? "Deleting…"
                  : confirmEmptyAll
                    ? "Empty Trash"
                    : "Delete permanently"}
              </Button>
            </div>
          </Dialog>
        )}
      </MotionPresence>
    </div>
  );
}
