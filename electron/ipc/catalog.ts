import { ipcMain } from "../security";
import crypto from "crypto";
import { z } from "zod";
import { eq, desc, isNull, isNotNull, and } from "drizzle-orm";
import { getDb } from "../db";
import { catalogItems, invoices } from "../db/schema";
import { newCatalogItemSchema, catalogItemPatchSchema } from "../validation";
import { AppError } from "./errors";
import { purgeTableTrash, setTableTrash } from "./shared";
import type {
  CatalogItem,
  NewCatalogItemInput,
  CatalogItemPatchInput,
} from "../../src/types/billing";

function mapCatalogRow(row: typeof catalogItems.$inferSelect): CatalogItem {
  return {
    ...row,
    price: (row.priceCents / 100).toFixed(2),
  };
}

function getCatalogItemById(id: string): CatalogItem {
  const row = getDb()
    .select()
    .from(catalogItems)
    .where(and(eq(catalogItems.id, id), isNull(catalogItems.trashedAt)))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "Catalog item not found.");
  return mapCatalogRow(row);
}

export function listCatalogItems(trash = false): CatalogItem[] {
  return getDb()
    .select()
    .from(catalogItems)
    .where(trash ? isNotNull(catalogItems.trashedAt) : isNull(catalogItems.trashedAt))
    .orderBy(desc(catalogItems.createdAt))
    .all()
    .map(mapCatalogRow);
}
export function createCatalogItem(input: NewCatalogItemInput): CatalogItem {
  const value = newCatalogItemSchema.parse(input);
  const db = getDb();
  const id = value.requestId || crypto.randomUUID();
  const data = {
    title: value.title,
    category: value.category,
    sku: value.sku,
    description: value.description,
    priceCents: Math.round(Number(value.price) * 100),
    currency: value.currency,
    unit: value.unit,
    iconType: value.iconType,
  };
  const existing = db
    .select()
    .from(catalogItems)
    .where(eq(catalogItems.id, id))
    .get();
  if (existing) {
    if (
      Object.entries(data).some(
        ([key, val]) => existing[key as keyof typeof existing] !== val,
      )
    )
      throw new AppError(
        "CONFLICT",
        "This Catalog request was already used with different details.",
      );
    return getCatalogItemById(id);
  }
  if (
    db.select().from(catalogItems).where(eq(catalogItems.sku, value.sku)).get()
  )
    throw new AppError(
      "DUPLICATE_SKU",
      "That SKU already exists. Edit the existing item or use another SKU.",
    );
  db.insert(catalogItems)
    .values({ id, ...data })
    .run();
  return getCatalogItemById(id);
}
export function updateCatalogItem(
  id: string,
  patch: CatalogItemPatchInput,
): CatalogItem {
  z.string().min(1).parse(id);
  const value = catalogItemPatchSchema.parse(patch);
  const db = getDb();
  const existing = db.select().from(catalogItems).where(eq(catalogItems.id, id)).get();
  if (!existing || existing.trashedAt)
    throw new AppError("NOT_FOUND", "Catalog item not found.");
  const { price, ...fields } = value;
  db.update(catalogItems)
    .set({
      ...fields,
      ...(price === undefined
        ? {}
        : { priceCents: Math.round(Number(price) * 100) }),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(catalogItems.id, id))
    .run();
  return getCatalogItemById(id);
}
export function setCatalogTrash(
  idsInput: string[],
  trash: boolean,
): { success: boolean } {
  return setTableTrash(catalogItems, idsInput, trash, "Catalog item not found.");
}

export function purgeTrashedCatalogItems(
  idsInput: string[],
): { success: boolean; deletedCount: number } {
  return purgeTableTrash(catalogItems, idsInput, {
    notFoundMessage: "Catalog item not found.",
    notTrashedMessage:
      "Move catalog items to Trash before deleting them permanently.",
    deleteInTx: (tx, id) => {
      tx.update(invoices)
        .set({ catalogItemId: null })
        .where(eq(invoices.catalogItemId, id))
        .run();
      tx.delete(catalogItems).where(eq(catalogItems.id, id)).run();
    },
  });
}

export function removeCatalogItem(id: string) {
  z.string().min(1).parse(id);
  const db = getDb();
  const existing = db
    .select()
    .from(catalogItems)
    .where(eq(catalogItems.id, id))
    .get();
  if (!existing) throw new AppError("NOT_FOUND", "Catalog item not found.");
  return db.transaction((tx) => {
    tx.update(invoices)
      .set({ catalogItemId: null })
      .where(eq(invoices.catalogItemId, id))
      .run();
    tx.delete(catalogItems).where(eq(catalogItems.id, id)).run();
    return { success: true };
  });
}
export function bulkImportCatalogItems(input: NewCatalogItemInput[]) {
  const rows = z.array(newCatalogItemSchema).min(1).max(5000).parse(input);
  if (new Set(rows.map((row) => row.sku)).size !== rows.length)
    throw new AppError("DUPLICATE_SKU", "The import contains repeated SKUs.");
  return getDb().transaction((tx) => {
    let count = 0;
    for (const row of rows) {
      const data = {
        title: row.title,
        category: row.category,
        sku: row.sku,
        description: row.description,
        priceCents: Math.round(Number(row.price) * 100),
        currency: row.currency,
        unit: row.unit,
        iconType: row.iconType,
      };
      const existing = tx
        .select()
        .from(catalogItems)
        .where(eq(catalogItems.sku, row.sku))
        .get();
      if (existing) {
        if (
          Object.entries(data).some(
            ([key, value]) => existing[key as keyof typeof existing] !== value,
          )
        )
          throw new AppError(
            "DUPLICATE_SKU",
            `SKU ${row.sku} already exists with different details. No items were imported.`,
          );
        continue;
      }
      tx.insert(catalogItems)
        .values({ id: crypto.randomUUID(), ...data })
        .run();
      count++;
    }
    return { success: true, count };
  });
}
export function registerCatalogHandlers(broadcast: () => void) {
  ipcMain.handle("catalog:list", () => listCatalogItems());
  ipcMain.handle("catalog:create", (_event, input: NewCatalogItemInput) => {
    const result = createCatalogItem(input);
    broadcast();
    return result;
  });
  ipcMain.handle(
    "catalog:update",
    (_event, id: string, patch: CatalogItemPatchInput) => {
      const result = updateCatalogItem(id, patch);
      broadcast();
      return result;
    },
  );
  ipcMain.handle("catalog:remove", (_event, id: string) => {
    const result = removeCatalogItem(id);
    broadcast();
    return result;
  });
  ipcMain.handle(
    "catalog:bulkImport",
    (_event, input: NewCatalogItemInput[]) => {
      const result = bulkImportCatalogItems(input);
      broadcast();
      return result;
    },
  );
}
