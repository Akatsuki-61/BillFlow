import type { WorkOrderItem } from "@/types/outsourcing";
import type { InvoiceWithClient } from "@/types/billing";

export function toPreviewInvoiceFromWorkOrder(
  wo: WorkOrderItem,
): InvoiceWithClient {
  const discountCents = wo.discountCents ?? 0;
  const items =
    wo.items && wo.items.length > 0
      ? wo.items.map((item, idx) => ({
          id: `${wo.id}-item-${idx}`,
          invoiceId: wo.id,
          catalogId: null,
          description: item.description,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          position: idx,
        }))
      : [
          {
            id: `${wo.id}-item-0`,
            invoiceId: wo.id,
            catalogId: null,
            description: wo.scope?.trim() || "Contractor Deliverable",
            quantity: 1,
            unitPriceCents: wo.feeCents + discountCents,
            position: 0,
          },
        ];

  const noteLines: string[] = [];
  if (wo.invoiceCode) {
    noteLines.push(
      `Client Invoice: ${wo.invoiceCode}${wo.clientName ? ` (${wo.clientName})` : ""}`,
    );
  }
  if (wo.taskTitle && wo.taskTitle !== wo.scope) {
    noteLines.push(`Task: ${wo.taskTitle}`);
  }
  if (wo.deliveryUrl) {
    noteLines.push(`Delivery: ${wo.deliveryUrl}`);
  }
  if (wo.paypalUrl && wo.stripeUrl) {
    noteLines.push(`Stripe: ${wo.stripeUrl}`);
  }
  if (wo.vendorPaymentDetails?.trim()) {
    noteLines.push(
      `Vendor Payment Details:\n${wo.vendorPaymentDetails.trim()}`,
    );
  }
  if (wo.notes?.trim()) {
    noteLines.push(wo.notes.trim());
  }

  const issueDate = (
    wo.paidAt ||
    wo.completedAt ||
    wo.createdAt ||
    new Date().toISOString()
  ).slice(0, 10);

  return {
    id: wo.id,
    code: `VND-INV-${wo.id.slice(-8).toUpperCase()}`,
    clientId: null,
    clientName: wo.vendorName || "Contractor",
    clientEmail: wo.vendorEmail ?? undefined,
    clientPhone: wo.vendorPhone ?? undefined,
    clientBillingAddress: wo.vendorBillingAddress ?? null,
    clientContactPerson: wo.vendorService ?? undefined,
    title: wo.scope,
    amountCents: wo.feeCents,
    paidCents: wo.payoutAmountCents ?? 0,
    discountCents,
    taxCents: 0,
    advanceCents: 0,
    currency: wo.currency,
    issueDate,
    dueDate: wo.payoutDueDate || wo.dueDate || null,
    status: wo.payoutStatus === "PAID" ? "PAID" : "UNPAID",
    deliveryUrl: wo.deliveryUrl ?? null,
    paymentUrl: wo.paypalUrl || wo.stripeUrl || null,
    notes: noteLines.length > 0 ? noteLines.join("\n") : null,
    createdAt: wo.createdAt || new Date().toISOString(),
    updatedAt: wo.createdAt || new Date().toISOString(),
    items,
    payments: [],
  };
}
