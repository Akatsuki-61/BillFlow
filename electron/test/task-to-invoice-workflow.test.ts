import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import os from "os";
import {
  initDatabase,
  closeDatabaseForTesting,
  getDb,
  getSqlite,
} from "../db";
import { assertWorkspaceIntegrity } from "../db/integrity";
import { clients, vendors } from "../db/schema";
import { createInvoice, listInvoicesWithClient } from "../ipc/invoices";
import { createTask, listTasks, updateTask } from "../ipc/tasks";
import { createWorkOrder, listWorkOrders } from "../ipc/workOrders";
import { deliveryLink } from "../workflow-validation";
import { onlinePaymentUrl } from "../validation";
import { updateSettings } from "../ipc/settings";
import {
  isTaskEligibleForInvoicing,
  filterUnbilledCompletedTasks,
} from "../../src/lib/data/DataProvider";
import { getInvoiceLinkPalette } from "../../src/components/tasks/task-presentation";

let directory: string;
let databasePath: string;
let pdfDirectory: string;

const defaultAssignee = {
  name: "Chethaka",
  avatarLetter: "C",
  bgColor: "bg-surface-purple-100",
  textColor: "text-content-purple-700",
};

function createClient(input: {
  name: string;
  email: string;
  currency: "USD" | "LKR" | "EUR";
}) {
  const id = crypto.randomUUID();
  getDb()
    .insert(clients)
    .values({
      id,
      name: input.name,
      email: input.email,
      contactPerson: input.name,
      currency: input.currency,
      category: "Enterprise",
    })
    .run();
  return { id, ...input };
}

beforeEach(() => {
  closeDatabaseForTesting();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "billflow-task-to-inv-"));
  databasePath = path.join(directory, "billflow.db");
  pdfDirectory = path.join(directory, "pdfs");
  fs.mkdirSync(pdfDirectory, { recursive: true });

  initDatabase(databasePath);
  updateSettings({
    businessName: "Chethaka Studio",
    defaultCurrency: "USD",
    pdfExportDirectory: pdfDirectory,
  });
});

afterEach(() => {
  closeDatabaseForTesting();
  fs.rmSync(directory, { recursive: true, force: true });
});

describe("Task-to-Invoice Workflow & Synchronized Card Link Highlighting", () => {
  it("identifies all unbilled tasks regardless of status and filters by client", () => {
    const clientA = createClient({
      name: "Acme Cloud",
      email: "billing@acme.io",
      currency: "USD",
    });
    const clientB = createClient({
      name: "Vertex AI Labs",
      email: "finance@vertex.io",
      currency: "USD",
    });

    const doneTaskA = createTask({
      id: "tsk-done-acme",
      title: "API Gateway Hardening",
      description: "Completed OAuth2 and rate limiting",
      status: "done",
      priority: "high",
      category: "Development",
      assignee: defaultAssignee,
      dueDate: "2026-11-10",
      clientId: clientA.id,
      subtasks: [],
    });

    const inProgressTaskA = createTask({
      id: "tsk-wip-acme",
      title: "Dashboard Telemetry",
      description: "Still in progress",
      status: "in-progress",
      priority: "medium",
      category: "Development",
      assignee: defaultAssignee,
      dueDate: "2026-11-12",
      clientId: clientA.id,
      subtasks: [],
    });

    const doneTaskB = createTask({
      id: "tsk-done-vertex",
      title: "Design System Audit",
      description: "Completed token audit",
      status: "done",
      priority: "medium",
      category: "Design",
      assignee: defaultAssignee,
      dueDate: "2026-11-11",
      clientId: clientB.id,
      subtasks: [],
    });

    const allTasks = listTasks();
    expect(isTaskEligibleForInvoicing(doneTaskA)).toBe(true);
    expect(isTaskEligibleForInvoicing(inProgressTaskA)).toBe(true);

    // Filter for Client A only (completed tasks sorted ahead of in-progress)
    const eligibleForA = filterUnbilledCompletedTasks(allTasks, {
      clientId: clientA.id,
    });
    expect(eligibleForA.map((t) => t.id)).toEqual([
      doneTaskA.id,
      inProgressTaskA.id,
    ]);

    // Include all clients
    const eligibleAll = filterUnbilledCompletedTasks(allTasks, {
      includeAllClients: true,
    });
    expect(eligibleAll.map((t) => t.id).sort()).toEqual(
      [doneTaskA.id, inProgressTaskA.id, doneTaskB.id].sort(),
    );
  });

  it("atomically links imported tasks to the created invoice and prevents duplicate invoicing", () => {
    const client = createClient({
      name: "Nova FinTech",
      email: "accounts@novafintech.com",
      currency: "USD",
    });

    const task1 = createTask({
      id: "tsk-nova-1",
      title: "Stripe Webhook Integration",
      description: "Idempotent webhook processor",
      status: "done",
      priority: "urgent",
      category: "Development",
      assignee: defaultAssignee,
      dueDate: "2026-11-08",
      clientId: client.id,
      outsourceBudgetCents: 120000,
      subtasks: [
        { id: "sub-1", title: "Signature verification", completed: true },
      ],
    });

    const task2 = createTask({
      id: "tsk-nova-2",
      title: "Ledger Reconciliation Script",
      description: "Automated nightly ledger check",
      status: "done",
      priority: "high",
      category: "Infrastructure",
      assignee: defaultAssignee,
      dueDate: "2026-11-09",
      clientId: client.id,
      outsourceBudgetCents: 80000,
      subtasks: [],
    });

    // Create invoice importing both tasks as line items
    const createdInvoice = createInvoice({
      clientId: client.id,
      code: "INV-2026-900",
      currency: "USD",
      amountCents: 200000,
      items: [
        {
          sourceTaskId: task1.id,
          description: task1.title,
          quantity: 1,
          unitPriceCents: 120000,
        },
        {
          sourceTaskId: task2.id,
          description: task2.title,
          quantity: 1,
          unitPriceCents: 80000,
        },
      ],
      linkedTaskIds: [task1.id, task2.id],
    });

    expect(createdInvoice.code).toBe("INV-2026-900");
    expect(createdInvoice.items).toHaveLength(2);

    // Verify tasks in SQLite now have invoiceId, invoiceItemId, and invoiceCode populated
    const updatedTasks = listTasks();
    const linked1 = updatedTasks.find((t) => t.id === task1.id)!;
    const linked2 = updatedTasks.find((t) => t.id === task2.id)!;

    expect(linked1.invoiceId).toBe(createdInvoice.id);
    expect(linked1.invoiceCode).toBe("INV-2026-900");
    expect(linked1.invoiceItemId).toBe(createdInvoice.items![0].id);

    expect(linked2.invoiceId).toBe(createdInvoice.id);
    expect(linked2.invoiceCode).toBe("INV-2026-900");
    expect(linked2.invoiceItemId).toBe(createdInvoice.items![1].id);

    // Guardrail: Billed tasks must no longer appear in unbilled completed task queries
    const remainingUnbilled = filterUnbilledCompletedTasks(updatedTasks, {
      includeAllClients: true,
    });
    expect(remainingUnbilled).toHaveLength(0);
  });

  it("supports direct updateTask linking and deterministic hover accent palettes", () => {
    const client = createClient({
      name: "Orbit Media",
      email: "hello@orbit.media",
      currency: "USD",
    });

    const task = createTask({
      id: "tsk-orbit-1",
      title: "Brand Motion Guidelines",
      description: "Microinteraction specs",
      status: "done",
      priority: "medium",
      category: "Design",
      assignee: defaultAssignee,
      dueDate: "2026-11-09",
      clientId: client.id,
      subtasks: [],
    });

    const inv = createInvoice({
      clientId: client.id,
      code: "INV-2026-901",
      currency: "USD",
      amountCents: 50000,
      items: [
        {
          description: "Brand Motion Guidelines",
          quantity: 1,
          unitPriceCents: 50000,
        },
      ],
    });

    const patched = updateTask(task.id, { invoiceId: inv.id });
    expect(patched.invoiceId).toBe(inv.id);
    expect(patched.invoiceCode).toBe("INV-2026-901");
    expect(listInvoicesWithClient()).toHaveLength(1);

    // Deterministic palette for synchronized hover highlighting
    const paletteA = getInvoiceLinkPalette("INV-2026-901");
    const paletteB = getInvoiceLinkPalette("INV-2026-901");
    expect(paletteA).toEqual(paletteB);
    expect(["emerald", "indigo", "amber", "teal", "violet"]).toContain(
      paletteA.name,
    );
  });

  it("bills an unassigned completed task to a client with a different currency and preserves workspace integrity", () => {
    const usdClient = createClient({
      name: "Acme USD Studio",
      email: "billing@acme-usd.example.com",
      currency: "USD",
    });

    const unassignedTask = createTask({
      id: "tsk-landing-page",
      title: "Developing a landing page",
      description: "Marketing landing page build",
      status: "done",
      priority: "high",
      category: "Development",
      assignee: defaultAssignee,
      dueDate: "2026-12-07",
      clientId: null,
      currency: "LKR",
      subtasks: [],
    });

    // Strict client-only filtering keeps unassigned tasks out by default,
    // while includeUnassigned exposes them alongside the selected client's tasks.
    expect(
      filterUnbilledCompletedTasks(listTasks(), { clientId: usdClient.id }),
    ).toHaveLength(0);
    expect(
      filterUnbilledCompletedTasks(listTasks(), {
        clientId: usdClient.id,
        includeUnassigned: true,
      }).map((t) => t.id),
    ).toEqual([unassignedTask.id]);

    const inv = createInvoice({
      clientId: usdClient.id,
      code: "INV-2026-902",
      currency: "USD",
      amountCents: 50000,
      items: [
        {
          sourceTaskId: unassignedTask.id,
          description: unassignedTask.title,
          quantity: 1,
          unitPriceCents: 50000,
        },
      ],
      linkedTaskIds: [unassignedTask.id],
    });

    expect(inv.currency).toBe("USD");
    expect(inv.clientId).toBe(usdClient.id);

    const linkedTask = listTasks().find((t) => t.id === unassignedTask.id)!;
    expect(linkedTask.invoiceId).toBe(inv.id);
    expect(linkedTask.invoiceItemId).toBe(inv.items![0].id);
    expect(linkedTask.invoiceCode).toBe("INV-2026-902");
    expect(linkedTask.clientId).toBe(usdClient.id);
    expect(linkedTask.clientName).toBe(usdClient.name);
    expect(linkedTask.currency).toBe("USD");

    expect(() => assertWorkspaceIntegrity(getSqlite())).not.toThrow();
    expect(
      filterUnbilledCompletedTasks(listTasks(), { includeAllClients: true }),
    ).toHaveLength(0);
  });

  it("bills an unassigned completed task to a temporary one-off client in another currency and preserves integrity", () => {
    const task = createTask({
      id: "tsk-temp-client",
      title: "Landing page polish",
      description: "Responsive fixes",
      status: "done",
      priority: "medium",
      category: "Design",
      assignee: defaultAssignee,
      dueDate: "2026-12-08",
      clientId: null,
      currency: "LKR",
      subtasks: [],
    });

    const inv = createInvoice({
      newClient: {
        name: "One-off Client",
        email: "oneoff@example.com",
        currency: "EUR",
      },
      saveAsPermanentClient: false,
      code: "INV-2026-903",
      currency: "EUR",
      amountCents: 35000,
      items: [
        {
          sourceTaskId: task.id,
          description: task.title,
          quantity: 1,
          unitPriceCents: 35000,
        },
      ],
      linkedTaskIds: [task.id],
    });

    const linked = listTasks().find((t) => t.id === task.id)!;
    expect(linked.invoiceId).toBe(inv.id);
    expect(linked.clientId).toBeNull();
    expect(linked.clientName).toBe("One-off Client");
    expect(linked.currency).toBe("EUR");
    expect(() => assertWorkspaceIntegrity(getSqlite())).not.toThrow();
  });

  it("bills a todo/in-progress task directly and reassigns it to any selected client", () => {
    const clientA = createClient({
      name: "Initial Client",
      email: "initial@example.com",
      currency: "LKR",
    });
    const clientB = createClient({
      name: "Selected Billing Client",
      email: "billing@selected.example.com",
      currency: "USD",
    });

    const todoTask = createTask({
      id: "tsk-todo-landing",
      title: "Developing a landing page",
      description: "Build marketing landing page",
      status: "todo",
      priority: "high",
      category: "Development",
      assignee: defaultAssignee,
      dueDate: "2026-12-10",
      clientId: null,
      currency: "LKR",
      subtasks: [],
    });

    const assignedWipTask = createTask({
      id: "tsk-wip-reassigned",
      title: "Landing page copywriting",
      description: "Draft hero and pricing sections",
      status: "in-progress",
      priority: "medium",
      category: "Design",
      assignee: defaultAssignee,
      dueDate: "2026-12-11",
      clientId: clientA.id,
      currency: "LKR",
      subtasks: [],
    });

    const inv = createInvoice({
      clientId: clientB.id,
      code: "INV-2026-904",
      currency: "USD",
      amountCents: 120000,
      items: [
        {
          sourceTaskId: todoTask.id,
          description: todoTask.title,
          quantity: 1,
          unitPriceCents: 80000,
        },
        {
          sourceTaskId: assignedWipTask.id,
          description: assignedWipTask.title,
          quantity: 1,
          unitPriceCents: 40000,
        },
      ],
      linkedTaskIds: [todoTask.id, assignedWipTask.id],
    });

    const updated = listTasks();
    expect(updated.find((t) => t.id === todoTask.id)).toMatchObject({
      invoiceId: inv.id,
      invoiceCode: "INV-2026-904",
      clientId: clientB.id,
      clientName: clientB.name,
      currency: "USD",
      status: "todo",
    });
    expect(updated.find((t) => t.id === assignedWipTask.id)).toMatchObject({
      invoiceId: inv.id,
      invoiceCode: "INV-2026-904",
      clientId: clientB.id,
      clientName: clientB.name,
      currency: "USD",
      status: "in-progress",
    });
    expect(() => assertWorkspaceIntegrity(getSqlite())).not.toThrow();
  });

  it("aligns task client, currency, and work orders when linking/unlinking or outsourcing across currencies", () => {
    const usdClient = createClient({
      name: "Global Co",
      email: "billing@global.example.com",
      currency: "USD",
    });
    getDb()
      .insert(vendors)
      .values({
        id: "vnd-local",
        name: "Local Dev",
        service: "Frontend",
      })
      .run();

    const inv = createInvoice({
      clientId: usdClient.id,
      code: "INV-2026-905",
      currency: "USD",
      amountCents: 90000,
      items: [{ description: "Frontend build", quantity: 1, unitPriceCents: 90000 }],
    });

    const lkrTask = createTask({
      id: "tsk-cross-wo",
      title: "Frontend implementation",
      description: "Build UI",
      status: "todo",
      priority: "medium",
      category: "Development",
      assignee: defaultAssignee,
      dueDate: "2026-12-12",
      clientId: null,
      currency: "LKR",
      subtasks: [],
    });

    // Outsource an LKR/unassigned task against a USD client invoice (local subcontractor paid in LKR)
    const wo = createWorkOrder({
      vendorId: "vnd-local",
      taskId: lkrTask.id,
      invoiceId: inv.id,
      scope: "Implement responsive pages",
      feeCents: 5000000,
      currency: "LKR",
    });
    expect(wo.invoiceId).toBe(inv.id);
    expect(listTasks().find((t) => t.id === lkrTask.id)).toMatchObject({
      invoiceId: inv.id,
      clientId: usdClient.id,
      clientName: usdClient.name,
      currency: "USD",
    });
    expect(() => assertWorkspaceIntegrity(getSqlite())).not.toThrow();

    // Unlinking the task from the invoice also detaches its work order cleanly
    const unlinked = updateTask(lkrTask.id, { invoiceId: null });
    expect(unlinked.invoiceId).toBeNull();
    expect(listWorkOrders().find((w) => w.id === wo.id)?.invoiceId).toBeNull();
    expect(() => assertWorkspaceIntegrity(getSqlite())).not.toThrow();

    // Re-linking via updateTask aligns client/currency and work orders automatically
    const relinked = updateTask(lkrTask.id, { invoiceId: inv.id });
    expect(relinked).toMatchObject({
      invoiceId: inv.id,
      clientId: usdClient.id,
      currency: "USD",
    });
    expect(listWorkOrders().find((w) => w.id === wo.id)?.invoiceId).toBe(inv.id);
    expect(() => assertWorkspaceIntegrity(getSqlite())).not.toThrow();
  });

  it("normalizes bare domain URLs to HTTPS while still rejecting unsafe schemes and invalid strings", () => {
    expect(deliveryLink.parse("drive.google.com/drive/folders/abc123")).toBe(
      "https://drive.google.com/drive/folders/abc123",
    );
    expect(onlinePaymentUrl.parse("pay.stripe.com/invoice/123")).toBe(
      "https://pay.stripe.com/invoice/123",
    );
    expect(() => deliveryLink.parse("javascript:alert(1)")).toThrow();
    expect(() => deliveryLink.parse("file:///etc/passwd")).toThrow();
    expect(() => deliveryLink.parse("not-a-valid-url-format")).toThrow();
    expect(() =>
      onlinePaymentUrl.parse("https://user:pass@example.com/pay"),
    ).toThrow();
  });
});
