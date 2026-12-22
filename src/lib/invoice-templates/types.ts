export type InvoiceTemplateId =
  | "geometric-teal"
  | "executive-wave"
  | "scarlet-modern"
  | "apex-orange"
  | "noir-crimson";

export type DocumentKind = "invoice" | "quote" | "voucher";

export interface InvoicePdfItem {
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface InvoicePdfPayload {
  documentKind?: DocumentKind;
  documentTitle?: string;
  code: string;
  issueDate: string;
  dueDate?: string | null;
  currency: string;
  status: string;
  template?: InvoiceTemplateId | string;
  items: InvoicePdfItem[];
  discountCents?: number;
  taxCents?: number;
  advanceCents?: number;
  amountCents: number;
  paidCents?: number;
  paymentUrl?: string | null;
  publicTerms?: string | null;
  client: {
    name: string;
    billingAddress?: string | null;
    email?: string;
    contactPerson?: string;
    phone?: string;
  };
  business: {
    businessName?: string | null;
    professionalTitle?: string | null;
    email?: string | null;
    phone?: string | null;
    website?: string | null;
    address?: string | null;
    taxId?: string | null;
    paymentDetails?: string | null;
    signatureData?: string | null;
  };
}

export interface RenderInvoiceOptions {
  fontCss?: string;
  logoSrc?: string;
  mode?: "pdf" | "preview";
}

export interface RenderedInvoiceTemplate {
  styles: string;
  printStyles: string;
  bodyHtml: string;
  isDark: boolean;
  needsPagination: boolean;
}
