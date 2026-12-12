export type Currency = "USD" | "LKR" | "EUR" | "GBP" | "CAD";

export type InvoiceTemplateId =
  | "geometric-teal"
  | "executive-wave"
  | "scarlet-modern"
  | "apex-orange"
  | "noir-crimson";

export const CLIENT_CATEGORY_OPTIONS = [
  "Enterprise",
  "Startup",
  "Agency",
  "Small Business",
  "SMB",
  "Individual",
] as const;

export type ClientCategory = (typeof CLIENT_CATEGORY_OPTIONS)[number] | string;

export interface Client {
  archivedAt?: string | null;
  trashedAt?: string | null;
  id: string;
  name: string;
  category: ClientCategory;
  contactPerson: string;
  contactRole?: string | null;
  email: string;
  phone?: string | null;
  currency: Currency;
  driveUrl?: string | null;
  whatsappPhone?: string | null;
  relationshipNotes?: string | null;
  billingAddress?: string | null;
  photoData?: string | null;
  hasQuickBill: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ClientRecentInvoice {
  id: string;
  code: string;
  date: string;
  amountCents: number;
  currency: Currency;
  status: InvoiceStatus;
}

export interface ClientWithStats extends Client {
  totalsByCurrency?: Partial<
    Record<Currency, { billed: number; paid: number; outstanding: number }>
  >;
  totalBilledCents: number;
  totalPaidCents: number;
  outstandingBalanceCents: number;
  invoicesCount: number;
  averagePaymentDays?: number | null;
  recentInvoices: ClientRecentInvoice[];
}

export interface NewClientInput {
  name: string;
  category?: string;
  contactPerson?: string;
  contactRole?: string;
  email: string;
  phone?: string;
  currency: Currency;
  driveUrl?: string;
  whatsappPhone?: string | null;
  relationshipNotes?: string | null;
  billingAddress?: string | null;
  photoData?: string | null;
}

export interface ClientPatchInput {
  name?: string;
  category?: string;
  contactPerson?: string;
  contactRole?: string | null;
  email?: string;
  phone?: string | null;
  currency?: Currency;
  driveUrl?: string | null;
  whatsappPhone?: string | null;
  relationshipNotes?: string | null;
  billingAddress?: string | null;
  photoData?: string | null;
}

export type InvoiceWorkflowStage = "SENT" | "WORK_CONFIRMED" | "DELIVERED";

export type InvoiceStatus =
  "DRAFT" | "UNPAID" | "ADVANCE_PAID" | "PAID" | "OVERDUE";

export interface InvoiceItem {
  id: string;
  invoiceId: string;
  catalogId?: string | null;
  description: string;
  quantity: number;
  unitPriceCents: number;
  position: number;
}

export interface NewInvoiceItemInput {
  id?: string;
  catalogId?: string | null;
  sourceTaskId?: string | null;
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface InvoicePayment {
  id: string;
  invoiceId: string;
  amountCents: number;
  currency: Currency;
  receivedAt: string;
  reference: string;
  requestId: string;
  correction?: {
    reason: string;
    correctedAt: string;
    replacementPaymentId: string | null;
  };
}

export interface CorrectPaymentInput {
  invoiceId: string;
  paymentId: string;
  reason: string;
  replacement?: { amountCents: number; receivedAt: string; reference?: string };
}

export interface RecordPaymentInput {
  invoiceId: string;
  amountCents: number;
  currency?: Currency;
  receivedAt?: string;
  reference?: string;
  requestId?: string;
}

export interface Invoice {
  id: string;
  code: string;
  clientId: string | null;
  catalogItemId?: string | null;
  title?: string | null;
  clientSnapshot?: string | null;
  businessSnapshot?: string | null;
  deliveryUrl?: string | null;
  paymentUrl?: string | null;
  workflowStage?: InvoiceWorkflowStage | null;
  notes?: string | null;
  discountCents?: number;
  taxCents?: number;
  advanceCents?: number;
  trackingEligibleAt?: string | null;
  trackingChoice?: "yes" | "no" | null;
  trackingDecidedAt?: string | null;
  amountCents: number;
  currency: Currency;
  issueDate: string;
  dueDate?: string | null;
  status: InvoiceStatus;
  paidCents: number;
  trashedAt?: string | null;
  items?: InvoiceItem[];
  payments?: InvoicePayment[];
  createdAt: string;
  updatedAt: string;
}

export type CollectionEntry = Pick<InvoicePayment, "amountCents" | "currency" | "receivedAt">;

export interface InvoiceWithClient extends Invoice {
  /** Active, dated receipts only. Payment inspection always requests details. */
  collections?: CollectionEntry[];
  clientDriveUrl?: string;

  clientName: string;
  clientEmail?: string;
  clientPhone?: string | null;
  clientWhatsAppPhone?: string | null;
  clientBillingAddress?: string | null;
  clientContactPerson?: string | null;
  clientCategory?: string | null;
  itemDescriptions?: string[];
  items?: InvoiceItem[];
  payments?: InvoicePayment[];
}

export type InvoiceSummary = Omit<InvoiceWithClient,
  "businessSnapshot" | "clientSnapshot" | "items" | "payments"> & {
  itemDescriptions: string[];
};

export interface NewInvoiceInput {
  clientId?: string;
  newClient?: NewClientInput;
  saveAsPermanentClient?: boolean;
  requestId?: string;
  code?: string;
  catalogItemId?: string | null;
  title?: string;
  items?: NewInvoiceItemInput[];
  linkedTaskIds?: string[];
  discountCents?: number;
  taxCents?: number;
  advanceCents?: number;
  deliveryUrl?: string | null;
  paymentUrl?: string | null;
  workflowStage?: InvoiceWorkflowStage | null;
  notes?: string | null;
  amountCents: number;
  currency: Currency;
  issueDate?: string;
  dueDate?: string | null;
  status?: InvoiceStatus;
}

export interface InvoicePatchInput {
  code?: string;
  clientId?: string;
  catalogItemId?: string | null;
  title?: string;
  items?: NewInvoiceItemInput[];
  discountCents?: number;
  taxCents?: number;
  advanceCents?: number;
  deliveryUrl?: string | null;
  paymentUrl?: string | null;
  workflowStage?: InvoiceWorkflowStage | null;
  notes?: string | null;
  amountCents?: number;
  currency?: Currency;
  dueDate?: string | null;
  status?: InvoiceStatus;
}

export interface DashboardSummary {
  activeClients: number;
  unpaidCount: number;
  totalBilledByCurrency: Record<string, number>;
  outstandingByCurrency: Record<string, number>;
  recentInvoices: InvoiceWithClient[];
}

export type CatalogCategory =
  "Development" | "Design" | "Consulting" | "Licensing";
export type CatalogIconType = "code" | "design" | "cloud" | "consulting";

export interface CatalogItem {
  id: string;
  title: string;
  category: CatalogCategory;
  sku: string;
  description: string;
  price: string; // Decimal display value derived from priceCents.
  priceCents: number;
  currency: Currency;
  unit: string;
  iconType: CatalogIconType;
  createdAt?: string;
  updatedAt?: string;
}

export interface NewCatalogItemInput {
  requestId?: string;
  title: string;
  category: CatalogCategory;
  sku: string;
  description?: string;
  price: string;
  currency?: Currency;
  unit?: string;
  iconType?: CatalogIconType;
}

export interface CatalogItemPatchInput {
  title?: string;
  category?: CatalogCategory;
  sku?: string;
  description?: string;
  price?: string;
  currency?: Currency;
  unit?: string;
  iconType?: CatalogIconType;
}
