import { reclaimUnreferencedReceipts } from "../receipt-cleanup";
import { ipcMain } from "../security";
import { eq, desc, isNull, isNotNull, and, inArray } from "drizzle-orm";
import { randomUUID } from "crypto";
import { z } from "zod";
import { getDb } from "../db";
import { expenses, attachments } from "../db/schema";
import { newExpenseSchema, expensePatchSchema } from "../validation";
import { recordId } from "../workflow-validation";
import { AppError } from "./errors";
import { chunkArray, purgeTableTrash, setTableTrash } from "./shared";
import type {
  ExpenseItem,
  NewExpenseInput,
  ExpensePatchInput,
} from "../../src/types/expenses";
import type { Currency } from "../../src/types/billing";

function mapExpenseRow(
  exp: typeof expenses.$inferSelect,
  atts: (typeof attachments.$inferSelect)[],
): ExpenseItem {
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

function getExpenseById(id: string): ExpenseItem {
  const db = getDb();
  const row = db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, id), isNull(expenses.trashedAt)))
    .get();
  if (!row) throw new AppError("NOT_FOUND", "Expense record not found.");
  const atts = db
    .select()
    .from(attachments)
    .where(eq(attachments.expenseId, id))
    .all();
  return mapExpenseRow(row, atts);
}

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
    .where(
      and(
        trash ? isNotNull(expenses.trashedAt) : isNull(expenses.trashedAt),
        filter?.category && filter.category !== "All Categories"
          ? eq(expenses.category, filter.category)
          : undefined,
        filter?.invoiceId ? eq(expenses.invoiceId, filter.invoiceId) : undefined,
      ),
    )
    .orderBy(desc(expenses.incurredAt), desc(expenses.createdAt))
    .all();

  if (allExpenses.length === 0) return [];

  const attachmentsByExpenseId = new Map<
    string,
    (typeof attachments.$inferSelect)[]
  >();
  for (const chunk of chunkArray(allExpenses.map((exp) => exp.id))) {
    const chunkAttachments = db
      .select()
      .from(attachments)
      .where(inArray(attachments.expenseId, chunk))
      .all();
    for (const att of chunkAttachments) {
      if (att.expenseId) {
        const list = attachmentsByExpenseId.get(att.expenseId) || [];
        list.push(att);
        attachmentsByExpenseId.set(att.expenseId, list);
      }
    }
  }

  return allExpenses.map((exp) =>
    mapExpenseRow(exp, attachmentsByExpenseId.get(exp.id) || []),
  );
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

  return getExpenseById(id);
}

export function setExpenseTrash(
  idsInput: string[],
  trash: boolean,
): { success: boolean } {
  return setTableTrash(expenses, idsInput, trash, "Expense record not found.");
}

export function purgeTrashedExpenses(
  idsInput: string[],
): { success: boolean; deletedCount: number } {
  return purgeTableTrash(expenses, idsInput, {
    notFoundMessage: "Expense record not found.",
    notTrashedMessage:
      "Move expenses to Trash before deleting them permanently.",
    deleteInTx: (tx, id) => {
      tx.delete(attachments).where(eq(attachments.expenseId, id)).run();
      tx.delete(expenses).where(eq(expenses.id, id)).run();
    },
    afterCommit: reclaimUnreferencedReceipts,
  });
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
