import type { Currency } from "./billing";
import type { TaskItem, TaskStatus } from "./tasks";

export type TaskCreateInput = Pick<TaskItem, "id" | "title" | "description" | "status" | "priority" | "category" | "assignee" | "dueDate" | "subtasks"> & Partial<Pick<TaskItem, "clientId" | "clientName" | "deliveryUrl" | "currency" | "isOutsourced" | "outsourcedVendor" | "outsourceBudgetCents">>;
export type TaskPatchInput = Partial<Omit<TaskCreateInput, "id">> & {
  invoiceId?: string | null;
  invoiceItemId?: string | null;
  invoiceCode?: string | null;
};
export interface TaskHistoryEntry { id: string; taskId: string; fromStatus: string | null; toStatus: string; occurredAt: string }
export interface TrackingOffer { invoiceId: string; code: string; clientName: string; eligibleAt: string; advanceCents: number; receivedCents: number; currency: Currency }
export type AttachmentOwner = { type: "payment" | "expense" | "payout"; id: string };
export interface AttachmentItem {
  id: string; paymentId: string | null; expenseId: string | null; payoutId: string | null;
  originalName: string; mimeType: string; sizeBytes: number; createdAt: string;
}
export interface ChosenAttachmentFile { path: string; name: string; size: number }
export interface WorkflowAPI {
  tasks: {
    reorder: (
      id: string,
      targetId: string,
      placement: "before" | "after",
    ) => Promise<void>;
    removeMany: (ids: string[]) => Promise<{ token: string; deleted: number }>;
    undoRemove: (token: string) => Promise<{ restored: number }>;
    list: () => Promise<TaskItem[]>;
    create: (input: TaskCreateInput) => Promise<TaskItem>;
    update: (id: string, patch: TaskPatchInput) => Promise<TaskItem>;
    remove: (id: string) => Promise<void>;
    history: (id: string) => Promise<TaskHistoryEntry[]>;
  };
  tracking: {
    pending: () => Promise<TrackingOffer[]>;
    decide: (invoiceId: string, choice: "yes" | "no") => Promise<{ choice: "yes" | "no"; taskIds: string[] }>;
  };
  attachments: {
    invoiceReceipts: (id: string) => Promise<Record<string, AttachmentItem[]>>;
    list: (owner: AttachmentOwner) => Promise<AttachmentItem[]>;
    select: (owner: AttachmentOwner, requestId: string, filePath?: string) => Promise<AttachmentItem | null>;
    replace: (attachmentId: string, filePath?: string) => Promise<AttachmentItem | null>;
    chooseFile?: () => Promise<ChosenAttachmentFile | null>;
    stageFile?: (file: File) => Promise<ChosenAttachmentFile | null>;
    stageDroppedFile?: (
      name: string,
      data: Uint8Array,
    ) => Promise<ChosenAttachmentFile | null>;
    open: (id: string) => Promise<void>;
  };
  files: {
    openDraft: (link: string) => Promise<void>;
    selectPdfDirectory: () => Promise<string | null>;
    openInvoicePdf: (invoiceId: string, reveal?: boolean) => Promise<void>;
  };
}

export interface TaskTransition { status: TaskStatus; startedAt: string | null; completedAt: string | null; activeSince: string | null; activeMilliseconds: number }
