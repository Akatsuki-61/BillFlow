import { daysToFullPayment } from "../../src/lib/client-payment-days";
import { listInvoicesWithClient } from "./invoices";
import { ipcMain } from "../security";
import crypto from "crypto";
import { eq, desc, isNull, isNotNull, and } from "drizzle-orm";
import { getDb } from "../db";
import {
  clients,
  invoices,
  quotes,
  recurringRules,
  tasks,
  vendors,
} from "../db/schema";
import { newClientSchema, clientPatchSchema } from "../validation";
import { recordId } from "../workflow-validation";
import { AppError } from "./errors";
import { purgeTableTrash, setTableTrash } from "./shared";
import {
  ClientWithStats,
  InvoiceWithClient,
  NewClientInput,
  ClientPatchInput,
} from "../../src/types/billing";

function hydrateClientStats(
  clientRows: (typeof clients.$inferSelect)[],
  preloadedInvoices?: InvoiceWithClient[],
): ClientWithStats[] {
  if (clientRows.length === 0) return [];
  const allInvoices = preloadedInvoices ?? listInvoicesWithClient();

  const invoiceMap = new Map<string, typeof allInvoices>();
  for (const invoice of allInvoices) {
    if (!invoice.clientId) continue;
    const list = invoiceMap.get(invoice.clientId) || [];
    list.push(invoice);
    invoiceMap.set(invoice.clientId, list);
  }
  return clientRows.map((c) => {
    const linked = invoiceMap.get(c.id) || [];
    const totalsByCurrency: NonNullable<ClientWithStats["totalsByCurrency"]> =
      {};
    for (const invoice of linked)
      if (invoice.status !== "DRAFT") {
        const currency = invoice.currency as ClientWithStats["currency"];
        const totals = (totalsByCurrency[currency] ||= {
          billed: 0,
          paid: 0,
          outstanding: 0,
        });
        totals.billed += invoice.amountCents;
        totals.paid += invoice.paidCents;
        totals.outstanding += Math.max(
          0,
          invoice.amountCents - invoice.paidCents,
        );
      }
    const preferred = totalsByCurrency[
      c.currency as ClientWithStats["currency"]
    ] || { billed: 0, paid: 0, outstanding: 0 };
    return {
      ...c,
      currency: c.currency as ClientWithStats["currency"],
      totalsByCurrency,
      totalBilledCents: preferred.billed,
      totalPaidCents: preferred.paid,
      outstandingBalanceCents: preferred.outstanding,
      invoicesCount: linked.length,
      averagePaymentDays: (() => {
        const days = linked
          .map(daysToFullPayment)
          .filter((value): value is number => value !== null);
        return days.length
          ? days.reduce((sum, value) => sum + value, 0) / days.length
          : null;
      })(),
      recentInvoices: linked.slice(0, 3).map((invoice) => ({
        id: invoice.id,
        code: invoice.code,
        date: invoice.issueDate,
        amountCents: invoice.amountCents,
        currency: invoice.currency as ClientWithStats["currency"],
        status:
          invoice.status as ClientWithStats["recentInvoices"][number]["status"],
      })),
    };
  });
}

export function listClientsWithStats(
  preloadedInvoices?: InvoiceWithClient[],
  trash = false,
): ClientWithStats[] {
  const allClients = getDb()
    .select()
    .from(clients)
    .where(trash ? isNotNull(clients.trashedAt) : isNull(clients.trashedAt))
    .orderBy(desc(clients.createdAt))
    .all();
  return hydrateClientStats(allClients, preloadedInvoices);
}

function getClientWithStats(id: string): ClientWithStats | undefined {
  const row = getDb()
    .select()
    .from(clients)
    .where(and(eq(clients.id, id), isNull(clients.trashedAt)))
    .get();
  if (!row) return undefined;
  return hydrateClientStats([row], listInvoicesWithClient(id))[0];
}

function preserveClientSnapshot(
  existingSnapshot: string | null,
  client: typeof clients.$inferSelect,
): string {
  const fallback = {
    name: client.name,
    email: client.email,
    contactPerson: client.contactPerson,
    phone: client.phone,
    whatsappPhone: client.whatsappPhone,
    billingAddress: client.billingAddress,
    driveUrl: client.driveUrl,
    category: client.category,
    currency: client.currency,
  };
  let parsed: Record<string, unknown> = {};
  if (existingSnapshot) {
    try {
      const candidate = JSON.parse(existingSnapshot);
      if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
        parsed = candidate as Record<string, unknown>;
      }
    } catch {
      parsed = {};
    }
  }
  const mergedName =
    typeof parsed.name === "string" && parsed.name.trim()
      ? parsed.name
      : fallback.name;
  return JSON.stringify({
    ...parsed,
    name: mergedName,
    email: parsed.email ?? fallback.email,
    contactPerson: parsed.contactPerson ?? fallback.contactPerson,
    phone: parsed.phone ?? fallback.phone,
    whatsappPhone: parsed.whatsappPhone ?? fallback.whatsappPhone,
    billingAddress: parsed.billingAddress ?? fallback.billingAddress,
    driveUrl: parsed.driveUrl ?? fallback.driveUrl,
    category: parsed.category ?? fallback.category,
    currency: parsed.currency ?? fallback.currency,
    deletedClient: true,
  });
}

function permanentlyDeleteClientInTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
  id: string,
) {
  const client = tx.select().from(clients).where(eq(clients.id, id)).get();
  if (!client) {
    throw new AppError("NOT_FOUND", "Client not found.");
  }

  const linkedInvoices = tx
    .select({ id: invoices.id, clientSnapshot: invoices.clientSnapshot })
    .from(invoices)
    .where(eq(invoices.clientId, id))
    .all();
  for (const row of linkedInvoices) {
    tx.update(invoices)
      .set({
        clientId: null,
        clientSnapshot: preserveClientSnapshot(row.clientSnapshot, client),
      })
      .where(eq(invoices.id, row.id))
      .run();
  }

  const linkedQuotes = tx
    .select({ id: quotes.id, clientSnapshot: quotes.clientSnapshot })
    .from(quotes)
    .where(eq(quotes.clientId, id))
    .all();
  for (const row of linkedQuotes) {
    tx.update(quotes)
      .set({
        clientId: null,
        clientSnapshot: preserveClientSnapshot(row.clientSnapshot, client),
      })
      .where(eq(quotes.id, row.id))
      .run();
  }

  const linkedTasks = tx
    .select({ id: tasks.id, clientName: tasks.clientName })
    .from(tasks)
    .where(eq(tasks.clientId, id))
    .all();
  for (const row of linkedTasks) {
    tx.update(tasks)
      .set({
        clientId: null,
        clientName: row.clientName?.trim() ? row.clientName : client.name,
      })
      .where(eq(tasks.id, row.id))
      .run();
  }

  tx.update(vendors)
    .set({ linkedClientId: null })
    .where(eq(vendors.linkedClientId, id))
    .run();
  tx.delete(recurringRules).where(eq(recurringRules.clientId, id)).run();
  tx.delete(clients).where(eq(clients.id, id)).run();
}

export function setClientTrash(
  idsInput: string[],
  trash: boolean,
): { success: boolean } {
  return setTableTrash(clients, idsInput, trash, "Client not found.");
}

export function purgeTrashedClients(
  idsInput: string[],
): { success: boolean; deletedCount: number } {
  return purgeTableTrash(clients, idsInput, {
    notFoundMessage: "Client not found.",
    notTrashedMessage:
      "Move clients to Trash before deleting them permanently.",
    deleteInTx: permanentlyDeleteClientInTx,
  });
}

export function removeClient(idInput: string): { success: boolean } {
  const id = recordId.parse(idInput);
  return getDb().transaction((tx) => {
    permanentlyDeleteClientInTx(tx, id);
    return { success: true };
  });
}

export function registerClientHandlers(broadcastDataChanged: () => void) {
  ipcMain.handle("clients:list", () => listClientsWithStats());

  for (const trash of [true, false]) {
    ipcMain.handle(
      trash ? "clients:trash" : "clients:restore",
      (_event, ids: string[]) => {
        const result = setClientTrash(ids, trash);
        broadcastDataChanged();
        return result;
      },
    );
  }
  ipcMain.handle("clients:purgeTrash", (_event, ids: string[]) => {
    const result = purgeTrashedClients(ids);
    broadcastDataChanged();
    return result;
  });

  ipcMain.handle("clients:get", (_event, idInput: string) => {
    const id = recordId.parse(idInput);
    const found = getClientWithStats(id);
    if (!found) throw new AppError("NOT_FOUND", "Client not found");
    return found;
  });

  ipcMain.handle("clients:create", (_event, input: NewClientInput) => {
    const validated = newClientSchema.parse(input);
    const db = getDb();
    const id = crypto.randomUUID();

    db.insert(clients)
      .values({
        id,
        name: validated.name,
        category: validated.category,
        contactPerson: validated.contactPerson || validated.name,
        contactRole: validated.contactRole || null,
        email: validated.email,
        phone: validated.phone || null,
        whatsappPhone: validated.whatsappPhone || null,
        billingAddress: validated.billingAddress || null,
        relationshipNotes: validated.relationshipNotes || null,
        photoData: validated.photoData || null,
        currency: validated.currency,
        driveUrl: validated.driveUrl || null,
        hasQuickBill: true,
      })
      .run();

    broadcastDataChanged();
    return getClientWithStats(id)!;
  });

  ipcMain.handle(
    "clients:update",
    (_event, idInput: string, patch: ClientPatchInput) => {
      const id = recordId.parse(idInput);
      const validated = clientPatchSchema.parse(patch);
      const db = getDb();

      const existing = db
        .select()
        .from(clients)
        .where(eq(clients.id, id))
        .get();
      if (!existing) throw new AppError("NOT_FOUND", "Client not found");
      if (existing.trashedAt) {
        throw new AppError(
          "CLIENT_TRASHED",
          "Restore this client from Trash before editing.",
        );
      }

      db.update(clients)
        .set({
          ...(validated.name !== undefined && { name: validated.name }),
          ...(validated.category !== undefined && {
            category: validated.category,
          }),
          ...(validated.contactPerson !== undefined && {
            contactPerson: validated.contactPerson,
          }),
          ...(validated.contactRole !== undefined && {
            contactRole: validated.contactRole,
          }),
          ...(validated.email !== undefined && { email: validated.email }),
          whatsappPhone: validated.whatsappPhone,
          billingAddress: validated.billingAddress,
          relationshipNotes: validated.relationshipNotes,
          photoData: validated.photoData,
          ...(validated.phone !== undefined && { phone: validated.phone }),
          ...(validated.currency !== undefined && {
            currency: validated.currency,
          }),
          ...(validated.driveUrl !== undefined && {
            driveUrl: validated.driveUrl,
          }),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(clients.id, id))
        .run();

      broadcastDataChanged();
      return getClientWithStats(id)!;
    },
  );

  ipcMain.handle("clients:remove", (_event, id: string) => {
    const result = removeClient(id);
    broadcastDataChanged();
    return result;
  });
}
