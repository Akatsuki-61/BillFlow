import type { WorkOrderItem } from "@/types/outsourcing";
import { formatCents } from "@/lib/format";

export interface WhatsAppTaskPayload {
  contractorName: string;
  contractorPhone: string;
  taskTitle: string;
  scope: string;
  feeFormatted: string;
  dueDate?: string | null;
  deliveryUrl?: string | null;
  invoiceCode?: string;
  clientName?: string;
  voucherNumber: string;
  freelancerName?: string;
}

export interface WhatsAppInvoicePayload {
  clientName: string;
  clientPhone?: string | null;
  invoiceCode: string;
  totalFormatted: string;
  advanceFormatted?: string | null;
  balanceFormatted: string;
  dueDate?: string | null;
  deliveryUrl?: string | null;
  paymentDetails?: string | null;
  paymentUrl?: string | null;
  businessName?: string;
}

/**
 * Normalizes phone numbers to standard E.164 digits for WhatsApp links.
 * Strips out spaces, dashes, parentheses, and leading plus sign.
 */
export function normalizeWhatsAppPhone(phone?: string | null): string {
  if (!phone) return "";
  let cleaned = phone.replace(/[^0-9]/g, "");
  if (!cleaned) return "";
  // Strip international dialing prefix "00" (e.g. 0094771234567 -> 94771234567)
  if (cleaned.startsWith("00") && cleaned.length > 8) {
    cleaned = cleaned.slice(2);
  }
  // Handle Sri Lanka country code with extra trunk zero (e.g. +94 077 123 4567 -> 94771234567)
  if (cleaned.startsWith("940") && cleaned.length === 12) {
    return `94${cleaned.slice(3)}`;
  }
  // If Sri Lanka local number starts with 0 (e.g. 0771234567), map to 94771234567
  if (cleaned.startsWith("0") && cleaned.length === 10) {
    return `94${cleaned.slice(1)}`;
  }
  // If 9-digit Sri Lanka mobile without leading 0 or country code (e.g. 771234567), map to 94771234567
  if (/^7\d{8}$/.test(cleaned)) {
    return `94${cleaned}`;
  }
  return cleaned;
}

/**
 * Builds a friendly, structured delegation brief for the contractor.
 */
export function buildContractorWhatsAppMessage(data: WhatsAppTaskPayload): string {
  const parts: string[] = [];

  parts.push(`Hi ${data.contractorName.trim()}, here are the details for your assigned deliverable:`);
  parts.push("");
  parts.push(`📋 *Deliverable:* ${data.taskTitle || data.scope}`);
  parts.push(`📝 *Scope of Work:* ${data.scope}`);
  parts.push(`💰 *Agreed Fee:* ${data.feeFormatted}`);

  if (data.dueDate) {
    parts.push(`📅 *Target Deadline:* ${data.dueDate}`);
  }

  if (data.deliveryUrl) {
    parts.push(`🔗 *Deliverable URL / Repository:* ${data.deliveryUrl}`);
  }

  if (data.invoiceCode) {
    parts.push(`🔖 *Reference:* Voucher #${data.voucherNumber} (Project ${data.invoiceCode}${data.clientName ? ` · ${data.clientName}` : ""})`);
  } else {
    parts.push(`🔖 *Reference:* Voucher #${data.voucherNumber}`);
  }

  parts.push("");
  parts.push("Please review the scope and reply to confirm. Let me know if you need any additional specifications!");
  if (data.freelancerName) {
    parts.push(`— ${data.freelancerName}`);
  }

  return parts.join("\n");
}

/**
 * Generates an official `https://wa.me/<phone>?text=<encoded>` link.
 * If phone number is empty, generates `https://wa.me/?text=<encoded>` to let user select contact in WhatsApp.
 */
export function generateWhatsAppLink(data: WhatsAppTaskPayload): string {
  const phone = normalizeWhatsAppPhone(data.contractorPhone);
  const message = buildContractorWhatsAppMessage(data);
  const encoded = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Builds a professional invoice delivery message for client via WhatsApp.
 * Uses a concise note referencing the attached invoice PDF and expressing thanks.
 */
export function buildInvoiceWhatsAppMessage(data: WhatsAppInvoicePayload): string {
  const parts: string[] = [];
  const clientGreeting = data.clientName?.trim() ? `Hi ${data.clientName.trim()},` : "Hello,";
  parts.push(`${clientGreeting} here is your invoice ${data.invoiceCode} (${data.totalFormatted}).`);
  parts.push("Please find the attached invoice PDF.");
  parts.push(`Outstanding balance: ${data.balanceFormatted}`);
  if (data.paymentUrl) parts.push(`Pay online: ${data.paymentUrl}`);
  if (data.dueDate) parts.push(`Due date: ${data.dueDate}`);
  if (data.advanceFormatted) {
    parts.push(`Required Advance: ${data.advanceFormatted}`);
  }
  if (data.paymentDetails) {
    parts.push(`Payment Details: ${data.paymentDetails}`);
  }
  parts.push("");
  parts.push("Thank you!");
  if (data.businessName) {
    parts.push(`— ${data.businessName}`);
  }
  return parts.join("\n");
}

/**
 * Generates a WhatsApp sharing link for an invoice.
 */
export function generateInvoiceWhatsAppLink(data: WhatsAppInvoicePayload): string {
  const phone = normalizeWhatsAppPhone(data.clientPhone);
  const message = buildInvoiceWhatsAppMessage(data);
  const encoded = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Generates an email `mailto:` link for sharing an invoice with pre-filled subject and body.
 * References the attached invoice PDF with a clear, concise note.
 */
export function sanitizeMailtoRecipient(email?: string | null): string {
  const trimmed = (email || "").trim();
  if (!trimmed || /[\s\x00-\x1f\x7f?&#]/.test(trimmed)) return "";
  return trimmed;
}

export function generateInvoiceEmailLink(data: {
  clientEmail?: string | null;
  clientName: string;
  invoiceCode: string;
  totalFormatted: string;
  advanceFormatted?: string | null;
  balanceFormatted: string;
  dueDate?: string | null;
  deliveryUrl?: string | null;
  paymentDetails?: string | null;
  paymentUrl?: string | null;
  businessName?: string;
}): string {
  const subject = encodeURIComponent(`Invoice ${data.invoiceCode} from ${data.businessName || "BillFlow"}`);
  const lines: string[] = [
    `Hi ${data.clientName?.trim() || "there"},`,
    "",
    `Here is your invoice ${data.invoiceCode} (Total Amount: ${data.totalFormatted}).`,
    "Please find the attached invoice PDF file.",
  ];
  if (data.advanceFormatted) {
    lines.push(`Required Advance: ${data.advanceFormatted}`);
  }
  if (data.paymentDetails) {
    lines.push(`Payment Details: ${data.paymentDetails}`);
  }
  lines.push("");
  lines.push("Thank you!");
  if (data.businessName) {
    lines.push(`— ${data.businessName}`);
  }

  if (data.paymentUrl) lines.push(`Pay online: ${data.paymentUrl}`);
  const body = encodeURIComponent(lines.join("\n"));
  const recipient = sanitizeMailtoRecipient(data.clientEmail);
  return `mailto:${recipient}?subject=${subject}&body=${body}`;
}

/**
 * Helper to construct WhatsApp task payload directly from a WorkOrderItem and optional freelancer name.
 */
export function createWhatsAppPayloadFromWorkOrder(
  wo: WorkOrderItem,
  freelancerName?: string,
): WhatsAppTaskPayload {
  return {
    contractorName: wo.vendorName || "Contractor",
    contractorPhone: wo.vendorPhone || "",
    taskTitle: wo.taskTitle || wo.scope,
    scope: wo.scope,
    feeFormatted: formatCents(wo.feeCents, wo.currency),
    dueDate: wo.dueDate,
    deliveryUrl: wo.deliveryUrl,
    invoiceCode: wo.invoiceCode,
    clientName: wo.clientName,
    voucherNumber: wo.id.slice(-8).toUpperCase(),
    freelancerName,
  };
}

export interface WhatsAppPaymentReminderPayload {
  clientName: string;
  clientPhone?: string | null;
  invoiceCode: string;
  amountDueFormatted: string;
  dueDate?: string | null;
  daysOverdue: number;
  freelancerName?: string;
  deliveryUrl?: string | null;
  paymentInstructions?: string | null;
}

/**
 * Builds a polite, professional payment reminder message for an overdue invoice.
 */
export function buildOverduePaymentReminderMessage(
  data: WhatsAppPaymentReminderPayload,
): string {
  const parts: string[] = [];

  parts.push(`Hi ${data.clientName.trim()}, hope you are having a productive week!`);
  parts.push("");
  parts.push(
    `This is a friendly reminder regarding invoice *${data.invoiceCode}*, which reached its due date on *${data.dueDate || "recent"}* (${data.daysOverdue} ${data.daysOverdue === 1 ? "day" : "days"} past due).`,
  );
  parts.push("");
  parts.push(`💰 *Outstanding Balance Due:* ${data.amountDueFormatted}`);

  if (data.deliveryUrl) {
    parts.push(`🔗 *Project Deliverable / Repository:* ${data.deliveryUrl}`);
  }

  if (data.paymentInstructions) {
    parts.push(`🏦 *Payment Instructions:* ${data.paymentInstructions}`);
  }

  parts.push("");
  parts.push(
    "Please let me know once the remittance has been initiated, or feel free to reach out if you have any questions or require an updated statement.",
  );

  if (data.freelancerName) {
    parts.push(`— ${data.freelancerName}`);
  }

  return parts.join("\n");
}

/**
 * Generates an official `https://wa.me/<phone>?text=<encoded>` reminder link for an overdue invoice.
 */
export function generateWhatsAppReminderLink(
  data: WhatsAppPaymentReminderPayload,
): string {
  const phone = normalizeWhatsAppPhone(data.clientPhone);
  const message = buildOverduePaymentReminderMessage(data);
  const encoded = encodeURIComponent(message);
  return phone
    ? `https://wa.me/${phone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}
