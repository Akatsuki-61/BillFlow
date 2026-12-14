/**
 * Vendors IPC Controller (`electron/ipc/vendors.ts`)
 *
 * Manages subcontractor profiles in SQLite (`vendors` table) for Outsourcing,
 * including listing active vs. trashed contractors, soft-delete to Trash, and
 * permanent purge with automatic `vendorSnapshot` preservation on linked work orders.
 */
import { ipcMain } from "../security";
import crypto from "crypto";
import { eq, desc, sql, isNull, isNotNull, and, inArray } from "drizzle-orm";
import { getDb } from "../db";
import { vendors, clients, workOrders, tasks } from "../db/schema";
import { newVendorSchema, vendorPatchSchema } from "../validation";
import { recordId } from "../workflow-validation";
import { AppError } from "./errors";
import { purgeTableTrash, setTableTrash } from "./shared";
import {
  VendorItem,
  NewVendorInput,
  VendorPatchInput,
} from "../../src/types/outsourcing";

export function listVendors(trash = false): VendorItem[] {
  const db = getDb();
  const allVendors = db
    .select()
    .from(vendors)
    .where(trash ? isNotNull(vendors.trashedAt) : isNull(vendors.trashedAt))
    .orderBy(desc(vendors.createdAt))
    .all();

  const allClients = db
    .select({ id: clients.id, name: clients.name })
    .from(clients)
    .all();
  const clientMap = new Map<string, string>();
  for (const c of allClients) {
    clientMap.set(c.id, c.name);
  }

  return allVendors.map((v) => ({
    id: v.id,
    archivedAt: v.archivedAt,
    name: v.name,
    service: v.service,
    currentBalance: Math.round(v.balanceCents / 100),
    status: v.status as "PENDING" | "PAID",
    iconType: v.iconType as "design" | "devops" | "legal" | "development",
    email: v.email,
    phone: v.phone,
    billingAddress: v.billingAddress,
    paymentDetails: v.paymentDetails,
    photoData: v.photoData,
    linkedClientId: v.linkedClientId,
    linkedClientName:
      v.linkedClientName ||
      (v.linkedClientId ? clientMap.get(v.linkedClientId) || null : null),
    payoutDueDate: v.payoutDueDate,
    notes: v.notes,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  }));
}

/**
 * Soft-deletes or restores contractor profiles by toggling `vendors.trashedAt`.
 * Preserves all foreign keys to existing work orders while hiding trashed vendors.
 */
export function setVendorTrash(
  idsInput: string[],
  trash: boolean,
): { success: boolean } {
  return setTableTrash(vendors, idsInput, trash, "Vendor not found.");
}

export function purgeTrashedVendors(
  idsInput: string[],
): { success: boolean; deletedCount: number } {
  return purgeTableTrash<typeof vendors.$inferSelect>(vendors, idsInput, {
    notFoundMessage: "Vendor not found.",
    notTrashedMessage:
      "Move vendors to Trash before deleting them permanently.",
    deleteInTx: (tx, id, existing) => {
      const linkedOrders = tx
        .select()
        .from(workOrders)
        .where(eq(workOrders.vendorId, id))
        .all();
      for (const wo of linkedOrders) {
        tx.update(workOrders)
          .set({
            vendorId: null,
            vendorSnapshot: wo.vendorSnapshot ?? {
              name: existing.name,
              service: existing.service,
              email: existing.email,
              phone: existing.phone,
              billingAddress: existing.billingAddress,
              paymentDetails: existing.paymentDetails,
            },
          })
          .where(eq(workOrders.id, wo.id))
          .run();
      }
      tx.delete(vendors).where(eq(vendors.id, id)).run();
    },
  });
}

export function removeVendor(idInput: string): { success: boolean } {
  const id = recordId.parse(idInput);
  const db = getDb();
  const existing = db.select().from(vendors).where(eq(vendors.id, id)).get();
  if (!existing) throw new AppError("NOT_FOUND", "Vendor not found");

  const woCountRes = db
    .select({ count: sql<number>`count(*)` })
    .from(workOrders)
    .where(eq(workOrders.vendorId, id))
    .get();
  const woCount = woCountRes?.count || 0;
  if (woCount > 0) {
    throw new AppError(
      "VENDOR_HAS_WORK_ORDERS",
      `Cannot delete vendor. This vendor is assigned to ${woCount} work order${woCount > 1 ? "s" : ""}.`,
    );
  }

  db.delete(vendors).where(eq(vendors.id, id)).run();

  return { success: true };
}

export function registerVendorHandlers(broadcastDataChanged: () => void) {
  ipcMain.handle("vendors:list", () => listVendors());

  ipcMain.handle("vendors:create", (_event, input: NewVendorInput) => {
    const safeInput =
      input && typeof input === "object"
        ? input
        : ({} as Partial<NewVendorInput>);
    const balanceCents =
      typeof safeInput.balanceCents === "number"
        ? safeInput.balanceCents
        : typeof safeInput.currentBalance === "number"
          ? Math.round(safeInput.currentBalance * 100)
          : 0;

    const validated = newVendorSchema.parse({
      ...safeInput,
      balanceCents,
    });

    const db = getDb();
    const id = `vnd-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    db.insert(vendors)
      .values({
        id,
        name: validated.name,
        service: validated.service,
        balanceCents: validated.balanceCents,
        status: validated.status,
        iconType: validated.iconType,
        email: validated.email || null,
        phone: validated.phone || null,
        photoData: validated.photoData,
        billingAddress: validated.billingAddress,
        paymentDetails: validated.paymentDetails || null,
        linkedClientId: validated.linkedClientId || null,
        linkedClientName: validated.linkedClientName || null,
        payoutDueDate: validated.payoutDueDate || null,
        notes: validated.notes || null,
      })
      .run();

    broadcastDataChanged();
    return listVendors().find((v) => v.id === id)!;
  });

  ipcMain.handle(
    "vendors:update",
    (_event, idInput: string, patch: VendorPatchInput) => {
      const id = recordId.parse(idInput);
      const safePatch =
        patch && typeof patch === "object"
          ? patch
          : ({} as Partial<VendorPatchInput>);
      const balanceCents =
        typeof safePatch.balanceCents === "number"
          ? safePatch.balanceCents
          : typeof safePatch.currentBalance === "number"
            ? Math.round(safePatch.currentBalance * 100)
            : undefined;

      const validated = vendorPatchSchema.parse({
        ...safePatch,
        balanceCents,
      });

      const db = getDb();
      const existing = db
        .select()
        .from(vendors)
        .where(eq(vendors.id, id))
        .get();
      if (!existing || existing.trashedAt)
        throw new AppError("NOT_FOUND", "Vendor not found");

      const now = new Date().toISOString();
      const updateData: Record<string, unknown> = { updatedAt: now };
      for (const [k, v] of Object.entries(validated)) {
        if (v !== undefined) {
          updateData[k] = k === "paymentDetails" ? v || null : v;
        }
      }

      db.transaction((tx) => {
        tx.update(vendors).set(updateData).where(eq(vendors.id, id)).run();
        if (validated.name !== undefined && validated.name !== existing.name) {
          const linkedTaskIds = [
            ...new Set(
              tx
                .select({ taskId: workOrders.taskId })
                .from(workOrders)
                .where(
                  and(
                    eq(workOrders.vendorId, id),
                    isNull(workOrders.trashedAt),
                    isNotNull(workOrders.taskId),
                  ),
                )
                .all()
                .map((row) => row.taskId)
                .filter((taskId): taskId is string => Boolean(taskId)),
            ),
          ];
          if (linkedTaskIds.length > 0) {
            tx.update(tasks)
              .set({ outsourcedVendor: validated.name, updatedAt: now })
              .where(inArray(tasks.id, linkedTaskIds))
              .run();
          }
        }
      });

      broadcastDataChanged();
      return listVendors().find((v) => v.id === id)!;
    },
  );

  ipcMain.handle(
    "vendors:setStatus",
    (_event, idInput: string, status: "PENDING" | "PAID") => {
      const id = recordId.parse(idInput);
      if (status !== "PENDING" && status !== "PAID") {
        throw new AppError("VALIDATION_ERROR", "Invalid vendor status");
      }

      const db = getDb();
      const existing = db
        .select()
        .from(vendors)
        .where(eq(vendors.id, id))
        .get();
      if (!existing || existing.trashedAt)
        throw new AppError("NOT_FOUND", "Vendor not found");

      const activeOrderCount =
        db
          .select({ count: sql<number>`count(*)` })
          .from(workOrders)
          .where(
            and(eq(workOrders.vendorId, id), isNull(workOrders.trashedAt)),
          )
          .get()?.count ?? 0;
      if (activeOrderCount > 0) {
        throw new AppError(
          "AUTO_MANAGED_STATUS",
          "Settlement status is calculated automatically from this vendor's linked work orders.",
        );
      }

      db.update(vendors)
        .set({ status, updatedAt: new Date().toISOString() })
        .where(eq(vendors.id, id))
        .run();

      broadcastDataChanged();
      return listVendors().find((v) => v.id === id)!;
    },
  );

  ipcMain.handle("vendors:remove", (_event, id: string) => {
    const result = removeVendor(id);
    broadcastDataChanged();
    return result;
  });
}
