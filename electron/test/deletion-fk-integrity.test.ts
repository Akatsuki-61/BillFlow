import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import { eq } from "drizzle-orm";
import { initDatabase, closeDatabaseForTesting, getDb, getSqlite } from "../db";
import {
  invoices,
  invoicePayments,
  attachments,
  tasks,
  workOrders,
  vendorPayouts,
  expenses,
  clients,
  vendors,
  catalogItems,
  recurringRules,
} from "../db/schema";
import {
  createInvoice,
  getInvoiceWithClient,
  purgeTrashedInvoices,
  recordPayment,
  removeInvoice,
  exportInvoicePdf,
  buildInvoicePdfPayloadAndBuffer,
} from "../ipc/invoices";
import { createQuote, getQuoteWithClient } from "../ipc/quotes";
import { createRecurringRule, listRecurringRules } from "../ipc/recurring";
import { exportWorkspace, importWorkspace } from "../backup";
import { decideTracking, createTask } from "../ipc/tasks";
import { copyReceipt } from "../ipc/files";
import { updateSettings } from "../ipc/settings";
import {
  listClientsWithStats,
  purgeTrashedClients,
  removeClient,
  setClientTrash,
} from "../ipc/clients";
import { removeVendor } from "../ipc/vendors";
import { createCatalogItem, removeCatalogItem } from "../ipc/catalog";
import { createWorkOrder, recordWorkOrderPayout } from "../ipc/workOrders";
import { createExpense } from "../ipc/expenses";

let directory: string;
let databasePath: string;
let pdfDirectory: string;

const testAssignee = {
  name: "Chethaka",
  avatarLetter: "C",
  bgColor: "bg-surface-purple-100",
  textColor: "text-content-purple-700",
};

beforeEach(() => {
  closeDatabaseForTesting();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-deletion-test-"));
  databasePath = path.join(directory, "billflow.db");
  pdfDirectory = path.join(directory, "pdfs");
  fs.mkdirSync(pdfDirectory, { recursive: true });

  initDatabase(databasePath);
  updateSettings({
    businessName: "Chethaka Freelancing",
    professionalTitle: "Full-Stack Developer",
    defaultCurrency: "LKR",
    pdfExportDirectory: pdfDirectory,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  closeDatabaseForTesting();
  fs.rmSync(directory, { recursive: true, force: true });
});

function createDummyReceipt(name = "slip.png"): string {
  const filePath = path.join(directory, name);
  const pngHeader = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52,
  ]);
  fs.writeFileSync(filePath, pngHeader);
  return filePath;
}

describe("Database Foreign Key Integrity on Deletions", () => {
  it("trashes and permanently deletes a paid invoice while preserving work orders, payouts, tasks, and expenses", async () => {
    // 1. Create invoice with 2 items in LKR minor units
    const invoice = createInvoice({
      requestId: crypto.randomUUID(),
      newClient: {
        name: "Acme Corp",
        email: "billing@acme.com",
        currency: "LKR",
        contactPerson: "Alice",
      },
      code: "INV-2026-001",
      items: [
        {
          description: "Website Development",
          quantity: 1,
          unitPriceCents: 8000000,
        },
        {
          description: "AI Automation Consulting",
          quantity: 1,
          unitPriceCents: 2000000,
        },
      ],
      amountCents: 9000000,
      discountCents: 1000000,
      advanceCents: 4500000,
      currency: "LKR",
      issueDate: "2026-10-01",
    });

    expect(invoice.id).toBeDefined();

    // 2. Export PDF
    await exportInvoicePdf(invoice.id);

    // 3. Record advance payment (45,000 LKR = 4,500,000 cents)
    const payment = recordPayment({
      requestId: crypto.randomUUID(),
      invoiceId: invoice.id,
      amountCents: 4500000,
      currency: "LKR",
      receivedAt: "2026-10-02T10:00:00.000Z",
      reference: "ADV-SLIP-001",
    });

    // 4. Attach payment receipt
    const receiptPath = createDummyReceipt("advance_slip.png");
    copyReceipt(
      { type: "payment", id: payment.payment.id },
      receiptPath,
      crypto.randomUUID(),
    );

    // 5. Generate tasks via tracking decision
    const trackingRes = decideTracking(invoice.id, "yes");
    expect(trackingRes.taskIds.length).toBe(2);

    // 6. Create vendor and outsource one task
    const db = getDb();
    const vendorId = "vnd-subcontractor-001";
    db.insert(vendors)
      .values({
        id: vendorId,
        name: "Subcontractor Dev",
        service: "Frontend Work",
        email: "sub@example.com",
      })
      .run();

    const workOrder = createWorkOrder({
      vendorId,
      taskId: trackingRes.taskIds[0],
      invoiceId: invoice.id,
      scope: "Outsourced Frontend Component",
      feeCents: 3000000,
      currency: "LKR",
    });

    // 7. Record vendor payout and attach payout receipt
    recordWorkOrderPayout({
      workOrderId: workOrder.id,
      amountCents: 3000000,
      currency: "LKR",
    });

    const payout = db
      .select()
      .from(vendorPayouts)
      .where(eq(vendorPayouts.workOrderId, workOrder.id))
      .get()!;
    expect(payout).toBeDefined();

    const payoutReceiptPath = createDummyReceipt("payout_slip.png");
    copyReceipt(
      { type: "payout", id: payout.id },
      payoutReceiptPath,
      crypto.randomUUID(),
    );

    // 8. Create general expense linked to this invoice
    const expense = createExpense({
      invoiceId: invoice.id,
      merchant: "Hosting Provider",
      description: "AWS Cloud Server",
      category: "Infrastructure",
      amountCents: 500000,
      currency: "LKR",
      incurredAt: "2026-10-03",
    });
    expect(expense.invoiceId).toBe(invoice.id);

    // Verify DB state before deletion
    expect(db.select().from(invoices).all()).toHaveLength(1);
    expect(db.select().from(invoicePayments).all()).toHaveLength(1);
    expect(db.select().from(attachments).all()).toHaveLength(2);
    expect(db.select().from(tasks).all()).toHaveLength(2);
    expect(db.select().from(workOrders).all()).toHaveLength(1);
    expect(db.select().from(vendorPayouts).all()).toHaveLength(1);
    expect(db.select().from(expenses).all()).toHaveLength(1);

    expect(removeInvoice(invoice.id)).toEqual({ success: true });
    expect(db.select().from(invoices).all()[0]?.trashedAt).toBeTruthy();
    expect(db.select().from(invoicePayments).all()).toHaveLength(1);
    expect(db.select().from(workOrders).all()).toHaveLength(1);
    expect(db.select().from(vendorPayouts).all()).toHaveLength(1);
    expect(db.select().from(tasks).all()).toHaveLength(2);
    expect(db.select().from(attachments).all()).toHaveLength(2);
    expect(db.select().from(expenses).all()[0].invoiceId).toBe(invoice.id);
    closeDatabaseForTesting();
    initDatabase(databasePath);
    expect(getDb().select().from(invoicePayments).all()).toHaveLength(1);

    expect(purgeTrashedInvoices([invoice.id])).toEqual({
      success: true,
      deletedCount: 1,
    });
    const afterPurgeDb = getDb();
    expect(afterPurgeDb.select().from(invoices).all()).toEqual([]);
    expect(afterPurgeDb.select().from(invoicePayments).all()).toEqual([]);
    expect(afterPurgeDb.select().from(attachments).all()).toMatchObject([
      { payoutId: payout.id },
    ]);
    expect(afterPurgeDb.select().from(workOrders).all()).toMatchObject([
      { id: workOrder.id, invoiceId: null },
    ]);
    expect(afterPurgeDb.select().from(vendorPayouts).all()).toHaveLength(1);
    expect(afterPurgeDb.select().from(tasks).all()).toMatchObject([
      { invoiceId: null, invoiceItemId: null },
      { invoiceId: null, invoiceItemId: null },
    ]);
    expect(afterPurgeDb.select().from(expenses).all()).toMatchObject([
      { id: expense.id, invoiceId: null },
    ]);
    closeDatabaseForTesting();
    initDatabase(databasePath);
    expect(() => importWorkspace(exportWorkspace())).not.toThrow();
  });

  it("deletes a client with invoices while preserving invoice, quote, and task details", async () => {
    const invoice = createInvoice({
      requestId: crypto.randomUUID(),
      newClient: {
        name: "Client With Invoices",
        email: "cwi@example.com",
        currency: "USD",
        contactPerson: "Bob",
        phone: "+1 555 0100",
        whatsappPhone: "+1 555 0101",
        billingAddress: "123 Harbor Rd",
        driveUrl: "https://drive.google.com/drive/folders/cwi-folder",
      },
      code: "INV-2026-002",
      items: [
        { description: "Consulting", quantity: 1, unitPriceCents: 50000 },
      ],
      amountCents: 50000,
      currency: "USD",
      issueDate: "2026-10-01",
    });

    const clientId = invoice.clientId!;
    expect(clientId).toBeDefined();

    recordPayment({
      requestId: crypto.randomUUID(),
      invoiceId: invoice.id,
      amountCents: 20000,
      currency: "USD",
      receivedAt: "2026-10-02T10:00:00.000Z",
      reference: "PAY-001",
    });
    await exportInvoicePdf(invoice.id);

    const legacyInvoice = createInvoice({
      requestId: crypto.randomUUID(),
      clientId,
      code: "INV-2026-003",
      items: [
        { description: "Legacy Retainer", quantity: 1, unitPriceCents: 25000 },
      ],
      amountCents: 25000,
      currency: "USD",
      issueDate: "2026-10-03",
    });
    getSqlite()
      .prepare("UPDATE invoices SET client_snapshot = NULL WHERE id = ?")
      .run(legacyInvoice.id);

    const quote = createQuote({
      clientId,
      code: "QT-2026-001",
      items: [{ description: "Phase 2", quantity: 1, unitPriceCents: 30000 }],
      amountCents: 30000,
      currency: "USD",
      issueDate: "2026-10-04",
    });
    const linkedTask = createTask({
      id: crypto.randomUUID(),
      clientId,
      title: "Linked Deliverable",
      description: "",
      status: "todo",
      priority: "medium",
      category: "Development",
      assignee: testAssignee,
      dueDate: "2026-10-20",
      subtasks: [],
    });
    createRecurringRule({
      clientId,
      title: "Monthly Retainer",
      cadence: "monthly",
      currency: "USD",
      items: [{ description: "Retainer", quantity: 1, unitPriceCents: 15000 }],
      amountCents: 15000,
      dueDays: 7,
      autoStatus: "UNPAID",
      autoExportPdf: false,
      nextRunDate: "2026-11-01",
    });

    const invoiceBefore = getInvoiceWithClient(invoice.id)!;
    const legacyBefore = getInvoiceWithClient(legacyInvoice.id)!;

    expect(removeClient(clientId)).toEqual({ success: true });
    expect(
      getDb().select().from(clients).where(eq(clients.id, clientId)).get(),
    ).toBeUndefined();

    const invoiceAfter = getInvoiceWithClient(invoice.id)!;
    const legacyAfter = getInvoiceWithClient(legacyInvoice.id)!;
    for (const [before, after] of [
      [invoiceBefore, invoiceAfter],
      [legacyBefore, legacyAfter],
    ] as const) {
      expect(after.clientId).toBeNull();
      expect(after.clientName).toBe(before.clientName);
      expect(after.clientEmail).toBe(before.clientEmail);
      expect(after.clientContactPerson).toBe(before.clientContactPerson);
      expect(after.clientPhone).toBe(before.clientPhone);
      expect(after.clientWhatsAppPhone).toBe(before.clientWhatsAppPhone);
      expect(after.clientBillingAddress).toBe(before.clientBillingAddress);
      expect(after.amountCents).toBe(before.amountCents);
      expect(after.paidCents).toBe(before.paidCents);
      expect(after.status).toBe(before.status);
      expect(after.items).toEqual(before.items);
      expect(JSON.parse(after.clientSnapshot!)).toMatchObject({
        deletedClient: true,
        name: "Client With Invoices",
      });
    }

    await expect(
      buildInvoicePdfPayloadAndBuffer(invoice.id),
    ).resolves.toMatchObject({ pdfBuffer: expect.any(Buffer) });
    await expect(
      buildInvoicePdfPayloadAndBuffer(legacyInvoice.id),
    ).resolves.toMatchObject({ pdfBuffer: expect.any(Buffer) });

    const quoteAfter = getQuoteWithClient(quote.id)!;
    expect(quoteAfter.clientId).toBeNull();
    expect(quoteAfter.clientName).toBe("Client With Invoices");
    expect(quoteAfter.clientEmail).toBe("cwi@example.com");

    const taskAfter = getDb()
      .select()
      .from(tasks)
      .where(eq(tasks.id, linkedTask.id))
      .get()!;
    expect(taskAfter.clientId).toBeNull();
    expect(taskAfter.clientName).toBe("Client With Invoices");

    expect(listRecurringRules()).toEqual([]);
    expect(getDb().select().from(recurringRules).all()).toEqual([]);
    expect(() => importWorkspace(exportWorkspace())).not.toThrow();
  });

  it("moves clients to Trash, restores them, and permanently deletes trashed clients while preserving invoices", () => {
    const inv = createInvoice({
      requestId: crypto.randomUUID(),
      newClient: {
        name: "Trashable Client",
        email: "trashable@example.com",
        currency: "USD",
        contactPerson: "Jane",
      },
      code: "INV-TRASH-CLIENT-1",
      items: [{ description: "Design", quantity: 1, unitPriceCents: 40000 }],
      amountCents: 40000,
      currency: "USD",
      issueDate: "2026-10-05",
    });
    const clientId = inv.clientId!;
    const activeClientId = crypto.randomUUID();
    getDb()
      .insert(clients)
      .values({
        id: activeClientId,
        name: "Active Client",
        contactPerson: "Active",
        email: "active@example.com",
      })
      .run();

    setClientTrash([clientId], true);
    expect(listClientsWithStats().map((c) => c.id)).toEqual([activeClientId]);
    expect(listClientsWithStats(undefined, true)).toMatchObject([
      { id: clientId, name: "Trashable Client", invoicesCount: 1 },
    ]);
    expect(getInvoiceWithClient(inv.id)).toMatchObject({
      id: inv.id,
      clientId,
      clientName: "Trashable Client",
    });
    expect(() =>
      createInvoice({
        requestId: crypto.randomUUID(),
        clientId,
        code: "INV-BLOCKED-TRASH",
        items: [{ description: "Work", quantity: 1, unitPriceCents: 1000 }],
        amountCents: 1000,
        currency: "USD",
        issueDate: "2026-10-06",
      }),
    ).toThrow(/Restore this client from Trash/);

    setClientTrash([clientId], false);
    expect(listClientsWithStats().map((c) => c.id)).toContain(clientId);
    expect(listClientsWithStats(undefined, true)).toEqual([]);

    setClientTrash([clientId], true);
    expect(() => purgeTrashedClients([activeClientId])).toThrow(
      /Move clients to Trash/,
    );
    expect(() => purgeTrashedClients([clientId, activeClientId])).toThrow(
      /Move clients to Trash/,
    );
    expect(listClientsWithStats(undefined, true)).toMatchObject([
      { id: clientId },
    ]);

    expect(purgeTrashedClients([clientId])).toEqual({
      success: true,
      deletedCount: 1,
    });
    expect(listClientsWithStats(undefined, true)).toEqual([]);
    const preserved = getInvoiceWithClient(inv.id)!;
    expect(preserved.clientId).toBeNull();
    expect(preserved.clientName).toBe("Trashable Client");
    expect(preserved.clientEmail).toBe("trashable@example.com");
    expect(preserved.amountCents).toBe(40000);
    expect(preserved.items).toHaveLength(1);
    expect(JSON.parse(preserved.clientSnapshot!)).toMatchObject({
      deletedClient: true,
      name: "Trashable Client",
    });
    expect(() => importWorkspace(exportWorkspace())).not.toThrow();
  });

  it("deleting a client with tasks but no invoices unlinks tasks without FK errors", () => {
    const clientId = crypto.randomUUID();
    getDb()
      .insert(clients)
      .values({
        id: clientId,
        name: "Eve",
        contactPerson: "Eve",
        email: "eve@example.com",
      })
      .run();

    // Create a manual task linked to this client
    createTask({
      id: crypto.randomUUID(),
      clientId,
      title: "Follow up with Eve",
      description: "Send project brief",
      status: "todo",
      priority: "high",
      category: "Development",
      assignee: testAssignee,
      dueDate: "2026-10-20",
      subtasks: [],
    });

    const db = getDb();
    const taskBefore = db.select().from(tasks).all();
    expect(taskBefore).toHaveLength(1);
    expect(taskBefore[0].clientId).toBe(clientId);

    // Delete client - should succeed and unlink task without FK failure
    const res = removeClient(clientId);
    expect(res).toEqual({ success: true });

    // Client is gone
    const clientAfter = db
      .select()
      .from(clients)
      .where(eq(clients.id, clientId))
      .get();
    expect(clientAfter).toBeUndefined();

    // Task remains with clientId = null
    const taskAfter = db.select().from(tasks).all();
    expect(taskAfter).toHaveLength(1);
    expect(taskAfter[0].clientId).toBeNull();
  });

  it("deleting a vendor with active work orders throws VENDOR_HAS_WORK_ORDERS", () => {
    const invoice = createInvoice({
      requestId: crypto.randomUUID(),
      newClient: {
        name: "Vendor Test Client",
        email: "vtc@example.com",
        currency: "USD",
        contactPerson: "Charlie",
      },
      code: "INV-2026-004",
      items: [{ description: "Work", quantity: 1, unitPriceCents: 100000 }],
      amountCents: 100000,
      currency: "USD",
      issueDate: "2026-10-01",
    });

    const db = getDb();
    const vendorId = "vnd-active-001";
    db.insert(vendors)
      .values({
        id: vendorId,
        name: "Assigned Vendor",
        service: "DevOps",
        email: "assigned@example.com",
      })
      .run();

    const task = createTask({
      id: crypto.randomUUID(),
      currency: "USD",
      clientId: invoice.clientId,
      title: "Deploy Cluster",
      description: "Kubernetes setup",
      status: "todo",
      priority: "medium",
      category: "Development",
      assignee: testAssignee,
      dueDate: "2026-10-25",
      subtasks: [],
    });

    createWorkOrder({
      vendorId,
      taskId: task.id,
      invoiceId: invoice.id,
      scope: "Cluster Setup",
      feeCents: 50000,
      currency: "USD",
    });

    expect(() => removeVendor(vendorId)).toThrowError(/Cannot delete vendor/);
  });

  it("deleting a vendor without work orders succeeds cleanly", () => {
    const db = getDb();
    const vendorId = "vnd-unassigned-001";
    db.insert(vendors)
      .values({
        id: vendorId,
        name: "Unassigned Vendor",
        service: "Copywriting",
        email: "copy@example.com",
      })
      .run();

    const res = removeVendor(vendorId);
    expect(res).toEqual({ success: true });

    expect(
      db.select().from(vendors).where(eq(vendors.id, vendorId)).get(),
    ).toBeUndefined();
  });

  it("deleting a catalog item unlinks invoices without deleting them or FK error", () => {
    const catItem = createCatalogItem({
      title: "Standard Web Package",
      category: "Development",
      sku: "SKU-WEB-001",
      description: "Full site build",
      price: "1500",
      currency: "USD",
      unit: "/ Flat",
      iconType: "code",
    });

    const invoice = createInvoice({
      requestId: crypto.randomUUID(),
      catalogItemId: catItem.id,
      newClient: {
        name: "Catalog Buyer",
        email: "buyer@example.com",
        currency: "USD",
        contactPerson: "Dave",
      },
      code: "INV-2026-005",
      items: [
        { description: catItem.title, quantity: 1, unitPriceCents: 150000 },
      ],
      amountCents: 150000,
      currency: "USD",
      issueDate: "2026-10-01",
    });

    const db = getDb();
    const invBefore = db
      .select()
      .from(invoices)
      .where(eq(invoices.id, invoice.id))
      .get()!;
    expect(invBefore.catalogItemId).toBe(catItem.id);

    // Delete catalog item
    const res = removeCatalogItem(catItem.id);
    expect(res).toEqual({ success: true });

    // Catalog item is deleted
    expect(
      db
        .select()
        .from(catalogItems)
        .where(eq(catalogItems.id, catItem.id))
        .get(),
    ).toBeUndefined();

    // Invoice still exists, but catalogItemId is nullified
    const invAfter = db
      .select()
      .from(invoices)
      .where(eq(invoices.id, invoice.id))
      .get()!;
    expect(invAfter).toBeDefined();
    expect(invAfter.catalogItemId).toBeNull();
    expect(invAfter.code).toBe("INV-2026-005");
  });
});
