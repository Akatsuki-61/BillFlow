/**
 * Statement PDF Export IPC Controller (`electron/ipc/statements.ts`)
 *
 * Generates and exports A4 print-ready Client and Vendor Account Statement PDFs
 * using a two-column CV / Executive Profile layout (dark profile sidebar with
 * contact, bank/payment details, notes, and issuer info + white main ledger
 * column with KPI cards, currency totals, work orders/invoices, and payouts).
 */
import { dialog } from "electron";
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { clients, vendors } from "../db/schema";
import { atomicWrite } from "../managed-files";
import { printLocalPdf } from "../pdf-generator";
import { escapeHtml } from "../pdf-templates/helpers";
import { ipcMain } from "../security";
import { captureWorkspace } from "../workspace-session";
import { recordId } from "../workflow-validation";
import { localDateKey } from "../../src/lib/visual-metrics";
import { listInvoicesWithClient } from "./invoices";
import { listWorkOrders } from "./workOrders";
import { getOrCreateSettings } from "./settings";
import { AppError, formatError } from "./errors";

/** Normalized ledger row shared by both Client invoices and Vendor work orders. */
type StatementRow = {
  code: string;
  date: string;
  description: string;
  currency: string;
  amount: number;
  paid: number;
  balance: number;
  payments: Array<{ date: string; amount: number; reference?: string }>;
};

/** Optional recipient & issuer profile metadata rendered in the CV-style sidebar. */
export type StatementProfile = {
  subtitle?: string | null;
  email?: string | null;
  phone?: string | null;
  billingAddress?: string | null;
  paymentDetails?: string | null;
  notes?: string | null;
  photoData?: string | null;
  status?: string | null;
  businessTitle?: string | null;
  businessEmail?: string | null;
  businessPhone?: string | null;
  businessAddress?: string | null;
};

type StatementColumn = {
  label: string;
  kind?: "reference" | "wrap" | "number";
};

/** Formats minor-unit integer cents into a 2-decimal tabular display string. */
const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** Derives a 2-letter monogram fallback when no vendor/client avatar photo is saved. */
const initialsOf = (name: string) => {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "BF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

/**
 * Renders the self-contained HTML document for a Client or Vendor Statement PDF.
 * Aggregates per-currency totals, validates embedded avatar images, and outputs
 * a two-column CV-style sidebar + structured ledger tables.
 */
export function statementHtml(
  recipient: string,
  business: string,
  kind: "Client" | "Vendor",
  records: StatementRow[],
  profile?: StatementProfile,
) {
  const totals = new Map<
    string,
    { amount: number; paid: number; balance: number }
  >();
  for (const record of records) {
    const total = totals.get(record.currency) ?? {
      amount: 0,
      paid: 0,
      balance: 0,
    };
    total.amount += record.amount;
    total.paid += record.paid;
    total.balance += record.balance;
    totals.set(record.currency, total);
  }
  const heading = kind === "Client" ? "Invoices" : "Work orders";
  const paymentHeading =
    kind === "Client" ? "Payments received" : "Payouts recorded";
  const table = (
    columns: StatementColumn[],
    rows: string[][],
  ) => {
    if (!rows.length) return '<p class="empty">No records yet.</p>';
    const headingRow = columns.map(({ label, kind }) =>
      `<th scope="col"${kind === "number" ? ' class="number"' : ""}>${escapeHtml(label)}</th>`,
    ).join("");
    const bodyRows = rows.map((row) => {
      const cells = row.map((cell, index) => {
        const kind = columns[index].kind;
        const value = escapeHtml(cell);
        if (kind === "number")
          return `<td class="number"><span>${value.replaceAll(",", ",<wbr>")}</span></td>`;
        if (kind === "reference")
          return `<td class="reference"><span>${value}</span></td>`;
        return kind === "wrap" ? `<td class="wrap">${value}</td>` : `<td>${value}</td>`;
      }).join("");
      return `<tr>${cells}</tr>`;
    }).join("");
    return `<table><thead><tr>${headingRow}</tr></thead><tbody>${bodyRows}</tbody></table>`;
  };
  const ordered = [...records].sort(
    (a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code),
  );
  const sortedTotals = [...totals.entries()].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const validPhoto =
    profile?.photoData &&
    /^data:image\/(?:png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(
      profile.photoData,
    )
      ? profile.photoData
      : null;
  const allSettled =
    records.length > 0 && records.every((r) => r.balance === 0);
  const badgeText =
    records.length > 0
      ? allSettled
        ? "SETTLED"
        : "ACTIVE"
      : profile?.status === "PAID"
        ? "PAID"
        : "PROFILE";
  const badgeClass =
    badgeText === "SETTLED" || badgeText === "PAID"
      ? "cv-badge cv-badge--paid"
      : "cv-badge";
  const currencyCounts = new Map<string, number>();
  for (const record of records) {
    currencyCounts.set(
      record.currency,
      (currencyCounts.get(record.currency) ?? 0) + 1,
    );
  }
  const primarySummary = [...sortedTotals].sort((a, b) => {
    const countDiff =
      (currencyCounts.get(b[0]) ?? 0) - (currencyCounts.get(a[0]) ?? 0);
    if (countDiff !== 0) return countDiff;
    const amountDiff = b[1].amount - a[1].amount;
    if (amountDiff !== 0) return amountDiff;
    return a[0].localeCompare(b[0]);
  })[0];
  const asOf = localDateKey();

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${kind} statement</title>
    <style>
      *{box-sizing:border-box}
      @page{size:A4;margin:0}
      html,body{margin:0;padding:0;min-height:100%;background:#ffffff;color:#0f172a;font:9.5pt/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,system-ui,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .cv-page{display:grid;grid-template-columns:215px minmax(0,1fr);min-height:297mm;width:100%}
      .cv-sidebar{background:#0f172a;color:#e2e8f0;padding:28px 20px 24px;display:flex;flex-direction:column;gap:20px;border-right:3px solid #14b8a6}
      .cv-profile{text-align:left;padding-bottom:18px;border-bottom:1px solid rgba(148,163,184,.22)}
      .cv-avatar{width:64px;height:64px;border-radius:16px;background:linear-gradient(135deg,#0d9488,#0f766e);color:#ffffff;font-size:20pt;font-weight:700;letter-spacing:.03em;display:flex;align-items:center;justify-content:center;overflow:hidden;margin-bottom:12px;border:2px solid rgba(20,184,166,.55)}
      .cv-avatar img{width:100%;height:100%;object-fit:cover;display:block}
      .cv-name{margin:0;font-size:15pt;font-weight:700;line-height:1.2;color:#ffffff;overflow-wrap:anywhere}
      .cv-role{margin:4px 0 10px;font-size:9pt;color:#5eead4;font-weight:500;overflow-wrap:anywhere}
      .cv-badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:7.5pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;background:rgba(245,158,11,.18);color:#fcd34d;border:1px solid rgba(245,158,11,.35)}
      .cv-badge--paid{background:rgba(16,185,129,.18);color:#6ee7b7;border-color:rgba(16,185,129,.4)}
      .cv-side-section{display:flex;flex-direction:column;gap:6px}
      .cv-side-title{margin:0;font-size:7.5pt;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#94a3b8}
      .cv-side-item{margin:0;font-size:8.5pt;color:#e2e8f0;overflow-wrap:anywhere;line-height:1.4}
      .cv-side-label{display:block;font-size:7pt;text-transform:uppercase;letter-spacing:.06em;color:#64748b;margin-bottom:1px}
      .cv-bank-box{background:rgba(255,255,255,.06);border:1px solid rgba(148,163,184,.2);border-radius:8px;padding:8px 10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:7.8pt;line-height:1.45;color:#f1f5f9;white-space:pre-line;overflow-wrap:anywhere}
      .cv-side-footer{margin-top:auto;padding-top:16px;border-top:1px solid rgba(148,163,184,.22)}
      .cv-main{padding:28px 26px 26px;background:#ffffff;display:flex;flex-direction:column;gap:18px;min-width:0}
      .cv-header{display:flex;justify-content:space-between;align-items:flex-end;gap:14px;padding-bottom:14px;border-bottom:2px solid #0f172a}
      .cv-eyebrow{margin:0 0 3px;font-size:7.5pt;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:#0d9488}
      h1{font-size:21pt;font-weight:800;margin:0;line-height:1.1;color:#0f172a;letter-spacing:-.02em}
      .cv-meta{text-align:right;font-size:8.5pt;color:#475569;line-height:1.45;white-space:nowrap}
      .cv-meta strong{color:#0f172a}
      .cv-kpis{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
      .cv-kpi{background:#f8fafc;border:1px solid #e2e8f0;border-top:3px solid #0f172a;border-radius:8px;padding:10px 12px}
      .cv-kpi--paid{border-top-color:#10b981}
      .cv-kpi--due{border-top-color:#f59e0b}
      .cv-kpi-label{margin:0 0 3px;font-size:7.5pt;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:#64748b}
      .cv-kpi-value{margin:0;font-size:12pt;font-weight:800;color:#0f172a;font-variant-numeric:tabular-nums}
      .cv-kpi--paid .cv-kpi-value{color:#047857}
      .cv-kpi--due .cv-kpi-value{color:#b45309}
      .cv-section{display:flex;flex-direction:column;gap:8px}
      h2{font-size:10pt;font-weight:700;text-transform:uppercase;letter-spacing:.09em;color:#0f172a;margin:0;padding-bottom:5px;border-bottom:1px solid #e2e8f0;display:flex;align-items:center;gap:8px;break-after:avoid}
      h2::before{content:"";display:inline-block;width:8px;height:8px;border-radius:2px;background:#14b8a6;flex-shrink:0}
      p{margin:3px 0;color:#475569;overflow-wrap:anywhere}
      table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:8.6pt}
      thead{display:table-header-group}
      tr{break-inside:avoid}
      th,td{padding:6px 7px;text-align:left;vertical-align:top;border-bottom:1px solid #e2e8f0;white-space:nowrap}
      th{background:#f1f5f9;color:#0f172a;font-size:7.8pt;font-weight:700;text-transform:uppercase;letter-spacing:.04em}
      .number{text-align:right}
      td.reference>span,td.number>span{display:inline-block;inline-size:max-content;white-space:normal}
      td.reference>span{max-inline-size:17ch;overflow-wrap:anywhere}
      td.number>span{max-inline-size:13ch}
      td.wrap{white-space:normal;overflow-wrap:anywhere}
      .empty{font-style:italic;color:#94a3b8;font-size:8.8pt;padding:6px 0}
    </style></head><body>
    <div class="cv-page">
      <aside class="cv-sidebar">
        <div class="cv-profile">
          <div class="cv-avatar">${validPhoto ? `<img src="${validPhoto}" alt="" />` : escapeHtml(initialsOf(recipient))}</div>
          <p class="cv-name">${escapeHtml(recipient)}</p>
          ${profile?.subtitle ? `<p class="cv-role">${escapeHtml(profile.subtitle)}</p>` : `<p class="cv-role">${kind === "Vendor" ? "External Contractor" : "Client Account"}</p>`}
          <span class="${badgeClass}">${badgeText}</span>
        </div>

        <div class="cv-side-section">
          <h3 class="cv-side-title">Contact Details</h3>
          ${profile?.email ? `<p class="cv-side-item"><span class="cv-side-label">Email</span>${escapeHtml(profile.email)}</p>` : ""}
          ${profile?.phone ? `<p class="cv-side-item"><span class="cv-side-label">Phone / WhatsApp</span>${escapeHtml(profile.phone)}</p>` : ""}
          ${profile?.billingAddress ? `<p class="cv-side-item"><span class="cv-side-label">Address</span>${escapeHtml(profile.billingAddress)}</p>` : ""}
          ${!profile?.email && !profile?.phone && !profile?.billingAddress ? '<p class="cv-side-item" style="color:#64748b;font-style:italic">No contact details saved.</p>' : ""}
        </div>

        ${
          profile?.paymentDetails
            ? `<div class="cv-side-section">
                <h3 class="cv-side-title">Payment / Bank Details</h3>
                <div class="cv-bank-box">${escapeHtml(profile.paymentDetails)}</div>
              </div>`
            : ""
        }

        ${
          profile?.notes
            ? `<div class="cv-side-section">
                <h3 class="cv-side-title">Profile Notes</h3>
                <p class="cv-side-item">${escapeHtml(profile.notes)}</p>
              </div>`
            : ""
        }

        <div class="cv-side-footer">
          <h3 class="cv-side-title">Issued By</h3>
          <p class="cv-side-item" style="font-weight:700;color:#ffffff;margin-top:4px">${escapeHtml(business || "BillFlow")}</p>
          ${profile?.businessTitle ? `<p class="cv-side-item" style="color:#94a3b8">${escapeHtml(profile.businessTitle)}</p>` : ""}
          ${profile?.businessEmail ? `<p class="cv-side-item">${escapeHtml(profile.businessEmail)}</p>` : ""}
          ${profile?.businessPhone ? `<p class="cv-side-item">${escapeHtml(profile.businessPhone)}</p>` : ""}
          ${profile?.businessAddress ? `<p class="cv-side-item">${escapeHtml(profile.businessAddress)}</p>` : ""}
        </div>
      </aside>

      <main class="cv-main">
        <header class="cv-header">
          <div>
            <p class="cv-eyebrow">${kind === "Vendor" ? "Vendor Profile &amp; Account Statement" : "Client Account Statement"}</p>
            <h1>${kind} Statement</h1>
          </div>
          <div class="cv-meta">
            <div>As of <strong>${asOf}</strong></div>
            <div><strong>${records.length}</strong> ${kind === "Vendor" ? (records.length === 1 ? "Project" : "Projects") : records.length === 1 ? "Invoice" : "Invoices"}</div>
          </div>
        </header>

        ${
          primarySummary
            ? `<section class="cv-kpis">
                <div class="cv-kpi">
                  <p class="cv-kpi-label">${kind === "Client" ? "Total Invoiced" : "Total Agreed"} (${escapeHtml(primarySummary[0])})</p>
                  <p class="cv-kpi-value">${money(primarySummary[1].amount)}</p>
                </div>
                <div class="cv-kpi cv-kpi--paid">
                  <p class="cv-kpi-label">Paid / Advance (${escapeHtml(primarySummary[0])})</p>
                  <p class="cv-kpi-value">${money(primarySummary[1].paid)}</p>
                </div>
                <div class="cv-kpi cv-kpi--due">
                  <p class="cv-kpi-label">Outstanding (${escapeHtml(primarySummary[0])})</p>
                  <p class="cv-kpi-value">${money(primarySummary[1].balance)}</p>
                </div>
              </section>`
            : ""
        }

        <section class="cv-section">
          <h2>Balances by currency</h2>
          ${table(
            [
              { label: "Currency" },
              { label: kind === "Client" ? "Invoiced" : "Agreed fees", kind: "number" },
              { label: "Paid", kind: "number" },
              { label: "Outstanding", kind: "number" },
            ],
            sortedTotals.map(([currency, total]) => [
              currency,
              money(total.amount),
              money(total.paid),
              money(total.balance),
            ]),
          )}
        </section>

        <section class="cv-section">
          <h2>${heading}</h2>
          ${table(
            [
              { label: "Reference", kind: "reference" },
              { label: kind === "Client" ? "Issue date" : "Payout due" },
              { label: "Description", kind: "wrap" },
              { label: "Currency" },
              { label: "Amount", kind: "number" },
              { label: "Paid", kind: "number" },
              { label: "Balance", kind: "number" },
            ],
            ordered.map((r) => [
              r.code,
              r.date,
              r.description,
              r.currency,
              money(r.amount),
              money(r.paid),
              money(r.balance),
            ]),
          )}
        </section>

        <section class="cv-section">
          <h2>${paymentHeading}</h2>
          ${table(
            [
              { label: "Reference", kind: "reference" },
              { label: "Payment date" },
              { label: "Payment reference", kind: "wrap" },
              { label: "Currency" },
              { label: "Amount", kind: "number" },
            ],
            ordered.flatMap((record) =>
              record.payments.map((p) => [
                record.code,
                p.date,
                p.reference || "",
                record.currency,
                money(p.amount),
              ]),
            ),
          )}
        </section>
      </main>
    </div>
    </body></html>`;
}

/**
 * Loads the Client or Vendor profile + ledger records transactionally from SQLite,
 * prompts the user for a destination path, prints the CV-style HTML to an A4 PDF
 * with zero outer margin (so the sidebar bleeds edge-to-edge), and writes atomically.
 */
async function exportStatement(kind: "Client" | "Vendor", input: string) {
  const id = recordId.parse(input);
  const workspace = captureWorkspace();
  const { name, rows, business, profile } = getDb().transaction((tx) => {
    const settings = getOrCreateSettings();
    const business = settings.businessName;
    if (kind === "Client") {
      const client = tx.select().from(clients).where(eq(clients.id, id)).get();
      if (!client || client.trashedAt)
        throw new AppError("NOT_FOUND", "Client not found.");
      const rows = listInvoicesWithClient(id)
        .filter((i) => i.status !== "DRAFT")
        .map((i): StatementRow => ({
          code: i.code,
          date: i.issueDate.slice(0, 10),
          description: i.title || "",
          currency: i.currency,
          amount: i.amountCents,
          paid: i.paidCents,
          balance: Math.max(0, i.amountCents - i.paidCents),
          payments: (i.payments ?? [])
            .filter((p) => !p.correction)
            .map((p) => ({
              date: p.receivedAt.slice(0, 10),
              amount: p.amountCents,
              reference: p.reference,
            })),
        }));
      return {
        name: client.name,
        rows,
        business,
        profile: {
          subtitle: client.category,
          email: client.email,
          phone: client.phone || client.whatsappPhone,
          billingAddress: client.billingAddress,
          notes: client.relationshipNotes,
          photoData: client.photoData,
          businessTitle: settings.professionalTitle,
          businessEmail: settings.email,
          businessPhone: settings.phone,
          businessAddress: settings.address,
        } satisfies StatementProfile,
      };
    }
    const vendor = tx.select().from(vendors).where(eq(vendors.id, id)).get();
    if (!vendor || vendor.trashedAt)
      throw new AppError("NOT_FOUND", "Vendor not found.");
    const rows = listWorkOrders({ vendorId: id }).map(
      (order): StatementRow => ({
        code: `VND-INV-${order.id.slice(-8).toUpperCase()}`,
        date: order.payoutDueDate || order.dueDate || "—",
        description: order.scope || order.taskTitle || "",
        currency: order.currency,
        amount: order.feeCents,
        paid: order.payoutAmountCents ?? 0,
        balance: order.remainingPayoutCents ?? order.feeCents,
        payments: (order.payouts ?? [])
          .filter((p) => !p.voidedAt)
          .map((p) => ({ date: p.paidAt.slice(0, 10), amount: p.amountCents })),
      }),
    );
    return {
      name: vendor.name,
      rows,
      business,
      profile: {
        subtitle: vendor.service,
        email: vendor.email,
        phone: vendor.phone,
        billingAddress: vendor.billingAddress,
        paymentDetails: vendor.paymentDetails,
        notes: vendor.notes,
        photoData: vendor.photoData,
        status: vendor.status,
        businessTitle: settings.professionalTitle,
        businessEmail: settings.email,
        businessPhone: settings.phone,
        businessAddress: settings.address,
      } satisfies StatementProfile,
    };
  });

  const result = await dialog.showSaveDialog({
    title: `Save ${kind} Statement`,
    defaultPath: `${kind}-Statement-${name.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 70)}.pdf`,
    filters: [{ name: "PDF Documents", extensions: ["pdf"] }],
  });
  workspace.assertCurrent();
  if (result.canceled || !result.filePath)
    return { success: false, canceled: true };
  const pdf = await printLocalPdf(
    statementHtml(name, business, kind, rows, profile),
    0,
  );
  workspace.assertCurrent();
  atomicWrite(result.filePath, pdf);
  return { success: true, filePath: result.filePath };
}

/** Registers `clients:statement` and `vendors:statement` IPC handlers on main. */
export function registerStatementHandlers() {
  for (const [channel, kind] of [
    ["clients:statement", "Client"],
    ["vendors:statement", "Vendor"],
  ] as const) {
    ipcMain.handle(channel, async (_event, id: string) => {
      try {
        return await exportStatement(kind, id);
      } catch (error) {
        throw formatError(error);
      }
    });
  }
}
