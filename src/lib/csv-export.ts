import type { InvoiceWithClient } from "@/types/billing";
import type { ExpenseItem } from "@/types/expenses";
import { downloadBlobFile } from "@/lib/utils";
import {
  localDateKey,
  remainingBalance,
  isPastDue,
} from "@/lib/visual-metrics";

export type ExportFileFormat = "csv" | "excel";
export type ExportTemplateMode = "executive" | "flat";

function spreadsheetText(value: unknown): string {
  const raw = String(value ?? "");
  return typeof value === "string" &&
    !/^-\d+(?:\.\d+)?$/.test(raw) &&
    /^[\s\u0000-\u001f]*[=+@-]/.test(raw)
    ? "'" + raw
    : raw;
}

export function escapeCsvField(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = spreadsheetText(value);
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

const csvRow = (cells: unknown[]) => cells.map(escapeCsvField).join(",");

export function escapeXml(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function centsToDecimalString(cents: number): string {
  return ((cents || 0) / 100).toFixed(2);
}

export function calculateDaysOverdue(
  dueDate?: string | null,
  referenceDate = new Date(),
): number {
  if (!dueDate) return 0;
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(due.getTime())) return 0;
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const diffMs = ref.getTime() - due.getTime();
  return diffMs <= 0 ? 0 : Math.floor(diffMs / 86_400_000);
}

export function getAgingBucket(
  daysOverdue: number,
): "Current" | "1-15 Days" | "16-30 Days" | "31-60 Days" | "60+ Days" {
  if (daysOverdue <= 0) return "Current";
  if (daysOverdue <= 15) return "1-15 Days";
  if (daysOverdue <= 30) return "16-30 Days";
  if (daysOverdue <= 60) return "31-60 Days";
  return "60+ Days";
}

function getSortedOverdue(
  invoices: InvoiceWithClient[],
  refDate: Date,
): InvoiceWithClient[] {
  const todayKey = localDateKey(refDate);
  return invoices
    .filter((inv) => isPastDue(inv, todayKey))
    .sort(
      (a, b) =>
        calculateDaysOverdue(b.dueDate, refDate) -
        calculateDaysOverdue(a.dueDate, refDate),
    );
}

function sumInvoiceTotals(invoices: InvoiceWithClient[]) {
  let billed = 0;
  let paid = 0;
  let balance = 0;
  for (const inv of invoices) {
    billed += inv.amountCents;
    paid += inv.paidCents ?? 0;
    balance += remainingBalance(inv);
  }
  return { billed, paid, balance };
}

function splitMultiCurrencyTable(
  invoices: InvoiceWithClient[],
  sep: string,
  render: (subset: InvoiceWithClient[]) => string,
): string | null {
  const currencies = [...new Set(invoices.map((inv) => inv.currency))];
  if (currencies.length <= 1) return null;
  const blocks = currencies.map((c) =>
    render(invoices.filter((inv) => inv.currency === c)),
  );
  return [
    blocks[0],
    ...blocks.slice(1).map((block) => {
      const idx = block.indexOf(sep);
      return idx === -1 ? block : block.slice(idx + sep.length);
    }),
  ].join(sep);
}

export function generateInvoicesCsv(
  invoices: InvoiceWithClient[],
  options?: { referenceDate?: Date; includeSummaryRow?: boolean },
): string {
  const multi = splitMultiCurrencyTable(invoices, "\r\n", (subset) =>
    generateInvoicesCsv(subset, options),
  );
  if (multi !== null) return multi;

  const refDate = options?.referenceDate || new Date();
  const headers = [
    "Invoice Number",
    "Client Name",
    "Contact Person",
    "Email",
    "Phone",
    "Category",
    "Issue Date",
    "Due Date",
    "Status",
    "Days Overdue",
    "Aging Bucket",
    "Currency",
    "Total Billed",
    "Paid Amount",
    "Balance Due",
    "Delivery URL",
    "Notes",
  ];

  const rows = invoices.map((inv) => {
    const daysOverdue = calculateDaysOverdue(inv.dueDate, refDate);
    return csvRow([
      inv.code,
      inv.clientName,
      inv.clientContactPerson || "",
      inv.clientEmail || "",
      inv.clientPhone || "",
      inv.clientCategory || "",
      inv.issueDate || "",
      inv.dueDate || "",
      inv.status,
      daysOverdue > 0 ? daysOverdue : 0,
      getAgingBucket(daysOverdue),
      inv.currency,
      centsToDecimalString(inv.amountCents),
      centsToDecimalString(inv.paidCents ?? 0),
      centsToDecimalString(remainingBalance(inv)),
      inv.deliveryUrl || "",
      inv.notes || "",
    ]);
  });

  if (options?.includeSummaryRow && invoices.length > 0) {
    const totals = sumInvoiceTotals(invoices);
    rows.push(
      csvRow([
        "TOTALS",
        `${invoices.length} invoices`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        invoices[0]?.currency || "USD",
        centsToDecimalString(totals.billed),
        centsToDecimalString(totals.paid),
        centsToDecimalString(totals.balance),
        "",
        "",
      ]),
    );
  }

  return [headers.join(","), ...rows].join("\r\n");
}

export function generateOverdueSummaryCsv(
  invoices: InvoiceWithClient[],
  options?: { referenceDate?: Date },
): string {
  const refDate = options?.referenceDate || new Date();
  const overdueList = getSortedOverdue(invoices, refDate);
  const multi = splitMultiCurrencyTable(overdueList, "\r\n", (subset) =>
    generateOverdueSummaryCsv(subset, options),
  );
  if (multi !== null) return multi;

  const headers = [
    "Invoice Number",
    "Client Name",
    "Contact Person",
    "Client Email",
    "Client Phone",
    "Issue Date",
    "Due Date",
    "Days Overdue",
    "Aging Bucket",
    "Currency",
    "Billed Amount",
    "Paid Amount",
    "Overdue Balance Due",
    "Delivery URL",
    "Notes",
  ];

  const rows = overdueList.map((inv) => {
    const daysOverdue = calculateDaysOverdue(inv.dueDate, refDate);
    return csvRow([
      inv.code,
      inv.clientName,
      inv.clientContactPerson || "",
      inv.clientEmail || "",
      inv.clientPhone || "",
      inv.issueDate || "",
      inv.dueDate || "",
      daysOverdue,
      getAgingBucket(daysOverdue),
      inv.currency,
      centsToDecimalString(inv.amountCents),
      centsToDecimalString(inv.paidCents ?? 0),
      centsToDecimalString(remainingBalance(inv)),
      inv.deliveryUrl || "",
      inv.notes || "",
    ]);
  });

  if (overdueList.length > 0) {
    const totals = sumInvoiceTotals(overdueList);
    rows.push(
      csvRow([
        "TOTAL OVERDUE SUMMARY",
        `${overdueList.length} past-due invoices`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        overdueList[0]?.currency || "USD",
        centsToDecimalString(totals.billed),
        centsToDecimalString(totals.paid),
        centsToDecimalString(totals.balance),
        "",
        "",
      ]),
    );
  }

  return [headers.join(","), ...rows].join("\r\n");
}

export interface ClientOverdueSummaryRow {
  clientName: string;
  contactPerson: string;
  email: string;
  phone: string;
  currency: string;
  invoicesCount: number;
  invoiceCodes: string[];
  oldestDueDate: string;
  maxDaysOverdue: number;
  agingBucket:
    | "Current"
    | "1-15 Days"
    | "16-30 Days"
    | "31-60 Days"
    | "60+ Days";
  totalBilledCents: number;
  totalPaidCents: number;
  totalOverdueCents: number;
}

export function consolidateOverdueByClient(
  invoices: InvoiceWithClient[],
  referenceDate = new Date(),
): ClientOverdueSummaryRow[] {
  const todayKey = localDateKey(referenceDate);
  const map = new Map<string, ClientOverdueSummaryRow>();

  for (const inv of invoices) {
    if (!isPastDue(inv, todayKey)) continue;
    const key = `${inv.clientId || inv.clientName.trim().toLowerCase()}__${inv.currency}`;
    const days = calculateDaysOverdue(inv.dueDate, referenceDate);
    const balance = remainingBalance(inv);
    const existing = map.get(key);

    if (!existing) {
      map.set(key, {
        clientName: inv.clientName,
        contactPerson: inv.clientContactPerson || "",
        email: inv.clientEmail || "",
        phone: inv.clientPhone || "",
        currency: inv.currency,
        invoicesCount: 1,
        invoiceCodes: [inv.code],
        oldestDueDate: inv.dueDate || "",
        maxDaysOverdue: days,
        agingBucket: getAgingBucket(days),
        totalBilledCents: inv.amountCents,
        totalPaidCents: inv.paidCents ?? 0,
        totalOverdueCents: balance,
      });
    } else {
      existing.invoicesCount += 1;
      existing.invoiceCodes.push(inv.code);
      existing.contactPerson ||= inv.clientContactPerson || "";
      existing.email ||= inv.clientEmail || "";
      existing.phone ||= inv.clientPhone || "";
      if (
        inv.dueDate &&
        (!existing.oldestDueDate || inv.dueDate < existing.oldestDueDate)
      ) {
        existing.oldestDueDate = inv.dueDate;
      }
      if (days > existing.maxDaysOverdue) {
        existing.maxDaysOverdue = days;
        existing.agingBucket = getAgingBucket(days);
      }
      existing.totalBilledCents += inv.amountCents;
      existing.totalPaidCents += inv.paidCents ?? 0;
      existing.totalOverdueCents += balance;
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.totalOverdueCents - a.totalOverdueCents,
  );
}

const AGING_BUCKETS: Array<{
  id: "1-15 Days" | "16-30 Days" | "31-60 Days" | "60+ Days";
  label: string;
  statusNote: string;
}> = [
  {
    id: "1-15 Days",
    label: "1 - 15 Days Past Due",
    statusNote: "Recent Past Due (Grace / Courteous Reminder)",
  },
  {
    id: "16-30 Days",
    label: "16 - 30 Days Past Due",
    statusNote: "Moderate Delay (Follow-up Required)",
  },
  {
    id: "31-60 Days",
    label: "31 - 60 Days Past Due",
    statusNote: "Urgent Attention (Escalated Collection)",
  },
  {
    id: "60+ Days",
    label: "60+ Days Past Due",
    statusNote: "Critical Delinquency (Final Notice)",
  },
];

export function generateProfessionalOverdueTemplateCsv(
  invoices: InvoiceWithClient[],
  options?: {
    referenceDate?: Date;
    businessName?: string;
    primaryCurrency?: string;
  },
): string {
  if (options?.primaryCurrency) {
    invoices = invoices.filter(
      (inv) => inv.currency === options.primaryCurrency,
    );
  }
  const currencies = [...new Set(invoices.map((inv) => inv.currency))];
  if (currencies.length > 1) {
    return currencies
      .map((currency) =>
        generateProfessionalOverdueTemplateCsv(
          invoices.filter((inv) => inv.currency === currency),
          { ...options, primaryCurrency: currency },
        ),
      )
      .join("\r\n\r\n");
  }

  const refDate = options?.referenceDate || new Date();
  const todayKey = localDateKey(refDate);
  const businessName = options?.businessName || "BillFlow Freelance Studio";
  const overdueList = getSortedOverdue(invoices, refDate);
  const currency =
    options?.primaryCurrency || overdueList[0]?.currency || "LKR";
  const totals = sumInvoiceTotals(overdueList);
  const clientGroups = consolidateOverdueByClient(overdueList, refDate);
  const maxDays =
    overdueList.length > 0
      ? Math.max(
          ...overdueList.map((i) => calculateDaysOverdue(i.dueDate, refDate)),
        )
      : 0;

  const lines: string[] = [
    csvRow([
      "STATEMENT TITLE",
      "OVERDUE INVOICES & ACCOUNTS RECEIVABLE AGING STATEMENT",
    ]),
    csvRow(["PREPARED BY", businessName]),
    csvRow(["STATEMENT DATE", todayKey]),
    csvRow(["REPORTING CURRENCY", currency]),
    "",
    csvRow(["EXECUTIVE KPI METRIC", "VALUE", "CURRENCY / UNIT", "AUDIT NOTE"]),
    csvRow([
      "Total Overdue Invoices",
      overdueList.length,
      "Invoices",
      "Open invoices past their payment due date",
    ]),
    csvRow([
      "Delinquent Client Accounts",
      clientGroups.length,
      "Clients",
      "Distinct client accounts with unpaid overdue balances",
    ]),
    csvRow([
      "Maximum Delinquency",
      maxDays,
      "Days",
      "Longest elapsed days past due date",
    ]),
    csvRow([
      "Total Contract Billed",
      centsToDecimalString(totals.billed),
      currency,
      "Gross billed value of overdue invoices",
    ]),
    csvRow([
      "Total Advance / Partial Collected",
      centsToDecimalString(totals.paid),
      currency,
      "Payments already received against these invoices",
    ]),
    csvRow([
      "Total Overdue Balance Due",
      centsToDecimalString(totals.balance),
      currency,
      "Net outstanding balance requiring immediate settlement",
    ]),
    "",
    csvRow([
      "AGING BUCKET TIER",
      "INVOICE COUNT",
      "OVERDUE BALANCE",
      "SHARE OF PAST DUE (%)",
      "COLLECTION PRIORITY",
    ]),
  ];

  for (const b of AGING_BUCKETS) {
    const matching = overdueList.filter(
      (i) => getAgingBucket(calculateDaysOverdue(i.dueDate, refDate)) === b.id,
    );
    const sumCents = matching.reduce((s, i) => s + remainingBalance(i), 0);
    const sharePct =
      totals.balance > 0
        ? ((sumCents / totals.balance) * 100).toFixed(1)
        : "0.0";
    lines.push(
      csvRow([
        b.label,
        matching.length,
        centsToDecimalString(sumCents),
        `${sharePct}%`,
        b.statusNote,
      ]),
    );
  }

  lines.push(
    "",
    csvRow([
      "Row #",
      "Invoice Number",
      "Client Name",
      "Contact Person",
      "Client Email",
      "Client Phone",
      "Issue Date",
      "Due Date",
      "Days Overdue",
      "Aging Bucket",
      "Status",
      "Currency",
      "Billed Amount",
      "Paid Amount",
      "Overdue Balance Due",
      "Collection Progress (%)",
      "Delivery URL",
      "Notes",
    ]),
  );

  overdueList.forEach((inv, idx) => {
    const daysOverdue = calculateDaysOverdue(inv.dueDate, refDate);
    const paidPct =
      inv.amountCents > 0
        ? (((inv.paidCents ?? 0) / inv.amountCents) * 100).toFixed(1)
        : "0.0";
    lines.push(
      csvRow([
        String(idx + 1).padStart(2, "0"),
        inv.code,
        inv.clientName,
        inv.clientContactPerson || "",
        inv.clientEmail || "",
        inv.clientPhone || "",
        inv.issueDate || "",
        inv.dueDate || "",
        daysOverdue,
        getAgingBucket(daysOverdue),
        inv.status,
        inv.currency,
        centsToDecimalString(inv.amountCents),
        centsToDecimalString(inv.paidCents ?? 0),
        centsToDecimalString(remainingBalance(inv)),
        `${paidPct}%`,
        inv.deliveryUrl || "",
        inv.notes || "",
      ]),
    );
  });

  if (overdueList.length > 0) {
    const overallPaidPct =
      totals.billed > 0
        ? ((totals.paid / totals.billed) * 100).toFixed(1)
        : "0.0";
    lines.push(
      csvRow([
        "TOTAL",
        "GRAND TOTAL SUMMARY",
        `${overdueList.length} invoices (${clientGroups.length} clients)`,
        "",
        "",
        "",
        "",
        "",
        `Max ${maxDays}d`,
        "",
        "",
        currency,
        centsToDecimalString(totals.billed),
        centsToDecimalString(totals.paid),
        centsToDecimalString(totals.balance),
        `${overallPaidPct}%`,
        "",
        "",
      ]),
    );
  }

  return lines.join("\r\n");
}

export function generateOverdueTsvForClipboard(
  invoices: InvoiceWithClient[],
  referenceDate = new Date(),
): string {
  const overdueList = getSortedOverdue(invoices, referenceDate);
  const multi = splitMultiCurrencyTable(overdueList, "\n", (subset) =>
    generateOverdueTsvForClipboard(subset, referenceDate),
  );
  if (multi !== null) return multi;
  const headers = [
    "#",
    "Invoice Number",
    "Client Name",
    "Contact Person",
    "Email",
    "Phone",
    "Issue Date",
    "Due Date",
    "Days Overdue",
    "Aging Tier",
    "Currency",
    "Billed Amount",
    "Paid Amount",
    "Overdue Balance Due",
  ];
  const cleanTab = (v: unknown) =>
    spreadsheetText(v)
      .replace(/[\t\r\n]+/g, " ")
      .trim();

  const rows = overdueList.map((inv, idx) => {
    const days = calculateDaysOverdue(inv.dueDate, referenceDate);
    return [
      String(idx + 1).padStart(2, "0"),
      cleanTab(inv.code),
      cleanTab(inv.clientName),
      cleanTab(inv.clientContactPerson || "-"),
      cleanTab(inv.clientEmail || "-"),
      cleanTab(inv.clientPhone || "-"),
      cleanTab(inv.issueDate || "-"),
      cleanTab(inv.dueDate || "-"),
      String(days),
      cleanTab(getAgingBucket(days)),
      cleanTab(inv.currency),
      centsToDecimalString(inv.amountCents),
      centsToDecimalString(inv.paidCents ?? 0),
      centsToDecimalString(remainingBalance(inv)),
    ].join("\t");
  });

  if (overdueList.length > 0) {
    const totals = sumInvoiceTotals(overdueList);
    rows.push(
      [
        "TOTAL",
        `${overdueList.length} Invoices`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        overdueList[0]?.currency || "LKR",
        centsToDecimalString(totals.billed),
        centsToDecimalString(totals.paid),
        centsToDecimalString(totals.balance),
      ].join("\t"),
    );
  }

  return [headers.join("\t"), ...rows].join("\n");
}

export function parseCsvMatrix(
  raw: string,
  options?: {
    strictQuotes?: boolean;
    trimCells?: boolean;
    skipBlankRows?: boolean;
  },
): string[][] {
  const strict = options?.strictQuotes ?? false;
  const trim = options?.trimCells ?? false;
  const skipBlank = options?.skipBlankRows ?? false;
  const text = raw.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let closed = false;

  const pushCell = () => {
    row.push(trim ? field.trim() : field);
    field = "";
    closed = false;
  };
  const pushRow = () => {
    if (!skipBlank || row.some((cell) => cell !== "")) rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          closed = true;
        }
      } else {
        field += ch;
      }
    } else if (ch === "," || ch === "\n" || ch === "\r") {
      pushCell();
      if (ch !== ",") {
        pushRow();
        if (ch === "\r" && text[i + 1] === "\n") i++;
      }
    } else if (ch === '"') {
      if (strict && (field.trim() || closed)) {
        throw new Error("CSV contains an unexpected quote.");
      }
      inQuotes = true;
    } else {
      if (strict && closed && ch.trim()) {
        throw new Error("CSV contains text after a closing quote.");
      }
      field += ch;
    }
  }

  if (strict && inQuotes) {
    throw new Error("CSV has an unclosed quoted field.");
  }
  if (field.length > 0 || row.length > 0) {
    pushCell();
    pushRow();
  }
  return rows;
}

export function parseRfc4180Csv(csvText: string): string[][] {
  return parseCsvMatrix(csvText);
}

const EXCEL_WORKBOOK_STYLES = `
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#18181B"/>
    </Style>
    <Style ss:ID="TitleBanner">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="14" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="MetaLabel">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#475569"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="MetaValue">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="TableHeader">
      <Alignment ss:Vertical="Center" ss:WrapText="1"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#065F46" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#064E3B"/>
      </Borders>
    </Style>
    <Style ss:ID="SectionHeader">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#1E293B"/>
      <Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="DataCell">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1E293B"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CodeCell">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Consolas" ss:Size="10" ss:Bold="1" ss:Color="#4F46E5"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="CurrencyCell">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/>
      <NumberFormat ss:Format="#,##0.00"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="OverdueCurrencyCell">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#E11D48"/>
      <NumberFormat ss:Format="#,##0.00"/>
      <Interior ss:Color="#FFF1F2" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#FECDD3"/>
      </Borders>
    </Style>
    <Style ss:ID="DaysOverdueCell">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#BE123C"/>
      <NumberFormat ss:Format="0"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
    </Style>
    <Style ss:ID="TotalRowLabel">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#0F172A"/>
      <Interior ss:Color="#FEF3C7" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#D97706"/>
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#D97706"/>
      </Borders>
    </Style>
    <Style ss:ID="TotalRowAmount">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#BE123C"/>
      <NumberFormat ss:Format="#,##0.00"/>
      <Interior ss:Color="#FEF3C7" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#D97706"/>
        <Border ss:Position="Bottom" ss:LineStyle="Double" ss:Weight="3" ss:Color="#D97706"/>
      </Borders>
    </Style>
  </Styles>
`;

const xmlCell = (
  styleId: string,
  type: "String" | "Number",
  value?: string | number,
) =>
  value === undefined
    ? `<Cell ss:StyleID="${styleId}"><Data ss:Type="${type}"/></Cell>`
    : `<Cell ss:StyleID="${styleId}"><Data ss:Type="${type}">${escapeXml(value)}</Data></Cell>`;

export function convertCsvToExcelWorkbook(
  csvText: string,
  options?: { sheetName?: string },
): string {
  const rows = parseRfc4180Csv(csvText);
  const sheetName = escapeXml(
    (options?.sheetName || "BillFlow Export").slice(0, 31),
  );
  const maxCols = rows.reduce((max, r) => Math.max(max, r.length), 0);
  const colDefs = Array.from(
    { length: maxCols },
    (_, idx) =>
      `<Column ss:Index="${idx + 1}" ss:AutoFitWidth="1" ss:Width="${idx <= 2 ? 150 : 110}"/>`,
  ).join("\n      ");

  const headerFirstCells = new Set([
    "INVOICE NUMBER",
    "ROW #",
    "EXECUTIVE KPI METRIC",
    "AGING BUCKET TIER",
  ]);
  const metaFirstCells = new Set([
    "STATEMENT TITLE",
    "PREPARED BY",
    "STATEMENT DATE",
    "REPORTING CURRENCY",
  ]);

  const xmlRows = rows
    .map((cells, rowIdx) => {
      if (cells.length === 0 || (cells.length === 1 && cells[0] === "")) {
        return `<Row ss:Height="14"/>`;
      }
      const firstCell = (cells[0] || "").toUpperCase();
      const isHeader = rowIdx === 0 || headerFirstCells.has(firstCell);
      const isTotalRow =
        firstCell.includes("TOTAL") || firstCell === "GRAND TOTAL SUMMARY";
      const isMetaRow = metaFirstCells.has(firstCell);
      const rowHeight = isHeader ? 24 : isTotalRow ? 22 : 18;

      const xmlCells = cells
        .map((val, colIdx) => {
          const trimmed = val.trim();
          const isNumericDecimal = /^-?\d+\.\d{2}$/.test(trimmed);
          const isInteger =
            /^\d+$/.test(trimmed) &&
            !trimmed.startsWith("0") &&
            trimmed.length < 9;

          let styleId = "DataCell";
          if (isHeader) styleId = "TableHeader";
          else if (isTotalRow)
            styleId = isNumericDecimal ? "TotalRowAmount" : "TotalRowLabel";
          else if (isMetaRow)
            styleId = colIdx === 0 ? "MetaLabel" : "MetaValue";
          else if (isNumericDecimal) styleId = "CurrencyCell";
          else if (colIdx === 0 && trimmed.startsWith("INV-"))
            styleId = "CodeCell";

          if (
            !isHeader &&
            !isMetaRow &&
            (isNumericDecimal || (isInteger && colIdx > 0))
          ) {
            return xmlCell(styleId, "Number", trimmed);
          }
          return xmlCell(styleId, "String", val);
        })
        .join("");

      return `<Row ss:Height="${rowHeight}">${xmlCells}</Row>`;
    })
    .join("\n        ");

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<?mso-application progid="Excel.Sheet"?>`,
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"`,
    ` xmlns:o="urn:schemas-microsoft-com:office:office"`,
    ` xmlns:x="urn:schemas-microsoft-com:office:excel"`,
    ` xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">`,
    EXCEL_WORKBOOK_STYLES,
    `  <Worksheet ss:Name="${sheetName}">`,
    `    <Table>`,
    `      ${colDefs}`,
    `      ${xmlRows}`,
    `    </Table>`,
    `  </Worksheet>`,
    `</Workbook>`,
  ].join("\n");
}

const CLIENT_SHEET_COLS = [
  55, 170, 130, 160, 115, 120, 150, 100, 110, 100, 75, 120, 120, 150,
];

export function generateOverdueExcelWorkbook(
  invoices: InvoiceWithClient[],
  options?: {
    referenceDate?: Date;
    businessName?: string;
    primaryCurrency?: string;
    includeClientRollup?: boolean;
  },
): string {
  if (options?.primaryCurrency) {
    invoices = invoices.filter(
      (inv) => inv.currency === options.primaryCurrency,
    );
  }
  const currencies = [...new Set(invoices.map((inv) => inv.currency))];
  if (currencies.length > 1) {
    const workbooks = currencies.map((currency) =>
      generateOverdueExcelWorkbook(
        invoices.filter((inv) => inv.currency === currency),
        { ...options, primaryCurrency: currency },
      ).replace(
        /ss:Name="([^"]+)"/g,
        (_match, name: string) => `ss:Name="${currency} ${name}"`,
      ),
    );
    const worksheets = workbooks
      .flatMap((book) => book.match(/<Worksheet\b[\s\S]*?<\/Worksheet>/g) || [])
      .join("\n");
    return workbooks[0].replace(
      /<Worksheet\b[\s\S]*<\/Worksheet>/,
      () => worksheets,
    );
  }

  const refDate = options?.referenceDate || new Date();
  const execCsv = generateProfessionalOverdueTemplateCsv(invoices, options);
  const clientGroups = consolidateOverdueByClient(invoices, refDate);
  const currency =
    options?.primaryCurrency || clientGroups[0]?.currency || "LKR";

  const sheet1Workbook = convertCsvToExcelWorkbook(execCsv, {
    sheetName: "Overdue Aging Ledger",
  });
  if (options?.includeClientRollup === false) return sheet1Workbook;

  const clientHeaders = [
    "Rank",
    "Client Name",
    "Contact Person",
    "Client Email",
    "Client Phone",
    "Overdue Invoices Count",
    "Invoice Codes",
    "Oldest Due Date",
    "Max Days Overdue",
    "Aging Bucket",
    "Currency",
    "Total Billed",
    "Total Paid",
    "Consolidated Overdue Balance",
  ];
  const clientHeaderXml = `<Row ss:Height="24">${clientHeaders
    .map((h) => xmlCell("TableHeader", "String", h))
    .join("")}</Row>`;

  const clientRowsXml = clientGroups
    .map(
      (c, idx) =>
        `<Row ss:Height="19">${[
          xmlCell("DataCell", "Number", idx + 1),
          xmlCell("DataCell", "String", spreadsheetText(c.clientName)),
          xmlCell(
            "DataCell",
            "String",
            c.contactPerson ? spreadsheetText(c.contactPerson) : "-",
          ),
          xmlCell("DataCell", "String", c.email ? spreadsheetText(c.email) : "-"),
          xmlCell("DataCell", "String", c.phone ? spreadsheetText(c.phone) : "-"),
          xmlCell("DaysOverdueCell", "Number", c.invoicesCount),
          xmlCell("CodeCell", "String", spreadsheetText(c.invoiceCodes.join(", "))),
          xmlCell("DataCell", "String", spreadsheetText(c.oldestDueDate)),
          xmlCell("DaysOverdueCell", "Number", c.maxDaysOverdue),
          xmlCell("DataCell", "String", spreadsheetText(c.agingBucket)),
          xmlCell("DataCell", "String", spreadsheetText(c.currency)),
          xmlCell("CurrencyCell", "Number", centsToDecimalString(c.totalBilledCents)),
          xmlCell("CurrencyCell", "Number", centsToDecimalString(c.totalPaidCents)),
          xmlCell(
            "OverdueCurrencyCell",
            "Number",
            centsToDecimalString(c.totalOverdueCents),
          ),
        ].join("")}</Row>`,
    )
    .join("\n        ");

  const grandBilled = clientGroups.reduce((s, c) => s + c.totalBilledCents, 0);
  const grandPaid = clientGroups.reduce((s, c) => s + c.totalPaidCents, 0);
  const grandOverdue = clientGroups.reduce(
    (s, c) => s + c.totalOverdueCents,
    0,
  );
  const totalInvoicesCount = clientGroups.reduce(
    (s, c) => s + c.invoicesCount,
    0,
  );
  const emptyTotal = xmlCell("TotalRowLabel", "String");
  const clientTotalXml =
    clientGroups.length > 0
      ? `<Row ss:Height="22">${[
          xmlCell("TotalRowLabel", "String", "TOTAL"),
          xmlCell(
            "TotalRowLabel",
            "String",
            `${clientGroups.length} Delinquent Clients`,
          ),
          emptyTotal,
          emptyTotal,
          emptyTotal,
          xmlCell("TotalRowLabel", "Number", totalInvoicesCount),
          emptyTotal,
          emptyTotal,
          emptyTotal,
          emptyTotal,
          xmlCell("TotalRowLabel", "String", currency),
          xmlCell("TotalRowAmount", "Number", centsToDecimalString(grandBilled)),
          xmlCell("TotalRowAmount", "Number", centsToDecimalString(grandPaid)),
          xmlCell("TotalRowAmount", "Number", centsToDecimalString(grandOverdue)),
        ].join("")}</Row>`
      : "";

  const sheet2Xml = [
    `  <Worksheet ss:Name="Client Consolidation">`,
    `    <Table>`,
    ...CLIENT_SHEET_COLS.map(
      (width, i) => `      <Column ss:Index="${i + 1}" ss:Width="${width}"/>`,
    ),
    `      ${clientHeaderXml}`,
    `      ${clientRowsXml}`,
    `      ${clientTotalXml}`,
    `    </Table>`,
    `  </Worksheet>`,
  ].join("\n");

  return sheet1Workbook.replace("</Workbook>", () => `${sheet2Xml}\n</Workbook>`);
}

export function generateInvoicesExcelWorkbook(
  invoices: InvoiceWithClient[],
  options?: {
    referenceDate?: Date;
    sheetName?: string;
    includeSummaryRow?: boolean;
  },
): string {
  const csv = generateInvoicesCsv(invoices, {
    referenceDate: options?.referenceDate,
    includeSummaryRow: options?.includeSummaryRow ?? true,
  });
  return convertCsvToExcelWorkbook(csv, {
    sheetName: options?.sheetName || "Invoices Register",
  });
}

export function generateExpensesCsv(
  items: ExpenseItem[],
  invoiceMap: Map<string, InvoiceWithClient>,
): string {
  const headers = [
    "Date",
    "Merchant",
    "Description",
    "Category",
    "Linked Invoice",
    "Currency",
    "Amount",
    "Tax Deductible",
    "Receipt Attached",
    "Receipt File",
  ];

  const rows = items.map((item) => {
    const hasReceipt = Boolean(item.attachments && item.attachments.length > 0);
    const receiptFiles = (item.attachments ?? [])
      .map((attachment) => attachment.originalName)
      .filter(Boolean)
      .join("; ");
    const linked = item.invoiceId ? invoiceMap.get(item.invoiceId) : undefined;
    const linkedLabel = linked ? `${linked.code} (${linked.clientName})` : "";

    return csvRow([
      item.incurredAt || "",
      item.merchant,
      item.description || "",
      item.category,
      linkedLabel,
      item.currency,
      centsToDecimalString(item.amountCents),
      item.deductible ? "Yes" : "No",
      hasReceipt ? "Yes" : "No",
      receiptFiles,
    ]);
  });

  const currencies = [...new Set(items.map((item) => item.currency))];
  for (const currency of currencies) {
    const currencyItems = items.filter((item) => item.currency === currency);
    const totalCents = currencyItems.reduce(
      (sum, item) => sum + item.amountCents,
      0,
    );
    const deductibleCents = currencyItems
      .filter((item) => item.deductible)
      .reduce((sum, item) => sum + item.amountCents, 0);
    const receiptCount = currencyItems.filter(
      (item) => (item.attachments?.length ?? 0) > 0,
    ).length;

    rows.push(
      csvRow([
        "TOTALS",
        `${currencyItems.length} ${currencyItems.length === 1 ? "expense" : "expenses"}`,
        `Deductible: ${centsToDecimalString(deductibleCents)} ${currency}`,
        "",
        "",
        currency,
        centsToDecimalString(totalCents),
        "",
        `${receiptCount} with receipts`,
        "",
      ]),
    );
  }

  return [headers.map(escapeCsvField).join(","), ...rows].join("\r\n");
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const normalizedName = filename.toLowerCase().endsWith(".csv")
    ? filename
    : `${filename}.csv`;
  downloadBlobFile(normalizedName, csvContent, "text/csv;charset=utf-8;");
}

export function downloadExcelFile(filename: string, workbookXml: string): void {
  const normalizedName = filename.toLowerCase().endsWith(".xls")
    ? filename
    : `${filename.replace(/\.csv$/i, "")}.xls`;
  downloadBlobFile(
    normalizedName,
    workbookXml,
    "application/vnd.ms-excel;charset=utf-8;",
  );
}
