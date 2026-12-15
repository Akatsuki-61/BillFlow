import type { InvoiceWithClient, Client } from "@/types/billing";
import type { AppSettings } from "@/types/settings";

export type DocumentKind = "invoice" | "quote" | "voucher";

export function getTemplateDocumentLabels(documentKind?: DocumentKind) {
  const isQuote = documentKind === "quote";
  const isVoucher = documentKind === "voucher";
  return {
    isQuote,
    isVoucher,
    title: isQuote ? "PROPOSAL" : isVoucher ? "VOUCHER" : "INVOICE",
    codeLabel: isQuote
      ? "Quote No.:"
      : isVoucher
        ? "Voucher No.:"
        : "Invoice No.:",
    dueDateLabel: isQuote
      ? "Valid Until:"
      : isVoucher
        ? "Payout Due:"
        : "Due Date:",
    recipientHeading: isQuote
      ? "Prepared for:"
      : isVoucher
        ? "Payable to:"
        : "Invoice to:",
    recipientHeadingUpper: isQuote
      ? "PREPARED FOR:"
      : isVoucher
        ? "PAYABLE TO:"
        : "INVOICE TO:",
    recipientToPrefix: isQuote
      ? "Prepared for:"
      : isVoucher
        ? "Payable to:"
        : "To:",
    totalLabel: isQuote
      ? "Estimated Total:"
      : isVoucher
        ? "Agreed Fee:"
        : "Total:",
    grandTotalLabel: isQuote
      ? "Estimated Total"
      : isVoucher
        ? "Total Payable"
        : "Grand Total",
  };
}

export interface InvoiceTemplateProps {
  invoice: InvoiceWithClient;
  client?: Client;
  settings: AppSettings | null;
  publicTerms?: string | null;
  businessName: string;
  professionalTitle: string;
  documentKind?: DocumentKind;
  formatMoney: (cents: number, currency: string) => string;
  formatDate: (dateStr: string) => string;
}

export function prepareTemplateModel(
  invoice: InvoiceWithClient,
  client?: Client,
  documentKind?: DocumentKind,
) {
  const labels = getTemplateDocumentLabels(documentKind);
  const contactPerson = invoice.clientContactPerson || client?.contactPerson;
  const hasItems = Boolean(invoice.items && invoice.items.length > 0);
  const subtotalCents = hasItems
    ? invoice.items!.reduce(
        (sum, item) => sum + item.quantity * item.unitPriceCents,
        0,
      )
    : invoice.amountCents;

  const paidCents =
    invoice.payments && invoice.payments.length > 0
      ? invoice.payments
          .filter((payment) => !payment.correction)
          .reduce((sum, p) => sum + p.amountCents, 0)
      : invoice.paidCents || 0;

  const balanceDueCents = Math.max(0, invoice.amountCents - paidCents);

  const displayItems = hasItems
    ? invoice.items!
    : [
        {
          description: "Professional Services & Development Sprint",
          quantity: 1,
          unitPriceCents: invoice.amountCents,
        },
      ];

  return {
    labels,
    contactPerson,
    subtotalCents,
    paidCents,
    balanceDueCents,
    displayItems,
  };
}
