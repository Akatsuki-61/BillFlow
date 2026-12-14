import type { Currency } from "./billing";

export type { Currency };

// Vendor / Subcontractor entity stored in SQLite DB
export interface PayableVendor {
  name: string;
  service?: string | null;
  email?: string | null;
  phone?: string | null;
  billingAddress?: string | null;
  paymentDetails?: string | null;
}

export interface PayableItem {
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface VendorItem {
  archivedAt?: string | null;
  id: string;
  name: string;
  service: string;
  currentBalance: number; // in dollars for UI display
  status: "PENDING" | "PAID";
  iconType: "design" | "devops" | "legal" | "development";
  email?: string | null;
  phone?: string | null;
  billingAddress?: string | null;
  paymentDetails?: string | null;
  photoData?: string | null;
  linkedClientId?: string | null;
  linkedClientName?: string | null;
  payoutDueDate?: string | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface NewVendorInput {
  name: string;
  service: string;
  currentBalance?: number;
  balanceCents?: number;
  status?: "PENDING" | "PAID";
  iconType?: "design" | "devops" | "legal" | "development";
  email?: string;
  phone?: string;
  billingAddress?: string | null;
  paymentDetails?: string | null;
  photoData?: string | null;
  linkedClientId?: string;
  linkedClientName?: string;
  payoutDueDate?: string;
  notes?: string;
}

export interface VendorPatchInput {
  name?: string;
  service?: string;
  currentBalance?: number;
  balanceCents?: number;
  status?: "PENDING" | "PAID";
  iconType?: "design" | "devops" | "legal" | "development";
  email?: string | null;
  phone?: string | null;
  billingAddress?: string | null;
  paymentDetails?: string | null;
  photoData?: string | null;
  linkedClientId?: string | null;
  linkedClientName?: string | null;
  payoutDueDate?: string | null;
  notes?: string | null;
}

/**
 * Per-job payable work order entity stored in SQLite `work_orders` table.
 * Links an agreed contractor scope, fee, and deadline to a specific vendor,
 * sprint deliverable task, and parent client invoice.
 */
export interface WorkOrderItem {
  id: string;
  vendorId: string | null;
  taskId: string | null;
  invoiceId: string | null;
  vendorSnapshot?: PayableVendor | null;
  items?: PayableItem[] | null;
  discountCents?: number;
  paypalUrl?: string | null;
  stripeUrl?: string | null;
  scope: string;
  feeCents: number;
  currency: Currency;
  dueDate?: string | null;
  payoutDueDate?: string | null;
  status: "todo" | "in-progress" | "review" | "done";
  completedAt?: string | null;
  deliveryUrl?: string | null;
  notes?: string | null;
  createdAt?: string;

  // Joined/hydrated fields for display:
  vendorName?: string;
  vendorService?: string;
  vendorEmail?: string | null;
  vendorPhone?: string | null;
  vendorBillingAddress?: string | null;
  vendorPaymentDetails?: string | null;
  vendorIconType?: "design" | "devops" | "legal" | "development";
  taskTitle?: string;
  invoiceCode?: string;
  clientId?: string | null;
  clientName?: string;
  payoutStatus?: "PENDING" | "PAID";
  payoutId?: string | null;
  paidAt?: string | null;
  payoutAmountCents?: number | null;
  remainingPayoutCents?: number;
  payouts?: VendorPayout[];
}

export interface VendorPayout {
  id: string;
  amountCents: number;
  currency: Currency;
  paidAt: string;
  voidedAt?: string | null;
}

export interface NewWorkOrderInput {
  id?: string;
  vendorId?: string | null;
  taskId?: string | null;
  invoiceId?: string | null;
  vendorSnapshot?: PayableVendor | null;
  items?: PayableItem[] | null;
  discountCents?: number;
  paypalUrl?: string | null;
  stripeUrl?: string | null;
  scope: string;
  feeCents: number;
  currency: Currency;
  dueDate?: string | null;
  payoutDueDate?: string | null;
  status?: "todo" | "in-progress" | "review" | "done";
  deliveryUrl?: string | null;
  notes?: string | null;
  initialAdvanceCents?: number;
  initialAdvancePaidAt?: string | null;
}

export interface WorkOrderPatchInput {
  vendorSnapshot?: PayableVendor;
  vendorId?: string;
  items?: PayableItem[] | null;
  discountCents?: number;
  paypalUrl?: string | null;
  stripeUrl?: string | null;
  scope?: string;
  feeCents?: number;
  currency?: Currency;
  dueDate?: string | null;
  payoutDueDate?: string | null;
  status?: "todo" | "in-progress" | "review" | "done";
  completedAt?: string | null;
  deliveryUrl?: string | null;
  notes?: string | null;
  payoutStatus?: "PENDING" | "PAID";
  updateTask?: boolean;
  taskStatus?: "todo" | "in-progress" | "review" | "done";
}

/** Input for reviewing contractor deliverable and syncing to original task */
export interface ReviewWorkOrderInput {
  workOrderId: string;
  status: "todo" | "in-progress" | "review" | "done";
  deliveryUrl?: string | null;
  notes?: string | null;
  updateTask?: boolean;
}

/** Input for explicitly recording a vendor payout entry */
export interface RecordWorkOrderPayoutInput {
  workOrderId: string;
  amountCents?: number;
  currency?: Currency;
  paidAt?: string;
  requestId?: string;
}
