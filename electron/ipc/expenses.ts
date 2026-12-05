import { reclaimUnreferencedReceipts } from "../receipt-cleanup";
import { ipcMain } from "../security";
import { eq, desc, isNull, isNotNull } from "drizzle-orm";
import { randomUUID } from "crypto";
import { z } from "zod";
import { getDb } from "../db";
import { expenses, attachments } from "../db/schema";
import { newExpenseSchema, expensePatchSchema } from "../validation";
import { recordId } from "../workflow-validation";
import { AppError } from "./errors";
import type {
  ExpenseItem,
  NewExpenseInput,
  ExpensePatchInput,
} from "../../src/types/expenses";
import type { Currency } from "../../src/types/billing";

export function listExpenses(
  filter?: {
    category?: string;
    invoiceId?: string;
  },
  trash = false,
): ExpenseItem[] {
  const db = getDb();
  const allExpenses = db
    .select()
    .from(expenses)
    .where(trash ? isNotNull(expenses.trashedAt) : isNull(expenses.trashedAt))
    .orderBy(desc(expenses.incurredAt), desc(expenses.createdAt))
    .all();

  const allAttachments = db.select().from(attachments).all();
  const attachmentsByExpenseId = new Map<string, typeof allAttachments>();

  for (const att of allAttachments) {
    if (att.expenseId) {
      const list = attachmentsByExpenseId.get(att.expenseId) || [];
      list.push(att);
      attachmentsByExpenseId.set(att.expenseId, list);
    }
  }

  return allExpenses
    .filter((exp) => {
      if (
        filter?.category &&
        filter.category !== "All Categories" &&
        exp.category !== filter.category
      )
        return false;
      if (filter?.invoiceId && exp.invoiceId !== filter.invoiceId) return false;
      return true;
    })
    .map((exp) => {
      const atts = (attachmentsByExpenseId.get(exp.id) || []).map((att) => ({
        id: att.id,
        paymentId: att.paymentId,
        expenseId: att.expenseId,
        payoutId: att.payoutId,
        originalName: att.originalName,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        createdAt: att.createdAt,
      }));

      return {
        id: exp.id,
        invoiceId: exp.invoiceId || null,
        merchant: exp.merchant,
        description: exp.description,
        category: exp.category,
        amountCents: exp.amountCents,
        currency: exp.currency as Currency,
        incurredAt: exp.incurredAt,
        deductible: Boolean(exp.deductible),
        createdAt: exp.createdAt,
        attachments: atts,
      };
    });
}

export function createExpense(
  input: NewExpenseInput,
  broadcast?: () => void,
): ExpenseItem {
  const parsed = newExpenseSchema.parse(input);
  const db = getDb();
  const id = parsed.requestId || `exp-${randomUUID()}`;

  const existing = db.select().from(expenses).where(eq(expenses.id, id)).get();
  if (existing) {
    if (
      existing.invoiceId !== (parsed.invoiceId || null) ||
      existing.merchant !== parsed.merchant ||
      existing.description !== (parsed.description || "") ||
      existing.category !== parsed.category ||
      existing.amountCents !== parsed.amountCents ||
      existing.currency !== parsed.currency ||
      existing.incurredAt !== parsed.incurredAt ||
      Boolean(existing.deductible) !== (parsed.deductible ?? false)
    )
      throw new AppError(
        "REQUEST_CONFLICT",
        "This expense request was already used with different details.",
      );
    const atts = db
      .select()
      .from(attachments)
      .where(eq(attachments.expenseId, id))
      .all();
    return {
      id: existing.id,
      invoiceId: existing.invoiceId || null,
      merchant: existing.merchant,
      description: existing.description,
      category: existing.category,
      amountCents: existing.amountCents,
      currency: existing.currency as Currency,
      incurredAt: existing.incurredAt,
      deductible: Boolean(existing.deductible),
      createdAt: existing.createdAt,
      attachments: atts.map((att) => ({
        id: att.id,
        paymentId: att.paymentId,
        expenseId: att.expenseId,
        payoutId: att.payoutId,
        originalName: att.originalName,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        createdAt: att.createdAt,
      })),
    };
  }

  const newRow = {
    id,
    invoiceId: parsed.invoiceId || null,
    merchant: parsed.merchant,
    description: parsed.description || "",
    category: parsed.category,
    amountCents: parsed.amountCents,
    currency: parsed.currency,
    incurredAt: parsed.incurredAt,
    deductible: parsed.deductible,
    createdAt: new Date().toISOString(),
  };

  db.insert(expenses).values(newRow).run();
  if (broadcast) broadcast();

  return {
    ...newRow,
    currency: newRow.currency as Currency,
    attachments: [],
  };
}

export function updateExpense(
  idInput: string,
  patchInput: ExpensePatchInput,
  broadcast?: () => void,
): ExpenseItem {
  const id = recordId.parse(idInput);
  const patch = expensePatchSchema.parse(patchInput);
  const db = getDb();

  const existing = db.select().from(expenses).where(eq(expenses.id, id)).get();
  if (!existing || existing.trashedAt)
    throw new AppError("NOT_FOUND", "Expense record not found.");

  const updateValues: Partial<typeof existing> = {};
  if (patch.merchant !== undefined) updateValues.merchant = patch.merchant;
  if (patch.description !== undefined)
    updateValues.description = patch.description;
  if (patch.category !== undefined) updateValues.category = patch.category;
  if (patch.amountCents !== undefined)
    updateValues.amountCents = patch.amountCents;
  if (patch.currency !== undefined) updateValues.currency = patch.currency;
  if (patch.incurredAt !== undefined)
    updateValues.incurredAt = patch.incurredAt;
  if (patch.deductible !== undefined)
    updateValues.deductible = patch.deductible;
  if (patch.invoiceId !== undefined) updateValues.invoiceId = patch.invoiceId;

  if (Object.keys(updateValues).length > 0) {
    db.update(expenses).set(updateValues).where(eq(expenses.id, id)).run();
    if (broadcast) broadcast();
  }

  return listExpenses().find((e) => e.id === id)!;
}

export function setExpenseTrash(
  idsInput: string[],
  trash: boolean,
): { success: boolean } {
  const ids = [...new Set(z.array(recordId).min(1).parse(idsInput))];
  return getDb().transaction((tx) => {
    const now = new Date().toISOString();
    for (const id of ids) {
      const existing = tx
        .select()
        .from(expenses)
        .where(eq(expenses.id, id))
        .get();
      if (!existing)
        throw new AppError("NOT_FOUND", "Expense record not found.");
      if (Boolean(existing.trashedAt) === trash) continue;
      tx.update(expenses)
        .set({ trashedAt: trash ? now : null })
        .where(eq(expenses.id, id))
        .run();
    }
    return { success: true };
  });
}

export function purgeTrashedExpenses(
  idsInput: string[],
): { success: boolean; deletedCount: number } {
  const ids = [...new Set(z.array(recordId).min(1).parse(idsInput))];
  const deletedCount = getDb().transaction((tx) => {
    for (const id of ids) {
      const existing = tx
        .select()
        .from(expenses)
        .where(eq(expenses.id, id))
        .get();
      if (!existing)
        throw new AppError("NOT_FOUND", "Expense record not found.");
      if (!existing.trashedAt) {
        throw new AppError(
          "NOT_TRASHED",
          "Move expenses to Trash before deleting them permanently.",
        );
      }
      tx.delete(attachments).where(eq(attachments.expenseId, id)).run();
      tx.delete(expenses).where(eq(expenses.id, id)).run();
    }
    return ids.length;
  });
  reclaimUnreferencedReceipts();
  return { success: true, deletedCount };
}

export function removeExpense(
  idInput: string,
  broadcast?: () => void,
): { success: boolean } {
  const id = recordId.parse(idInput);
  const db = getDb();

  const existing = db.select().from(expenses).where(eq(expenses.id, id)).get();
  if (!existing || existing.trashedAt)
    throw new AppError("NOT_FOUND", "Expense record not found.");

  db.transaction((tx) => {
    tx.delete(attachments).where(eq(attachments.expenseId, id)).run();
    tx.delete(expenses).where(eq(expenses.id, id)).run();
  });
  reclaimUnreferencedReceipts();

  if (broadcast) broadcast();
  return { success: true };
}

const expenseListFilterSchema = z
  .object({
    category: z.string().max(80).optional(),
    invoiceId: recordId.optional(),
  })
  .optional();

export function registerExpenseHandlers(broadcast: () => void) {
  ipcMain.handle(
    "expenses:list",
    (_e, filter?: { category?: string; invoiceId?: string }) =>
      listExpenses(expenseListFilterSchema.parse(filter)),
  );
  ipcMain.handle("expenses:create", (_e, input: NewExpenseInput) =>
    createExpense(input, broadcast),
  );
  ipcMain.handle(
    "expenses:update",
    (_e, id: string, patch: ExpensePatchInput) =>
      updateExpense(id, patch, broadcast),
  );
  ipcMain.handle("expenses:remove", (_e, id: string) =>
    removeExpense(id, broadcast),
  );
}
