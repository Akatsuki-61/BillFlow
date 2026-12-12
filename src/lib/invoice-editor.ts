import { z } from "zod";
import { parseAmountToCents } from "./format";
import type { Invoice } from "@/types/billing";

export const invoiceDraftSchema = z.object({
  // Older drafts did not record issuance intent. Never issue those implicitly.
  newStatus: z.enum(["DRAFT", "UNPAID"]).default("DRAFT"),
  newCode: z.string().optional(),
  clientMode: z.enum(["new", "existing"]),
  newClientId: z.string(),
  clientName: z.string(),
  clientEmail: z.string(),
  clientContact: z.string(),
  clientWhatsApp: z.string(),
  clientPhone: z.string(),
  clientCategory: z.string(),
  newCurrency: z.enum(["LKR", "USD", "CAD", "GBP", "EUR"]),
  newDueDate: z.string(),
  newLineItems: z
    .array(
      z.object({
        id: z.string(),
        catalogId: z.string().optional(),
        sourceTaskId: z.string().optional(),
        description: z.string(),
        quantity: z.number(),
        unitPrice: z.string(),
      }),
    )
    .min(1),
  newDiscount: z.string(),
  newTaxRate: z.string(),
  requireAdvance: z.boolean(),
  advancePercent: z.number().min(0).max(100),
  saveAsPermanentClient: z.boolean(),
  newDeliveryUrl: z.string(),
  newPaymentUrl: z.string(),
  newWorkflowStage: z.enum(["SENT", "WORK_CONFIRMED", "DELIVERED"]).nullable(),
  newNotes: z.string(),
});

export function paymentDue(
  invoice: Pick<Invoice, "amountCents" | "paidCents" | "advanceCents">,
) {
  const balance = Math.max(0, invoice.amountCents - invoice.paidCents);
  const advance = Math.min(
    balance,
    Math.max(0, (invoice.advanceCents ?? 0) - invoice.paidCents),
  );
  return { balance, advance };
}

/** Use the shortest editable rate that reproduces the stored cent amount. */
export function percentForCents(part: number, total: number) {
  if (total <= 0 || part <= 0) return 0;
  const exact = (part / total) * 100;
  for (let digits = 0; digits <= 12; digits++) {
    const percent = Number(exact.toFixed(digits));
    if (Math.round((total * percent) / 100) === part) return percent;
  }
  return exact;
}

export function invoiceTotals(
  items: ReadonlyArray<{
    quantity: number;
    unitPrice: string;
    description: string;
  }>,
  discount: string,
  taxRate: string,
  advancePercent: number,
) {
  const subtotal = items.reduce(
    (sum, item) =>
      !item.description.trim()
        ? sum
        : sum +
          parseAmountToCents(item.unitPrice) *
            (item.quantity > 0 ? item.quantity : 1),
    0,
  );
  const discountCents = parseAmountToCents(discount);
  const net = Math.max(0, subtotal - discountCents);
  const taxCents = Math.round((net * (Number(taxRate) || 0)) / 100);
  const amountCents = net + taxCents;
  const advanceCents = Math.round((amountCents * advancePercent) / 100);
  return {
    subtotal,
    discountCents,
    taxCents,
    amountCents,
    advanceCents,
    balance: amountCents - advanceCents,
  };
}
