/**
 * Work Orders IPC Controller (`electron/ipc/workOrders.ts`)
 *
 * Manages subcontractor work orders & payable vouchers in SQLite (`work_orders`,
 * `vendor_payouts`), keeping contractor balances, linked Kanban task outsource
 * flags (`tasks.isOutsourced`), Trash soft-deletes/purges, and template-based
 * PDF voucher exports synchronized transactionally.
 */
import { payableAmount } from "../../src/lib/payable-math";
import { recordId } from "../workflow-validation";
import { updateTask } from "./tasks";
import { captureWorkspace } from "../workspace-session";

import { ipcMain } from "../security";
import crypto from "crypto";
import { z } from "zod";
import { eq, desc, asc, and, isNull, isNotNull, inArray } from "drizzle-orm";
import { getDb } from "../db";
import {
  workOrders,
  vendors,
  tasks,
  invoices,
  clients,
  vendorPayouts,
  attachments,
} from "../db/schema";
import { reclaimUnreferencedReceipts } from "../receipt-cleanup";
import {
  newWorkOrderSchema,
  workOrderPatchSchema,
  reviewWorkOrderSchema,
  recordWorkOrderPayoutSchema,
} from "../validation";
import { AppError, formatError } from "./errors";
import { generateWorkOrderPdfBuffer } from "../pdf-generator";
import { saveWorkOrderPdf, openWorkOrderPdf } from "./files";
import { getOrCreateSettings } from "./settings";
import type {
  WorkOrderItem,
  NewWorkOrderInput,
  WorkOrderPatchInput,
  ReviewWorkOrderInput,
  RecordWorkOrderPayoutInput,
} from "../../src/types/outsourcing";

function adjustVendorBalance(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
  vendorId: string | null | undefined,
  deltaCents: number,
) {
  if (!vendorId) return;
  const vendor = tx
    .select()
    .from(vendors)
    .where(eq(vendors.id, vendorId))
    .get();
  if (!vendor) return;

  const activeOrders = tx
    .select({ id: workOrders.id, feeCents: workOrders.feeCents })
    .from(workOrders)
    .where(and(eq(workOrders.vendorId, vendor.id), isNull(workOrders.trashedAt)))
    .all();

  let nextStatus = vendor.status;
  if (activeOrders.length > 0) {
    const orderIds = activeOrders.map((o) => o.id);
    const activePayouts = tx
      .select({
        workOrderId: vendorPayouts.workOrderId,
        amountCents: vendorPayouts.amountCents,
      })
      .from(vendorPayouts)
      .where(
        and(
          inArray(vendorPayouts.workOrderId, orderIds),
          isNull(vendorPayouts.voidedAt),
        ),
      )
      .all();
    const paidByOrder = new Map<string, number>();
    for (const p of activePayouts) {
      paidByOrder.set(
        p.workOrderId,
        (paidByOrder.get(p.workOrderId) ?? 0) + p.amountCents,
      );
    }
    const totalUnpaid = activeOrders.reduce(
      (sum, o) =>
        sum + Math.max(0, o.feeCents - (paidByOrder.get(o.id) ?? 0)),
      0,
    );
    nextStatus = totalUnpaid === 0 ? "PAID" : "PENDING";
  }

  const nextBalance = Math.max(0, vendor.balanceCents + deltaCents);
  if (nextBalance === vendor.balanceCents && nextStatus === vendor.status) {
    return;
  }

  tx.update(vendors)
    .set({
      balanceCents: nextBalance,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(vendors.id, vendor.id))
    .run();
}

/**
 * Lists all payable work orders with hydrated vendor, task, invoice, and client details.
 * Tracks contractor work status and payout status separately.
 */
export function listWorkOrders(
  filter?: {
    id?: string;
    vendorId?: string;
    taskId?: string;
    invoiceId?: string;
  },
  trash = false,
): WorkOrderItem[] {
  const db = getDb();
  const query = db.select().from(workOrders).where(and(
    trash ? isNotNull(workOrders.trashedAt) : isNull(workOrders.trashedAt),
    filter?.id ? eq(workOrders.id,filter.id) : undefined,
    filter?.vendorId ? eq(workOrders.vendorId, filter.vendorId) : undefined,
    filter?.taskId ? eq(workOrders.taskId, filter.taskId) : undefined,
    filter?.invoiceId ? eq(workOrders.invoiceId, filter.invoiceId) : undefined,
  )).orderBy(desc(workOrders.id)).all();
  if (!query.length) return [];

  // Bound parameter counts even for large unfiltered ledgers.
  function related<T>(keys: (string|null)[], read: (ids:string[])=>T[]) {
    const ids=[...new Set(keys.filter((id):id is string=>!!id))];
    const rows:T[]=[];
    for(let offset=0;offset<ids.length;offset+=500)
      rows.push(...read(ids.slice(offset,offset+500)));
    return rows;
  }
  const vendorMap = new Map(related(query.map(o=>o.vendorId), ids=>
    db.select().from(vendors).where(inArray(vendors.id,ids)).all()).map(v=>[v.id,v]));
  const taskMap = new Map(related(query.map(o=>o.taskId),ids=>
    db.select({id:tasks.id,title:tasks.title,clientId:tasks.clientId,clientName:tasks.clientName,deliveryUrl:tasks.deliveryUrl})
    .from(tasks).where(inArray(tasks.id,ids)).all()).map(t=>[t.id,t]));
  const linkedInvoices=related(query.map(o=>o.invoiceId), ids=>db.select({
    id: invoices.id, code: invoices.code, clientId: invoices.clientId, clientSnapshot: invoices.clientSnapshot,
  }).from(invoices).where(inArray(invoices.id,ids)).all());
  const invoiceMap = new Map(linkedInvoices.map(i=>[i.id,i]));
  const clientMap = new Map(related(linkedInvoices.map(i=>i.clientId),ids=>
    db.select({id:clients.id,name:clients.name}).from(clients).where(inArray(clients.id,ids)).all()).map(c=>[c.id,c.name]));
  const payouts=related(query.map(o=>o.id),ids=>db.select().from(vendorPayouts)
    .where(inArray(vendorPayouts.workOrderId,ids)).orderBy(asc(vendorPayouts.paidAt),asc(vendorPayouts.id)).all());
  const payoutMap = new Map<string, WorkOrderItem["payouts"]>();
  for(const payout of payouts) {
    const ledger=payoutMap.get(payout.workOrderId) ?? [];
    ledger.push({...payout,currency:payout.currency as WorkOrderItem["currency"]});
    payoutMap.set(payout.workOrderId,ledger);
  }

  return query.map((wo) => {
    const v = wo.vendorId ? vendorMap.get(wo.vendorId) : wo.vendorSnapshot;
    const t = wo.taskId ? taskMap.get(wo.taskId) : undefined;
    const inv = wo.invoiceId ? invoiceMap.get(wo.invoiceId) : undefined;
    const payouts = payoutMap.get(wo.id) ?? [];
    const active = payouts.filter((payout) => !payout.voidedAt);
    const paid = active.reduce((sum, payout) => sum + payout.amountCents, 0);
    const remaining = Math.max(0, wo.feeCents - paid);
    const latest = active.at(-1);

    let clientName = t?.clientName;
    if (!clientName && inv?.clientId) {
      clientName = clientMap.get(inv.clientId);
    }
    if (!clientName && inv?.clientSnapshot) {
      try {
        const snap = JSON.parse(inv.clientSnapshot);
        clientName = snap?.name;
      } catch {
        // ignore snapshot parse errors
      }
    }

    return {
      id: wo.id,
      vendorId: wo.vendorId,
      taskId: wo.taskId,
      invoiceId: wo.invoiceId,
      scope: wo.scope,
      createdAt: wo.createdAt ?? undefined,
      vendorSnapshot: wo.vendorSnapshot,
      items: wo.items,
      discountCents: wo.discountCents,
      paypalUrl: wo.paypalUrl,
      stripeUrl: wo.stripeUrl,
      feeCents: wo.feeCents,
      currency: wo.currency as WorkOrderItem["currency"],
      dueDate: wo.dueDate,
      payoutDueDate: wo.payoutDueDate,
      status: (wo.status as WorkOrderItem["status"]) || "todo",
      completedAt: wo.completedAt,
      deliveryUrl: wo.deliveryUrl || t?.deliveryUrl || null,
      notes: wo.notes || null,
      vendorName: v?.name || "Unknown Contractor",
      vendorService: v?.service ?? undefined,
      vendorEmail: v?.email,
      vendorPhone: v?.phone,
      vendorBillingAddress: v?.billingAddress,
      vendorPaymentDetails: v?.paymentDetails ?? null,
      vendorIconType: wo.vendorId
        ? vendorMap.get(wo.vendorId)?.iconType
        : undefined,
      taskTitle: t?.title || wo.scope,
      invoiceCode: inv?.code,
      clientId: inv?.clientId || t?.clientId || null,
      clientName: clientName || undefined,
      payoutStatus: remaining === 0 ? "PAID" : "PENDING",
      payoutId: latest?.id ?? null,
      paidAt: latest?.paidAt ?? null,
      payoutAmountCents: paid,
      remainingPayoutCents: remaining,
      payouts,
    };
  });
}

export function getWorkOrder(id: string): WorkOrderItem | null {
  return listWorkOrders({id:recordId.parse(id)})[0] ?? null;
}

/**
 * Creates a work order linking a reusable vendor to a source task and client invoice.
 * Updates task outsource flags and vendor balances transactionally.
 */
export function createWorkOrder(
  input: NewWorkOrderInput,
  broadcastDataChanged?: () => void,
): WorkOrderItem {
  const validated = newWorkOrderSchema.parse(input);
  if (validated.taskId && !validated.invoiceId) {
    const source = getDb()
      .select()
      .from(tasks)
      .where(eq(tasks.id, validated.taskId))
      .get();
    validated.invoiceId = source?.invoiceId || null;
  }
  const db = getDb();

  // Validate relationships exist
  const vendor = validated.vendorId
    ? db.select().from(vendors).where(eq(vendors.id, validated.vendorId)).get()
    : undefined;
  if (validated.vendorId && (!vendor || vendor.trashedAt))
    throw new AppError("NOT_FOUND", "Vendor not found.");
  if (vendor?.archivedAt)
    throw new AppError(
      "VENDOR_ARCHIVED",
      "Restore this vendor before creating a new work order.",
    );
  const task = validated.taskId
    ? db.select().from(tasks).where(eq(tasks.id, validated.taskId)).get()
    : undefined;
  const effectiveInvoiceId = validated.invoiceId ?? task?.invoiceId ?? null;
  const invoice = effectiveInvoiceId
    ? db
        .select()
        .from(invoices)
        .where(eq(invoices.id, effectiveInvoiceId))
        .get()
    : undefined;
  if (validated.taskId && (!task || task.deletedAt))
    throw new AppError("NOT_FOUND", "Task not found.");
  if (effectiveInvoiceId && (!invoice || invoice.trashedAt))
    throw new AppError("NOT_FOUND", "Invoice not found.");
  if (task && invoice && task.invoiceId && task.invoiceId !== invoice.id)
    throw new AppError(
      "SOURCE_MISMATCH",
      "Contractor work must reference the task's invoice and client.",
    );
  const fee = validated.items
    ? payableAmount(validated.items, validated.discountCents)
    : validated.feeCents;
  if (!validated.items && validated.discountCents)
    throw new AppError(
      "INVALID_DISCOUNT",
      "Add line items before applying a discount.",
    );
  const initialAdvanceCents = validated.initialAdvanceCents ?? 0;
  if (initialAdvanceCents > fee)
    throw new AppError(
      "PAYOUT_EXCEEDS_BALANCE",
      "Advance payment cannot exceed the agreed contractor fee.",
    );

  const {
    initialAdvanceCents: _omitAdvance,
    initialAdvancePaidAt,
    ...workOrderValues
  } = validated;
  void _omitAdvance;

  const id = validated.id || crypto.randomUUID();
  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.insert(workOrders)
      .values({
        ...workOrderValues,
        invoiceId: effectiveInvoiceId,
        id,
        feeCents: fee,
        createdAt: now,
        deliveryUrl: validated.deliveryUrl || task?.deliveryUrl || null,
      })
      .run();
    if (initialAdvanceCents > 0) {
      const payoutId = crypto.randomUUID();
      tx.insert(vendorPayouts)
        .values({
          id: payoutId,
          workOrderId: id,
          amountCents: initialAdvanceCents,
          currency: validated.currency,
          paidAt: initialAdvancePaidAt || now,
          requestId: payoutId,
        })
        .run();
    }
    if (task) {
      let resolvedInvoiceClientName: string | undefined;
      if (invoice) {
        if (invoice.clientId) {
          resolvedInvoiceClientName = tx
            .select({ name: clients.name })
            .from(clients)
            .where(eq(clients.id, invoice.clientId))
            .get()?.name;
        }
        if (!resolvedInvoiceClientName && invoice.clientSnapshot) {
          try {
            const snap = JSON.parse(invoice.clientSnapshot) as {
              name?: string;
            };
            if (typeof snap?.name === "string" && snap.name.trim()) {
              resolvedInvoiceClientName = snap.name.trim();
            }
          } catch {
            // ignore snapshot parse errors
          }
        }
      }
      tx.update(tasks)
        .set({
          isOutsourced: true,
          outsourcedVendor: vendor?.name ?? validated.vendorSnapshot?.name,
          outsourceBudgetCents: fee,
          invoiceId: effectiveInvoiceId,
          clientId: invoice ? (invoice.clientId ?? null) : task.clientId,
          ...(resolvedInvoiceClientName
            ? { clientName: resolvedInvoiceClientName }
            : {}),
          currency: invoice ? invoice.currency : task.currency,
          deliveryUrl: validated.deliveryUrl || task.deliveryUrl,
          updatedAt: now,
        })
        .where(eq(tasks.id, task.id))
        .run();
      if (effectiveInvoiceId && !task.invoiceId) {
        tx.update(workOrders)
          .set({ invoiceId: effectiveInvoiceId })
          .where(eq(workOrders.taskId, task.id))
          .run();
      }
    }
    if (vendor) {
      adjustVendorBalance(tx, vendor.id, fee - initialAdvanceCents);
    }
  });

  broadcastDataChanged?.();
  const created = getWorkOrder(id);
  if (!created)
    throw new AppError("INTERNAL", "Failed to retrieve created work order.");
  return created;
}

/**
 * Updates an existing work order.
 * Contractor work progress (todo/in-progress/review/done), deliveryUrl, and notes
 * are updated independently from payout entries.
 */
export function updateWorkOrder(
  id: string,
  patch: WorkOrderPatchInput,
  broadcastDataChanged?: () => void,
): WorkOrderItem {
  const validated = workOrderPatchSchema.parse(patch);
  const db = getDb();

  const existing = db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, id))
    .get();
  if (!existing || existing.trashedAt) {
    throw new AppError("NOT_FOUND", "Work order not found");
  }

  const payout = db
    .select()
    .from(vendorPayouts)
    .where(eq(vendorPayouts.workOrderId, id))
    .get();
  if (validated.currency && validated.currency !== existing.currency && payout)
    throw new AppError(
      "HAS_PAYOUT",
      "Voucher currency cannot change after payout.",
    );
  const paid = getWorkOrder(id)?.payoutAmountCents ?? 0;
  const items =
    validated.items === undefined ? existing.items : validated.items;
  const discount = validated.discountCents ?? existing.discountCents;
  if (!items && discount)
    throw new AppError(
      "INVALID_DISCOUNT",
      "Add line items before applying a discount.",
    );
  const fee = items
    ? payableAmount(items, discount)
    : (validated.feeCents ?? existing.feeCents);
  if (fee < paid && fee !== existing.feeCents)
    throw new AppError(
      "FEE_BELOW_PAYOUTS",
      "The fee cannot be lower than the payouts already recorded.",
    );
  const updateData: Record<string, unknown> = {};
  if (validated.vendorSnapshot) {
    if (existing.vendorId)
      throw new AppError("VENDOR_LINK", "Edit this vendor in the directory.");
    updateData.vendorSnapshot = validated.vendorSnapshot;
  }
  if (fee !== existing.feeCents) updateData.feeCents = fee;
  if (validated.items !== undefined) updateData.items = items;
  if (validated.discountCents !== undefined)
    updateData.discountCents = discount;
  if (validated.paypalUrl !== undefined)
    updateData.paypalUrl = validated.paypalUrl;
  if (validated.stripeUrl !== undefined)
    updateData.stripeUrl = validated.stripeUrl;
  if (validated.payoutDueDate !== undefined)
    updateData.payoutDueDate = validated.payoutDueDate;
  if (validated.scope !== undefined) updateData.scope = validated.scope;
  if (validated.currency !== undefined)
    updateData.currency = validated.currency;
  if (validated.dueDate !== undefined) updateData.dueDate = validated.dueDate;
  if (validated.notes !== undefined) updateData.notes = validated.notes;
  if (validated.deliveryUrl !== undefined)
    updateData.deliveryUrl = validated.deliveryUrl;

  if (validated.status !== undefined) {
    updateData.status = validated.status;
    if (validated.status === "done" && !existing.completedAt) {
      updateData.completedAt = new Date().toISOString();
    }
  }
  if (validated.completedAt !== undefined)
    updateData.completedAt = validated.completedAt;

  db.transaction((tx) => {
    if (Object.keys(updateData).length > 0) {
      tx.update(workOrders).set(updateData).where(eq(workOrders.id, id)).run();
    }

    if (fee !== existing.feeCents) {
      adjustVendorBalance(tx, existing.vendorId, fee - existing.feeCents);
    }

    if (existing.taskId && fee !== existing.feeCents) {
      tx.update(tasks)
        .set({ outsourceBudgetCents: fee, updatedAt: new Date().toISOString() })
        .where(eq(tasks.id, existing.taskId))
        .run();
    }
    if (existing.taskId && validated.updateTask) {
      const deliveryUrl =
        validated.deliveryUrl === undefined
          ? existing.deliveryUrl
          : validated.deliveryUrl;
      const status =
        validated.taskStatus ??
        (validated.status === "done" || validated.status === "review"
          ? validated.status
          : undefined);
      if (deliveryUrl || status)
        updateTask(existing.taskId, {
          ...(deliveryUrl && { deliveryUrl }),
          ...(status && { status }),
        });
    }

    if (validated.payoutStatus === "PAID")
      recordWorkOrderPayout({ workOrderId: id });
    else if (validated.payoutStatus === "PENDING") removeWorkOrderPayout(id);
  });

  broadcastDataChanged?.();
  const updated = getWorkOrder(id);
  if (!updated)
    throw new AppError("INTERNAL", "Failed to retrieve updated work order.");
  return updated;
}

/**
 * Reviews contractor work, saves delivered URL & notes, and updates the original task after review.
 */
export function reviewWorkOrder(
  input: ReviewWorkOrderInput,
  broadcastDataChanged?: () => void,
): WorkOrderItem {
  const validated = reviewWorkOrderSchema.parse(input);
  return updateWorkOrder(
    validated.workOrderId,
    {
      status: validated.status,
      deliveryUrl: validated.deliveryUrl,
      notes: validated.notes,
      updateTask: validated.updateTask,
      taskStatus: validated.status,
    },
    broadcastDataChanged,
  );
}

/**
 * Records a vendor payout entry in SQLite `vendor_payouts` ledger.
 * Tracked separately from contractor deliverable progress.
 */
export function recordWorkOrderPayout(
  input: RecordWorkOrderPayoutInput,
  broadcastDataChanged?: () => void,
): WorkOrderItem {
  const validated = recordWorkOrderPayoutSchema.parse(input);
  const db = getDb();
  const existing = db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, validated.workOrderId))
    .get();
  if (!existing || existing.trashedAt) {
    throw new AppError("NOT_FOUND", "Work order not found");
  }

  if (validated.currency && validated.currency !== existing.currency)
    throw new AppError(
      "CURRENCY_MISMATCH",
      "Payout currency must match the voucher.",
    );
  db.transaction((tx) => {
    const requestId = validated.requestId ?? crypto.randomUUID();
    const previous = tx
      .select()
      .from(vendorPayouts)
      .where(eq(vendorPayouts.requestId, requestId))
      .get();
    if (previous) {
      if (
        previous.workOrderId !== existing.id ||
        (validated.amountCents !== undefined &&
          previous.amountCents !== validated.amountCents) ||
        (validated.paidAt !== undefined && previous.paidAt !== validated.paidAt)
      )
        throw new AppError(
          "REQUEST_CONFLICT",
          "This payout request was already used with different details.",
        );
      return;
    }

    const active = tx
      .select()
      .from(vendorPayouts)
      .where(
        and(
          eq(vendorPayouts.workOrderId, existing.id),
          isNull(vendorPayouts.voidedAt),
        ),
      )
      .all();
    const remaining = Math.max(
      0,
      existing.feeCents -
        active.reduce((sum, payout) => sum + payout.amountCents, 0),
    );
    if (remaining === 0 && validated.amountCents === undefined) return;
    const amountCents = validated.amountCents ?? remaining;
    if (amountCents > remaining)
      throw new AppError(
        "PAYOUT_EXCEEDS_BALANCE",
        "The payout cannot exceed the remaining work order balance.",
      );
    tx.insert(vendorPayouts)
      .values({
        id: requestId,
        workOrderId: existing.id,
        amountCents,
        currency: existing.currency,
        paidAt: validated.paidAt ?? new Date().toISOString(),
        requestId,
      })
      .run();
    adjustVendorBalance(tx, existing.vendorId, -amountCents);
  });

  broadcastDataChanged?.();
  const updated = getWorkOrder(validated.workOrderId);
  if (!updated)
    throw new AppError("INTERNAL", "Failed to retrieve work order.");
  return updated;
}

/**
 * Voids the active vendor payout while retaining its ledger entry and attached receipts,
 * reverting payoutStatus to PENDING without modifying contractor work status.
 */
export function removeWorkOrderPayout(
  workOrderId: string,
  broadcastDataChanged?: () => void,
  payoutId?: string,
): WorkOrderItem {
  const db = getDb();
  const existing = db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, workOrderId))
    .get();
  if (!existing || existing.trashedAt) {
    throw new AppError("NOT_FOUND", "Work order not found");
  }

  db.transaction((tx) => {
    const filter = and(
      eq(vendorPayouts.workOrderId, workOrderId),
      isNull(vendorPayouts.voidedAt),
      payoutId ? eq(vendorPayouts.id, payoutId) : undefined,
    );
    const activeToVoid = tx.select().from(vendorPayouts).where(filter).all();
    const voidedCents = activeToVoid.reduce((s, p) => s + p.amountCents, 0);
    tx.update(vendorPayouts)
      .set({ voidedAt: new Date().toISOString() })
      .where(filter)
      .run();
    adjustVendorBalance(tx, existing.vendorId, voidedCents);
  });

  broadcastDataChanged?.();
  const updated = getWorkOrder(workOrderId);
  if (!updated)
    throw new AppError("INTERNAL", "Failed to retrieve work order.");
  return updated;
}

/**
 * Toggles payout status while preserving previous ledger entries.
 */
export function setWorkOrderPayoutStatus(
  id: string,
  status: "PENDING" | "PAID",
  broadcastDataChanged?: () => void,
): WorkOrderItem {
  if (status !== "PAID" && status !== "PENDING")
    throw new AppError("INVALID_STATUS", "Select a valid payout status.");
  if (status === "PAID") {
    return recordWorkOrderPayout({ workOrderId: id }, broadcastDataChanged);
  } else {
    return removeWorkOrderPayout(id, broadcastDataChanged);
  }
}

/**
 * Re-synchronizes a linked Kanban task's outsource flags (`isOutsourced`,
 * `outsourcedVendor`, `outsourceBudgetCents`) using only active (non-trashed)
 * work orders for that task.
 */
function syncTaskOutsourceStateInTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
  taskId: string | null | undefined,
) {
  if (!taskId) return;
  const sibling = tx
    .select()
    .from(workOrders)
    .where(and(eq(workOrders.taskId, taskId), isNull(workOrders.trashedAt)))
    .orderBy(desc(workOrders.createdAt))
    .get();
  if (!sibling) {
    tx.update(tasks)
      .set({
        isOutsourced: false,
        outsourcedVendor: null,
        outsourceBudgetCents: null,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(tasks.id, taskId))
      .run();
  } else {
    const siblingVendorName = sibling.vendorId
      ? (tx
          .select({ name: vendors.name })
          .from(vendors)
          .where(eq(vendors.id, sibling.vendorId))
          .get()?.name ?? null)
      : (sibling.vendorSnapshot?.name ?? null);
    tx.update(tasks)
      .set({
        isOutsourced: true,
        outsourcedVendor: siblingVendorName,
        outsourceBudgetCents: sibling.feeCents,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(tasks.id, taskId))
      .run();
  }
}

/**
 * Moves work orders to Trash or restores them from Trash.
 * Subtracts/restores the unpaid portion of `feeCents` on the vendor's balance
 * and re-syncs the linked Kanban task's outsource status transactionally.
 */
export function setWorkOrderTrash(
  idsInput: string[],
  trash: boolean,
): { success: boolean } {
  const ids = [...new Set(z.array(recordId).min(1).parse(idsInput))];
  return getDb().transaction((tx) => {
    const now = new Date().toISOString();
    for (const id of ids) {
      const existing = tx
        .select()
        .from(workOrders)
        .where(eq(workOrders.id, id))
        .get();
      if (!existing) throw new AppError("NOT_FOUND", "Work order not found");
      if (Boolean(existing.trashedAt) === trash) continue;
      const activePaid = tx
        .select({ amountCents: vendorPayouts.amountCents })
        .from(vendorPayouts)
        .where(
          and(
            eq(vendorPayouts.workOrderId, id),
            isNull(vendorPayouts.voidedAt),
          ),
        )
        .all()
        .reduce((sum, p) => sum + p.amountCents, 0);
      const unpaidCents = Math.max(0, existing.feeCents - activePaid);
      tx.update(workOrders)
        .set({ trashedAt: trash ? now : null })
        .where(eq(workOrders.id, id))
        .run();
      adjustVendorBalance(
        tx,
        existing.vendorId,
        trash ? -unpaidCents : unpaidCents,
      );
      syncTaskOutsourceStateInTx(tx, existing.taskId);
    }
    return { success: true };
  });
}

/**
 * Permanently deletes trashed work orders along with their `vendor_payouts`
 * and payout receipt `attachments`, then reclaims unreferenced receipt files
 * from disk and re-syncs linked task outsource state.
 */
export function purgeTrashedWorkOrders(
  idsInput: string[],
): { success: boolean; deletedCount: number } {
  const ids = [...new Set(z.array(recordId).min(1).parse(idsInput))];
  const deletedCount = getDb().transaction((tx) => {
    for (const id of ids) {
      const existing = tx
        .select()
        .from(workOrders)
        .where(eq(workOrders.id, id))
        .get();
      if (!existing) throw new AppError("NOT_FOUND", "Work order not found");
      if (!existing.trashedAt) {
        throw new AppError(
          "NOT_TRASHED",
          "Move work orders to Trash before deleting them permanently.",
        );
      }
      const payoutIds = tx
        .select({ id: vendorPayouts.id })
        .from(vendorPayouts)
        .where(eq(vendorPayouts.workOrderId, id))
        .all()
        .map((row) => row.id);
      if (payoutIds.length) {
        tx.delete(attachments)
          .where(inArray(attachments.payoutId, payoutIds))
          .run();
        tx.delete(vendorPayouts)
          .where(eq(vendorPayouts.workOrderId, id))
          .run();
      }
      tx.delete(workOrders).where(eq(workOrders.id, id)).run();
      syncTaskOutsourceStateInTx(tx, existing.taskId);
    }
    return ids.length;
  });
  reclaimUnreferencedReceipts();
  return { success: true, deletedCount };
}

/**
 * Deletes a work order and resets task outsource flags.
 */
export function removeWorkOrder(
  id: string,
  broadcastDataChanged?: () => void,
): { success: boolean } {
  const db = getDb();
  const existing = db
    .select()
    .from(workOrders)
    .where(eq(workOrders.id, id))
    .get();
  if (!existing) {
    throw new AppError("NOT_FOUND", "Work order not found");
  }

  db.transaction((tx) => {
    if (
      tx
        .select()
        .from(vendorPayouts)
        .where(eq(vendorPayouts.workOrderId, id))
        .get()
    )
      throw new AppError(
        "HAS_PAYOUT",
        "Work orders with payout history cannot be deleted. Corrected settlements and receipts are retained.",
      );
    // 2. Remove work order and revert remaining committed fee on vendor balance
    tx.delete(workOrders).where(eq(workOrders.id, id)).run();
    if (!existing.trashedAt) {
      adjustVendorBalance(tx, existing.vendorId, -existing.feeCents);
    }

    // 3. Reset task outsource state only if no sibling work orders remain
    syncTaskOutsourceStateInTx(tx, existing.taskId);
  });

  broadcastDataChanged?.();
  return { success: true };
}

/**
 * Generates and saves a formal PDF voucher for a work order.
 */
export async function exportWorkOrderPdf(
  id: string,
  templateOverride?: string,
): Promise<string> {
  const workspace = captureWorkspace();
  const wo = getWorkOrder(id);
  if (!wo) throw new AppError("NOT_FOUND", "Work order not found");

  const db = getDb();
  const task = wo.taskId
    ? db.select().from(tasks).where(eq(tasks.id, wo.taskId)).get()
    : undefined;
  const profile = getOrCreateSettings();

  const pdfBuffer = await generateWorkOrderPdfBuffer({
    voucherNumber: wo.id.slice(-8).toUpperCase(),
    template:
      templateOverride || profile.defaultInvoiceTemplate || "geometric-teal",
    scope: wo.scope,
    items: wo.items,
    discountCents: wo.discountCents,
    paidCents: wo.payoutAmountCents ?? 0,
    payoutDueDate: wo.payoutDueDate,
    paypalUrl: wo.paypalUrl,
    stripeUrl: wo.stripeUrl,
    feeCents: wo.feeCents,
    currency: wo.currency,
    status: wo.status,
    payoutStatus: wo.payoutStatus || "PENDING",
    dueDate: wo.dueDate,
    createdAt: wo.createdAt,
    completedAt: wo.completedAt,
    paidAt: wo.paidAt,
    deliveryUrl: wo.deliveryUrl,
    notes: wo.notes,
    vendor: {
      name: wo.vendorName || "Contractor",
      service: wo.vendorService,
      email: wo.vendorEmail,
      phone: wo.vendorPhone,
      billingAddress: wo.vendorBillingAddress,
      paymentDetails: wo.vendorPaymentDetails,
    },
    task: {
      title: task?.title || wo.taskTitle,
      category: task?.category,
    },
    parentInvoice: {
      code: wo.invoiceCode,
      clientName: wo.clientName,
    },
    business: {
      businessName: profile.businessName,
      professionalTitle: profile.professionalTitle,
      email: profile.email,
      phone: profile.phone,
      website: profile.website,
      address: profile.address,
      taxId: profile.taxId,
      paymentDetails: profile.paymentDetails,
      signatureData: profile.signatureData,
    },
  });

  workspace.assertCurrent();
  return saveWorkOrderPdf(wo.id, pdfBuffer);
}

/**
 * Registers work order IPC handlers on the electron main process.
 */
const workOrderListFilterSchema = z
  .object({
    vendorId: recordId.optional(),
    taskId: recordId.optional(),
    invoiceId: recordId.optional(),
  })
  .optional();

export function registerWorkOrderHandlers(broadcastDataChanged: () => void) {
  ipcMain.handle(
    "workOrders:list",
    async (
      _event,
      filter?: { vendorId?: string; taskId?: string; invoiceId?: string },
    ) => {
      try {
        return listWorkOrders(workOrderListFilterSchema.parse(filter));
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle("workOrders:get", async (_event, id: string) => {
    try {
      const wo = getWorkOrder(recordId.parse(id));
      if (!wo) throw new AppError("NOT_FOUND", "Work order not found");
      return wo;
    } catch (err) {
      throw formatError(err);
    }
  });

  ipcMain.handle(
    "workOrders:create",
    async (_event, input: NewWorkOrderInput) => {
      try {
        return createWorkOrder(input, broadcastDataChanged);
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle(
    "workOrders:update",
    async (_event, id: string, patch: WorkOrderPatchInput) => {
      try {
        return updateWorkOrder(recordId.parse(id), patch, broadcastDataChanged);
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle(
    "workOrders:review",
    async (_event, input: ReviewWorkOrderInput) => {
      try {
        return reviewWorkOrder(input, broadcastDataChanged);
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle(
    "workOrders:recordPayout",
    async (_event, input: RecordWorkOrderPayoutInput) => {
      try {
        return recordWorkOrderPayout(input, broadcastDataChanged);
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle(
    "workOrders:removePayout",
    async (_event, workOrderId: string, payoutId?: string) => {
      try {
        return removeWorkOrderPayout(
          recordId.parse(workOrderId),
          broadcastDataChanged,
          payoutId === undefined ? undefined : recordId.parse(payoutId),
        );
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle(
    "workOrders:setPayoutStatus",
    async (_event, id: string, status: "PENDING" | "PAID") => {
      try {
        return setWorkOrderPayoutStatus(
          recordId.parse(id),
          z.enum(["PENDING", "PAID"]).parse(status),
          broadcastDataChanged,
        );
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle("workOrders:remove", async (_event, id: string) => {
    try {
      return removeWorkOrder(recordId.parse(id), broadcastDataChanged);
    } catch (err) {
      throw formatError(err);
    }
  });

  ipcMain.handle(
    "workOrders:exportPdf",
    async (_event, id: string, template?: string) => {
      try {
        const parsedTemplate = z
          .string()
          .trim()
          .min(1)
          .max(40)
          .optional()
          .parse(template);
        const filePath = await exportWorkOrderPdf(
          recordId.parse(id),
          parsedTemplate,
        );
        return { success: true, filePath };
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle(
    "workOrders:openPdf",
    async (_event, filePath: string, reveal?: boolean) => {
      try {
        await openWorkOrderPdf(filePath, reveal);
        return { success: true };
      } catch (err) {
        throw formatError(err);
      }
    },
  );
}
