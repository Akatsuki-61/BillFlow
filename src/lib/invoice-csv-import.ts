import type { ClientWithStats, Currency } from "@/types/billing";

export const INVOICE_CSV_HEADERS = [
  "client_name",
  "client_email",
  "item_description",
  "quantity",
  "unit_price",
  "currency",
  "issue_date",
  "due_date",
  "status",
  "advance_percent",
  "notes",
] as const;

export const INVOICE_CSV_SAMPLE = [
  INVOICE_CSV_HEADERS.join(","),
  '"Serendib Tech Partners","billing@serendibtech.lk","API Architecture Audit",1,1200.00,USD,2026-12-06,2026-12-13,UNPAID,50,"Initial phase milestone"',
  '"Ceylon Roasters","accounts@ceylonroasters.lk","Next.js Storefront Setup",2,75000.00,LKR,2026-12-06,2026-12-20,DRAFT,0,"Includes staging deploy"',
].join("\n");

const ALLOWED_CURRENCIES = new Set<Currency>(["USD", "LKR", "EUR", "GBP", "CAD"]);
const ALLOWED_STATUSES = new Set(["DRAFT", "UNPAID", "OVERDUE"] as const);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ParsedBulkInvoiceLineItem {
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface ParsedBulkInvoice {
  key: string;
  code?: string;
  clientName: string;
  clientEmail: string;
  matchedClientId?: string;
  currency: Currency;
  issueDate: string;
  dueDate: string;
  status: "DRAFT" | "UNPAID" | "OVERDUE";
  advancePercent: number;
  advanceCents: number;
  amountCents: number;
  notes?: string;
  items: ParsedBulkInvoiceLineItem[];
  sourceRows: number[];
}

export interface BulkInvoiceRowError {
  rowNumber: number;
  message: string;
}

export interface ParseInvoiceCsvResult {
  invoices: ParsedBulkInvoice[];
  errors: BulkInvoiceRowError[];
}

function addDaysUtc(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function parseCsvMatrix(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }
  return rows;
}

function normalizeHeader(name: string): string {
  return name.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function pickField(
  record: Record<string, string>,
  aliases: string[],
): string {
  for (const alias of aliases) {
    const val = record[alias];
    if (val !== undefined && val.length > 0) return val;
  }
  return "";
}

export function parseInvoiceCsv(
  rawText: string,
  existingClients: ClientWithStats[],
  defaultCurrency: Currency = "USD",
  defaultDueDays = 7,
): ParseInvoiceCsvResult {
  const matrix = parseCsvMatrix(rawText);
  if (matrix.length < 2) {
    return {
      invoices: [],
      errors: [
        {
          rowNumber: 1,
          message:
            "CSV must include a header row and at least one invoice data row.",
        },
      ],
    };
  }

  const headers = matrix[0].map(normalizeHeader);
  const errors: BulkInvoiceRowError[] = [];
  const invoices: ParsedBulkInvoice[] = [];
  const groupedByCode = new Map<string, ParsedBulkInvoice>();

  const clientByEmail = new Map<string, ClientWithStats>();
  const clientByName = new Map<string, ClientWithStats>();
  for (const c of existingClients) {
    if (c.archivedAt) continue;
    if (c.email) clientByEmail.set(c.email.trim().toLowerCase(), c);
    clientByName.set(c.name.trim().toLowerCase(), c);
  }

  const today = new Date().toISOString().slice(0, 10);

  for (let i = 1; i < matrix.length; i++) {
    const rowNumber = i + 1;
    const rawRow = matrix[i];
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = (rawRow[idx] ?? "").trim();
    });

    const clientName = pickField(record, ["client_name", "client", "business_name"]);
    const clientEmail = pickField(record, ["client_email", "email"]);
    const description = pickField(record, [
      "item_description",
      "description",
      "item",
      "work",
      "service",
    ]);
    const qtyRaw = pickField(record, ["quantity", "qty"]) || "1";
    const priceRaw = pickField(record, ["unit_price", "rate", "price", "amount"]);
    const currencyRaw = (
      pickField(record, ["currency"]) || defaultCurrency
    ).toUpperCase();
    const issueRaw = pickField(record, ["issue_date", "date"]) || today;
    const dueRaw = pickField(record, ["due_date"]);
    const statusRaw = (
      pickField(record, ["status"]) || "UNPAID"
    ).toUpperCase();
    const advanceRaw = pickField(record, ["advance_percent", "deposit_percent"]) || "0";
    const notes = pickField(record, ["notes", "note"]);
    const invoiceCode = pickField(record, ["invoice_code", "code"]);

    if (!clientName) {
      errors.push({ rowNumber, message: "Missing client_name." });
      continue;
    }
    if (!description) {
      errors.push({ rowNumber, message: "Missing item_description." });
      continue;
    }

    const qty = Number(qtyRaw);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 10000) {
      errors.push({
        rowNumber,
        message: `Invalid quantity "${qtyRaw}" (must be a positive whole number).`,
      });
      continue;
    }

    const sanitizedPrice = priceRaw.replace(/[,$\s]/g, "");
    const unitPrice = Number(sanitizedPrice);
    if (
      !sanitizedPrice ||
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0
    ) {
      errors.push({
        rowNumber,
        message: `Invalid unit_price "${priceRaw}" (must be > 0).`,
      });
      continue;
    }
    const unitPriceCents = Math.round(unitPrice * 100);

    if (!ALLOWED_CURRENCIES.has(currencyRaw as Currency)) {
      errors.push({
        rowNumber,
        message: `Unsupported currency "${currencyRaw}" (use USD, LKR, EUR, GBP, or CAD).`,
      });
      continue;
    }
    const currency = currencyRaw as Currency;

    if (!isValidIsoDate(issueRaw)) {
      errors.push({
        rowNumber,
        message: `Invalid issue_date "${issueRaw}" (expected YYYY-MM-DD).`,
      });
      continue;
    }

    const dueDate = dueRaw || addDaysUtc(issueRaw, Math.max(0, defaultDueDays));
    if (!isValidIsoDate(dueDate)) {
      errors.push({
        rowNumber,
        message: `Invalid due_date "${dueRaw}" (expected YYYY-MM-DD).`,
      });
      continue;
    }

    if (!ALLOWED_STATUSES.has(statusRaw as "DRAFT" | "UNPAID" | "OVERDUE")) {
      errors.push({
        rowNumber,
        message: `Unsupported status "${statusRaw}" (use DRAFT, UNPAID, or OVERDUE).`,
      });
      continue;
    }
    const status = statusRaw as "DRAFT" | "UNPAID" | "OVERDUE";

    const advancePercent = Number(advanceRaw);
    if (
      !Number.isFinite(advancePercent) ||
      advancePercent < 0 ||
      advancePercent > 100
    ) {
      errors.push({
        rowNumber,
        message: `Invalid advance_percent "${advanceRaw}" (must be 0-100).`,
      });
      continue;
    }

    const matched =
      (clientEmail && clientByEmail.get(clientEmail.toLowerCase())) ||
      clientByName.get(clientName.toLowerCase());

    if (!matched && !EMAIL_RE.test(clientEmail)) {
      errors.push({
        rowNumber,
        message: `New client "${clientName}" requires a valid client_email.`,
      });
      continue;
    }

    const lineItem: ParsedBulkInvoiceLineItem = {
      description,
      quantity: qty,
      unitPriceCents,
    };
    const lineTotalCents = qty * unitPriceCents;

    if (invoiceCode) {
      const existingGroup = groupedByCode.get(invoiceCode);
      if (existingGroup) {
        if (
          existingGroup.currency !== currency ||
          existingGroup.clientName.toLowerCase() !== clientName.toLowerCase()
        ) {
          errors.push({
            rowNumber,
            message: `Grouped invoice "${invoiceCode}" has mismatched client or currency.`,
          });
          continue;
        }
        existingGroup.items.push(lineItem);
        existingGroup.amountCents += lineTotalCents;
        existingGroup.advanceCents = Math.round(
          (existingGroup.amountCents * existingGroup.advancePercent) / 100,
        );
        existingGroup.sourceRows.push(rowNumber);
        continue;
      }
    }

    const advanceCents = Math.round((lineTotalCents * advancePercent) / 100);
    const parsed: ParsedBulkInvoice = {
      key: invoiceCode || `row-${rowNumber}`,
      code: invoiceCode || undefined,
      clientName: matched ? matched.name : clientName,
      clientEmail: matched ? matched.email : clientEmail,
      matchedClientId: matched?.id,
      currency,
      issueDate: issueRaw,
      dueDate,
      status,
      advancePercent,
      advanceCents,
      amountCents: lineTotalCents,
      notes: notes || undefined,
      items: [lineItem],
      sourceRows: [rowNumber],
    };

    if (invoiceCode) groupedByCode.set(invoiceCode, parsed);
    invoices.push(parsed);
  }

  return { invoices, errors };
}
