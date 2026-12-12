import { and, asc, desc, eq, isNull, isNotNull, inArray } from "drizzle-orm";
import { getDb } from "../db";
import {
  clients,
  invoices,
  invoiceItems,
  invoicePayments,
  invoicePaymentCorrections,
} from "../db/schema";
import type { Currency, InvoiceSummary } from "../../src/types/billing";

/** Keep document snapshots, receipt references and item prices out of the workspace index. */
export function listInvoiceSummaries(
  clientId?: string,
  trash = false,
): InvoiceSummary[] {
  const db = getDb();
  const rows = db
    .select({
      id: invoices.id,
      code: invoices.code,
      clientId: invoices.clientId,
      title: invoices.title,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      amountCents: invoices.amountCents,
      paidCents: invoices.paidCents,
      discountCents: invoices.discountCents,
      taxCents: invoices.taxCents,
      advanceCents: invoices.advanceCents,
      currency: invoices.currency,
      status: invoices.status,
      workflowStage: invoices.workflowStage,
      createdAt: invoices.createdAt,
      updatedAt: invoices.updatedAt,
      trashedAt: invoices.trashedAt,
      notes: invoices.notes,
      deliveryUrl: invoices.deliveryUrl,
      paymentUrl: invoices.paymentUrl,
      clientSnapshot: invoices.clientSnapshot,
      clientName: clients.name,
      clientEmail: clients.email,
      clientWhatsAppPhone: clients.whatsappPhone,
      clientPhone: clients.phone,
      clientContactPerson: clients.contactPerson,
      clientCategory: clients.category,
    })
    .from(invoices)
    .leftJoin(clients, eq(invoices.clientId, clients.id))
    .where(
      and(
        trash ? isNotNull(invoices.trashedAt) : isNull(invoices.trashedAt),
        clientId ? eq(invoices.clientId, clientId) : undefined,
      ),
    )
    .orderBy(desc(invoices.issueDate), desc(invoices.createdAt))
    .all();
  const byId = new Map<string, InvoiceSummary>();
  for (const { clientSnapshot, ...row } of rows) {
    let snapshot: {
      name?: string;
      email?: string;
      phone?: string;
      whatsappPhone?: string;
      driveUrl?: string;
      contactPerson?: string;
      category?: string;
    } | null = null;
    try {
      if (clientSnapshot) snapshot = JSON.parse(clientSnapshot);
    } catch {
      /* Legacy snapshots can be malformed. Use the directory values. */
    }
    byId.set(row.id, {
      ...row,
      clientName: snapshot?.name || row.clientName || "Unknown Client",
      clientEmail: snapshot?.email || row.clientEmail || undefined,
      clientPhone: snapshot?.phone || row.clientPhone,
      clientContactPerson: snapshot?.contactPerson || row.clientContactPerson,
      clientCategory: snapshot?.category || row.clientCategory,
      clientWhatsAppPhone: row.clientId
        ? row.clientWhatsAppPhone
        : snapshot?.whatsappPhone,
      clientDriveUrl: snapshot?.driveUrl,
      itemDescriptions: [],
    });
  }
  const keys = [...byId.keys()];
  for (let offset = 0; offset < keys.length; offset += 500) {
    const batch = keys.slice(offset, offset + 500);
    for (const row of db
      .select({ id: invoiceItems.invoiceId, text: invoiceItems.description })
      .from(invoiceItems)
      .where(inArray(invoiceItems.invoiceId, batch))
      .orderBy(asc(invoiceItems.invoiceId), asc(invoiceItems.position))
      .all()) {
      byId.get(row.id)!.itemDescriptions.push(row.text);
    }
    // Cash reporting needs each active receipt's date and currency, including replacements.
    for (const row of db
      .select({
        id: invoicePayments.invoiceId,
        amountCents: invoicePayments.amountCents,
        receivedAt: invoicePayments.receivedAt,
        currency: invoicePayments.currency,
      })
      .from(invoicePayments)
      .leftJoin(
        invoicePaymentCorrections,
        eq(invoicePaymentCorrections.originalPaymentId, invoicePayments.id),
      )
      .where(
        and(
          inArray(invoicePayments.invoiceId, batch),
          isNull(invoicePaymentCorrections.originalPaymentId),
        ),
      )
      .all()) {
      (byId.get(row.id)!.collections ??= []).push({
        amountCents: row.amountCents,
        currency: row.currency as Currency,
        receivedAt: row.receivedAt,
      });
    }
  }
  return [...byId.values()];
}
