import type { Client, InvoiceWithClient } from "../../types/billing";
import type { AppSettings } from "../../types/settings";
import type { DocumentKind, InvoicePdfPayload, InvoiceTemplateId } from "./types";

const SAFE_SIGNATURE_RE =
  /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/;

export function isSafeSignatureDataUrl(
  value: string | null | undefined,
): value is string {
  return Boolean(value && SAFE_SIGNATURE_RE.test(value));
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function formatMoney(cents: number, currency: string = "USD"): string {
  const symbol =
    currency === "LKR"
      ? "Rs. "
      : currency === "EUR"
        ? "€"
        : currency === "GBP"
          ? "£"
          : currency === "CAD"
            ? "CA$"
            : "$";
  const val = (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${val}`;
}

export function getDocumentLabels(data: {
  documentKind?: DocumentKind;
  documentTitle?: string;
}) {
  const isQuote = data.documentKind === "quote";
  const isVoucher = data.documentKind === "voucher";
  return {
    isQuote,
    isVoucher,
    title:
      data.documentTitle ||
      (isQuote ? "PROPOSAL" : isVoucher ? "VOUCHER" : "INVOICE"),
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
    grandTotalBannerLabel: isQuote
      ? "ESTIMATED TOTAL"
      : isVoucher
        ? "TOTAL PAYABLE"
        : "GRAND TOTAL",
  };
}

export function normalizeTemplateId(
  template?: string | null,
): InvoiceTemplateId {
  switch (template) {
    case "executive-wave":
    case "scarlet-modern":
    case "apex-orange":
    case "noir-crimson":
    case "geometric-teal":
      return template;
    default:
      return "geometric-teal";
  }
}

export function invoiceToPdfPayload(input: {
  invoice: InvoiceWithClient;
  client?: Client;
  settings: AppSettings | null;
  templateId: InvoiceTemplateId;
  documentKind?: DocumentKind;
  publicTerms?: string | null;
  formatDate?: (value: string) => string;
}): InvoicePdfPayload {
  const {
    invoice,
    client,
    settings,
    templateId,
    documentKind = "invoice",
    publicTerms,
    formatDate,
  } = input;

  const paidCents =
    invoice.payments && invoice.payments.length > 0
      ? invoice.payments
          .filter((payment) => !payment.correction)
          .reduce((sum, payment) => sum + payment.amountCents, 0)
      : invoice.paidCents || 0;

  const fmtDate = (value: string) =>
    formatDate ? formatDate(value) : value.slice(0, 10);

  return {
    documentKind,
    code: invoice.code,
    issueDate: fmtDate(invoice.issueDate),
    dueDate: invoice.dueDate ? fmtDate(invoice.dueDate) : null,
    currency: invoice.currency,
    status: invoice.status,
    template: templateId,
    items: (invoice.items || []).map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
    })),
    discountCents: invoice.discountCents,
    taxCents: invoice.taxCents,
    advanceCents: invoice.advanceCents,
    amountCents: invoice.amountCents,
    paidCents,
    paymentUrl: invoice.paymentUrl ?? null,
    publicTerms: publicTerms ?? null,
    client: {
      name: invoice.clientName,
      billingAddress:
        invoice.clientBillingAddress || client?.billingAddress || null,
      email: invoice.clientEmail || client?.email || undefined,
      contactPerson:
        invoice.clientContactPerson || client?.contactPerson || undefined,
      phone: invoice.clientPhone || client?.phone || undefined,
    },
    business: {
      businessName: settings?.businessName ?? null,
      professionalTitle: settings?.professionalTitle ?? null,
      email: settings?.email ?? null,
      phone: settings?.phone ?? null,
      website: settings?.website ?? null,
      address: settings?.address ?? null,
      taxId: settings?.taxId ?? null,
      paymentDetails: settings?.paymentDetails ?? null,
      signatureData: settings?.signatureData ?? null,
    },
  };
}
