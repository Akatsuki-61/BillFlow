import type { InvoiceWithClient, CollectionEntry } from "@/types/billing";

export function invoiceDescriptions(
  row: Pick<InvoiceWithClient, "items" | "itemDescriptions">,
) {
  return (
    row.itemDescriptions ?? row.items?.map((item) => item.description) ?? []
  );
}

export function activeCollections(row: InvoiceWithClient): CollectionEntry[] {
  return (
    row.collections ??
    row.payments?.filter((payment) => !payment.correction) ??
    []
  );
}
