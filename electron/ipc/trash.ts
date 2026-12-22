/**
 * Unified Trash IPC Controller (`electron/ipc/trash.ts`)
 *
 * Aggregates soft-deleted items across all 9 BillFlow domains (invoices, clients,
 * catalog items, expenses, vendors, work orders, tasks, quotes, recurring rules)
 * behind a single IPC interface (`trash:list`, `trash:move`, `trash:restore`,
 * `trash:purge`, `trash:empty`) powering the `/trash` page.
 */
import { desc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { ipcMain } from "../security";
import { getDb } from "../db";
import {
  catalogItems,
  clients,
  expenses,
  invoices,
  quotes,
  recurringRules,
  vendors,
  workOrders,
} from "../db/schema";
import { recordId } from "../workflow-validation";
import {
  listInvoicesWithClient,
  purgeTrashedInvoices,
  setInvoiceTrash,
} from "./invoices";
import {
  purgeTrashedClients,
  setClientTrash,
} from "./clients";
import { purgeTrashedCatalogItems, setCatalogTrash } from "./catalog";
import { scheduleBackgroundNativeCalendarSync } from "./calendar";
import { purgeTrashedExpenses, setExpenseTrash } from "./expenses";
import { purgeTrashedVendors, setVendorTrash } from "./vendors";
import { purgeTrashedWorkOrders, setWorkOrderTrash } from "./workOrders";
import {
  deleteTasks,
  listTrashedTasks,
  purgeTrashedTasks,
  restoreTasksByIds,
} from "./tasks";
import { purgeTrashedQuotes, setQuoteTrash } from "./quotes";
import {
  purgeTrashedRecurringRules,
  setRecurringRuleTrash,
} from "./recurring";
import type { Currency } from "../../src/types/billing";
import type {
  TrashItemKind,
  TrashTarget,
  UnifiedTrashItem,
  UnifiedTrashList,
} from "../../src/types/trash";

const trashKindSchema = z.enum([
  "invoice",
  "client",
  "catalog",
  "expense",
  "vendor",
  "workOrder",
  "task",
  "quote",
  "recurring",
]);

const trashIdsSchema = z.array(recordId).min(1).max(1000);
const trashTargetSchema = z.object({
  kind: trashKindSchema,
  id: recordId,
});
const trashTargetsSchema = z.array(trashTargetSchema).min(1).max(2000);

// Dependents are purged before parent entities so multi-kind purge / Empty Trash
// never violates SQLite foreign-key RESTRICT rules.
const PURGE_ORDER: TrashItemKind[] = [
  "invoice",
  "workOrder",
  "task",
  "expense",
  "quote",
  "recurring",
  "catalog",
  "vendor",
  "client",
];

function createEmptyCounts(): Record<TrashItemKind, number> {
  return {
    invoice: 0,
    client: 0,
    catalog: 0,
    expense: 0,
    vendor: 0,
    workOrder: 0,
    task: 0,
    quote: 0,
    recurring: 0,
  };
}

export function listAllTrash(): UnifiedTrashList {
  const db = getDb();
  const items: UnifiedTrashItem[] = [];

  for (const inv of listInvoicesWithClient(undefined, true, true)) {
    if (!inv.trashedAt) continue;
    items.push({
      id: inv.id,
      kind: "invoice",
      title: `${inv.code} · ${inv.clientName || "Invoice"}`,
      subtitle: inv.title || null,
      meta: inv.status,
      amountCents: inv.amountCents,
      currency: inv.currency,
      trashedAt: inv.trashedAt,
    });
  }

  for (const client of db
    .select({
      id: clients.id,
      name: clients.name,
      contactPerson: clients.contactPerson,
      email: clients.email,
      category: clients.category,
      currency: clients.currency,
      trashedAt: clients.trashedAt,
    })
    .from(clients)
    .where(isNotNull(clients.trashedAt))
    .orderBy(desc(clients.trashedAt))
    .all()) {
    if (!client.trashedAt) continue;
    items.push({
      id: client.id,
      kind: "client",
      title: client.name,
      subtitle:
        [client.contactPerson, client.email].filter(Boolean).join(" · ") || null,
      meta: client.category || null,
      amountCents: null,
      currency: client.currency as Currency,
      trashedAt: client.trashedAt,
    });
  }

  for (const row of db
    .select({
      id: catalogItems.id,
      title: catalogItems.title,
      sku: catalogItems.sku,
      unit: catalogItems.unit,
      category: catalogItems.category,
      priceCents: catalogItems.priceCents,
      currency: catalogItems.currency,
      trashedAt: catalogItems.trashedAt,
    })
    .from(catalogItems)
    .where(isNotNull(catalogItems.trashedAt))
    .orderBy(desc(catalogItems.trashedAt))
    .all()) {
    if (!row.trashedAt) continue;
    items.push({
      id: row.id,
      kind: "catalog",
      title: row.title,
      subtitle: `${row.sku}${row.unit ? ` · ${row.unit}` : ""}`,
      meta: row.category,
      amountCents: row.priceCents,
      currency: row.currency as Currency,
      trashedAt: row.trashedAt,
    });
  }

  for (const row of db
    .select({
      id: expenses.id,
      merchant: expenses.merchant,
      description: expenses.description,
      category: expenses.category,
      amountCents: expenses.amountCents,
      currency: expenses.currency,
      trashedAt: expenses.trashedAt,
    })
    .from(expenses)
    .where(isNotNull(expenses.trashedAt))
    .orderBy(desc(expenses.trashedAt))
    .all()) {
    if (!row.trashedAt) continue;
    items.push({
      id: row.id,
      kind: "expense",
      title: row.merchant || row.description || "Expense",
      subtitle: row.merchant && row.description ? row.description : null,
      meta: row.category,
      amountCents: row.amountCents,
      currency: row.currency as Currency,
      trashedAt: row.trashedAt,
    });
  }

  for (const row of db
    .select({
      id: vendors.id,
      name: vendors.name,
      service: vendors.service,
      email: vendors.email,
      status: vendors.status,
      trashedAt: vendors.trashedAt,
    })
    .from(vendors)
    .where(isNotNull(vendors.trashedAt))
    .orderBy(desc(vendors.trashedAt))
    .all()) {
    if (!row.trashedAt) continue;
    items.push({
      id: row.id,
      kind: "vendor",
      title: row.name,
      subtitle: row.service || row.email || null,
      meta: row.status,
      amountCents: null,
      currency: null,
      trashedAt: row.trashedAt,
    });
  }

  for (const { order: row, vendorName, invoiceCode } of db
    .select({
      order: workOrders,
      vendorName: vendors.name,
      invoiceCode: invoices.code,
    })
    .from(workOrders)
    .leftJoin(vendors, eq(workOrders.vendorId, vendors.id))
    .leftJoin(invoices, eq(workOrders.invoiceId, invoices.id))
    .where(isNotNull(workOrders.trashedAt))
    .orderBy(desc(workOrders.trashedAt))
    .all()) {
    if (!row.trashedAt) continue;
    const contractor =
      vendorName ||
      row.vendorSnapshot?.name ||
      "Contractor";
    const invCode = invoiceCode ?? undefined;
    items.push({
      id: row.id,
      kind: "workOrder",
      title: row.scope,
      subtitle: [contractor, invCode].filter(Boolean).join(" · ") || null,
      meta: row.status,
      amountCents: row.feeCents,
      currency: row.currency as Currency,
      trashedAt: row.trashedAt,
    });
  }

  for (const task of listTrashedTasks()) {
    if (!task.deletedAt) continue;
    items.push({
      id: task.id,
      kind: "task",
      title: task.title,
      subtitle:
        [task.clientName, task.invoiceCode].filter(Boolean).join(" · ") || null,
      meta: task.category || task.priority,
      amountCents: null,
      currency: (task.currency as Currency) || null,
      trashedAt: task.deletedAt,
    });
  }

  for (const row of db
    .select({
      quote: quotes,
      clientName: clients.name,
    })
    .from(quotes)
    .leftJoin(clients, eq(quotes.clientId, clients.id))
    .where(isNotNull(quotes.trashedAt))
    .orderBy(desc(quotes.trashedAt))
    .all()) {
    if (!row.quote.trashedAt) continue;
    let clientLabel = row.clientName;
    if (!clientLabel && row.quote.clientSnapshot) {
      try {
        const parsed = JSON.parse(row.quote.clientSnapshot) as { name?: string };
        clientLabel = parsed?.name || null;
      } catch {
        clientLabel = null;
      }
    }
    items.push({
      id: row.quote.id,
      kind: "quote",
      title: `${row.quote.code}${clientLabel ? ` · ${clientLabel}` : ""}`,
      subtitle: row.quote.title || null,
      meta: row.quote.status,
      amountCents: row.quote.amountCents,
      currency: row.quote.currency as Currency,
      trashedAt: row.quote.trashedAt,
    });
  }

  for (const row of db
    .select({
      rule: recurringRules,
      clientName: clients.name,
    })
    .from(recurringRules)
    .leftJoin(clients, eq(recurringRules.clientId, clients.id))
    .where(isNotNull(recurringRules.trashedAt))
    .orderBy(desc(recurringRules.trashedAt))
    .all()) {
    if (!row.rule.trashedAt) continue;
    items.push({
      id: row.rule.id,
      kind: "recurring",
      title: row.rule.title,
      subtitle:
        [row.clientName, row.rule.cadence].filter(Boolean).join(" · ") || null,
      meta: row.rule.isActive ? "ACTIVE" : "PAUSED",
      amountCents: row.rule.amountCents,
      currency: row.rule.currency as Currency,
      trashedAt: row.rule.trashedAt,
    });
  }

  items.sort((a, b) => b.trashedAt.localeCompare(a.trashedAt));

  const counts = createEmptyCounts();
  for (const item of items) {
    counts[item.kind] += 1;
  }

  return {
    items,
    counts,
    total: items.length,
  };
}

const TRASH_DOMAIN_OPS: Record<
  TrashItemKind,
  {
    setTrash: (ids: string[], trash: boolean) => { success: boolean };
    purge: (ids: string[]) => { success: boolean; deletedCount: number };
  }
> = {
  invoice: { setTrash: setInvoiceTrash, purge: purgeTrashedInvoices },
  client: { setTrash: setClientTrash, purge: purgeTrashedClients },
  catalog: { setTrash: setCatalogTrash, purge: purgeTrashedCatalogItems },
  expense: { setTrash: setExpenseTrash, purge: purgeTrashedExpenses },
  vendor: { setTrash: setVendorTrash, purge: purgeTrashedVendors },
  workOrder: { setTrash: setWorkOrderTrash, purge: purgeTrashedWorkOrders },
  task: {
    setTrash: (ids, trash) => {
      if (trash) deleteTasks(ids);
      else restoreTasksByIds(ids);
      return { success: true };
    },
    purge: purgeTrashedTasks,
  },
  quote: { setTrash: setQuoteTrash, purge: purgeTrashedQuotes },
  recurring: {
    setTrash: setRecurringRuleTrash,
    purge: purgeTrashedRecurringRules,
  },
};

export function moveItemsToTrash(
  kindInput: TrashItemKind,
  idsInput: string[],
): { success: boolean } {
  return TRASH_DOMAIN_OPS[trashKindSchema.parse(kindInput)].setTrash(
    [...new Set(trashIdsSchema.parse(idsInput))],
    true,
  );
}

export function restoreItemsFromTrash(
  kindInput: TrashItemKind,
  idsInput: string[],
): { success: boolean } {
  return TRASH_DOMAIN_OPS[trashKindSchema.parse(kindInput)].setTrash(
    [...new Set(trashIdsSchema.parse(idsInput))],
    false,
  );
}

export function purgeItemsFromTrash(
  targetsInput: TrashTarget[],
): { success: boolean; deletedCount: number } {
  const targets = trashTargetsSchema.parse(targetsInput);
  const grouped = new Map<TrashItemKind, Set<string>>();
  for (const target of targets) {
    const set = grouped.get(target.kind) ?? new Set<string>();
    set.add(target.id);
    grouped.set(target.kind, set);
  }

  let deletedCount = 0;
  for (const kind of PURGE_ORDER) {
    const set = grouped.get(kind);
    if (!set || set.size === 0) continue;
    deletedCount += TRASH_DOMAIN_OPS[kind].purge([...set]).deletedCount;
  }

  return { success: true, deletedCount };
}

export function emptyTrash(
  kindInput?: TrashItemKind,
): { success: boolean; deletedCount: number } {
  const filterKind =
    kindInput !== undefined ? trashKindSchema.parse(kindInput) : undefined;
  const all = listAllTrash();
  const targets = all.items
    .filter((item) => !filterKind || item.kind === filterKind)
    .map((item) => ({ kind: item.kind, id: item.id }));
  if (!targets.length) return { success: true, deletedCount: 0 };
  return purgeItemsFromTrash(targets);
}

export function registerTrashHandlers(broadcastDataChanged: () => void) {
  ipcMain.handle("trash:list", () => listAllTrash());

  ipcMain.handle("trash:move", (_event, kind: TrashItemKind, ids: string[]) => {
    const result = moveItemsToTrash(kind, ids);
    if (kind === "task") {
      scheduleBackgroundNativeCalendarSync(broadcastDataChanged, { pushOnly: true });
    }
    broadcastDataChanged();
    return result;
  });

  ipcMain.handle(
    "trash:restore",
    (_event, kind: TrashItemKind, ids: string[]) => {
      const result = restoreItemsFromTrash(kind, ids);
      if (kind === "task") {
        scheduleBackgroundNativeCalendarSync(broadcastDataChanged, { pushOnly: true });
      }
      broadcastDataChanged();
      return result;
    },
  );

  ipcMain.handle("trash:purge", (_event, targets: TrashTarget[]) => {
    const result = purgeItemsFromTrash(targets);
    if (Array.isArray(targets) && targets.some((target) => target?.kind === "task")) {
      scheduleBackgroundNativeCalendarSync(broadcastDataChanged, { pushOnly: true });
    }
    broadcastDataChanged();
    return result;
  });

  ipcMain.handle("trash:empty", (_event, kind?: TrashItemKind) => {
    const result = emptyTrash(kind);
    if (!kind || kind === "task") {
      scheduleBackgroundNativeCalendarSync(broadcastDataChanged, { pushOnly: true });
    }
    broadcastDataChanged();
    return result;
  });
}
