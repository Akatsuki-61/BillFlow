import { ipcMain } from "../security";
import { getDb } from "../db";
import { clients, invoices } from "../db/schema";
import { formatError } from "./errors";
import { desc, isNull } from "drizzle-orm";
import type { InvoiceWithClient } from "../../src/types/billing";
import { DashboardSummary } from "../../src/types/billing";

export function getDashboardSummary(
  preloadedInvoices?: InvoiceWithClient[],
): DashboardSummary {
  const db = getDb();
  const allClients = db
    .select({
      id: clients.id,
      name: clients.name,
      email: clients.email,
      trashedAt: clients.trashedAt,
    })
    .from(clients)
    .all();
  const allInvoices =
    preloadedInvoices ??
    db
      .select()
      .from(invoices)
      .where(isNull(invoices.trashedAt))
      .orderBy(desc(invoices.issueDate), desc(invoices.createdAt))
      .all();

  const totalBilledByCurrency: Record<string, number> = {};
  const outstandingByCurrency: Record<string, number> = {};
  let unpaidCount = 0;

  for (const inv of allInvoices) {
    const cur = inv.currency || "USD";
    if (inv.status !== "DRAFT") {
      totalBilledByCurrency[cur] =
        (totalBilledByCurrency[cur] || 0) + inv.amountCents;
      const unpaidPortion = Math.max(0, inv.amountCents - inv.paidCents);
      if (unpaidPortion > 0) {
        outstandingByCurrency[cur] =
          (outstandingByCurrency[cur] || 0) + unpaidPortion;
        unpaidCount += 1;
      }
    }
  }

  const activeClientCount = allClients.filter(
    (client) => !client.trashedAt,
  ).length;

  const clientMap = new Map(allClients.map((client) => [client.id, client]));
  const recentInvoices = allInvoices.slice(0, 5).map((invoice) => {
    let snapshot: { name?: string; email?: string } = {};
    try {
      snapshot = JSON.parse(invoice.clientSnapshot || "{}");
    } catch {}
    const client = invoice.clientId
      ? clientMap.get(invoice.clientId)
      : undefined;
    return {
      ...invoice,
      currency: invoice.currency as InvoiceWithClient["currency"],
      status: invoice.status as InvoiceWithClient["status"],
      clientName: snapshot.name || ("clientName" in invoice ? invoice.clientName as string : null) || client?.name || "Invoice client",
      clientEmail: snapshot.email || ("clientEmail" in invoice ? invoice.clientEmail as string : null) || client?.email,
    };
  });

  return {
    activeClients: activeClientCount,
    unpaidCount,
    totalBilledByCurrency,
    outstandingByCurrency,
    recentInvoices,
  };
}

export function registerDashboardHandlers() {
  ipcMain.handle("dashboard:summary", async () => {
    try {
      return getDashboardSummary();
    } catch (err) {
      throw formatError(err);
    }
  });
}
