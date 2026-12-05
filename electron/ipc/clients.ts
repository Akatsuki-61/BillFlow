import { daysToFullPayment } from "../../src/lib/client-payment-days";
import { listInvoicesWithClient } from "./invoices";
import { ipcMain } from "../security";
import crypto from "crypto";
import { eq, desc, isNull, isNotNull } from "drizzle-orm";
import { z } from "zod";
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
import { AppError, formatError } from "./errors";
import {
  ClientWithStats,
  InvoiceWithClient,
  NewClientInput,
  ClientPatchInput,
} from "../../src/types/billing";

export function listClientsWithStats(
  preloadedInvoices?: InvoiceWithClient[],
  trash = false,
): ClientWithStats[] {
  const db = getDb();
  const allClients = db
    .select()
    .from(clients)
    .where(trash ? isNotNull(clients.trashedAt) : isNull(clients.trashedAt))
    .orderBy(desc(clients.createdAt))
    .all();
  const allInvoices = preloadedInvoices ?? listInvoicesWithClient();

  const invoiceMap = new Map<string, typeof allInvoices>();
  for (const invoice of allInvoices) {
    if (!invoice.clientId) continue;
    const list = invoiceMap.get(invoice.clientId) || [];
    list.push(invoice);
    invoiceMap.set(invoice.clientId, list);
  }
  return allClients.map((c) => {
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
  const ids = [...new Set(z.array(recordId).min(1).parse(idsInput))];
  return getDb().transaction((tx) => {
    const now = new Date().toISOString();
    for (const id of ids) {
      const client = tx.select().from(clients).where(eq(clients.id, id)).get();
      if (!client) throw new AppError("NOT_FOUND", "Client not found.");
      if (Boolean(client.trashedAt) === trash) continue;
      tx.update(clients)
        .set({ trashedAt: trash ? now : null, updatedAt: now })
        .where(eq(clients.id, id))
        .run();
    }
    return { success: true };
  });
}

export function purgeTrashedClients(
  idsInput: string[],
): { success: boolean; deletedCount: number } {
  const ids = [...new Set(z.array(recordId).min(1).parse(idsInput))];
  return getDb().transaction((tx) => {
    for (const id of ids) {
      const client = tx.select().from(clients).where(eq(clients.id, id)).get();
      if (!client) throw new AppError("NOT_FOUND", "Client not found.");
      if (!client.trashedAt) {
        throw new AppError(
          "NOT_TRASHED",
          "Move clients to Trash before deleting them permanently.",
        );
      }
      permanentlyDeleteClientInTx(tx, id);
    }
    return { success: true, deletedCount: ids.length };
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
  ipcMain.handle("clients:list", async () => {
    try {
      return listClientsWithStats();
    } catch (err) {
      throw formatError(err);
    }
  });

  ipcMain.handle("clients:trashList", () =>
    listClientsWithStats(undefined, true),
  );
  for (const trash of [true, false]) {
    ipcMain.handle(
      trash ? "clients:trash" : "clients:restore",
      (_event, ids: string[]) => {
        try {
          const result = setClientTrash(ids, trash);
          broadcastDataChanged();
          return result;
        } catch (err) {
          throw formatError(err);
        }
      },
    );
  }
  ipcMain.handle("clients:purgeTrash", (_event, ids: string[]) => {
    try {
      const result = purgeTrashedClients(ids);
      broadcastDataChanged();
      return result;
    } catch (err) {
      throw formatError(err);
    }
  });

  ipcMain.handle("clients:get", async (_event, idInput: string) => {
    try {
      const id = recordId.parse(idInput);
      const all = listClientsWithStats();
      const found = all.find((c) => c.id === id);
      if (!found) throw new AppError("NOT_FOUND", "Client not found");
      return found;
    } catch (err) {
      throw formatError(err);
    }
  });

  ipcMain.handle("clients:create", async (_event, input: NewClientInput) => {
    try {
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
      const created = listClientsWithStats().find((c) => c.id === id);
      return created!;
    } catch (err) {
      throw formatError(err);
    }
  });

  ipcMain.handle(
    "clients:update",
    async (_event, idInput: string, patch: ClientPatchInput) => {
      try {
        const id = recordId.parse(idInput);
        const validated = clientPatchSchema.parse(patch);
        const db = getDb();

        const existing = db
          .select()
          .from(clients)
          .where(eq(clients.id, id))
          .get();
        if (!existing) {
          throw new AppError("NOT_FOUND", "Client not found");
        }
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
        const updated = listClientsWithStats().find((c) => c.id === id);
        return updated!;
      } catch (err) {
        throw formatError(err);
      }
    },
  );

  ipcMain.handle("clients:remove", async (_event, id: string) => {
    try {
      const result = removeClient(id);
      broadcastDataChanged();
      return result;
    } catch (err) {
      throw formatError(err);
    }
  });
}
