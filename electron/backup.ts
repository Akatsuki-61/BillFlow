import {
  MAX_BACKUP_BYTES,
  MAX_BACKUP_ATTACHMENT_BYTES,
  MAX_BACKUP_ROWS_PER_TABLE,
} from "../src/lib/backup-limits";
import { reclaimUnreferencedReceipts } from "./receipt-cleanup";
import { validateInvoiceAmounts } from "../src/lib/invoice-math";
import Database from "better-sqlite3";
import fs from "fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { writeBackupArchive } from "./backup-archive";
import { createHash } from "crypto";
import { getTableColumns, eq } from "drizzle-orm";
import {
  imageDataSchema,
  invoiceWorkflowStage,
  onlinePaymentUrl,
  payableItemSchema,
  payableVendorSchema,
  newCalendarEventSchema,
  newRecurringRuleSchema,
  quoteStatusSchema,
  recurringLineItemSchema,
  updateSettingsSchema,
} from "./validation";
import { payableAmount } from "../src/lib/payable-math";
import { z } from "zod";
import {
  getDb,
  getSqlite,
  migrateDatabase,
  getDatabasePath,
  getRootDb,
  getActiveProfileId,
} from "./db";
import { assertWorkspaceIntegrity } from "./db/integrity";
import {
  userProfiles,
  clients,
  invoices,
  settings,
  catalogItems,
  vendors,
} from "./db/schema";
import type { ExportDataPayload } from "../src/types/settings";
import { getOrCreateSettings } from "./ipc/settings";
import {
  managedAttachmentPath,
  MAX_RECEIPT_BYTES,
  receiptFormat,
  publishManagedAttachment,
} from "./managed-files";
import {
  createTaskSchema,
  deliveryLink,
  currencySchema,
  taskStatus,
} from "./workflow-validation";

// Parent-first order; deleting uses the reverse order.
export const backupTables = [
  "settings",
  "clients",
  "vendors",
  "catalog_items",
  "catalog_services",
  "invoices",
  "invoice_items",
  "invoice_payments",
  "invoice_payment_corrections",
  "tasks",
  "calendar_events",
  "subtasks",
  "task_history",
  "expenses",
  "work_orders",
  "vendor_payouts",
  "attachments",
  "invoice_pdf_exports",
  "work_order_pdf_exports",
  "task_time_slots",
  "workspace_activity",
  "recurring_rules",
  "quotes",
  "quote_items",
] as const;
type Row = Record<string, string | number | null>;
const backupSchema = z
  .object({
    version: z.literal("2"),
    exportedAt: z.string().datetime(),
    settings: z.unknown(),
    clients: z.array(z.unknown()).max(MAX_BACKUP_ROWS_PER_TABLE),
    invoices: z.array(z.unknown()).max(MAX_BACKUP_ROWS_PER_TABLE),
    catalogItems: z
      .array(z.unknown())
      .max(MAX_BACKUP_ROWS_PER_TABLE)
      .optional(),
    vendors: z.array(z.unknown()).max(MAX_BACKUP_ROWS_PER_TABLE).optional(),
    records: z.record(
      z.string(),
      z
        .array(
          z.record(
            z.string(),
            z.union([
              z.string(),
              z
                .number()
                .finite()
                .min(-Number.MAX_SAFE_INTEGER)
                .max(Number.MAX_SAFE_INTEGER),
              z.null(),
            ]),
          ),
        )
        .max(50000),
    ),
    files: z
      .array(
        z
          .object({
            storedName: z.string(),
            sha256: z.string().regex(/^[a-f0-9]{64}$/),
            base64: z.string().max(Math.ceil((MAX_RECEIPT_BYTES * 4) / 3) + 4),
          })
          .strict(),
      )
      .max(5000),
  })
  .strict();

function readBackupAttachment(row: Row) {
  const file = managedAttachmentPath(String(row.stored_name));
  if (fs.statSync(file).size > MAX_RECEIPT_BYTES)
    throw new Error("Receipt exceeds 20 MiB.");
  const bytes = fs.readFileSync(file);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== row.sha256 || bytes.length !== row.size_bytes)
    throw new Error(`Receipt integrity check failed: ${row.original_name}`);
  return bytes;
}
export function exportWorkspace(options?: { metadataOnly: boolean }): ExportDataPayload {
  getOrCreateSettings();
  const sqlite = getSqlite();
  return sqlite.transaction(() => {
    const records: Record<string, Row[]> = {};
    for (const table of backupTables)
      records[table] = sqlite
        .prepare(`SELECT * FROM "${table}"`)
        .all() as Row[];
    // PDF output and local rolling backup settings are machine-local artifacts.
    records.invoice_pdf_exports = [];
    records.work_order_pdf_exports = [];
    records.settings = (records.settings || []).map((row) => ({
      ...row,
      pdf_export_directory: null,
      digest_last_sent_date: null,
      rolling_backup_directory: null,
      rolling_backup_last_at: null,
    }));
    const unique = [
      ...new Map(
        records.attachments.map((row) => [row.stored_name, row]),
      ).values(),
    ];
    if (
      !options?.metadataOnly && unique.reduce((sum, row) => sum + Number(row.size_bytes), 0) >
      MAX_BACKUP_ATTACHMENT_BYTES
    )
      throw new Error(
        "Workspace receipts exceed the 100 MiB backup limit. Archive unnecessary receipts before exporting.",
      );
    const files = options?.metadataOnly ? [] : unique.map((row) => ({
      storedName: String(row.stored_name),
      sha256: String(row.sha256),
      base64: readBackupAttachment(row).toString("base64"),
    }));
    const currentSettings = getOrCreateSettings();
    const payload = {
      version: "2",
      exportedAt: new Date().toISOString(),
      settings: {
        ...currentSettings,
        pdfExportDirectory: null,
        digestLastSentDate: null,
        rollingBackupDirectory: null,
        rollingBackupLastAt: null,
      },
      clients: getDb().select().from(clients).all(),
      invoices: getDb().select().from(invoices).all(),
      catalogItems: getDb().select().from(catalogItems).all(),
      vendors: getDb().select().from(vendors).all(),
      records,
      files,
    };
    assertBackupBudget(payload);
    return payload;
  })();
}

function validateRows(database: Database.Database, table: string, rows: Row[]) {
  const columns = database
    .prepare(`PRAGMA table_info("${table}")`)
    .all() as Array<{ name: string; type: string; notnull: number }>;
  for (const row of rows) {
    if (
      Object.keys(row).length !== columns.length ||
      columns.some((c) => !(c.name in row))
    )
      throw new Error(`Backup has missing or unexpected ${table} fields.`);
    for (const c of columns) {
      const value = row[c.name];
      if (value === null) {
        if (c.notnull) throw new Error(`Missing ${table}.${c.name}`);
        continue;
      }
      if (
        c.type === "INTEGER" &&
        c.name !== "default_tax_rate" &&
        (typeof value !== "number" || !Number.isSafeInteger(value))
      )
        throw new Error(`Invalid integer ${table}.${c.name}`);
      if (c.type === "TEXT" && typeof value !== "string")
        throw new Error(`Invalid text ${table}.${c.name}`);
      if (c.name.endsWith("cents") && (typeof value !== "number" || value < 0))
        throw new Error(`Invalid amount ${table}.${c.name}`);
    }
    if (row.currency) currencySchema.parse(row.currency);
    if (table === "settings") {
      for (const boolCol of ["digest_enabled", "rolling_backup_enabled"]) {
        if (![0, 1].includes(Number(row[boolCol])))
          throw new Error(`Invalid boolean settings.${boolCol}`);
      }
      const fields = Object.fromEntries(
        Object.entries(getTableColumns(settings))
          .filter(([key]) => key !== "id" && key !== "updatedAt")
          .map(([key, column]) => [
            key,
            key === "digestEnabled" || key === "rollingBackupEnabled"
              ? Boolean(row[column.name])
              : row[column.name],
          ]),
      );
      updateSettingsSchema.parse(fields);
    }
    for (const [field, value] of Object.entries(row)) {
      if (
        value !== null &&
        (field.endsWith("_at") || field === "active_since") &&
        !Number.isFinite(Date.parse(String(value)))
      )
        throw new Error(`Invalid timestamp ${table}.${field}`);
    }
    if ("photo_data" in row) imageDataSchema.parse(row.photo_data);
    if (table === "work_orders") {
      onlinePaymentUrl.parse(row.paypal_url);
      onlinePaymentUrl.parse(row.stripe_url);
      if (row.vendor_snapshot !== undefined && row.vendor_snapshot !== null)
        payableVendorSchema.parse(JSON.parse(String(row.vendor_snapshot)));
      if (row.items !== undefined && row.items !== null) {
        const items = z
          .array(payableItemSchema)
          .min(1)
          .max(500)
          .parse(JSON.parse(String(row.items)));
        if (payableAmount(items, Number(row.discount_cents)) !== row.fee_cents)
          throw new Error("An itemized payable has an inconsistent total.");
      } else if (row.discount_cents) {
        throw new Error("A payable discount requires line items.");
      }
    }
    if (row.delivery_url) deliveryLink.parse(row.delivery_url);
    if (table === "invoices") {
      invoiceWorkflowStage.nullable().optional().parse(row.workflow_stage);
      onlinePaymentUrl.parse(row.payment_url);
      z.enum(["DRAFT", "UNPAID", "PAID", "OVERDUE", "ADVANCE_PAID"]).parse(
        row.status,
      );
      if (row.client_snapshot)
        z.object({ name: z.string().min(1) })
          .passthrough()
          .parse(JSON.parse(String(row.client_snapshot)));
      if (row.client_id === null && !row.client_snapshot)
        throw new Error("Temporary invoice client snapshot is missing.");
      if (Number(row.advance_cents) > Number(row.amount_cents))
        throw new Error("Advance exceeds invoice total.");
      if (row.tracking_choice !== null)
        z.enum(["yes", "no"]).parse(row.tracking_choice);
    }
    if (table === "tasks") {
      createTaskSchema.parse({
        id: row.id,
        title: row.title,
        description: row.description,
        status: row.status,
        priority: row.priority,
        category: row.category,
        assignee: JSON.parse(String(row.assignee)),
        dueDate: row.due_date,
        subtasks: [],
        deliveryUrl: row.delivery_url,
        currency: row.currency,
        outsourceBudgetCents: row.outsource_budget ?? undefined,
      });
      if (
        Number(row.active_milliseconds) < 0 ||
        (row.status === "in-progress" && row.deleted_at === null) !==
          (row.active_since !== null)
      )
        throw new Error("Invalid task working-time state.");
    }
    if (table === "calendar_events") {
      newCalendarEventSchema.parse({
        id: row.id,
        title: row.title,
        description: row.description,
        startDate: row.start_date,
        endDate: row.end_date,
        startTime: row.start_time,
        endTime: row.end_time,
        isAllDay: Boolean(row.is_all_day),
        category: row.category,
        color: row.color,
        clientId: row.client_id,
        clientName: row.client_name,
        taskId: row.task_id,
        taskTitle: row.task_title,
        location: row.location,
      });
      if (![0, 1].includes(Number(row.is_all_day)))
        throw new Error("Invalid calendar all-day value.");
    }
    if (table === "task_history") {
      taskStatus.parse(row.to_status);
      if (row.from_status !== null) taskStatus.parse(row.from_status);
    }
    if (table === "task_time_slots")
      for (const value of [row.start_time, row.end_time])
        if (value !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value)))
          throw new Error("Invalid scheduled task time.");
    if (table === "subtasks" && ![0, 1].includes(Number(row.completed)))
      throw new Error("Invalid subtask completion.");
    if (table === "recurring_rules") {
      if (![0, 1].includes(Number(row.auto_export_pdf)))
        throw new Error("Invalid recurring rule auto_export_pdf value.");
      if (![0, 1].includes(Number(row.is_active)))
        throw new Error("Invalid recurring rule is_active value.");
      const parsedItems = z
        .array(recurringLineItemSchema)
        .min(1)
        .max(500)
        .parse(JSON.parse(String(row.items_json)));
      newRecurringRuleSchema.parse({
        clientId: row.client_id,
        title: row.title,
        cadence: row.cadence,
        dayOfMonth: row.day_of_month,
        currency: row.currency,
        items: parsedItems,
        discountCents: row.discount_cents,
        taxCents: row.tax_cents,
        advanceCents: row.advance_cents,
        amountCents: row.amount_cents,
        dueDays: row.due_days,
        autoStatus: row.auto_status,
        autoExportPdf: Boolean(row.auto_export_pdf),
        notes: row.notes,
        deliveryUrl: row.delivery_url,
        paymentUrl: row.payment_url,
        template: row.template,
        nextRunDate: row.next_run_date,
        isActive: Boolean(row.is_active),
      });
      validateInvoiceAmounts({
        amountCents: Number(row.amount_cents),
        discountCents: Number(row.discount_cents),
        taxCents: Number(row.tax_cents),
        advanceCents: Number(row.advance_cents),
        items: parsedItems,
      });
    }
    if (table === "quotes") {
      quoteStatusSchema.parse(row.status);
      if (row.client_id === null && !row.client_snapshot)
        throw new Error("Temporary quote client snapshot is missing.");
      if (row.client_snapshot)
        z.object({ name: z.string().min(1) })
          .passthrough()
          .parse(JSON.parse(String(row.client_snapshot)));
      if (Number(row.advance_cents) > Number(row.amount_cents))
        throw new Error("Quote advance exceeds total.");
    }
    if (table === "quote_items") {
      if (Number(row.quantity) <= 0 || Number(row.unit_price_cents) < 0)
        throw new Error("Invalid quote item amounts.");
    }
  }
}
function insertRows(database: Database.Database, table: string, rows: Row[]) {
  const columns = (
    database.prepare(`PRAGMA table_info("${table}")`).all() as Array<{
      name: string;
    }>
  ).map((c) => c.name);
  const insert = database.prepare(
    `INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(",")}) VALUES (${columns.map(() => "?").join(",")})`,
  );
  for (const row of rows) insert.run(...columns.map((c) => row[c]));
}

export function assertBackupBudget(input: ExportDataPayload) {
  const files = input.files;
  const records = input.records;
  if (
    !Array.isArray(files) ||
    files.length > 5000 ||
    !records ||
    Object.keys(records).length > backupTables.length
  )
    throw new Error("Invalid backup structure or size.");
  let decoded = 0,
    encoded = 0,
    totalRows = 0;
  for (const rows of Object.values(records)) {
    if (!Array.isArray(rows) || rows.length > MAX_BACKUP_ROWS_PER_TABLE)
      throw new Error("Backup has too many records.");
    totalRows += rows.length;
  }
  if (totalRows > 200000) throw new Error("Backup has too many records.");
  for (const file of files) {
    if (!file || typeof file.base64 !== "string")
      throw new Error("Invalid attachment bytes.");
    const length = file.base64.length;
    if (length > Math.ceil((MAX_RECEIPT_BYTES * 4) / 3) + 4)
      throw new Error("Receipt exceeds 20 MiB.");
    encoded += length;
    decoded +=
      Math.floor((length * 3) / 4) -
      (file.base64.endsWith("==") ? 2 : file.base64.endsWith("=") ? 1 : 0);
    if (decoded > MAX_BACKUP_ATTACHMENT_BYTES)
      throw new Error("Backup attachments exceed 100 MiB.");
  }
  const metadataBytes = Buffer.byteLength(
    JSON.stringify({ ...input, files: [] }),
  );
  if (metadataBytes + encoded + files.length * 512 > MAX_BACKUP_BYTES)
    throw new Error("Backup exceeds the 150 MiB restore limit.");
}

const newerFields: Partial<Record<(typeof backupTables)[number], Row>> = {
  clients: {
    archived_at: null,
    trashed_at: null,
    whatsapp_phone: null,
    relationship_notes: null,
    billing_address: null,
    photo_data: null,
  },
  vendors: {
    archived_at: null,
    trashed_at: null,
    billing_address: null,
    payment_details: null,
    photo_data: null,
  },
  catalog_items: { trashed_at: null },
  expenses: { trashed_at: null },
  quotes: { trashed_at: null },
  recurring_rules: { trashed_at: null },
  invoices: { payment_url: null, workflow_stage: null },
  settings: {
    default_delivery_url: null,
    signature_data: null,
    notification_placement: null,
    typeface: null,
    layout_density: null,
    digest_enabled: 1,
    digest_last_sent_date: null,
    rolling_backup_enabled: 0,
    rolling_backup_directory: null,
    rolling_backup_retention: 10,
    rolling_backup_interval_hours: 24,
    rolling_backup_last_at: null,
  },
  tasks: {
    board_position: null,
    deletion_token: null,
    deleted_event_ids: null,
  },
  work_orders: {
    trashed_at: null,
    created_at: null,
    items: null,
    vendor_snapshot: null,
    discount_cents: 0,
    paypal_url: null,
    stripe_url: null,
  },
};

export function workspaceCheckpointPath(encrypted: boolean) {
  const directory = path.join(path.dirname(getDatabasePath()), "backups");
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const extension = encrypted ? "bfbackup" : "billflowbak";
  return path.join(directory, `before-restore-${Date.now()}-${randomUUID()}.${extension}`);
}

const MAX_CACHED_RECEIPT_BYTES = 64 * 1024 * 1024;

interface PreparedReceiptEntry {
  read: () => Buffer;
  cachedBytes?: Buffer;
  size: number;
  sha256: string;
  mimeType: string;
}

export interface PreparedWorkspaceImport {
  payload: z.infer<typeof backupSchema>;
  mode: "replace" | "merge";
  fileCache: Map<string, PreparedReceiptEntry>;
  localPdfExportDir: string | null;
  localRollingSettings: {
    digestLastSentDate: string | null;
    rollingBackupEnabled: number;
    rollingBackupDirectory: string | null;
    rollingBackupRetention: number;
    rollingBackupIntervalHours: number;
    rollingBackupLastAt: string | null;
  };
  previewResult: {
    success: true;
    importedClients: number;
    importedInvoices: number;
  };
}

function translateIntegrityError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (/payment currency|payout currency/i.test(message)) {
    return new Error("Payment currencies do not match their owner.", {
      cause: error,
    });
  }
  if (/task invoice|task item|work order task/i.test(message)) {
    return new Error("Task and work-order source links do not match.", {
      cause: error,
    });
  }
  return error instanceof Error ? error : new Error(message);
}

function filterMergeRows(
  database: Database.Database,
  table: (typeof backupTables)[number],
  sourceRows: Row[],
  onSkip?: () => void,
): Row[] {
  if (!sourceRows.length) return sourceRows;
  const key = (
    database.prepare(`PRAGMA table_info("${table}")`).all() as Array<{
      name: string;
      pk: number;
    }>
  ).find((column) => column.pk === 1)!.name;
  const lookup = database.prepare(
    `SELECT * FROM "${table}" WHERE "${key}" = ?`,
  );
  return sourceRows.filter((row) => {
    const identity = row[key];
    const existing = lookup.get(identity) as Row | undefined;
    if (!existing) return true;
    if (
      Object.entries(row).some(
        ([column, value]) => existing[column] !== value,
      )
    )
      throw new Error(
        `Backup merge conflict in ${table} for record ${identity}.`,
      );
    onSkip?.();
    return false;
  });
}

export function prepareWorkspaceImport(
  input: ExportDataPayload,
  mode: "replace" | "merge" = "replace",
  options?: {
    readAttachment?: (name: string) => Buffer;
    previewMerge?: boolean;
  },
): PreparedWorkspaceImport {
  if (input?.version !== "2")
    throw new Error(
      "This backup predates complete workflow backups. Use the previous app version to restore it, then export a version 2 backup.",
    );
  assertBackupBudget(input);
  const currentLocalSettings = getOrCreateSettings();
  const localPdfExportDir = currentLocalSettings.pdfExportDirectory ?? null;
  const localRollingSettings = {
    digestLastSentDate: currentLocalSettings.digestLastSentDate ?? null,
    rollingBackupEnabled: currentLocalSettings.rollingBackupEnabled ? 1 : 0,
    rollingBackupDirectory: currentLocalSettings.rollingBackupDirectory ?? null,
    rollingBackupRetention: currentLocalSettings.rollingBackupRetention ?? 10,
    rollingBackupIntervalHours:
      currentLocalSettings.rollingBackupIntervalHours ?? 24,
    rollingBackupLastAt: currentLocalSettings.rollingBackupLastAt ?? null,
  };
  const payload = backupSchema.parse(input);
  for (const table of backupTables)
    for (const row of payload.records[table] ?? [])
      for (const [column, fallback] of Object.entries(newerFields[table] ?? {}))
        if (!(column in row)) row[column] = fallback;
  // Backups from before the calendar feature have no events.
  payload.records.invoice_payment_corrections ??= [];
  for (const row of payload.records.invoices || []) row.trashed_at ??= null;
  const legacyVendorDates = new Map(
    (payload.records.vendors ?? []).map((row) => [row.id, row.payout_due_date]),
  );
  for (const row of payload.records.work_orders ?? []) {
    if ("payout_due_date" in row) continue;
    const date = String(legacyVendorDates.get(row.vendor_id) ?? "").slice(
      0,
      10,
    );
    row.payout_due_date =
      /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))
        ? date
        : null;
  }
  payload.records.workspace_activity ??= [];
  payload.records.calendar_events ??= [];
  payload.records.task_time_slots ??= [];
  payload.records.work_order_pdf_exports ??= [];
  payload.records.recurring_rules ??= [];
  payload.records.quotes ??= [];
  payload.records.quote_items ??= [];
  for (const row of payload.records.vendor_payouts || [])
    row.voided_at ??= null;
  if (Array.isArray(payload.records.settings)) {
    for (const sRow of payload.records.settings) {
      if (sRow && typeof sRow === "object") {
        if (!sRow.default_invoice_template) {
          sRow.default_invoice_template = "geometric-teal";
        }
        // Ignore machine-local folders and schedule timestamps from external backups.
        sRow.pdf_export_directory = null;
        sRow.digest_last_sent_date = null;
        sRow.rolling_backup_directory = null;
        sRow.rolling_backup_last_at = null;
      }
    }
  }
  if (
    Object.keys(payload.records).length !== backupTables.length ||
    backupTables.some((t) => !Array.isArray(payload.records[t]))
  )
    throw new Error("Backup is missing required workflow tables.");
  if (
    payload.records.invoice_pdf_exports.length ||
    payload.records.work_order_pdf_exports.length
  )
    throw new Error("Backup must not restore machine-local PDF paths.");
  const sandbox = new Database(":memory:");
  const fileCache = new Map<string, PreparedReceiptEntry>();
  let cachedBytesTotal = 0;
  try {
    sandbox.pragma("foreign_keys = ON");
    migrateDatabase(sandbox);
    sandbox.transaction(() => {
      for (const table of backupTables) {
        validateRows(sandbox, table, payload.records[table]);
        insertRows(sandbox, table, payload.records[table]);
      }
    })();
    if (
      payload.records.settings.length !== 1 ||
      payload.records.settings[0].id !== "default"
    )
      throw new Error("Backup must contain the default settings record.");
    // Match the presentation counts so import confirmation cannot misrepresent the payload.
    if (
      payload.clients.length !== payload.records.clients.length ||
      payload.invoices.length !== payload.records.invoices.length ||
      (payload.catalogItems &&
        payload.catalogItems.length !== payload.records.catalog_items.length) ||
      (payload.vendors &&
        payload.vendors.length !== payload.records.vendors.length)
    )
      throw new Error("Backup record counts do not match.");
    const checkReceipt = (name: string, expectedHash: string, read: () => Buffer) => {
      managedAttachmentPath(name);
      if (fileCache.has(name)) throw new Error("Duplicate receipt in backup.");
      const bytes = read();
      const format = receiptFormat(bytes);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      if (!bytes.length || bytes.length > MAX_RECEIPT_BYTES || sha256 !== expectedHash ||
          name !== `${sha256}.${format.extension}`) {
        throw new Error("Receipt integrity check failed.");
      }
      const shouldCache = cachedBytesTotal + bytes.length <= MAX_CACHED_RECEIPT_BYTES;
      if (shouldCache) cachedBytesTotal += bytes.length;
      fileCache.set(name, {
        read,
        cachedBytes: shouldCache ? bytes : undefined,
        size: bytes.length,
        sha256,
        mimeType: format.mimeType,
      });
    };
    if (options?.readAttachment) {
      for (const row of payload.records.attachments) {
        const name = String(row.stored_name);
        if (!fileCache.has(name)) {
          checkReceipt(name, String(row.sha256), () => options.readAttachment!(name));
        }
      }
    } else {
      for (const file of payload.files) {
        if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(file.base64)) {
          throw new Error("Invalid attachment bytes.");
        }
        checkReceipt(file.storedName, file.sha256, () => Buffer.from(file.base64, "base64"));
      }
    }
    const expected = new Set(
      payload.records.attachments.map((r) => String(r.stored_name)),
    );
    if (
      expected.size !== fileCache.size ||
      [...expected].some((name) => !fileCache.has(name))
    )
      throw new Error("Backup receipt files are missing or unreferenced.");
    for (const row of payload.records.attachments) {
      const cached = fileCache.get(String(row.stored_name))!;
      if (
        cached.size !== row.size_bytes ||
        row.sha256 !== cached.sha256 ||
        row.mime_type !== cached.mimeType
      )
        throw new Error("Receipt metadata does not match its bytes.");
    }
    const validateGrouped = (
      parents: Row[],
      childRows: Row[],
      fkColumn: string,
    ) => {
      const byParent = new Map<string, Row[]>();
      for (const item of childRows) {
        const key = String(item[fkColumn] || "");
        const list = byParent.get(key) || [];
        list.push(item);
        byParent.set(key, list);
      }
      for (const parent of parents) {
        const items = byParent.get(String(parent.id || "")) || [];
        validateInvoiceAmounts({
          amountCents: Number(parent.amount_cents),
          discountCents: Number(parent.discount_cents),
          taxCents: Number(parent.tax_cents),
          advanceCents: Number(parent.advance_cents),
          items: items.map((item) => ({
            quantity: Number(item.quantity),
            unitPriceCents: Number(item.unit_price_cents),
          })),
        });
      }
    };
    validateGrouped(payload.records.quotes, payload.records.quote_items, "quote_id");
    try {
      assertWorkspaceIntegrity(sandbox);
    } catch (error) {
      throw translateIntegrityError(error);
    }
  } finally {
    sandbox.close();
  }

  if (mode === "merge" && options?.previewMerge) {
    const preview = new Database(":memory:");
    migrateDatabase(preview);
    try {
      preview.pragma("foreign_keys = ON");
      preview.transaction(() => {
        for (const table of backupTables) {
          const existingRows = getSqlite()
            .prepare(`SELECT * FROM "${table}"`)
            .all() as Row[];
          insertRows(preview, table, existingRows);
        }
        for (const table of backupTables) {
          if (table === "settings") continue;
          const additions = filterMergeRows(preview, table, payload.records[table]);
          try {
            insertRows(preview, table, additions);
          } catch (error) {
            throw new Error(
              `Backup merge conflict in ${table}. Check duplicate codes, SKUs and linked records.`,
              { cause: error },
            );
          }
        }
        try {
          assertWorkspaceIntegrity(preview);
        } catch (error) {
          throw translateIntegrityError(error);
        }
      })();
    } finally {
      preview.close();
    }
  }

  return {
    payload,
    mode,
    fileCache,
    localPdfExportDir,
    localRollingSettings,
    previewResult: {
      success: true,
      importedClients: payload.records.clients.length,
      importedInvoices: payload.records.invoices.length,
    },
  };
}

export function commitWorkspaceImport(
  prepared: PreparedWorkspaceImport,
  options?: {
    recovery?: boolean;
    checkpointPassphrase?: string;
    checkpointAlreadySaved?: boolean;
  },
) {
  const { payload, mode, fileCache, localPdfExportDir, localRollingSettings } =
    prepared;
  if (mode === "replace" && !options?.recovery && !options?.checkpointAlreadySaved) {
    const passphrase = options?.checkpointPassphrase;
    writeBackupArchive(workspaceCheckpointPath(passphrase !== undefined), passphrase);
  }
  let importedClients = 0;
  let importedInvoices = 0;
  let skipped = 0;
  const created: string[] = [];
  try {
    // Content-addressed files are immutable: publish new files before committing their metadata.
    // A process interruption before commit leaves only unreferenced files, never partial records.
    for (const [name, entry] of fileCache) {
      let bytes: Buffer;
      if (entry.cachedBytes) {
        bytes = entry.cachedBytes;
      } else {
        bytes = entry.read();
        if (bytes.length !== entry.size || createHash("sha256").update(bytes).digest("hex") !== entry.sha256) {
          throw new Error("Receipt changed during restore.");
        }
      }
      const published = publishManagedAttachment(name, bytes);
      if (published.created) created.push(published.destination);
    }
    const sqlite = getSqlite();
    sqlite.transaction(() => {
      if (mode === "replace") {
        for (const table of [...backupTables].reverse())
          sqlite.prepare(`DELETE FROM "${table}"`).run();
      }
      for (const table of backupTables) {
        if (mode === "merge" && table === "settings") continue;
        const rows =
          mode === "merge"
            ? filterMergeRows(sqlite, table, payload.records[table], () => {
                skipped++;
              })
            : payload.records[table];
        try {
          insertRows(sqlite, table, rows);
        } catch (error) {
          if (mode !== "merge") throw error;
          throw new Error(
            `Could not merge ${table}. Check for duplicate invoice codes, catalog SKUs, or linked records.`,
            { cause: error },
          );
        }
        if (table === "clients") importedClients = rows.length;
        if (table === "invoices") importedInvoices = rows.length;
      }
      if (mode === "replace") {
        sqlite
          .prepare(
            `UPDATE settings SET
              pdf_export_directory = ?,
              digest_last_sent_date = ?,
              rolling_backup_enabled = ?,
              rolling_backup_directory = ?,
              rolling_backup_retention = ?,
              rolling_backup_interval_hours = ?,
              rolling_backup_last_at = ?
            WHERE id = 'default'`,
          )
          .run(
            localPdfExportDir,
            localRollingSettings.digestLastSentDate,
            localRollingSettings.rollingBackupEnabled,
            localRollingSettings.rollingBackupDirectory,
            localRollingSettings.rollingBackupRetention,
            localRollingSettings.rollingBackupIntervalHours,
            localRollingSettings.rollingBackupLastAt,
          );
      }
      try {
        assertWorkspaceIntegrity(sqlite);
      } catch (error) {
        throw translateIntegrityError(error);
      }
    })();
  } catch (error) {
    for (const file of created) fs.rmSync(file, { force: true });
    throw error;
  }
  reclaimUnreferencedReceipts();
  if (mode === "replace") {
    const restored = getOrCreateSettings();
    getRootDb()
      .update(userProfiles)
      .set({
        defaultCurrency: restored.defaultCurrency,
        invoicePrefix: restored.invoicePrefix,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(userProfiles.id, getActiveProfileId()))
      .run();
  }
  return {
    success: true,
    importedClients,
    importedInvoices,
    ...(mode === "merge" && { skipped }),
  };
}

export function importWorkspace(
  input: ExportDataPayload,
  mode: "replace" | "merge" = "replace",
  validateOnly = false,
  options?: {
    readAttachment?: (name: string) => Buffer;
    recovery?: boolean;
    checkpointPassphrase?: string;
    checkpointAlreadySaved?: boolean;
  },
) {
  const prepared = prepareWorkspaceImport(input, mode, {
    readAttachment: options?.readAttachment,
    previewMerge: validateOnly && mode === "merge",
  });
  if (validateOnly) return prepared.previewResult;
  return commitWorkspaceImport(prepared, {
    recovery: options?.recovery,
    checkpointPassphrase: options?.checkpointPassphrase,
    checkpointAlreadySaved: options?.checkpointAlreadySaved,
  });
}

export function resetWorkspace() {
  const sqlite = getSqlite();
  const names = (
    sqlite.prepare("SELECT stored_name FROM attachments").all() as Array<{
      stored_name: string;
    }>
  ).map((r) => r.stored_name);
  sqlite.transaction(() => {
    for (const table of [...backupTables].reverse())
      if (table !== "settings") sqlite.prepare(`DELETE FROM "${table}"`).run();
    sqlite
      .prepare("UPDATE settings SET next_invoice_seq=1 WHERE id='default'")
      .run();
  })();
  for (const name of new Set(names))
    fs.rmSync(managedAttachmentPath(name), { force: true });
  reclaimUnreferencedReceipts();
  return { success: true };
}
