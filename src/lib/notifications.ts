import { formatCents } from "@/lib/format";
import { remainingPayout } from "@/lib/cashflow-forecast";
import type { InvoiceWithClient } from "@/types/billing";
import type { WorkOrderItem } from "@/types/outsourcing";
import type { TaskItem } from "@/types/tasks";

const recordLink = (route: string, key: string, id: string) =>
  `${route}?${key}=${encodeURIComponent(id)}`;

export type NotificationCategory =
  | "overdue_invoices"
  | "outstanding_invoices"
  | "tasks_due"
  | "tasks_in_progress"
  | "vendor_payouts";

export type NotificationPreferences = Record<NotificationCategory, boolean>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  overdue_invoices: true,
  outstanding_invoices: true,
  tasks_due: true,
  tasks_in_progress: true,
  vendor_payouts: true,
};

export const NOTIFICATION_CATEGORY_META: Array<{
  id: NotificationCategory;
  label: string;
  description: string;
}> = [
  {
    id: "overdue_invoices",
    label: "Overdue invoices",
    description: "Unpaid invoices past their due date with outstanding balances.",
  },
  {
    id: "outstanding_invoices",
    label: "Outstanding invoices",
    description: "Pending and advance-paid invoices awaiting remaining payment.",
  },
  {
    id: "tasks_due",
    label: "Tasks due & overdue",
    description: "Deliverables due today or past their scheduled due date.",
  },
  {
    id: "vendor_payouts",
    label: "Vendor payouts",
    description: "Unpaid or upcoming subcontractor payouts.",
  },
  {
    id: "tasks_in_progress",
    label: "Active tasks",
    description: "Tasks currently in progress or under review.",
  },
];

export interface WorkspaceNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  detail: string;
  href: string;
  amount: string;
  severity: "urgent" | "warning" | "info";
}

export interface NotificationInboxItem {
  id: string;
  title: string;
  detail: string;
  href?: string;
  variant: "success" | "info" | "error";
  deliveredVia: "in-app" | "native";
  createdAt: string;
}

export const NOTIFICATIONS_UPDATED_EVENT = "billflow:notifications-updated";
export type NotificationDeliveryMode = "in-app" | "native";
export const NOTIFICATION_MODE_UPDATED_EVENT =
  "billflow:notification-mode-updated";
const DELIVERY_MODE_STORAGE_KEY = "billflow.notification_delivery_mode";

export function getNotificationDeliveryMode(): NotificationDeliveryMode {
  const storage = getStorage();
  if (!storage) return "in-app";
  try {
    return storage.getItem(DELIVERY_MODE_STORAGE_KEY) === "native"
      ? "native"
      : "in-app";
  } catch {
    return "in-app";
  }
}

export function setNotificationDeliveryMode(
  mode: NotificationDeliveryMode,
): void {
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(DELIVERY_MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage quota errors
    }
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATION_MODE_UPDATED_EVENT));
  }
}

function prefsStorageKey(profileId?: string | null): string {
  return `billflow.notification_prefs.${profileId || "default"}`;
}

function readStorageKey(profileId?: string | null): string {
  return `billflow.notification_read.${profileId || "default"}`;
}

function inboxStorageKey(profileId?: string | null): string {
  return `billflow.notification_inbox.${profileId || "default"}`;
}

const MAX_INBOX_ITEMS = 50;
const INBOX_DEDUPE_WINDOW_MS = 3000;

export function getNotificationInbox(
  profileId?: string | null,
): NotificationInboxItem[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(inboxStorageKey(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is NotificationInboxItem =>
        Boolean(item) &&
        typeof item.id === "string" &&
        typeof item.title === "string" &&
        typeof item.detail === "string" &&
        typeof item.createdAt === "string",
    );
  } catch {
    return [];
  }
}

export function appendNotificationInbox(
  input: Omit<NotificationInboxItem, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
  },
  profileId?: string | null,
): NotificationInboxItem {
  const createdAt = input.createdAt ?? new Date().toISOString();
  const title = input.title.trim() || "Notification";
  const detail = input.detail.trim();
  const existing = getNotificationInbox(profileId);
  const nowMs = Date.parse(createdAt) || Date.now();

  const duplicate = existing.find((item) => {
    if (item.title !== title || item.detail !== detail) return false;
    const itemMs = Date.parse(item.createdAt);
    return Number.isFinite(itemMs) && Math.abs(nowMs - itemMs) <= INBOX_DEDUPE_WINDOW_MS;
  });
  if (duplicate) return duplicate;

  const entry: NotificationInboxItem = {
    id:
      input.id ??
      `inbox:${nowMs}:${Math.random().toString(36).slice(2, 8)}`,
    title,
    detail,
    ...(input.href ? { href: input.href } : {}),
    variant: input.variant,
    deliveredVia: input.deliveredVia,
    createdAt,
  };

  const next = [entry, ...existing].slice(0, MAX_INBOX_ITEMS);
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(inboxStorageKey(profileId), JSON.stringify(next));
      emitNotificationsUpdated();
    } catch {
      // Ignore storage quota errors
    }
  }
  return entry;
}

export function clearNotificationInbox(profileId?: string | null): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(inboxStorageKey(profileId));
    emitNotificationsUpdated();
  } catch {
    // Ignore storage quota errors
  }
}

function osSentStoragePrefix(profileId?: string | null): string {
  return `billflow.notification_os_sent.${profileId || "default"}.`;
}

function osSentStorageKey(today: string, profileId?: string | null): string {
  return `${osSentStoragePrefix(profileId)}${today}`;
}

function getStorage(): Storage | null {
  return typeof window !== "undefined" ? window.localStorage : null;
}

function emitNotificationsUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
  }
}

export function getNotificationPreferences(
  profileId?: string | null,
): NotificationPreferences {
  const storage = getStorage();
  if (!storage) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  try {
    const raw = storage.getItem(prefsStorageKey(profileId));
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>;
    return {
      overdue_invoices:
        parsed.overdue_invoices ?? DEFAULT_NOTIFICATION_PREFERENCES.overdue_invoices,
      outstanding_invoices:
        parsed.outstanding_invoices ??
        DEFAULT_NOTIFICATION_PREFERENCES.outstanding_invoices,
      tasks_due: parsed.tasks_due ?? DEFAULT_NOTIFICATION_PREFERENCES.tasks_due,
      tasks_in_progress:
        parsed.tasks_in_progress ??
        DEFAULT_NOTIFICATION_PREFERENCES.tasks_in_progress,
      vendor_payouts:
        parsed.vendor_payouts ?? DEFAULT_NOTIFICATION_PREFERENCES.vendor_payouts,
    };
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }
}

export function setNotificationPreferences(
  prefs: NotificationPreferences,
  profileId?: string | null,
): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(prefsStorageKey(profileId), JSON.stringify(prefs));
    emitNotificationsUpdated();
  } catch {
    // Ignore storage quota errors
  }
}

export function getReadNotificationIds(profileId?: string | null): string[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(readStorageKey(profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function markNotificationRead(
  notificationId: string,
  profileId?: string | null,
): string[] {
  const storage = getStorage();
  const current = getReadNotificationIds(profileId);
  if (current.includes(notificationId)) return current;
  const next = [...current.slice(-299), notificationId];
  if (storage) {
    try {
      storage.setItem(readStorageKey(profileId), JSON.stringify(next));
      emitNotificationsUpdated();
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function markAllNotificationsRead(
  notificationIds: string[],
  profileId?: string | null,
): string[] {
  const storage = getStorage();
  const current = new Set(getReadNotificationIds(profileId));
  for (const id of notificationIds) {
    current.add(id);
  }
  const next = Array.from(current).slice(-400);
  if (storage) {
    try {
      storage.setItem(readStorageKey(profileId), JSON.stringify(next));
      emitNotificationsUpdated();
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function getSentOsNotificationIds(
  today: string,
  profileId?: string | null,
): string[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(osSentStorageKey(today, profileId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function markOsNotificationsSent(
  today: string,
  ids: string[],
  profileId?: string | null,
): void {
  const storage = getStorage();
  if (!storage || ids.length === 0) return;
  try {
    const currentKey = osSentStorageKey(today, profileId);
    const prefix = osSentStoragePrefix(profileId);
    const staleKeys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(prefix) && key !== currentKey) {
        staleKeys.push(key);
      }
    }
    for (const staleKey of staleKeys) {
      storage.removeItem(staleKey);
    }

    const current = new Set(getSentOsNotificationIds(today, profileId));
    for (const id of ids) current.add(id);
    storage.setItem(
      currentKey,
      JSON.stringify(Array.from(current).slice(-300)),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function buildWorkspaceNotifications(params: {
  today: string;
  invoices: InvoiceWithClient[];
  tasks: TaskItem[];
  workOrders: WorkOrderItem[];
  reportingCurrency: string;
  convert: (cents: number, from: string) => number | null;
  preferences: NotificationPreferences;
}): WorkspaceNotification[] {
  const {
    today,
    invoices,
    tasks,
    workOrders,
    reportingCurrency,
    convert,
    preferences,
  } = params;

  const formatMoney = (cents: number, source: string): string => {
    if (source === reportingCurrency) {
      return formatCents(cents, reportingCurrency);
    }
    const converted = convert(cents, source);
    return converted === null
      ? formatCents(cents, source)
      : `${formatCents(converted, reportingCurrency)} (${formatCents(cents, source)})`;
  };

  const unpaidInvoices = invoices.filter(
    (invoice) =>
      invoice.status !== "DRAFT" &&
      invoice.status !== "PAID" &&
      invoice.paidCents < invoice.amountCents,
  );

  const overdueInvoices: InvoiceWithClient[] = [];
  const outstandingInvoices: InvoiceWithClient[] = [];
  for (const invoice of unpaidInvoices) {
    const dueKey = invoice.dueDate ? invoice.dueDate.slice(0, 10) : "";
    const isOverdue =
      invoice.status === "OVERDUE" || (Boolean(dueKey) && dueKey < today);
    if (isOverdue) {
      overdueInvoices.push(invoice);
    } else {
      outstandingInvoices.push(invoice);
    }
  }

  const dueOrOverdueTasks = tasks.filter((task) => {
    if (task.status === "done") return false;
    const dueKey = task.dueDate ? task.dueDate.slice(0, 10) : "";
    return Boolean(dueKey) && dueKey <= today;
  });

  const dueTaskIds = new Set(dueOrOverdueTasks.map((t) => t.id));

  const payouts = workOrders
    .filter((order) => remainingPayout(order) > 0)
    .sort((a, b) =>
      (a.payoutDueDate || "9999").localeCompare(b.payoutDueDate || "9999"),
    );

  const inProgressTasks = tasks.filter(
    (task) =>
      (task.status === "in-progress" || task.status === "review") &&
      !dueTaskIds.has(task.id),
  );

  const list: WorkspaceNotification[] = [];

  if (preferences.overdue_invoices) {
    for (const invoice of overdueInvoices) {
      const remaining = Math.max(0, invoice.amountCents - invoice.paidCents);
      const dueKey = invoice.dueDate ? invoice.dueDate.slice(0, 10) : "";
      list.push({
        id: `inv-overdue:${invoice.id}:${remaining}`,
        category: "overdue_invoices",
        title: `${invoice.code} · ${invoice.clientName}`,
        detail: dueKey ? `Overdue · Due ${dueKey}` : "Overdue invoice",
        href: recordLink("/invoices", "record", invoice.id),
        amount: formatMoney(remaining, invoice.currency),
        severity: "urgent",
      });
    }
  }

  if (preferences.tasks_due) {
    for (const task of dueOrOverdueTasks) {
      const dueKey = task.dueDate ? task.dueDate.slice(0, 10) : "";
      const isOverdue = Boolean(dueKey) && dueKey < today;
      list.push({
        id: `task-due:${task.id}:${dueKey}`,
        category: "tasks_due",
        title: task.title,
        detail: isOverdue ? `Overdue task · ${dueKey}` : "Task due today",
        href: recordLink("/tasks", "task", task.id),
        amount: "",
        severity: isOverdue ? "urgent" : "warning",
      });
    }
  }

  if (preferences.vendor_payouts) {
    for (const order of payouts) {
      const remaining = remainingPayout(order);
      const dueKey = order.payoutDueDate ? order.payoutDueDate.slice(0, 10) : "";
      const isOverdue = Boolean(dueKey) && dueKey < today;
      list.push({
        id: `wo-payout:${order.id}:${remaining}:${dueKey}`,
        category: "vendor_payouts",
        title: `${order.vendorName || "Vendor"} · ${order.taskTitle || order.scope}`,
        detail: dueKey
          ? `${isOverdue ? "Overdue payout" : "Payout due"} · ${dueKey}`
          : "Unscheduled payout",
        href: recordLink("/outsourcing", "order", order.id),
        amount: formatMoney(remaining, order.currency),
        severity: isOverdue ? "urgent" : "warning",
      });
    }
  }

  if (preferences.outstanding_invoices) {
    for (const invoice of outstandingInvoices) {
      const remaining = Math.max(0, invoice.amountCents - invoice.paidCents);
      const dueKey = invoice.dueDate ? invoice.dueDate.slice(0, 10) : "";
      const statusLabel = invoice.status.replaceAll("_", " ");
      list.push({
        id: `inv-outstanding:${invoice.id}:${remaining}:${invoice.status}`,
        category: "outstanding_invoices",
        title: `${invoice.code} · ${invoice.clientName}`,
        detail: dueKey ? `${statusLabel} · Due ${dueKey}` : statusLabel,
        href: recordLink("/invoices", "record", invoice.id),
        amount: formatMoney(remaining, invoice.currency),
        severity: "warning",
      });
    }
  }

  if (preferences.tasks_in_progress) {
    for (const task of inProgressTasks) {
      list.push({
        id: `task-active:${task.id}:${task.status}`,
        category: "tasks_in_progress",
        title: task.title,
        detail:
          task.status === "review" ? "Task under review" : "Task in progress",
        href: recordLink("/tasks", "task", task.id),
        amount: "",
        severity: "info",
      });
    }
  }

  return list;
}
