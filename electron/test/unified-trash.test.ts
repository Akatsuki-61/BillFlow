import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDatabaseForTesting, getDb, getSqlite, initDatabase } from "../db";
import { assertWorkspaceIntegrity } from "../db/integrity";
import {
  attachments,
  clients,
  vendorPayouts,
  vendors,
  workOrders,
} from "../db/schema";
import { exportWorkspace, importWorkspace } from "../backup";
import { managedAttachmentPath } from "../managed-files";
import { createCatalogItem, listCatalogItems } from "../ipc/catalog";
import { listClientsWithStats } from "../ipc/clients";
import { getDashboardSummary } from "../ipc/dashboard";
import { getAnalyticsSummary } from "../ipc/analytics";
import { createExpense, listExpenses } from "../ipc/expenses";
import { copyReceipt } from "../ipc/files";
import {
  createInvoice,
  listInvoicesWithClient,
  recordPayment,
} from "../ipc/invoices";
import { createQuote, listQuotes } from "../ipc/quotes";
import {
  createRecurringRule,
  listRecurringRules,
  runDueRecurringRules,
} from "../ipc/recurring";
import { updateSettings } from "../ipc/settings";
import { createTask, decideTracking, listTasks } from "../ipc/tasks";
import {
  emptyTrash,
  listAllTrash,
  moveItemsToTrash,
  purgeItemsFromTrash,
  restoreItemsFromTrash,
} from "../ipc/trash";
import { listVendors } from "../ipc/vendors";
import {
  createWorkOrder,
  listWorkOrders,
  recordWorkOrderPayout,
} from "../ipc/workOrders";
import { localDateKey } from "../../src/lib/visual-metrics";

let directory: string;
let databasePath: string;
let receiptPath: string;

const testAssignee = {
  name: "Chethaka",
  avatarLetter: "C",
  bgColor: "bg-surface-purple-100",
  textColor: "text-content-purple-700",
};

beforeEach(() => {
  closeDatabaseForTesting();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-unified-trash-"));
  databasePath = path.join(directory, "billflow.db");
  receiptPath = path.join(directory, "receipt.png");
  fs.writeFileSync(
    receiptPath,
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01]),
  );

  initDatabase(databasePath);
  updateSettings({
    businessName: "Chethaka Freelancing",
    professionalTitle: "Full-Stack Developer",
    defaultCurrency: "LKR",
  });
});

afterEach(() => {
  closeDatabaseForTesting();
  fs.rmSync(directory, { recursive: true, force: true });
});

function createClientRecord(name: string, email: string) {
  const id = `cli-${crypto.randomUUID().slice(0, 8)}`;
  getDb()
    .insert(clients)
    .values({
      id,
      name,
      email,
      contactPerson: name,
      currency: "LKR",
    })
    .run();
  return id;
}

function createVendorRecord(name = "DevOps Partner") {
  const id = `vnd-${crypto.randomUUID().slice(0, 8)}`;
  getDb()
    .insert(vendors)
    .values({
      id,
      name,
      service: "Infrastructure & CI",
      balanceCents: 0,
      status: "PENDING",
      iconType: "devops",
      email: "vendor@example.com",
      phone: "+94771234567",
      billingAddress: "Colombo 03",
    })
    .run();
  return id;
}

describe("Unified Trash across all BillFlow sections", () => {
  it("moves, hides from active lists, restores, and permanently purges all 9 item kinds", () => {
    const clientId = createClientRecord("Acme Holdings", "acme@example.com");
    const catalog = createCatalogItem({
      title: "Architecture Audit",
      category: "Consulting",
      sku: "ARCH-001",
      description: "System audit",
      price: "250.00",
      currency: "LKR",
      unit: "/ Engagement",
      iconType: "consulting",
    });
    const invoice = createInvoice({
      clientId,
      code: "INV-UT-001",
      title: "Q4 Sprint",
      items: [{ description: "Sprint", quantity: 1, unitPriceCents: 50000 }],
      amountCents: 50000,
      advanceCents: 25000,
      currency: "LKR",
      issueDate: "2026-12-01",
      dueDate: "2026-12-15",
      status: "UNPAID",
    });
    recordPayment({
      requestId: crypto.randomUUID(),
      invoiceId: invoice.id,
      amountCents: 25000,
      currency: "LKR",
      receivedAt: "2026-12-01T10:00:00.000Z",
      reference: "ADV-UT-001",
    });
    const tracking = decideTracking(invoice.id, "yes");
    const taskId = tracking.taskIds[0];

    const expense = createExpense({
      merchant: "AWS Cloud",
      description: "Production EC2",
      category: "HOSTING",
      amountCents: 12000,
      currency: "LKR",
      incurredAt: "2026-12-01",
      deductible: true,
    });
    const vendorId = createVendorRecord("Cloud Ops");
    const workOrder = createWorkOrder({
      vendorId,
      taskId,
      invoiceId: invoice.id,
      scope: "K8s Hardening",
      feeCents: 15000,
      currency: "LKR",
      dueDate: "2026-12-09",
    });
    const quote = createQuote({
      clientId,
      code: "QT-UT-001",
      title: "Phase 2 Proposal",
      currency: "LKR",
      amountCents: 80000,
      issueDate: "2026-12-01",
      validUntil: "2026-12-30",
      status: "DRAFT",
      items: [{ description: "Phase 2", quantity: 1, unitPriceCents: 80000 }],
    });
    const recurring = createRecurringRule({
      clientId,
      title: "Monthly Retainer",
      cadence: "monthly",
      currency: "LKR",
      amountCents: 30000,
      dueDays: 7,
      autoStatus: "DRAFT",
      nextRunDate: localDateKey(new Date()),
      items: [{ description: "Retainer", quantity: 1, unitPriceCents: 30000 }],
    });

    // Move all 9 items to Trash
    moveItemsToTrash("invoice", [invoice.id]);
    moveItemsToTrash("client", [clientId]);
    moveItemsToTrash("catalog", [catalog.id]);
    moveItemsToTrash("expense", [expense.id]);
    moveItemsToTrash("vendor", [vendorId]);
    moveItemsToTrash("workOrder", [workOrder.id]);
    moveItemsToTrash("task", [taskId]);
    moveItemsToTrash("quote", [quote.id]);
    moveItemsToTrash("recurring", [recurring.id]);

    // Active lists must exclude every trashed item
    expect(listInvoicesWithClient()).toHaveLength(0);
    expect(listClientsWithStats()).toHaveLength(0);
    expect(listCatalogItems()).toHaveLength(0);
    expect(listExpenses()).toHaveLength(0);
    expect(listVendors()).toHaveLength(0);
    expect(listWorkOrders()).toHaveLength(0);
    expect(listTasks()).toHaveLength(0);
    expect(listQuotes()).toHaveLength(0);
    expect(listRecurringRules()).toHaveLength(0);
    expect(getDashboardSummary().activeClients).toBe(0);
    expect(getAnalyticsSummary().activeClientsCount).toBe(0);
    expect(getAnalyticsSummary().vendorsCount).toBe(0);

    const trashed = listAllTrash();
    expect(trashed.total).toBe(9);
    expect(trashed.counts).toEqual({
      invoice: 1,
      client: 1,
      catalog: 1,
      expense: 1,
      vendor: 1,
      workOrder: 1,
      task: 1,
      quote: 1,
      recurring: 1,
    });

    assertWorkspaceIntegrity(getSqlite());

    // Restore every kind and verify active lists recover
    restoreItemsFromTrash("client", [clientId]);
    restoreItemsFromTrash("invoice", [invoice.id]);
    restoreItemsFromTrash("catalog", [catalog.id]);
    restoreItemsFromTrash("expense", [expense.id]);
    restoreItemsFromTrash("vendor", [vendorId]);
    restoreItemsFromTrash("task", [taskId]);
    restoreItemsFromTrash("workOrder", [workOrder.id]);
    restoreItemsFromTrash("quote", [quote.id]);
    restoreItemsFromTrash("recurring", [recurring.id]);

    expect(listAllTrash().total).toBe(0);
    expect(listInvoicesWithClient()).toHaveLength(1);
    expect(listClientsWithStats()).toHaveLength(1);
    expect(listCatalogItems()).toHaveLength(1);
    expect(listExpenses()).toHaveLength(1);
    expect(listVendors()).toHaveLength(1);
    expect(listWorkOrders()).toHaveLength(1);
    expect(listTasks()).toHaveLength(1);
    expect(listQuotes()).toHaveLength(1);
    expect(listRecurringRules()).toHaveLength(1);

    // Move all back to Trash and Empty Trash in parent-safe order
    moveItemsToTrash("client", [clientId]);
    moveItemsToTrash("invoice", [invoice.id]);
    moveItemsToTrash("catalog", [catalog.id]);
    moveItemsToTrash("expense", [expense.id]);
    moveItemsToTrash("vendor", [vendorId]);
    moveItemsToTrash("workOrder", [workOrder.id]);
    moveItemsToTrash("task", [taskId]);
    moveItemsToTrash("quote", [quote.id]);
    moveItemsToTrash("recurring", [recurring.id]);

    const emptied = emptyTrash();
    expect(emptied).toEqual({ success: true, deletedCount: 9 });
    expect(listAllTrash().total).toBe(0);
    expect(getDb().select().from(clients).all()).toHaveLength(0);
    assertWorkspaceIntegrity(getSqlite());
  });

  it("handles relational cleanup on individual permanent purges and backup roundtrips", () => {
    const vendorId = createVendorRecord("Security Auditor");
    const task = createTask({
      id: "task-ut-rel",
      title: "Penetration Test",
      description: "Security audit",
      status: "todo",
      priority: "medium",
      category: "Development",
      assignee: testAssignee,
      dueDate: "2026-12-12",
      subtasks: [],
    });
    const workOrder = createWorkOrder({
      vendorId,
      taskId: task.id,
      scope: "Auth Audit",
      feeCents: 20000,
      currency: "LKR",
      dueDate: "2026-12-11",
    });
    const paidOrder = recordWorkOrderPayout({
      workOrderId: workOrder.id,
      amountCents: 20000,
      paidAt: "2026-12-02",
    });
    const payoutId = paidOrder.payoutId!;
    const att = copyReceipt(
      { type: "payout", id: payoutId },
      receiptPath,
      crypto.randomUUID(),
    );
    const attRow = getDb()
      .select({ storedName: attachments.storedName })
      .from(attachments)
      .where(eq(attachments.id, att.id))
      .get()!;
    const storedPath = managedAttachmentPath(attRow.storedName);
    expect(fs.existsSync(storedPath)).toBe(true);

    const expense = createExpense({
      merchant: "Cursor Pro",
      description: "IDE license",
      category: "SOFTWARE",
      amountCents: 6000,
      currency: "LKR",
      incurredAt: "2026-12-02",
      deductible: true,
    });
    const expAtt = copyReceipt(
      { type: "expense", id: expense.id },
      receiptPath,
      crypto.randomUUID(),
    );

    // Move task, workOrder, vendor, expense to Trash and verify backup roundtrip preserves trash state
    moveItemsToTrash("expense", [expense.id]);
    moveItemsToTrash("vendor", [vendorId]);
    moveItemsToTrash("task", [task.id]);
    moveItemsToTrash("workOrder", [workOrder.id]);

    const exported = exportWorkspace();
    importWorkspace(exported, "replace");
    expect(listAllTrash().total).toBe(4);

    // Purging trashed task unlinks work order cleanly without breaking constraints
    purgeItemsFromTrash([{ kind: "task", id: task.id }]);
    const orphanedWo = getDb()
      .select()
      .from(workOrders)
      .where(eq(workOrders.id, workOrder.id))
      .get()!;
    expect(orphanedWo.taskId).toBeNull();
    expect(orphanedWo.invoiceId).toBeNull();

    // Purging trashed vendor preserves vendorSnapshot on work order
    purgeItemsFromTrash([{ kind: "vendor", id: vendorId }]);
    const snapshotWo = getDb()
      .select()
      .from(workOrders)
      .where(eq(workOrders.id, workOrder.id))
      .get()!;
    expect(snapshotWo.vendorId).toBeNull();
    expect(snapshotWo.vendorSnapshot?.name).toBe("Security Auditor");

    // Purging trashed workOrder cleans payouts + payout attachments; purging expense removes receipt too
    purgeItemsFromTrash([
      { kind: "workOrder", id: workOrder.id },
      { kind: "expense", id: expense.id },
    ]);
    expect(
      getDb()
        .select()
        .from(vendorPayouts)
        .where(eq(vendorPayouts.id, payoutId))
        .all(),
    ).toHaveLength(0);
    expect(
      getDb()
        .select()
        .from(attachments)
        .where(eq(attachments.id, expAtt.id))
        .all(),
    ).toHaveLength(0);
    expect(fs.existsSync(storedPath)).toBe(false);
    assertWorkspaceIntegrity(getSqlite());
  });

  it("skips trashed recurring rules during scheduled runs", async () => {
    const clientId = createClientRecord("Scheduled Co", "sched@example.com");
    const today = localDateKey(new Date());
    const rule = createRecurringRule({
      clientId,
      title: "Retainer Rule",
      cadence: "monthly",
      currency: "LKR",
      amountCents: 10000,
      dueDays: 7,
      autoStatus: "DRAFT",
      nextRunDate: today,
      items: [{ description: "Monthly", quantity: 1, unitPriceCents: 10000 }],
    });
    moveItemsToTrash("recurring", [rule.id]);

    const runResult = await runDueRecurringRules(today, {
      autoExport: false,
      notify: false,
    });
    expect(runResult.generated).toHaveLength(0);
    expect(listInvoicesWithClient()).toHaveLength(0);

    // Restoring the recurring rule re-enables scheduled invoice generation
    restoreItemsFromTrash("recurring", [rule.id]);
    const restoredRun = await runDueRecurringRules(today, {
      autoExport: false,
      notify: false,
    });
    expect(restoredRun.generated).toHaveLength(1);
    expect(listInvoicesWithClient()).toHaveLength(1);
  });

  it("faithfully restores financial totals, vendor balances, and task outsource state after moving items to Trash and back", () => {
    const clientId = createClientRecord("Restore Corp", "restore@example.com");
    const invoice = createInvoice({
      clientId,
      code: "INV-RESTORE-001",
      title: "Platform Migration",
      items: [{ description: "Migration", quantity: 1, unitPriceCents: 100000 }],
      amountCents: 100000,
      advanceCents: 40000,
      currency: "LKR",
      issueDate: "2026-12-01",
      dueDate: "2026-12-20",
      status: "UNPAID",
    });
    recordPayment({
      requestId: crypto.randomUUID(),
      invoiceId: invoice.id,
      amountCents: 40000,
      currency: "LKR",
      receivedAt: "2026-12-01T10:00:00.000Z",
      reference: "DEP-RESTORE-1",
    });
    const tracking = decideTracking(invoice.id, "yes");
    const taskId = tracking.taskIds[0];

    const expense = createExpense({
      merchant: "Vercel Pro",
      description: "Hosting",
      category: "HOSTING",
      amountCents: 15000,
      currency: "LKR",
      incurredAt: "2026-12-01",
      deductible: true,
    });
    const vendorId = createVendorRecord("Subcontractor Ltd");
    const workOrder = createWorkOrder({
      vendorId,
      taskId,
      invoiceId: invoice.id,
      scope: "Database Migration",
      feeCents: 30000,
      currency: "LKR",
      dueDate: "2026-12-10",
    });

    const getVendorBalance = () =>
      getDb()
        .select({ balanceCents: vendors.balanceCents })
        .from(vendors)
        .where(eq(vendors.id, vendorId))
        .get()?.balanceCents;

    const baselineAnalytics = getAnalyticsSummary("all", "LKR");
    expect(baselineAnalytics.totalRevenueCents).toBe(100000);
    expect(baselineAnalytics.paidCents).toBe(40000);
    expect(baselineAnalytics.generalExpensesCents).toBe(15000);
    expect(baselineAnalytics.committedCostCents).toBe(30000);
    expect(getVendorBalance()).toBe(30000);
    expect(listTasks()[0]).toMatchObject({
      isOutsourced: true,
      outsourcedVendor: "Subcontractor Ltd",
      outsourceBudgetCents: 30000,
    });

    // Move invoice, expense, and work order to Trash
    moveItemsToTrash("invoice", [invoice.id]);
    moveItemsToTrash("expense", [expense.id]);
    moveItemsToTrash("workOrder", [workOrder.id]);

    const trashedAnalytics = getAnalyticsSummary("all", "LKR");
    expect(trashedAnalytics.totalRevenueCents).toBe(0);
    expect(trashedAnalytics.paidCents).toBe(0);
    expect(trashedAnalytics.generalExpensesCents).toBe(0);
    expect(trashedAnalytics.committedCostCents).toBe(0);
    expect(getVendorBalance()).toBe(0);
    expect(listTasks()[0]).toMatchObject({
      isOutsourced: false,
      outsourcedVendor: undefined,
      outsourceBudgetCents: null,
    });

    // Restore all three and confirm exact state recovery
    restoreItemsFromTrash("invoice", [invoice.id]);
    restoreItemsFromTrash("expense", [expense.id]);
    restoreItemsFromTrash("workOrder", [workOrder.id]);

    const restoredAnalytics = getAnalyticsSummary("all", "LKR");
    expect(restoredAnalytics.totalRevenueCents).toBe(100000);
    expect(restoredAnalytics.paidCents).toBe(40000);
    expect(restoredAnalytics.generalExpensesCents).toBe(15000);
    expect(restoredAnalytics.committedCostCents).toBe(30000);
    expect(listInvoicesWithClient()[0]).toMatchObject({
      id: invoice.id,
      status: "ADVANCE_PAID",
      paidCents: 40000,
    });
    expect(getVendorBalance()).toBe(30000);
    expect(listTasks()[0]).toMatchObject({
      isOutsourced: true,
      outsourcedVendor: "Subcontractor Ltd",
      outsourceBudgetCents: 30000,
    });
    assertWorkspaceIntegrity(getSqlite());
  });
});
