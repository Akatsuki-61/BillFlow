import { beforeEach, describe, expect, it } from "vitest";
import {
  appendNotificationInbox,
  buildWorkspaceNotifications,
  clearNotificationInbox,
  DEFAULT_NOTIFICATION_PREFERENCES,
  getNotificationDeliveryMode,
  getNotificationInbox,
  getNotificationPreferences,
  getReadNotificationIds,
  getSentOsNotificationIds,
  markAllNotificationsRead,
  markNotificationRead,
  markOsNotificationsSent,
  NOTIFICATION_MODE_UPDATED_EVENT,
  setNotificationDeliveryMode,
  setNotificationPreferences,
} from "@/lib/notifications";
import type { InvoiceWithClient } from "@/types/billing";
import type { WorkOrderItem } from "@/types/outsourcing";
import type { TaskItem } from "@/types/tasks";

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("workspace notifications", () => {
  beforeEach(() => {
    const storage = makeMemoryStorage();
    Object.defineProperty(globalThis, "window", {
      value: {
        localStorage: storage,
        dispatchEvent: () => true,
      },
      configurable: true,
    });
    Object.defineProperty(globalThis, "CustomEvent", {
      value: class CustomEvent<T> {
        type: string;
        detail?: T;
        constructor(type: string, init?: { detail?: T }) {
          this.type = type;
          this.detail = init?.detail;
        }
      },
      configurable: true,
    });
  });

  it("includes overdue invoices, outstanding invoices, tasks due/overdue, payouts, and active tasks with amounts", () => {
    const invoices = [
      {
        id: "inv-1",
        code: "INV-001",
        clientName: "Acme Corp",
        status: "OVERDUE",
        dueDate: "2026-11-20",
        amountCents: 150000,
        paidCents: 50000,
        currency: "USD",
      },
      {
        id: "inv-2",
        code: "INV-002",
        clientName: "Beta LLC",
        status: "ADVANCE_PAID",
        dueDate: "2026-12-10",
        amountCents: 200000,
        paidCents: 100000,
        currency: "USD",
      },
    ] as InvoiceWithClient[];

    const tasks = [
      {
        id: "tsk-1",
        title: "Overdue API handoff",
        status: "todo",
        dueDate: "2026-11-28",
      },
      {
        id: "tsk-2",
        title: "Review UI build",
        status: "review",
        dueDate: "",
      },
    ] as TaskItem[];

    const workOrders = [
      {
        id: "wo-1",
        vendorName: "PixelCraft",
        taskTitle: "Design pack",
        scope: "Design pack",
        feeCents: 40000,
        payoutAmountCents: 10000,
        currency: "USD",
        payoutDueDate: "2026-12-03",
        status: "done",
      },
    ] as WorkOrderItem[];

    const all = buildWorkspaceNotifications({
      today: "2026-12-01",
      invoices,
      tasks,
      workOrders,
      reportingCurrency: "USD",
      convert: (cents) => cents,
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
    });

    expect(all.map((item) => item.category)).toEqual([
      "overdue_invoices",
      "tasks_due",
      "vendor_payouts",
      "outstanding_invoices",
      "tasks_in_progress",
    ]);
    expect(all[0].amount).toBe("$1,000.00");
    expect(all[2].amount).toBe("$300.00");
    expect(all[3].amount).toBe("$1,000.00");
  });

  it("filters by user notification preferences and persists read state", () => {
    setNotificationPreferences(
      {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        tasks_in_progress: false,
        outstanding_invoices: false,
      },
      "prof-1",
    );
    const prefs = getNotificationPreferences("prof-1");
    expect(prefs.tasks_in_progress).toBe(false);
    expect(prefs.overdue_invoices).toBe(true);

    markNotificationRead("inv-overdue:1:100", "prof-1");
    expect(getReadNotificationIds("prof-1")).toEqual(["inv-overdue:1:100"]);

    markAllNotificationsRead(["inv-overdue:1:100", "task-due:2:2026-12-01"], "prof-1");
    expect(getReadNotificationIds("prof-1")).toEqual([
      "inv-overdue:1:100",
      "task-due:2:2026-12-01",
    ]);
  });

  it("excludes PAID invoices, normalizes payoutDueDate timestamps, and prunes previous-day OS sent keys", () => {
    const items = buildWorkspaceNotifications({
      today: "2026-12-01",
      invoices: [
        {
          id: "inv-paid",
          code: "INV-010",
          clientName: "Paid Corp",
          status: "PAID",
          dueDate: "2026-11-01",
          amountCents: 100000,
          paidCents: 0,
          currency: "USD",
        },
      ] as InvoiceWithClient[],
      tasks: [],
      workOrders: [
        {
          id: "wo-iso",
          vendorName: "Dev Studio",
          taskTitle: "API polish",
          scope: "API polish",
          feeCents: 25000,
          payoutAmountCents: 0,
          currency: "USD",
          payoutDueDate: "2026-11-30T00:00:00.000Z",
          status: "done",
        },
      ] as WorkOrderItem[],
      reportingCurrency: "USD",
      convert: (cents) => cents,
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
    });

    expect(items).toHaveLength(1);
    expect(items[0].category).toBe("vendor_payouts");
    expect(items[0].detail).toBe("Overdue payout · 2026-11-30");
    expect(items[0].id).toBe("wo-payout:wo-iso:25000:2026-11-30");

    markOsNotificationsSent("2026-11-30", ["old-1"], "prof-1");
    markOsNotificationsSent("2026-11-30", ["other-profile"], "prof-2");
    markOsNotificationsSent("2026-12-01", ["new-1"], "prof-1");

    expect(getSentOsNotificationIds("2026-11-30", "prof-1")).toEqual([]);
    expect(getSentOsNotificationIds("2026-12-01", "prof-1")).toEqual(["new-1"]);
    expect(getSentOsNotificationIds("2026-11-30", "prof-2")).toEqual([
      "other-profile",
    ]);
  });

  it("defaults notification delivery mode to in-app and persists native toggle changes", () => {
    expect(getNotificationDeliveryMode()).toBe("in-app");
    setNotificationDeliveryMode("native");
    expect(getNotificationDeliveryMode()).toBe("native");
    setNotificationDeliveryMode("in-app");
    expect(getNotificationDeliveryMode()).toBe("in-app");
    expect(NOTIFICATION_MODE_UPDATED_EVENT).toBe("billflow:notification-mode-updated");
  });

  it("persists native and in-app notifications in the bell inbox without marking alerts read on OS dispatch", () => {
    const nativeEntry = appendNotificationInbox(
      {
        title: "Notification",
        detail: "Invoice INV-2026-009 saved",
        variant: "success",
        deliveredVia: "native",
        createdAt: "2026-12-03T10:00:00.000Z",
      },
      "prof-1",
    );
    // Rapid duplicate within 3s is deduplicated
    const duplicate = appendNotificationInbox(
      {
        title: "Notification",
        detail: "Invoice INV-2026-009 saved",
        variant: "success",
        deliveredVia: "native",
        createdAt: "2026-12-03T10:00:01.000Z",
      },
      "prof-1",
    );
    expect(duplicate.id).toBe(nativeEntry.id);

    const inAppEntry = appendNotificationInbox(
      {
        title: "Alert",
        detail: "Payment could not be recorded",
        variant: "error",
        deliveredVia: "in-app",
        createdAt: "2026-12-03T10:01:00.000Z",
      },
      "prof-1",
    );

    const inbox = getNotificationInbox("prof-1");
    expect(inbox.map((item) => item.id)).toEqual([inAppEntry.id, nativeEntry.id]);
    expect(inbox[1].deliveredVia).toBe("native");

    // OS dispatch dedup never marks alerts or inbox items as read
    markOsNotificationsSent("2026-12-03", [nativeEntry.id], "prof-1");
    expect(getReadNotificationIds("prof-1")).toEqual([]);

    markNotificationRead(nativeEntry.id, "prof-1");
    expect(getReadNotificationIds("prof-1")).toEqual([nativeEntry.id]);

    clearNotificationInbox("prof-1");
    expect(getNotificationInbox("prof-1")).toEqual([]);
  });
});
