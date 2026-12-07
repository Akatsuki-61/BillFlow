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
  clients: Client[];
  settings: AppSettings | null;
  publicTerms?: string | null;
  businessName: string;
  professionalTitle: string;
  documentKind?: DocumentKind;
  formatMoney: (cents: number, currency: string) => string;
  formatDate: (dateStr: string) => string;
}
