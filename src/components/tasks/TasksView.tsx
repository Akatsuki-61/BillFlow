"use client";
/**
 * TasksView — 4-Stage Kanban Execution Board, List & Calendar Workspace
 *
 * Linked BillFlow workflows:
 * - Invoices (`/invoices`): Supports batch invoicing completed Done tasks (`?importTaskIds=...`),
 *   live preview of linked client invoices, and synchronized hover highlights across cards sharing an invoice.
 * - Outsourcing (`/outsourcing`): Delegates any task to a subcontractor via `?taskId=...` work order creation.
 * - Submit Work (`SubmitWorkModal`): Prompts for Google Drive / repository handoff when moving cards to Done.
 * - Unified Trash (`/trash`): Soft-deletes tasks (`deletedAt`) with a 6-second Undo toast and full Trash restore.
 */
import { localDateKey } from "@/lib/visual-metrics";
import { workspaceDraft } from "@/lib/workspace-drafts";

import { profileStorageKey } from "@/lib/profile-scope";
import { compareBoardTasks } from "@/lib/task-order";
import { openMessageDraft, smsDraft } from "@/lib/message-drafts";
import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { Dialog } from "@/components/ui/Dialog";

import { DataBreakdown, MonthlyBars } from "@/components/ui/DataGraphic";
import { recentMonths, taskProgress } from "@/lib/visual-metrics";

import {
  Button,
  PageHeader,
  SegmentedControl,
  EmptyState,
} from "@/components/ui/Workspace";

import { MotionPresence } from "@/components/ui/MotionSurface";
import { useToast } from "@/context/ToastContext";

import React, { useState, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Plus,
  Search,
  Kanban,
  List,
  GitFork,
  Calendar,
  X,
  ExternalLink,
  Link2,
  CheckSquare,
  RotateCcw,
  CheckCircle2,
  Receipt,
  ListChecks,
  ArrowRight,
  Flag,
} from "@/components/icons";
import { nextTaskStage } from "@/lib/payment-summary";
import {
  TaskItem,
  TaskStatus,
  TaskPriority,
  TaskCategory,
} from "@/types/tasks";
import type {
  CalendarEventItem,
  EventCategory,
  EventColor,
} from "@/types/calendar";
import dynamic from "next/dynamic";
import { useData, isTaskEligibleForInvoicing } from "@/lib/data/DataProvider";
import type { InvoiceWithClient } from "@/types/billing";
const InvoiceDocumentSheet = dynamic(
  () => import("@/components/invoices/InvoiceDocumentSheet"),
  { ssr: false },
);
import type { TaskPatchInput } from "@/types/workflow";
import TaskTiming from "@/components/tasks/TaskTiming";
import TaskCalendarView from "@/components/tasks/TaskCalendarView";
import EventModal from "@/components/tasks/EventModal";
import SubmitWorkModal from "@/components/tasks/SubmitWorkModal";
import Link from "next/link";
import { resolveDeliveryUrl, openExternalLink } from "@/lib/deliveryUrl";
import { SelectDropdown, SelectOption } from "@/components/ui/SelectDropdown";
import { TimePickerInput } from "@/components/ui/TimePickerInput";
import {
  saveTaskTimeSlot,
  getTaskTimeSlot,
  normalizeAndAutoFixDate,
  normalizeAndAutoFixTimeRange,
} from "@/lib/local-calendar";

const PRIORITY_OPTIONS: SelectOption[] = [
  { value: "all", label: "Priority: All" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const CATEGORY_OPTIONS: SelectOption[] = [
  { value: "all", label: "Category: All" },
  { value: "Development", label: "Development" },
  { value: "Design", label: "Design" },
  { value: "Infrastructure", label: "Infrastructure" },
  { value: "Legal", label: "Legal" },
  { value: "Client Ops", label: "Client Ops" },
  { value: "Documentation", label: "Documentation" },
];

export interface InvoiceLinkPalette {
  name: "emerald" | "indigo" | "amber" | "teal" | "violet";
  barColor: string;
  rgb: string;
  ringClass: string;
  glowShadow: string;
  activeChipClass: string;
}

const INVOICE_LINK_PALETTES: InvoiceLinkPalette[] = [
  {
    name: "emerald",
    barColor: "#10b981",
    rgb: "16, 185, 129",
    ringClass: "ring-1 ring-emerald-500/45 !border-emerald-500/55",
    glowShadow: "0 6px 20px -6px rgba(16, 185, 129, 0.32)",
    activeChipClass:
      "text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/35",
  },
  {
    name: "indigo",
    barColor: "#6366f1",
    rgb: "99, 102, 241",
    ringClass: "ring-1 ring-indigo-500/45 !border-indigo-500/55",
    glowShadow: "0 6px 20px -6px rgba(99, 102, 241, 0.32)",
    activeChipClass:
      "text-indigo-700 dark:text-indigo-300 bg-indigo-500/12 border-indigo-500/35",
  },
  {
    name: "amber",
    barColor: "#f59e0b",
    rgb: "245, 158, 11",
    ringClass: "ring-1 ring-amber-500/45 !border-amber-500/55",
    glowShadow: "0 6px 20px -6px rgba(245, 158, 11, 0.32)",
    activeChipClass:
      "text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/35",
  },
  {
    name: "teal",
    barColor: "#14b8a6",
    rgb: "20, 184, 166",
    ringClass: "ring-1 ring-teal-500/45 !border-teal-500/55",
    glowShadow: "0 6px 20px -6px rgba(20, 184, 166, 0.32)",
    activeChipClass:
      "text-teal-700 dark:text-teal-300 bg-teal-500/12 border-teal-500/35",
  },
  {
    name: "violet",
    barColor: "#8b5cf6",
    rgb: "139, 92, 246",
    ringClass: "ring-1 ring-violet-500/45 !border-violet-500/55",
    glowShadow: "0 6px 20px -6px rgba(139, 92, 246, 0.32)",
    activeChipClass:
      "text-violet-700 dark:text-violet-300 bg-violet-500/12 border-violet-500/35",
  },
];

function getPriorityVisual(priority: TaskPriority): {
  tone: "high" | "medium" | "low";
  label: string;
  title: string;
} {
  if (priority === "urgent") {
    return { tone: "high", label: "Urgent", title: "Urgent priority" };
  }
  if (priority === "high") {
    return { tone: "high", label: "High", title: "High priority" };
  }
  if (priority === "medium") {
    return { tone: "medium", label: "Medium", title: "Medium priority" };
  }
  return { tone: "low", label: "Low", title: "Low priority" };
}

export function getInvoiceLinkPalette(
  invoiceKey?: string | null,
): InvoiceLinkPalette {
  const key = (invoiceKey || "default").trim();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return INVOICE_LINK_PALETTES[hash % INVOICE_LINK_PALETTES.length];
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const index = lowerText.indexOf(lowerQuery);
  if (index === -1) return <>{text}</>;

  const before = text.substring(0, index);
  const match = text.substring(index, index + trimmed.length);
  const after = text.substring(index + trimmed.length);

  return (
    <>
      {before}
      <mark className="bg-accent/25 text-accent rounded px-0.5 font-semibold">
        {match}
      </mark>
      {after}
    </>
  );
}

const columnDefinitions: {
  id: TaskStatus;
  title: string;
  color: string;
  badgeBg: string;
}[] = [
  {
    id: "todo",
    title: "To Do",
    color: "border-line-neutral-300",
    badgeBg: "bg-surface-neutral-100 text-content-neutral-700",
  },
  {
    id: "in-progress",
    title: "In Progress",
    color: "border-line-blue-400",
    badgeBg:
      "bg-surface-blue-50 text-content-blue-700 border border-line-blue-200/60",
  },
  {
    id: "review",
    title: "Under Review",
    color: "border-line-amber-400",
    badgeBg:
      "bg-surface-amber-50 text-content-amber-700 border border-line-amber-200/60",
  },
  {
    id: "done",
    title: "Done",
    color: "border-line-emerald-400",
    badgeBg:
      "bg-surface-emerald-50 text-content-emerald-700 border border-line-emerald-200/60",
  },
];

export default function TasksView({
  defaultView = "kanban",
}: {
  defaultView?: "kanban" | "list" | "calendar";
} = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const viewParam = searchParams?.get("view");
  const resolvedDefaultView: "kanban" | "list" | "calendar" =
    viewParam === "calendar"
      ? "calendar"
      : viewParam === "list"
        ? "list"
        : viewParam === "kanban"
          ? "kanban"
          : defaultView;

  const {
    tasks,
    events,
    createEvent,
    deleteEvent,
    invoices,
    workflow,
    clients,
    vendors,
    settings,
    isElectron,
    isLoading,
    error,
    activeCurrency,
  } = useData();
  const [saving, setSaving] = useState(false);
  const [selectingTasks, setSelectingTasks] = useState(false);
  const [selectedForDeletion, setSelectedForDeletion] = useState<string[]>([]);
  const [taskUndoToken, setTaskUndoToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(profileStorageKey("last_task_deletion"));
    } catch {
      return null;
    }
  });
  const rememberTaskDeletion = (token: string | null) => {
    setTaskUndoToken(token);
    try {
      const key = profileStorageKey("last_task_deletion");
      if (token) localStorage.setItem(key, token);
      else localStorage.removeItem(key);
    } catch {
      // The current view still offers undo if browser storage is unavailable.
    }
  };
  const draftId = useRef<string | null>(null);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [viewMode, setViewMode] = useState<"kanban" | "list" | "calendar">(
    () => {
      if (typeof window !== "undefined" && window.location.hash === "#calendar") {
        return "calendar";
      }
      return resolvedDefaultView;
    },
  );
  const [prevViewParam, setPrevViewParam] = useState(viewParam);
  if (prevViewParam !== viewParam) {
    setPrevViewParam(viewParam);
    if (viewParam === "calendar" || viewParam === "list" || viewParam === "kanban") {
      setViewMode(viewParam);
    }
  }
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPriority, setSelectedPriority] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);
  const [dragInsert, setDragInsert] = useState<{
    id: string;
    side: "before" | "after";
  } | null>(null);

  // Synchronized Invoice Hover & Batch Invoicing state
  const [hoveredInvoiceId, setHoveredInvoiceId] = useState<string | null>(null);
  const [isBatchInvoicingMode, setIsBatchInvoicingMode] = useState(false);
  const [selectedBatchTaskIds, setSelectedBatchTaskIds] = useState<string[]>(
    [],
  );
  const [previewInvoice, setPreviewInvoice] =
    useState<InvoiceWithClient | null>(null);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [selectedEventToEdit, setSelectedEventToEdit] =
    useState<CalendarEventItem | null>(null);
  const [calendarTargetDate, setCalendarTargetDate] = useState<string>("");
  const [calendarTargetTaskId, setCalendarTargetTaskId] = useState<string>("");
  const [taskForSubmitWork, setTaskForSubmitWork] = useState<TaskItem | null>(
    null,
  );
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const selectedTaskForDetail =
    tasks.find((task) => task.id === selectedTaskId) || null;
  const selectedTaskInvoice = invoices.find(
    (invoice) => invoice.id === selectedTaskForDetail?.invoiceId,
  );
  const setSelectedTaskForDetail = (task: TaskItem | null) => {
    setSubtaskTitle("");
    setSelectedTaskId(task?.id || null);
  };
  const { showToast: pushToast } = useToast();

  const leadFreelancerName =
    settings?.businessName?.trim() || "Lead Freelancer";

  // Form State for Unified New Task / Event Creation Modal
  const [newRecordType, setNewRecordType] = useState<"task" | "event">("task");
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newStatus, setNewStatus] = useState<TaskStatus>("todo");
  const [newPriority, setNewPriority] = useState<TaskPriority>("medium");
  const [newCategory, setNewCategory] = useState<TaskCategory>("Development");
  const [newDueDate, setNewDueDate] = useState("");
  const [newStartTime, setNewStartTime] = useState("10:00");
  const [newEndTime, setNewEndTime] = useState("11:00");
  const [newIsAllDay, setNewIsAllDay] = useState(false);
  const [newEventCategory, setNewEventCategory] =
    useState<EventCategory>("meeting");
  const [newEventColor, setNewEventColor] = useState<EventColor>("blue");
  const [newEventLocation, setNewEventLocation] = useState("");
  const [newClientName, setNewClientName] = useState("");
  const [newIsOutsourced, setNewIsOutsourced] = useState(false);
  const [newOutsourcedVendor, setNewOutsourcedVendor] = useState("");
  const [newOutsourceBudget, setNewOutsourceBudget] = useState("");
  const [hasTaskDraft, setHasTaskDraft] = useState(false);
  const [timeSlotVersion, setTimeSlotVersion] = useState(0);

  const isTaskFormDirty = () => {
    return Boolean(
      newTitle.trim() ||
      newDescription.trim() ||
      newDueDate.trim() ||
      newClientName.trim() ||
      newOutsourcedVendor.trim() ||
      newOutsourceBudget.trim(),
    );
  };

  const saveTaskDraft = async () => {
    if (!isTaskFormDirty()) return;
    const draft = {
      newTitle,
      newDescription,
      newStatus,
      newPriority,
      newCategory,
      newDueDate,
      newClientName,
      newIsOutsourced,
      newOutsourcedVendor,
      newOutsourceBudget,
    };
    try {
      await workspaceDraft("billflow_draft_task", JSON.stringify(draft));
      setHasTaskDraft(true);
    } catch {}
  };

  const clearTaskDraft = async () => {
    try {
      await workspaceDraft("billflow_draft_task", null);
    } catch {}
    setHasTaskDraft(false);
  };

  const handleRestoreTaskDraft = async () => {
    try {
      const saved = await workspaceDraft("billflow_draft_task");
      if (!saved) return;
      const draft = JSON.parse(saved);
      if (draft.newTitle !== undefined) setNewTitle(draft.newTitle);
      if (draft.newDescription !== undefined)
        setNewDescription(draft.newDescription);
      if (draft.newStatus !== undefined) setNewStatus(draft.newStatus);
      if (draft.newPriority !== undefined) setNewPriority(draft.newPriority);
      if (draft.newCategory !== undefined) setNewCategory(draft.newCategory);
      if (draft.newDueDate !== undefined) setNewDueDate(draft.newDueDate);
      if (draft.newClientName !== undefined)
        setNewClientName(draft.newClientName);
      if (draft.newIsOutsourced !== undefined)
        setNewIsOutsourced(draft.newIsOutsourced);
      if (draft.newOutsourcedVendor !== undefined)
        setNewOutsourcedVendor(draft.newOutsourcedVendor);
      if (draft.newOutsourceBudget !== undefined)
        setNewOutsourceBudget(draft.newOutsourceBudget);
      showToast("Draft restored");
    } catch {}
  };

  const closeAddTaskModal = (saveDraft = true) => {
    if (saveDraft) {
      saveTaskDraft();
    }
    setIsAddModalOpen(false);
  };

  const openAddTaskModal = async (status: TaskStatus = "todo") => {
    setNewStatus(status);
    try {
      const saved = await workspaceDraft("billflow_draft_task");
      setHasTaskDraft(Boolean(saved));
    } catch {
      setHasTaskDraft(false);
    }
    setIsAddModalOpen(true);
  };

  useWorkspaceCommand("create", () => {
    setNewRecordType("task");
    openAddTaskModal();
    return true;
  });
  useWorkspaceCommand("task", (id) => {
    const task = tasks.find((record) => record.id === id);
    if (!task) return false;
    setSelectedTaskForDetail(task);
    return true;
  });

  const showToast = React.useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      const icon =
        type === "error" ? undefined : /\b(deleted|removed)\b/i.test(message) ? (
          <i className="fa-solid fa-trash" aria-hidden="true" />
        ) : /\b(created|added|scheduled)\b/i.test(message) ? (
          <i className="fa-solid fa-circle-plus" aria-hidden="true" />
        ) : /\b(updated|edited|rescheduled|saved|modified|moved)\b/i.test(
            message,
          ) ? (
          <i className="fa-solid fa-pen-to-square" aria-hidden="true" />
        ) : undefined;
      pushToast(message, {
        type,
        durationMs: 3500,
        ...(icon ? { icon } : {}),
      });
    },
    [pushToast],
  );

  const saveTask = async (id: string, patch: TaskPatchInput) => {
    if (saving) return false;
    setSaving(true);
    try {
      await workflow.tasks.update(id, patch);
      return true;
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not save task.",
        "error",
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitWork = async (patch: TaskPatchInput) => {
    if (!taskForSubmitWork) return false;
    const completedTask = taskForSubmitWork;
    const currentId = completedTask.id;
    const currentTitle = completedTask.title;
    const success = await saveTask(currentId, patch);
    if (success) {
      const label = `Deliverable "${currentTitle.length > 24 ? currentTitle.slice(0, 24) + "..." : currentTitle}" marked Done`;
      if (!completedTask.invoiceId || completedTask.invoiceId.trim() === "") {
        pushToast(label, {
          type: "success",
          durationMs: 6000,
          action: {
            label: "Bill Task",
            onClick: () =>
              handleBillSingleTask({ ...completedTask, status: "done" }),
          },
        });
      } else {
        showToast(label);
      }
      setTaskForSubmitWork(null);
    }
    return success;
  };

  const handleCloseSubmitWork = () => {
    setTaskForSubmitWork(null);
  };

  // Search and Filter logic
  const trimmedSearchQuery = searchQuery.trim().toLowerCase();
  const isSearching = trimmedSearchQuery.length > 0;

  // Base filtered tasks matching priority & category filters
  const baseTasks = useMemo(() => {
    void timeSlotVersion;
    return tasks
      .filter((t) => {
        const matchesPriority =
          selectedPriority === "all" || t.priority === selectedPriority;
        const matchesCategory =
          selectedCategory === "all" || t.category === selectedCategory;
        return matchesPriority && matchesCategory;
      })
      .map((t) => ({ ...t }));
  }, [tasks, selectedPriority, selectedCategory, timeSlotVersion]);

  const isTaskMatch = (title: string) => {
    return isSearching && title.toLowerCase().includes(trimmedSearchQuery);
  };

  // In Kanban, tasks matching search by title float to top of their column
  const getColumnTasks = (status: TaskStatus) => {
    const colTasks = baseTasks
      .filter((t) => t.status === status)
      .sort(compareBoardTasks);
    if (!isSearching) {
      return colTasks;
    }
    return [...colTasks].sort((a, b) => {
      const aMatch = a.title.toLowerCase().includes(trimmedSearchQuery);
      const bMatch = b.title.toLowerCase().includes(trimmedSearchQuery);
      if (aMatch && !bMatch) return -1;
      if (!aMatch && bMatch) return 1;
      return 0;
    });
  };

  // In List View, sort by priority & soonest due date, with search matches floating to top
  const displayListTasks = useMemo(() => {
    const sorted = [...baseTasks].sort(compareBoardTasks);
    const query = searchQuery.trim().toLowerCase();
    if (!query) return sorted;
    return sorted.sort((a, b) => {
      const aMatch = a.title.toLowerCase().includes(query);
      const bMatch = b.title.toLowerCase().includes(query);
      if (aMatch && !bMatch) return -1;
      if (!aMatch && bMatch) return 1;
      return 0;
    });
  }, [baseTasks, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const total = tasks.length;
    const inProgress = tasks.filter((t) => t.status === "in-progress").length;
    const outsourced = tasks.filter((t) => t.isOutsourced).length;
    const completed = tasks.filter((t) => t.status === "done").length;
    const completionRate =
      total > 0 ? Math.round((completed / total) * 100) : 0;

    return { total, inProgress, outsourced, completed, completionRate };
  }, [tasks]);

  // Drag and Drop handlers (HTML5 native API for robust Next.js/Turbopack compatibility)
  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedTaskId(id);
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, status: TaskStatus) => {
    setDragInsert(null);
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverColumn !== status) {
      setDragOverColumn(status);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragOverColumn(null);
  };

  const handleDrop = async (e: React.DragEvent, targetStatus: TaskStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
    if (!taskId) return;

    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    if (task.status === targetStatus) {
      setDraggedTaskId(null);
      return;
    }

    // Moving to 'done' triggers the Submit Work popup before completing
    if (targetStatus === "done" && task.status !== "done") {
      setTaskForSubmitWork(task);
      setDraggedTaskId(null);
      return;
    }

    setDraggedTaskId(null);
    const saved = await saveTask(taskId, { status: targetStatus });
    if (saved) {
      showToast(`Updated task status to ${targetStatus.replace("-", " ")}`);
    }
  };

  const handleAdvanceStage = async (task: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const transition = nextTaskStage(task.status);
    if (!transition) return;
    if (transition.next === "done") {
      setTaskForSubmitWork(task);
      return;
    }
    const saved = await saveTask(task.id, { status: transition.next });
    if (saved) {
      showToast(`Moved "${task.title}" to ${transition.next.replace("-", " ")}`);
    }
  };

  // Outsource navigation handler
  const handleOutsourceTask = (task: TaskItem) => {
    showToast(`Redirecting to Outsourcing for "${task.title.slice(0, 24)}..."`);
    const resolved = resolveDeliveryUrl(task, { invoices, clients });
    // Passes task context in query parameters for the Outsourcing page to prepopulate voucher modal
    const params = new URLSearchParams({
      action: "create-voucher",
      taskId: task.id,
      taskTitle: task.title,
      scope: task.description,
      invoiceId: task.invoiceId || "",
      clientId: task.clientId || "",
      clientName: task.clientName || "",
      deliveryUrl: resolved.url || "",
      currency: task.currency || "LKR",
      vendor: task.outsourcedVendor || "",
      budget: String(task.outsourceBudget || ""),
    });
    router.push(`/outsourcing?${params}`);
  };

  // Task-to-Invoice handlers
  const getTaskClientKey = (task: TaskItem): string | null =>
    task.clientId || task.clientName?.trim().toLowerCase() || null;

  const handleBillSingleTask = (task: TaskItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const params = new URLSearchParams({
      action: "new",
      importTaskIds: task.id,
    });
    router.push(`/invoices?${params.toString()}`);
  };

  const handleToggleBatchInvoiceMode = (unbilledTasks: TaskItem[]) => {
    setSelectingTasks(false);
    setSelectedForDeletion([]);
    if (isBatchInvoicingMode) {
      setIsBatchInvoicingMode(false);
      setSelectedBatchTaskIds([]);
    } else {
      setIsBatchInvoicingMode(true);
      const primaryClientKey =
        unbilledTasks.map(getTaskClientKey).find((key) => key !== null) || null;
      const compatible = primaryClientKey
        ? unbilledTasks.filter((t) => {
            const key = getTaskClientKey(t);
            return !key || key === primaryClientKey;
          })
        : unbilledTasks;
      setSelectedBatchTaskIds(compatible.map((t) => t.id));
    }
  };

  const handleToggleBatchTaskSelection = (
    taskId: string,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    if (selectedBatchTaskIds.includes(taskId)) {
      setSelectedBatchTaskIds((prev) => prev.filter((id) => id !== taskId));
      return;
    }
    const candidate = tasks.find((t) => t.id === taskId);
    const candidateKey = candidate ? getTaskClientKey(candidate) : null;
    if (candidateKey) {
      const existingClientKey = tasks
        .filter((t) => selectedBatchTaskIds.includes(t.id))
        .map(getTaskClientKey)
        .find((key) => key !== null);
      if (existingClientKey && existingClientKey !== candidateKey) {
        showToast(
          "Select tasks for one client per invoice (unassigned tasks can be included with any client).",
          "error",
        );
        return;
      }
    }
    setSelectedBatchTaskIds((prev) => [...prev, taskId]);
  };

  /**
   * Navigates to `/invoices` with the selected completed task IDs so they can be
   * imported as line items into a new client invoice (Workflow B: Task-First Invoicing).
   */
  const handleSubmitBatchInvoice = () => {
    if (selectedBatchTaskIds.length === 0) {
      showToast("Select at least one completed task to invoice");
      return;
    }
    const selectedTasks = tasks.filter((t) =>
      selectedBatchTaskIds.includes(t.id),
    );
    const distinctAssignedClients = new Set(
      selectedTasks
        .map(getTaskClientKey)
        .filter((key): key is string => Boolean(key)),
    );
    if (distinctAssignedClients.size > 1) {
      showToast(
        "Select tasks for one client per invoice (unassigned tasks can be included with any client).",
        "error",
      );
      return;
    }
    const params = new URLSearchParams({
      action: "new",
      importTaskIds: selectedBatchTaskIds.join(","),
    });
    setIsBatchInvoicingMode(false);
    router.push(`/invoices?${params.toString()}`);
  };

  /**
   * Opens the live `InvoiceDocumentSheet` preview for the invoice linked to this task,
   * or redirects to Trash if the linked invoice has been trashed.
   */
  const handleOpenLinkedInvoicePreview = async (
    task: TaskItem,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    if (!task.invoiceId) return;
    const linkedInv = invoices.find((inv) => inv.id === task.invoiceId);
    if (!linkedInv) {
      router.push("/invoices?trash=1");
      return;
    }
    if (linkedInv.items === undefined && window.billflow?.invoices?.details) {
      try {
        const detailed = await window.billflow.invoices.details([linkedInv.id]);
        if (detailed[0]) {
          setPreviewInvoice(detailed[0]);
          return;
        }
      } catch {
        // Fall back to summary invoice if detail fetch fails
      }
    }
    setPreviewInvoice(linkedInv);
  };

  // Create Task or Event Submission (Unified Creation Modal)
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || saving) return;
    setSaving(true);

    const normalizedDate = newDueDate
      ? normalizeAndAutoFixDate(newDueDate)
      : "";
    const normalizedTime = normalizeAndAutoFixTimeRange(
      newStartTime,
      newEndTime,
      newIsAllDay,
    );

    if (newRecordType === "event") {
      try {
        await createEvent({
          title: newTitle.trim(),
          description: newDescription.trim(),
          startDate: normalizedDate || localDateKey(new Date()),
          endDate: normalizedDate || localDateKey(new Date()),
          startTime: normalizedTime.isAllDay ? null : normalizedTime.startTime,
          endTime: normalizedTime.isAllDay ? null : normalizedTime.endTime,
          isAllDay: normalizedTime.isAllDay,
          category: newEventCategory,
          color: newEventColor,
          clientId: newClientName || null,
          location: newEventLocation.trim() || null,
        });
        clearTaskDraft();
        closeAddTaskModal(false);
        setNewTitle("");
        setNewDescription("");
        setNewEventLocation("");
        showToast(`Event "${newTitle.trim()}" scheduled in calendar`);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Could not create event.",
          "error",
        );
      } finally {
        setSaving(false);
      }
      return;
    }

    const assignee = {
      name: leadFreelancerName,
      avatarLetter: (leadFreelancerName[0] || "L").toUpperCase(),
      bgColor: "bg-surface-purple-100",
      textColor: "text-content-purple-700",
    };

    const taskId = draftId.current || (draftId.current = crypto.randomUUID());

    const parsedBudget = newOutsourceBudget.trim()
      ? Number(newOutsourceBudget)
      : NaN;
    if (
      newIsOutsourced &&
      newOutsourceBudget.trim() !== "" &&
      (!Number.isFinite(parsedBudget) || parsedBudget < 0)
    ) {
      showToast("Estimated budget must be a non-negative number.", "error");
      setSaving(false);
      return;
    }

    const newTask = {
      id: taskId,
      title: newTitle.trim(),
      description: newDescription.trim() || "No detailed description provided.",
      status: newStatus,
      priority: newPriority,
      category: newCategory,
      assignee,
      dueDate: normalizedDate,
      clientId: newClientName || null,
      currency:
        clients.find((client) => client.id === newClientName)?.currency ||
        settings?.defaultCurrency ||
        activeCurrency ||
        "LKR",
      isOutsourced: newIsOutsourced,
      outsourcedVendor: newIsOutsourced
        ? newOutsourcedVendor.trim() || undefined
        : undefined,
      outsourceBudgetCents:
        newIsOutsourced && Number.isFinite(parsedBudget)
          ? Math.round(parsedBudget * 100)
          : undefined,
      subtasks: [],
    };

    try {
      await workflow.tasks.create(newTask);
      if (normalizedTime.startTime || normalizedTime.endTime) {
        saveTaskTimeSlot(taskId, {
          startTime: normalizedTime.isAllDay ? null : normalizedTime.startTime,
          endTime: normalizedTime.isAllDay ? null : normalizedTime.endTime,
        });
      }
      setTimeSlotVersion((v) => v + 1);
      draftId.current = null;
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not create task.",
        "error",
      );
      return;
    } finally {
      setSaving(false);
    }
    clearTaskDraft();
    closeAddTaskModal(false);

    // Reset Form
    const createdTitle = newTitle.trim();
    setNewTitle("");
    setNewDescription("");
    setNewClientName("");
    setNewDueDate("");
    setNewIsOutsourced(false);
    setNewOutsourcedVendor("");
    setNewOutsourceBudget("");
    showToast(
      `Task "${createdTitle}" created in ${newStatus.replace("-", " ")}`,
    );
  };

  // Toggle Subtask Completion in Detail Modal
  const handleToggleSubtask = async (taskId: string, subtaskId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const saved = await saveTask(taskId, {
      subtasks: task.subtasks.map((st) =>
        st.id === subtaskId ? { ...st, completed: !st.completed } : st,
      ),
    });
    if (saved) showToast("Updated task subtasks");
  };
  const toggleTaskSelection = (id: string) =>
    setSelectedForDeletion((ids) =>
      ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id],
    );
  /**
   * Soft-deletes all selected tasks into Trash (sets `deletedAt` + deletion token)
   * and shows a 6-second Undo action toast to restore them immediately.
   */
  const deleteSelectedTasks = async () => {
    if (!selectedForDeletion.length || saving) return;
    setSaving(true);
    try {
      const result = await workflow.tasks.removeMany(selectedForDeletion);
      if (result.deleted) rememberTaskDeletion(result.token);
      setSelectedForDeletion([]);
      setSelectingTasks(false);
      if (isElectron && result.deleted > 0) {
        let undone = false;
        const count = result.deleted;
        pushToast(
          count === 1 ? "Moved task to Trash." : `Moved ${count} tasks to Trash.`,
          {
            type: "success",
            durationMs: 6000,
            action: {
              label: "Undo",
              onClick: () => {
                if (undone) return;
                undone = true;
                void (async () => {
                  try {
                    const restored = await workflow.tasks.undoRemove(result.token);
                    rememberTaskDeletion(null);
                    showToast(`Restored ${restored.restored} tasks.`);
                  } catch (err) {
                    pushToast(
                      err instanceof Error
                        ? err.message
                        : "Could not restore tasks from Trash.",
                      "error",
                    );
                  }
                })();
              },
            },
          },
        );
      } else {
        showToast(`Deleted ${result.deleted} tasks.`);
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not delete the tasks.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };
  const undoSelectedDeletion = async () => {
    if (!taskUndoToken || saving) return;
    setSaving(true);
    try {
      const result = await workflow.tasks.undoRemove(taskUndoToken);
      rememberTaskDeletion(null);
      if (result.restored > 0) {
        showToast(
          `Restored ${result.restored} ${result.restored === 1 ? "task" : "tasks"}.`,
        );
      } else {
        showToast(
          "Those deleted tasks were already restored or removed in Trash.",
          "info",
        );
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not undo task deletion.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };
  const reorderOnBoard = async (
    id: string,
    targetId: string,
    placement: "before" | "after",
  ) => {
    if (saving) return;
    setSaving(true);
    try {
      await workflow.tasks.reorder(id, targetId, placement);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not reorder the task.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  const sendCompletionDraft = async (task: TaskItem) => {
    const client = clients.find((record) => record.id === task.clientId);
    const invoice = invoices.find((record) => record.id === task.invoiceId);
    const delivery = resolveDeliveryUrl(task, { invoices, clients });
    const message = `Hi ${client?.contactPerson || client?.name || invoice?.clientName || "there"}, ${task.title} is complete.${delivery.hasLink ? ` Delivery: ${delivery.url}` : ""}`;
    try {
      await openMessageDraft(
        smsDraft(client?.phone || invoice?.clientPhone, message),
      );
      showToast("SMS draft opened.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not open the SMS draft.",
        "error",
      );
    }
  };

  const detailGroup = selectedTaskForDetail
    ? tasks
        .filter(
          (task) =>
            task.priority === selectedTaskForDetail.priority &&
            task.status === selectedTaskForDetail.status,
        )
        .sort(compareBoardTasks)
    : [];
  const detailPosition = detailGroup.findIndex(
    (task) => task.id === selectedTaskForDetail?.id,
  );

  /**
   * Soft-deletes a single task into Trash and shows a 6-second Undo toast.
   * Restorable either via the Undo button or from Profile Menu → Trash (`/trash`).
   */
  const handleDeleteTask = async (taskId: string) => {
    if (saving) return;
    const target = tasks.find((t) => t.id === taskId);
    const targetTitle = target?.title;
    setSaving(true);
    try {
      let token: string | null = null;
      if (isElectron) {
        const result = await workflow.tasks.removeMany([taskId]);
        if (result.deleted) {
          rememberTaskDeletion(result.token);
          token = result.token;
        }
      } else {
        await workflow.tasks.remove(taskId);
      }
      setSelectedTaskForDetail(null);
      if (isElectron && token) {
        let undone = false;
        const undoToken = token;
        pushToast(
          targetTitle ? `Moved "${targetTitle}" to Trash.` : "Moved task to Trash.",
          {
            type: "success",
            durationMs: 6000,
            action: {
              label: "Undo",
              onClick: () => {
                if (undone) return;
                undone = true;
                void (async () => {
                  try {
                    await workflow.tasks.undoRemove(undoToken);
                    rememberTaskDeletion(null);
                    showToast(
                      targetTitle
                        ? `Restored "${targetTitle}" from Trash.`
                        : "Task restored from Trash.",
                    );
                  } catch (err) {
                    pushToast(
                      err instanceof Error
                        ? err.message
                        : "Could not restore task from Trash.",
                      "error",
                    );
                  }
                })();
              },
            },
          },
        );
      } else {
        showToast(targetTitle ? `Task "${targetTitle}" deleted` : "Task deleted");
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Could not delete task.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="workspace-page motion-page">
      {error && (
        <p role="alert" className="ui-card p-4 text-content-red-700">
          {error}
        </p>
      )}
      {!isLoading && !isElectron && (
        <p className="ui-card p-4">
          Open the desktop app to save tasks and linked work.
        </p>
      )}
      {/* Header Section matching Clients & Expenses page alignment */}
      <PageHeader title="Tasks">
        {/* View Switcher & Primary Actions in the right corner */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <SegmentedControl
            value={viewMode}
            onChange={(val) => {
              setViewMode(val as "kanban" | "list" | "calendar");
            }}
            label="Task view"
            options={[
              {
                value: "kanban",
                label: (
                  <>
                    <Kanban className="w-4 h-4" />
                    Board
                  </>
                ),
              },
              {
                value: "list",
                label: (
                  <>
                    <List className="w-4 h-4" />
                    List
                  </>
                ),
              },
              {
                value: "calendar",
                label: (
                  <>
                    <Calendar className="w-4 h-4" />
                    Calendar
                  </>
                ),
              },
            ]}
          />

          {/* Create Event Button */}
          <Button
            variant="secondary"
            onClick={() => {
              setCalendarTargetDate(localDateKey(new Date()));
              setCalendarTargetTaskId("");
              setSelectedEventToEdit(null);
              setIsEventModalOpen(true);
            }}
            title="Schedule a client meeting, milestone review, or deadline"
          >
            <Calendar className="w-4 h-4" />
            <span>New Event</span>
          </Button>

          {/* Create Task Button */}
          <Button
            variant="primary"
            onClick={() => openAddTaskModal("todo")}
            className="flex items-center gap-1.5"
          >
            <i className="fa-solid fa-plus text-xs" aria-hidden="true" />
            <span>New Task</span>
          </Button>
        </div>
      </PageHeader>
      {isElectron && viewMode !== "calendar" && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="small"
            aria-pressed={selectingTasks}
            onClick={() => {
              setIsBatchInvoicingMode(false);
              setSelectedBatchTaskIds([]);
              setSelectingTasks((active) => !active);
              setSelectedForDeletion([]);
            }}
          >
            {selectingTasks ? "Cancel selection" : "Select tasks"}
          </Button>
          {selectingTasks && (
            <Button
              variant="danger"
              size="small"
              disabled={!selectedForDeletion.length || saving}
              onClick={() => void deleteSelectedTasks()}
            >
              Delete selected ({selectedForDeletion.length})
            </Button>
          )}
          {taskUndoToken && (
            <Button
              variant="secondary"
              size="small"
              disabled={saving}
              onClick={() => void undoSelectedDeletion()}
            >
              Undo task deletion
            </Button>
          )}
        </div>
      )}

      {/* ==============================================================          ZENTRA 3-CARD SPRINT BENTO HEADER ROW
         ===================================================================== */}
      <div className="task-overview kpi-strip grid grid-cols-1 lg:grid-cols-3 gap-3">
        <section className="ui-card kpi-strip-card">
          <h2>Work in Motion</h2>
          <div>
            <div className="summary-value">{stats.completionRate}%</div>
            <p className="summary-caption">
              {stats.completed} of {stats.total} tasks completed
            </p>
          </div>
          <DataBreakdown
            label="Tasks by current stage"
            total={stats.total}
            columns={2}
            rows={[
              {
                label: "To do",
                value: tasks.filter((task) => task.status === "todo").length,
                display: `${tasks.filter((task) => task.status === "todo").length}`,
              },
              {
                label: "In progress",
                value: stats.inProgress,
                display: `${stats.inProgress}`,
              },
              {
                label: "Review",
                value: tasks.filter((task) => task.status === "review").length,
                display: `${tasks.filter((task) => task.status === "review").length}`,
                tone: "pink",
              },
              {
                label: "Done",
                value: stats.completed,
                display: `${stats.completed}`,
                tone: "green",
              },
            ]}
          />
        </section>
        <section className="ui-card kpi-strip-card">
          <h2>Completed Deliverables</h2>
          <div>
            <div className="summary-value">{stats.completed}</div>
            <p className="summary-caption">Tasks moved to Done</p>
          </div>
          <MonthlyBars
            label="Completed · last six months"
            tone="green"
            formatValue={String}
            points={recentMonths().map((month) => ({
              ...month,
              value: tasks.filter(
                (task) =>
                  task.status === "done" &&
                  task.completedAt?.startsWith(month.key),
              ).length,
            }))}
          />
        </section>
        <section className="ui-card kpi-strip-card">
          <div className="flex items-center justify-between">
            <h2>Outsourced</h2>
            <button
              type="button"
              onClick={() => router.push("/outsourcing")}
              className="zentra-circle-btn zentra-circle-btn--sm"
              aria-label="Open Outsourcing"
            >
              <GitFork className="w-3.5 h-3.5" />
            </button>
          </div>
          <div>
            <div className="summary-value">{stats.outsourced}</div>
            <p className="summary-caption">Tasks assigned to subcontractors</p>
          </div>
          <DataBreakdown
            label="Outsourced task status"
            total={stats.outsourced}
            rows={[
              {
                label: "In delivery",
                value: tasks.filter(
                  (task) => task.isOutsourced && task.status !== "done",
                ).length,
                display: `${tasks.filter((task) => task.isOutsourced && task.status !== "done").length} ${tasks.filter((task) => task.isOutsourced && task.status !== "done").length === 1 ? "task" : "tasks"}`,
                tone: "pink",
              },
              {
                label: "Completed",
                value: tasks.filter(
                  (task) => task.isOutsourced && task.status === "done",
                ).length,
                display: `${tasks.filter((task) => task.isOutsourced && task.status === "done").length} ${tasks.filter((task) => task.isOutsourced && task.status === "done").length === 1 ? "task" : "tasks"}`,
                tone: "green",
              },
            ]}
          />
        </section>
      </div>

      {/* Filter & Search Bar */}
      <div className="ui-card p-3.5 px-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input - Strictly searches task title */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-content-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search sprint deliverables by name..."
            className="ui-field ui-search-input w-full !pl-10 pl-10 pr-9 !rounded-[12px] border border-[var(--ui-card-rim)] text-content-neutral-800 placeholder-content-neutral-400 focus:outline-none focus:border-accent transition-all text-xs"
            style={{ paddingLeft: "40px" }}
          />
          {searchQuery && (
            <Button
              aria-label="Clear search"
              variant="ghost"
              size="icon"
              onClick={() => setSearchQuery("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-7 w-7 text-content-neutral-400 hover:text-content-neutral-600"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>

        {/* Dropdowns - Priority & Category */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <SelectDropdown
            value={selectedPriority}
            onChange={setSelectedPriority}
            options={PRIORITY_OPTIONS}
            renderValue={(opt) =>
              opt?.value === "all" ? "Priority: All" : `Priority: ${opt?.label}`
            }
            buttonClassName="zentra-control-pill--white w-36"
            menuClassName="w-40"
          />

          <SelectDropdown
            value={selectedCategory}
            onChange={setSelectedCategory}
            options={CATEGORY_OPTIONS}
            renderValue={(opt) =>
              opt?.value === "all" ? "Category: All" : `Category: ${opt?.label}`
            }
            buttonClassName="zentra-control-pill--white w-40"
            menuClassName="w-44"
          />

          {(selectedPriority !== "all" ||
            selectedCategory !== "all" ||
            searchQuery !== "") && (
            <Button
              variant="ghost"
              size="small"
              onClick={() => {
                setSelectedPriority("all");
                setSelectedCategory("all");
                setSearchQuery("");
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </div>

      {/* Main Content Area: Kanban View vs List View */}
      {viewMode === "kanban" ? (
        /* ZENTRA KANBAN BOARD */
        <div
          key="board"
          className="motion-page grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start"
        >
          {columnDefinitions.map((col) => {
            const columnTasks = getColumnTasks(col.id);
            const totalInCol = columnTasks.length;
            const matchCount = isSearching
              ? columnTasks.filter((t) => isTaskMatch(t.title)).length
              : 0;
            const isDropTarget = dragOverColumn === col.id;
            const colStripeClass =
              col.id === "done"
                ? "zentra-stripe-green"
                : col.id === "in-progress"
                  ? "zentra-stripe-blue"
                  : col.id === "review"
                    ? "zentra-stripe-pink"
                    : "zentra-stripe-amber";

            return (
              <div
                key={col.id}
                onDragOver={(e) => handleDragOver(e, col.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => void handleDrop(e, col.id)}
                className={`rounded-[24px] p-4 bg-[#e8e8ec]/75 dark:bg-[#121319] border border-[var(--ui-border-hairline)] transition-all duration-200 min-h-[420px] flex flex-col ${
                  isDropTarget ? "!border-accent ring-2 ring-accent/20" : ""
                }`}
              >
                {/* Column Header + Zentra Striped Accent Bar */}
                <div className="pb-3 mb-3 border-b border-line-neutral-100">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-[15px] text-content-neutral-950 tracking-[-0.02em]">
                        {col.title}
                      </span>
                      <span
                        className={`zentra-pill-badge !px-2 !py-0.5 !text-[11px] ${
                          isSearching && matchCount > 0
                            ? "!bg-accent-faint !text-accent"
                            : ""
                        }`}
                      >
                        {isSearching
                          ? `${matchCount}/${totalInCol}`
                          : totalInCol}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {col.id === "done" &&
                        columnTasks.some(isTaskEligibleForInvoicing) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleBatchInvoiceMode(
                                columnTasks.filter(isTaskEligibleForInvoicing),
                              )
                            }
                            title="Batch Invoice Completed Tasks"
                            aria-label="Batch Invoice Completed"
                            className={`ui-status-pill ui-status-pill--interactive ${
                              isBatchInvoicingMode
                                ? "ui-status-pill--accent"
                                : "ui-status-pill--neutral hover:text-accent"
                            }`}
                          >
                            <ListChecks className="w-3 h-3" />
                            <span>
                              {isBatchInvoicingMode
                                ? "Cancel Batch"
                                : "Batch Invoice"}
                            </span>
                          </button>
                        )}

                      {/* Column Quick Add */}
                      <button
                        type="button"
                        onClick={() => openAddTaskModal(col.id)}
                        disabled={!isElectron || isLoading || saving}
                        title={`Add task to ${col.title}`}
                        aria-label={`Add task to ${col.title}`}
                        className="zentra-circle-btn zentra-circle-btn--sm flex items-center justify-center text-content-neutral-600 hover:text-accent"
                      >
                        <i
                          className="fa-solid fa-plus text-xs"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </div>

                  {/* Batch Invoice Selection Toolbar in Done Column */}
                  {col.id === "done" && isBatchInvoicingMode && (
                    <div className="mb-2.5 p-2 rounded-xl bg-accent/8 border border-accent/25 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const eligible = columnTasks.filter(
                              isTaskEligibleForInvoicing,
                            );
                            const existingKey = tasks
                              .filter((t) =>
                                selectedBatchTaskIds.includes(t.id),
                              )
                              .map(getTaskClientKey)
                              .find((key) => key !== null);
                            const anchorKey =
                              existingKey ||
                              eligible
                                .map(getTaskClientKey)
                                .find((key) => key !== null) ||
                              null;
                            setSelectedBatchTaskIds(
                              eligible
                                .filter((t) => {
                                  const key = getTaskClientKey(t);
                                  return !anchorKey || !key || key === anchorKey;
                                })
                                .map((t) => t.id),
                            );
                          }}
                          className="font-semibold text-accent hover:underline cursor-pointer"
                        >
                          All
                        </button>
                        <span className="text-content-neutral-300">·</span>
                        <button
                          type="button"
                          onClick={() => setSelectedBatchTaskIds([])}
                          className="text-content-neutral-500 hover:text-content-neutral-800 cursor-pointer"
                        >
                          None
                        </button>
                      </div>
                      <Button
                        variant="primary"
                        size="small"
                        type="button"
                        disabled={selectedBatchTaskIds.length === 0}
                        onClick={handleSubmitBatchInvoice}
                        className="!h-6 !px-2.5 !text-[10.5px] gap-1"
                      >
                        <Receipt className="w-3 h-3" />
                        <span>
                          Create Invoice ({selectedBatchTaskIds.length})
                        </span>
                      </Button>
                    </div>
                  )}

                  {/* Mini Diagonal-Striped Column Strip */}
                  <div className="w-full h-[8px] rounded-full bg-surface-neutral-100 p-[1.5px] flex items-center">
                    <div
                      style={{
                        width: `${
                          stats.total > 0
                            ? Math.round((totalInCol / stats.total) * 100)
                            : 0
                        }%`,
                      }}
                      className={`h-full rounded-full ${colStripeClass} transition-all duration-500`}
                    />
                  </div>
                </div>

                {/* Column Card Container */}
                <div className="space-y-3 flex-1 overflow-y-auto">
                  {columnTasks.length === 0 ? (
                    <EmptyState compact title={`No tasks in ${col.title}`}>
                      <Button
                        variant="ghost"
                        size="small"
                        disabled={!isElectron || isLoading || saving}
                        onClick={() => openAddTaskModal(col.id)}
                        className="flex items-center gap-1.5"
                      >
                        <i
                          className="fa-solid fa-plus text-xs"
                          aria-hidden="true"
                        />
                        <span>Add a task</span>
                      </Button>
                    </EmptyState>
                  ) : (
                    columnTasks.map((task) => {
                      const completedSubtasks = task.subtasks.filter(
                        (st) => st.completed,
                      ).length;
                      const isDragging = draggedTaskId === task.id;
                      const matched = isTaskMatch(task.title);
                      const dimmed = isSearching && !matched;
                      const taskProgressPct = taskProgress(task);
                      const hasLinkedInvoice = Boolean(
                        task.invoiceId && task.invoiceId.trim() !== "",
                      );
                      const isUnbilledDone = isTaskEligibleForInvoicing(task);
                      const isBatchSelected = selectedBatchTaskIds.includes(
                        task.id,
                      );
                      const invoicePalette = hasLinkedInvoice
                        ? getInvoiceLinkPalette(
                            task.invoiceCode || task.invoiceId,
                          )
                        : null;
                      const isInvoiceHoverLinked = Boolean(
                        hasLinkedInvoice &&
                        hoveredInvoiceId &&
                        hoveredInvoiceId === task.invoiceId,
                      );
                      const resolvedInvoiceCode =
                        task.invoiceCode ||
                        invoices.find((inv) => inv.id === task.invoiceId)
                          ?.code ||
                        "INV";

                      return (
                        <div
                          key={task.id}
                          draggable={
                            !saving && !isBatchInvoicingMode && !selectingTasks
                          }
                          onDragOver={(event) => {
                            const source = tasks.find(
                              (item) => item.id === draggedTaskId,
                            );
                            if (
                              isElectron &&
                              !isSearching &&
                              source?.id !== task.id &&
                              source?.status === task.status &&
                              source.priority === task.priority
                            ) {
                              event.preventDefault();
                              event.stopPropagation();
                              event.dataTransfer.dropEffect = "move";
                              const bounds =
                                event.currentTarget.getBoundingClientRect();
                              const side =
                                event.clientY < bounds.top + bounds.height / 2
                                  ? "before"
                                  : "after";
                              if (
                                dragInsert?.id !== task.id ||
                                dragInsert.side !== side
                              )
                                setDragInsert({ id: task.id, side });
                            }
                          }}
                          onDrop={(event) => {
                            const source = tasks.find(
                              (item) => item.id === draggedTaskId,
                            );
                            if (
                              !isElectron ||
                              isSearching ||
                              source?.id === task.id ||
                              source?.status !== task.status ||
                              source.priority !== task.priority
                            )
                              return;
                            event.preventDefault();
                            event.stopPropagation();
                            const rect =
                              event.currentTarget.getBoundingClientRect();
                            setDraggedTaskId(null);
                            setDragOverColumn(null);
                            setDragInsert(null);
                            void reorderOnBoard(
                              source.id,
                              task.id,
                              event.clientY < rect.top + rect.height / 2
                                ? "before"
                                : "after",
                            );
                          }}
                          onDragStart={(e) => handleDragStart(e, task.id)}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverColumn(null);
                            setDragInsert(null);
                          }}
                          data-task-drop-edge={
                            dragInsert?.id === task.id
                              ? dragInsert.side
                              : undefined
                          }
                          onMouseEnter={() => {
                            if (hasLinkedInvoice && task.invoiceId) {
                              setHoveredInvoiceId(task.invoiceId);
                            }
                          }}
                          onMouseLeave={() => {
                            if (hasLinkedInvoice && task.invoiceId) {
                              setHoveredInvoiceId((prev) =>
                                prev === task.invoiceId ? null : prev,
                              );
                            }
                          }}
                          onClick={(e) => {
                            if (selectingTasks) {
                              toggleTaskSelection(task.id);
                              return;
                            }
                            if (
                              col.id === "done" &&
                              isBatchInvoicingMode &&
                              isUnbilledDone
                            ) {
                              handleToggleBatchTaskSelection(task.id, e);
                              return;
                            }
                            setSelectedTaskForDetail(task);
                          }}
                          style={
                            isInvoiceHoverLinked && invoicePalette
                              ? { boxShadow: invoicePalette.glowShadow }
                              : undefined
                          }
                          data-invoice-id={task.invoiceId || undefined}
                          data-invoice-highlighted={
                            isInvoiceHoverLinked ? "true" : undefined
                          }
                          className={`motion-card group relative bg-[var(--ui-surface-pure)] rounded-[18px] p-4 border transition-[border-color,box-shadow,background-color,opacity,translate] duration-150 ease-out cursor-grab active:cursor-grabbing ${
                            isDragging
                              ? "opacity-40 scale-98"
                              : isInvoiceHoverLinked && invoicePalette
                                ? `${invoicePalette.ringClass} -translate-y-[1.5px] z-10`
                                : col.id === "done" &&
                                    isBatchInvoicingMode &&
                                    isBatchSelected
                                  ? "ring-2 ring-accent border-accent bg-accent/5"
                                  : matched
                                    ? "ring-2 ring-accent border-accent opacity-100 z-10"
                                    : dimmed
                                      ? "opacity-35 dark:opacity-25 grayscale-[70%] border-line-neutral-200/50 shadow-none hover:opacity-75"
                                      : "border-[var(--ui-card-rim)] shadow-[var(--ui-white-pill-shadow)] hover:border-border-accent/45"
                          }`}
                        >
                          {/* Top Hue Tint Wash for Invoice-Linked Cards (hardens smoothly on shared hover) */}
                          {hasLinkedInvoice && invoicePalette && (
                            <span
                              aria-hidden="true"
                              className="task-invoice-tint"
                              data-active={
                                isInvoiceHoverLinked ? "true" : "false"
                              }
                              style={
                                {
                                  "--invoice-tint-rgb": invoicePalette.rgb,
                                } as React.CSSProperties
                              }
                            />
                          )}

                          <div className="relative z-[1]">
                          {/* Top Tag Strip */}
                          <div className="flex items-center justify-between gap-1.5 mb-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {col.id === "done" &&
                                isBatchInvoicingMode &&
                                isUnbilledDone && (
                                  <input
                                    type="checkbox"
                                    checked={isBatchSelected}
                                    onChange={() => {}}
                                    onClick={(e) =>
                                      handleToggleBatchTaskSelection(task.id, e)
                                    }
                                    aria-label={`Select ${task.title} for batch invoice`}
                                    className="w-3.5 h-3.5 rounded text-accent focus:ring-accent cursor-pointer"
                                  />
                                )}
                              <span className="task-category-tag">
                                {task.category}
                              </span>

                              {(() => {
                                const priorityVisual = getPriorityVisual(
                                  task.priority,
                                );
                                return (
                                  <span
                                    title={priorityVisual.title}
                                    aria-label={priorityVisual.title}
                                    className={`task-priority-badge task-priority-badge--${priorityVisual.tone}`}
                                  >
                                    <Flag
                                      className="w-3 h-3"
                                      strokeWidth={2.2}
                                      fill="currentColor"
                                      fillOpacity={0.28}
                                      aria-hidden="true"
                                    />
                                  </span>
                                );
                              })()}

                              {matched && (
                                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-accent-soft text-accent uppercase tracking-wider">
                                  Match
                                </span>
                              )}
                            </div>

                            {task.clientName && (
                              <span className="text-[11px] text-content-neutral-400 font-medium truncate max-w-[90px]">
                                {task.clientName}
                              </span>
                            )}
                          </div>

                          {/* Task Title */}
                          <h3 className="text-[13.5px] font-semibold text-content-neutral-950 group-hover:text-accent transition-colors leading-snug">
                            <HighlightText
                              text={task.title}
                              query={searchQuery}
                            />
                          </h3>

                          {/* Description snippet */}
                          <p className="text-xs text-content-neutral-500 mt-1 line-clamp-2 leading-relaxed">
                            {task.description}
                          </p>

                          {/* Inline Zentra Diagonal-Striped Progress Bar */}
                          <div className="mt-3 pt-2.5 border-t border-line-neutral-100">
                            <div className="flex items-center justify-between text-[11px] text-content-neutral-500 mb-1.5">
                              <span className="flex items-center gap-1 font-medium">
                                <CheckSquare className="w-3 h-3 text-content-neutral-400" />
                                <span>
                                  {task.subtasks.length > 0
                                    ? `Subtasks (${completedSubtasks}/${task.subtasks.length})`
                                    : "Progress not measured"}
                                </span>
                              </span>
                              <span className="font-semibold tabular-nums text-content-neutral-900">
                                {taskProgressPct === null
                                  ? "—"
                                  : `${taskProgressPct}%`}
                              </span>
                            </div>
                            <div className="w-full h-[14px] rounded-[5px] bg-surface p-[2px] border border-line-neutral-200/60 flex items-center">
                              <div
                                className={`h-full rounded-[3px] ${colStripeClass} transition-all duration-300`}
                                style={{
                                  width: `${taskProgressPct ?? 0}%`,
                                }}
                              />
                            </div>
                          </div>

                          {selectingTasks && (
                            <input
                              type="checkbox"
                              aria-label={`Select task ${task.title}`}
                              checked={selectedForDeletion.includes(task.id)}
                              onClick={(event) => event.stopPropagation()}
                              onChange={() => toggleTaskSelection(task.id)}
                            />
                          )}
                          {/* Bottom Row: Due Date, Subtle Invoice Indicator, and Direct Outsource / Delivery Actions */}
                          <div className="mt-3 pt-2.5 border-t border-line-neutral-100 flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-[11px] text-content-neutral-500 flex items-center gap-1 truncate">
                                <Calendar className="w-3 h-3 text-content-neutral-400 shrink-0" />
                                <span className="truncate">
                                  {task.dueDate
                                    ? task.dueDate.replace(", 2026", "")
                                    : "No due date"}
                                </span>
                              </span>

                              {hasLinkedInvoice && invoicePalette && (
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    handleOpenLinkedInvoicePreview(task, e)
                                  }
                                  title={`Linked to Invoice ${resolvedInvoiceCode}`}
                                  aria-label={`Linked to Invoice ${resolvedInvoiceCode}`}
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono tracking-tight border transition-all duration-150 cursor-pointer shrink-0 ${
                                    isInvoiceHoverLinked
                                      ? invoicePalette.activeChipClass
                                      : "text-content-neutral-500 bg-transparent border-transparent hover:border-line-neutral-200 hover:bg-surface-neutral-100 hover:text-content-neutral-800 dark:hover:text-content-neutral-200"
                                  }`}
                                >
                                  #{resolvedInvoiceCode}
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap">
                              {isUnbilledDone && (
                                <Button
                                  variant="ghost"
                                  size="small"
                                  onClick={(e) => handleBillSingleTask(task, e)}
                                  title="Bill Task — Create an invoice from this completed deliverable"
                                  className="text-[11px] text-accent hover:bg-accent/10 flex items-center gap-1 font-semibold"
                                >
                                  <Receipt className="w-3 h-3" />
                                  <span>Bill Task</span>
                                </Button>
                              )}
                              {(() => {
                                const transition = nextTaskStage(task.status);
                                if (!transition || transition.next === "done") {
                                  return null;
                                }
                                return (
                                  <Button
                                    variant="ghost"
                                    size="small"
                                    onClick={(e) => void handleAdvanceStage(task, e)}
                                    title={`Move task to ${transition.next.replace("-", " ")}`}
                                    className="text-[11px] text-content-neutral-700 hover:text-content-neutral-950 flex items-center gap-1 font-medium"
                                  >
                                    <span>{transition.label}</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </Button>
                                );
                              })()}
                              {task.status !== "done" ? (
                                <Button
                                  variant="ghost"
                                  size="small"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setTaskForSubmitWork(task);
                                  }}
                                  title="Submit work and move deliverable to Done"
                                  className="text-[11px] text-content-emerald-700 dark:text-content-emerald-400 hover:bg-surface-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-1 font-medium"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Submit</span>
                                </Button>
                              ) : (
                                <Button
                                  variant="ghost"
                                  size="small"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setTaskForSubmitWork(task);
                                  }}
                                  title="View handover details or update link"
                                  className="text-[11px] text-content-emerald-700 dark:text-content-emerald-400 hover:bg-surface-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-1 font-medium"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Handover</span>
                                </Button>
                              )}
                              {(() => {
                                const resolved = resolveDeliveryUrl(task, {
                                  invoices,
                                  clients,
                                });
                                if (!resolved.hasLink) return null;
                                return (
                                  <Button
                                    variant="ghost"
                                    size="small"
                                    onClick={(e) =>
                                      openExternalLink(resolved.formattedUrl, e)
                                    }
                                    title={`${resolved.label}: ${resolved.url}`}
                                    className="text-[11px] text-accent flex items-center gap-1"
                                  >
                                    <Link2 className="w-3 h-3" />
                                    <span className="truncate max-w-[72px]">
                                      {resolved.label}
                                    </span>
                                  </Button>
                                );
                              })()}
                              <Button
                                variant="secondary"
                                size="small"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOutsourceTask(task);
                                }}
                                title={
                                  task.isOutsourced
                                    ? `Outsourced to ${task.outsourcedVendor || "Vendor"}. Click to view or create voucher.`
                                    : "Outsource this task to external subcontractor"
                                }
                              >
                                <GitFork
                                  className={`w-3 h-3 transition-transform duration-200 ${
                                    task.isOutsourced ? "text-accent" : ""
                                  }`}
                                />
                                <span className="text-[11px]">
                                  {task.isOutsourced
                                    ? "Outsourced"
                                    : "Outsource"}
                                </span>
                              </Button>
                              <button
                                type="button"
                                disabled={!isElectron || isLoading || saving}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDeleteTask(task.id);
                                }}
                                title={`Delete task "${task.title}"`}
                                aria-label={`Delete task ${task.title}`}
                                className="p-1.5 rounded-lg text-content-neutral-400 hover:text-content-rose-600 hover:bg-surface-rose-50 transition-colors cursor-pointer"
                              >
                                <i
                                  className="fa-solid fa-trash"
                                  aria-hidden="true"
                                />
                              </button>
                            </div>
                          </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === "list" ? (
        /* LIST VIEW */
        <div key="list" className="ui-card motion-page overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-light border-b border-line-neutral-200/80 text-xs text-content-neutral-500 uppercase font-semibold">
                <tr>
                  <th className="py-3 px-4">Task Deliverable</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4 text-right">Outsource Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-neutral-100">
                {displayListTasks.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-0">
                      <EmptyState
                        title="No tasks found"
                        description="Add a deliverable or adjust your filters to find a task."
                      >
                        <Button
                          variant="primary"
                          onClick={() => openAddTaskModal("todo")}
                        >
                          <Plus />
                          New Task
                        </Button>
                      </EmptyState>
                    </td>
                  </tr>
                )}
                {displayListTasks.map((task) => {
                  const matched = isTaskMatch(task.title);
                  const dimmed = isSearching && !matched;
                  const hasLinkedInvoice = Boolean(
                    task.invoiceId && task.invoiceId.trim() !== "",
                  );
                  const isUnbilledDone = isTaskEligibleForInvoicing(task);
                  const invoicePalette = hasLinkedInvoice
                    ? getInvoiceLinkPalette(task.invoiceCode || task.invoiceId)
                    : null;
                  const isInvoiceHoverLinked = Boolean(
                    hasLinkedInvoice &&
                    hoveredInvoiceId &&
                    hoveredInvoiceId === task.invoiceId,
                  );
                  const resolvedInvoiceCode =
                    task.invoiceCode ||
                    invoices.find((inv) => inv.id === task.invoiceId)?.code ||
                    "INV";

                  return (
                    <tr
                      key={task.id}
                      onMouseEnter={() => {
                        if (hasLinkedInvoice && task.invoiceId) {
                          setHoveredInvoiceId(task.invoiceId);
                        }
                      }}
                      onMouseLeave={() => {
                        if (hasLinkedInvoice && task.invoiceId) {
                          setHoveredInvoiceId((prev) =>
                            prev === task.invoiceId ? null : prev,
                          );
                        }
                      }}
                      onClick={() =>
                        selectingTasks
                          ? toggleTaskSelection(task.id)
                          : setSelectedTaskForDetail(task)
                      }
                      className={`transition-all duration-150 ease-out cursor-pointer group ${
                        isInvoiceHoverLinked && invoicePalette
                          ? `${invoicePalette.ringClass} bg-surface`
                          : matched
                            ? "bg-accent/10 border-l-4 border-l-accent opacity-100"
                            : dimmed
                              ? "opacity-35 dark:opacity-25 grayscale-[70%] hover:opacity-75"
                              : "hover:bg-surface-neutral-50/80"
                      }`}
                    >
                      <td className="py-3.5 px-4 font-medium text-content-neutral-900 max-w-xs">
                        <div className="flex items-center gap-2">
                          {selectingTasks && (
                            <input
                              type="checkbox"
                              aria-label={`Select task ${task.title}`}
                              checked={selectedForDeletion.includes(task.id)}
                              onClick={(event) => event.stopPropagation()}
                              onChange={() => toggleTaskSelection(task.id)}
                            />
                          )}
                          <div className="font-semibold text-content-neutral-900 group-hover:text-accent transition-colors truncate">
                            <HighlightText
                              text={task.title}
                              query={searchQuery}
                            />
                          </div>
                          {hasLinkedInvoice && invoicePalette && (
                            <button
                              type="button"
                              onClick={(e) =>
                                handleOpenLinkedInvoicePreview(task, e)
                              }
                              title={`Linked to Invoice ${resolvedInvoiceCode}`}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono tracking-tight border transition-colors cursor-pointer shrink-0 ${
                                isInvoiceHoverLinked
                                  ? invoicePalette.activeChipClass
                                  : "text-content-neutral-500 border-transparent hover:border-line-neutral-200 hover:bg-surface-neutral-100"
                              }`}
                            >
                              #{resolvedInvoiceCode}
                            </button>
                          )}
                        </div>
                        <div className="text-xs text-content-neutral-400 truncate">
                          {task.clientName
                            ? `Client: ${task.clientName}`
                            : task.description}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="task-category-tag">
                          {task.category}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`ui-status-pill capitalize ${
                            task.status === "done"
                              ? "ui-status-pill--emerald"
                              : task.status === "in-progress"
                                ? "ui-status-pill--blue"
                                : task.status === "review"
                                  ? "ui-status-pill--amber"
                                  : "ui-status-pill--neutral"
                          }`}
                        >
                          {task.status.replace("-", " ")}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {(() => {
                          const priorityVisual = getPriorityVisual(
                            task.priority,
                          );
                          return (
                            <span
                              title={priorityVisual.title}
                              className={`task-priority-pill task-priority-badge--${priorityVisual.tone}`}
                            >
                              <Flag
                                className="w-3 h-3"
                                strokeWidth={2.2}
                                fill="currentColor"
                                fillOpacity={0.28}
                                aria-hidden="true"
                              />
                              <span>{priorityVisual.label}</span>
                            </span>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-content-neutral-500">
                        {task.dueDate || "No due date"}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isUnbilledDone && (
                            <Button
                              variant="ghost"
                              size="small"
                              onClick={(e) => handleBillSingleTask(task, e)}
                              className="text-xs text-accent hover:bg-accent/10 flex items-center gap-1 font-semibold"
                              title="Bill Task — Create an invoice from this completed deliverable"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>Bill Task</span>
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              setTaskForSubmitWork(task);
                            }}
                            className="text-xs text-content-emerald-700 dark:text-content-emerald-400 hover:bg-surface-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-1 font-medium"
                            title={
                              task.status === "done"
                                ? "View handover details"
                                : "Submit work and complete deliverable"
                            }
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {task.status === "done" ? "Handover" : "Submit"}
                            </span>
                          </Button>
                          <Button
                            variant="secondary"
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOutsourceTask(task);
                            }}
                          >
                            <GitFork className="w-3.5 h-3.5" />
                            <span>
                              {task.isOutsourced ? "Outsourced" : "Outsource"}
                            </span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="small"
                            disabled={!isElectron || isLoading || saving}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteTask(task.id);
                            }}
                            title={`Delete task "${task.title}"`}
                            aria-label={`Delete task ${task.title}`}
                            className="text-xs text-content-rose-600 hover:bg-surface-rose-50"
                          >
                            <i
                              className="fa-solid fa-trash"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
      /* CALENDAR VIEW */
      <section
        key="calendar"
        id="task-calendar-section"
        className="motion-page space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-accent-soft/60 dark:bg-accent-soft/20 text-accent border border-accent/30 flex items-center justify-center shrink-0 shadow-2xs">
                <Calendar className="w-4 h-4 text-accent" />
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-newspaper font-semibold text-content-neutral-900 dark:text-content-neutral-100">
                  Calendar &amp; Schedule
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold rounded-full bg-accent/10 text-accent border border-accent/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                  Live Sync
                </span>
              </div>
            </div>
            <p className="text-xs text-content-neutral-500 dark:text-content-neutral-400 mt-1 pl-10.5">
              Deliverable deadlines, client milestones, and scheduled work
              events linked with your tasks.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setCalendarTargetDate(localDateKey(new Date()));
                setCalendarTargetTaskId("");
                setSelectedEventToEdit(null);
                setIsEventModalOpen(true);
              }}
              className="gap-1.5"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Schedule Event</span>
            </Button>
          </div>
        </div>

        <TaskCalendarView
          tasks={baseTasks}
          events={events}
          onSelectTask={(task) => setSelectedTaskForDetail(task)}
          onSelectEvent={(evt) => {
            setSelectedEventToEdit(evt);
            setIsEventModalOpen(true);
          }}
          onAddTaskForDate={(dateStr) => {
            setNewDueDate(dateStr);
            openAddTaskModal("todo");
          }}
          onAddEventForDate={(dateStr) => {
            setCalendarTargetDate(dateStr);
            setCalendarTargetTaskId("");
            setSelectedEventToEdit(null);
            setIsEventModalOpen(true);
          }}
          onRescheduleTask={async (taskId, newDate) => {
            const ok = await saveTask(taskId, { dueDate: newDate });
            if (ok) showToast(`Rescheduled task to ${newDate}`);
            return ok;
          }}
          onUpdateTask={async (taskId, patch) => {
            return saveTask(taskId, patch);
          }}
          onDeleteTask={async (taskId) => {
            await handleDeleteTask(taskId);
          }}
          onDeleteEvent={async (eventId) => {
            try {
              await deleteEvent(eventId);
              showToast("Calendar event removed");
            } catch (err) {
              showToast(
                err instanceof Error ? err.message : "Could not delete event.",
                "error",
              );
            }
          }}
          onQuickCreateTask={async (input) => {
            const assignee = {
              name: leadFreelancerName,
              avatarLetter: (leadFreelancerName[0] || "L").toUpperCase(),
              bgColor: "bg-surface-purple-100",
              textColor: "text-content-purple-700",
            };
            const taskId = crypto.randomUUID();
            await workflow.tasks.create({
              id: taskId,
              title: input.title,
              description:
                input.description ||
                "Scheduled from Calendar & Local Schedule.",
              status: input.status || "todo",
              priority: input.priority,
              category: input.category,
              assignee,
              dueDate: input.dueDate,
              clientId: null,
              currency: settings?.defaultCurrency || activeCurrency || "LKR",
              subtasks: [],
            });
            if (input.startTime || input.endTime) {
              saveTaskTimeSlot(taskId, {
                startTime: input.startTime || null,
                endTime: input.endTime || null,
              });
            }
            setTimeSlotVersion((v) => v + 1);
            showToast(
              `Added task "${input.title}" for ${input.dueDate}${input.startTime ? ` at ${input.startTime}` : ""}`,
            );
          }}
          onQuickCreateEvent={async (input) => {
            await createEvent(input);
            showToast(
              `Scheduled event "${input.title}" for ${input.startDate}`,
            );
          }}
          onNotify={(msg) => showToast(msg)}
        />
      </section>
      )}

      {/* UNIFIED CREATE NEW TASK OR EVENT MODAL */}
      <MotionPresence>
        {isAddModalOpen && (
          <Dialog onClose={() => closeAddTaskModal()} width={700}>
            <div className="app-dialog-header">
              <div>
                <h2 className="text-xl font-newspaper font-semibold text-content-neutral-900">
                  {newRecordType === "task"
                    ? "Create New Deliverable"
                    : "Schedule Calendar Event"}
                </h2>
                <p className="text-xs text-content-neutral-500 mt-0.5">
                  {newRecordType === "task"
                    ? "Add a task with scheduled date, time, and optional subcontractor outsourcing."
                    : "Schedule a local calendar event with date, start/end time, and client link."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {hasTaskDraft && newRecordType === "task" && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    onClick={handleRestoreTaskDraft}
                    className="text-xs gap-1.5 font-medium border-accent/40 text-accent hover:bg-accent/10"
                    title="Restore previously typed task draft"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </Button>
                )}
              </div>
            </div>
            <form onSubmit={handleCreateTask} className="app-dialog-form">
              <div className="app-dialog-body">
                {/* Record Type Selector (Select Task or Event inside the creation modal) */}
                <div>
                  <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                    Select Type (Task or Event)
                  </label>
                  <div className="grid grid-cols-2 gap-2.5 p-1 rounded-xl bg-surface-neutral-100 border border-line-neutral-200/80">
                    <button
                      type="button"
                      onClick={() => setNewRecordType("task")}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        newRecordType === "task"
                          ? "bg-accent text-white shadow-xs"
                          : "text-content-neutral-700 hover:text-content-neutral-900"
                      }`}
                    >
                      <CheckSquare className="w-3.5 h-3.5" />
                      <span>Task Deliverable</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewRecordType("event")}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        newRecordType === "event"
                          ? "bg-accent text-white shadow-xs"
                          : "text-content-neutral-700 hover:text-content-neutral-900"
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Calendar Event</span>
                    </button>
                  </div>
                </div>

                {/* Title */}
                <div>
                  <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                    {newRecordType === "task" ? "Task Title" : "Event Title"}{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={
                      newRecordType === "task"
                        ? "e.g. Production Database Migration"
                        : "e.g. Client Sprint Review & AI Architecture Demo"
                    }
                    className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Detailed requirements, acceptance criteria, or external links..."
                    className="ui-field ui-textarea w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all resize-none"
                  />
                </div>

                {/* Date & Time Row (Available for BOTH Task and Event) */}
                <div className="p-3.5 rounded-xl bg-surface-neutral-50/80 border border-line-neutral-200/80 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-content-neutral-700 uppercase tracking-wider">
                      Scheduled Date &amp; Time
                    </span>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-content-neutral-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newIsAllDay}
                        onChange={(e) => setNewIsAllDay(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-accent focus:ring-accent"
                      />
                      <span>All-day (no specific time)</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-content-neutral-600 mb-1">
                        {newRecordType === "task" ? "Due Date" : "Event Date"}
                      </label>
                      <input
                        type="date"
                        value={newDueDate}
                        onChange={(e) => setNewDueDate(e.target.value)}
                        className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all cursor-pointer"
                      />
                    </div>

                    {!newIsAllDay && (
                      <>
                        <div>
                          <label className="block text-[11px] font-semibold text-content-neutral-600 mb-1">
                            Start Time
                          </label>
                          <TimePickerInput
                            aria-label="Start time"
                            value={newStartTime}
                            onChange={(e) => setNewStartTime(e.target.value)}
                            className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-content-neutral-600 mb-1">
                            End Time
                          </label>
                          <TimePickerInput
                            aria-label="End time"
                            value={newEndTime}
                            onChange={(e) => setNewEndTime(e.target.value)}
                            className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all"
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {newRecordType === "task" ? (
                  <>
                    {/* Status & Priority Row */}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                          Initial Column / Status
                        </label>
                        <select
                          value={newStatus}
                          onChange={(e) =>
                            setNewStatus(e.target.value as TaskStatus)
                          }
                          className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                        >
                          <option value="todo">To Do</option>
                          <option value="in-progress">In Progress</option>
                          <option value="review">Under Review</option>
                          <option value="done">Done</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                          Priority
                        </label>
                        <select
                          value={newPriority}
                          onChange={(e) =>
                            setNewPriority(e.target.value as TaskPriority)
                          }
                          className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </div>
                    </div>

                    {/* Category & Client Row */}
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                          Category
                        </label>
                        <select
                          value={newCategory}
                          onChange={(e) =>
                            setNewCategory(e.target.value as TaskCategory)
                          }
                          className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                        >
                          <option value="Development">Development</option>
                          <option value="Design">Design</option>
                          <option value="Infrastructure">Infrastructure</option>
                          <option value="Legal">Legal</option>
                          <option value="Client Ops">Client Ops</option>
                          <option value="Documentation">Documentation</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                          Client Association
                        </label>
                        <select
                          value={newClientName}
                          onChange={(e) => setNewClientName(e.target.value)}
                          className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                        >
                          <option value="">No client / Internal</option>
                          {clients.map((client) => (
                            <option key={client.id} value={client.id}>
                              {client.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Subcontractor Outsourcing Section */}
                    <div className="pt-3 border-t border-line-neutral-100">
                      <label className="flex items-center gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newIsOutsourced}
                          onChange={(e) => setNewIsOutsourced(e.target.checked)}
                          className="w-4 h-4 rounded text-accent focus:ring-accent border-line-neutral-300"
                        />
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-content-neutral-900">
                          <GitFork className="w-3.5 h-3.5 text-accent" />
                          <span>Outsource this task to an external vendor</span>
                        </div>
                      </label>

                      {newIsOutsourced && (
                        <div className="motion-page mt-3.5 p-3.5 bg-surface-tinted rounded-xl border border-line-purple-200/60 grid grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-xs font-medium text-content-neutral-700 mb-1">
                              Subcontractor Vendor
                            </label>
                            <select
                              value={newOutsourcedVendor}
                              onChange={(e) =>
                                setNewOutsourcedVendor(e.target.value)
                              }
                              className="ui-field w-full px-3 border border-line-neutral-200 font-medium focus:outline-none focus:border-accent"
                            >
                              <option value="">Select a vendor</option>
                              {vendors.map((vendor) => (
                                <option key={vendor.id} value={vendor.name}>
                                  {vendor.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-content-neutral-700 mb-1">
                              Estimated Budget (
                              {clients.find(
                                (client) => client.id === newClientName,
                              )?.currency ||
                                settings?.defaultCurrency ||
                                activeCurrency ||
                                "LKR"}
                              )
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={newOutsourceBudget}
                              onChange={(e) =>
                                setNewOutsourceBudget(e.target.value)
                              }
                              placeholder="0"
                              className="ui-field w-full px-3 border border-line-neutral-200 font-medium focus:outline-none focus:border-accent"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  /* Event-specific fields inside the Unified Creation Modal */
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                          Event Type
                        </label>
                        <select
                          value={newEventCategory}
                          onChange={(e) =>
                            setNewEventCategory(e.target.value as EventCategory)
                          }
                          className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                        >
                          <option value="meeting">👥 Client Meeting</option>
                          <option value="milestone">
                            🚩 Project Milestone
                          </option>
                          <option value="review">🔍 Deliverable Review</option>
                          <option value="deadline">⏰ Hard Deadline</option>
                          <option value="reminder">
                            🔔 Follow-up Reminder
                          </option>
                          <option value="general">📅 General Schedule</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                          Client Association
                        </label>
                        <select
                          value={newClientName}
                          onChange={(e) => setNewClientName(e.target.value)}
                          className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                        >
                          <option value="">No client / Internal</option>
                          {clients.map((client) => (
                            <option key={client.id} value={client.id}>
                              {client.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                          Badge Color
                        </label>
                        <select
                          value={newEventColor}
                          onChange={(e) =>
                            setNewEventColor(e.target.value as EventColor)
                          }
                          className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                        >
                          <option value="blue">Ocean Blue</option>
                          <option value="emerald">Emerald</option>
                          <option value="amber">Amber Gold</option>
                          <option value="purple">Royal Purple</option>
                          <option value="rose">Crimson Rose</option>
                          <option value="cyan">Sky Cyan</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1.5">
                          Location / Meeting Link
                        </label>
                        <input
                          type="text"
                          value={newEventLocation}
                          onChange={(e) => setNewEventLocation(e.target.value)}
                          placeholder="e.g. Google Meet, Zoom, or Office"
                          className="ui-field w-full px-3.5 border border-line-neutral-200 focus:outline-none focus:border-accent"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => closeAddTaskModal()}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-1.5"
                >
                  <i className="fa-solid fa-plus text-xs" aria-hidden="true" />
                  <span>
                    {newRecordType === "task"
                      ? "Create Deliverable"
                      : "Schedule Event"}
                  </span>
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>

      {/* TASK DETAIL & SUBTASK CHECKLIST DRAWER/MODAL */}
      <MotionPresence>
        {selectedTaskForDetail && (
          <Dialog onClose={() => setSelectedTaskForDetail(null)} width={820}>
            <div className="app-dialog-header">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="task-category-tag">
                    {selectedTaskForDetail.category}
                  </span>
                  {(() => {
                    const priorityVisual = getPriorityVisual(
                      selectedTaskForDetail.priority,
                    );
                    return (
                      <span
                        title={priorityVisual.title}
                        className={`task-priority-pill task-priority-badge--${priorityVisual.tone}`}
                      >
                        <Flag
                          className="w-3 h-3"
                          strokeWidth={2.2}
                          fill="currentColor"
                          fillOpacity={0.28}
                          aria-hidden="true"
                        />
                        <span>{priorityVisual.label}</span>
                      </span>
                    );
                  })()}
                  {selectedTaskForDetail.clientName && (
                    <span className="text-xs text-content-neutral-400">
                      Client: {selectedTaskForDetail.clientName}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl font-semibold text-content-neutral-900 leading-snug">
                    {selectedTaskForDetail.title}
                  </h2>
                  <div className="flex items-center gap-2 shrink-0">
                    {isTaskEligibleForInvoicing(selectedTaskForDetail) && (
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() => {
                          const target = selectedTaskForDetail;
                          setSelectedTaskForDetail(null);
                          handleBillSingleTask(target);
                        }}
                        className="shrink-0 text-xs text-accent border-accent/30 hover:bg-accent/10 flex items-center gap-1.5 font-semibold"
                        title="Bill Task — Create an invoice from this completed deliverable"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Bill Task</span>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="small"
                      onClick={() => setTaskForSubmitWork(selectedTaskForDetail)}
                      className="shrink-0 text-xs text-content-emerald-700 dark:text-content-emerald-400 hover:bg-surface-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-1.5 font-medium border border-line-emerald-200/80"
                      title={
                        selectedTaskForDetail.status === "done"
                          ? "View deliverable handover details"
                          : "Submit work and mark deliverable Done"
                      }
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-content-emerald-600" />
                      <span>
                        {selectedTaskForDetail.status === "done"
                          ? "Handover Details"
                          : "Submit Work"}
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
            <div className="app-dialog-body">
              {/* Body */}
              <div className="app-dialog-section p-6 space-y-6 max-h-[75vh] overflow-y-auto">
                {/* Description */}
                <div>
                  <h4 className="text-xs font-semibold text-content-neutral-400 uppercase tracking-wider mb-2">
                    Description
                  </h4>
                  <label className="block text-sm">
                    Title
                    <input
                      key={`${selectedTaskForDetail.id}-title`}
                      aria-label="Task title"
                      className="ui-field w-full"
                      defaultValue={selectedTaskForDetail.title}
                      disabled={saving}
                      onBlur={(e) => {
                        if (
                          e.target.value.trim() &&
                          e.target.value !== selectedTaskForDetail.title
                        )
                          void saveTask(selectedTaskForDetail.id, {
                            title: e.target.value,
                          });
                      }}
                    />
                  </label>
                  <textarea
                    key={`${selectedTaskForDetail.id}-description`}
                    aria-label="Task description"
                    className="ui-field ui-textarea w-full mt-3"
                    defaultValue={selectedTaskForDetail.description}
                    disabled={saving}
                    onBlur={(e) => {
                      if (e.target.value !== selectedTaskForDetail.description)
                        void saveTask(selectedTaskForDetail.id, {
                          description: e.target.value,
                        });
                    }}
                  />
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {isElectron && detailGroup.length > 1 && (
                      <>
                        <Button
                          variant="secondary"
                          size="small"
                          disabled={saving || detailPosition < 1}
                          onClick={() =>
                            void reorderOnBoard(
                              selectedTaskForDetail.id,
                              detailGroup[detailPosition - 1].id,
                              "before",
                            )
                          }
                        >
                          Move up in priority
                        </Button>
                        <Button
                          variant="secondary"
                          size="small"
                          disabled={
                            saving || detailPosition >= detailGroup.length - 1
                          }
                          onClick={() =>
                            void reorderOnBoard(
                              selectedTaskForDetail.id,
                              detailGroup[detailPosition + 1].id,
                              "after",
                            )
                          }
                        >
                          Move down in priority
                        </Button>
                      </>
                    )}
                    {selectedTaskForDetail.status === "done" && (
                      <Button
                        variant="secondary"
                        size="small"
                        onClick={() =>
                          void sendCompletionDraft(selectedTaskForDetail)
                        }
                      >
                        Completion SMS draft
                      </Button>
                    )}
                  </div>
                  <div className="flex gap-4 mt-3 text-sm">
                    {selectedTaskForDetail.invoiceId && (
                      <Link
                        href={
                          selectedTaskInvoice
                            ? `/invoices?record=${encodeURIComponent(selectedTaskInvoice.id)}`
                            : "/invoices?trash=1"
                        }
                      >
                        {selectedTaskInvoice
                          ? `Open ${selectedTaskInvoice.code}`
                          : "Open Invoice Trash"}
                      </Link>
                    )}
                    {selectedTaskForDetail.clientId && (
                      <Link
                        href={`/clients?client=${encodeURIComponent(selectedTaskForDetail.clientId)}`}
                      >
                        Open client
                      </Link>
                    )}
                    {(() => {
                      const resolved = resolveDeliveryUrl(
                        selectedTaskForDetail,
                        { invoices, clients },
                      );
                      if (!resolved.hasLink) return null;
                      return (
                        <Button
                          variant="secondary"
                          size="small"
                          type="button"
                          onClick={(e) =>
                            openExternalLink(resolved.formattedUrl, e)
                          }
                          className="inline-flex items-center gap-1.5 text-xs text-accent font-semibold"
                          title={`${resolved.label}: ${resolved.url}`}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{resolved.label}</span>
                        </Button>
                      );
                    })()}
                  </div>
                  <TaskTiming task={selectedTaskForDetail} />
                </div>

                {/* Subtasks Checklist */}
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h4 className="text-xs font-semibold text-content-neutral-400 uppercase tracking-wider">
                      Checklist & Subtasks
                    </h4>
                    <span className="text-xs text-content-neutral-500 font-medium">
                      {
                        selectedTaskForDetail.subtasks.filter(
                          (s) => s.completed,
                        ).length
                      }{" "}
                      of {selectedTaskForDetail.subtasks.length} done
                    </span>
                  </div>

                  <div className="space-y-2">
                    {selectedTaskForDetail.subtasks.map((st) => (
                      <div
                        key={st.id}
                        onClick={() =>
                          handleToggleSubtask(selectedTaskForDetail.id, st.id)
                        }
                        className={`flex items-center gap-3 p-3 rounded-xl border transition-all cursor-pointer ${
                          st.completed
                            ? "bg-surface-emerald-50/50 border-line-emerald-200/60 text-content-neutral-500 line-through"
                            : "bg-surface border-line-neutral-200/90 text-content-neutral-900 hover:bg-surface-neutral-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={st.completed}
                          onChange={() => {}}
                          disabled={saving}
                          className="w-4 h-4 rounded text-content-emerald-600 focus:ring-line-emerald-500"
                        />
                        <span className="text-sm font-normal flex-1">
                          {st.title}
                        </span>
                        <Button
                          size="icon"
                          disabled={saving}
                          data-trash-popup="Delete Subtask"
                          aria-label={`Delete subtask ${st.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            void saveTask(selectedTaskForDetail.id, {
                              subtasks: selectedTaskForDetail.subtasks.filter(
                                (item) => item.id !== st.id,
                              ),
                            });
                          }}
                        >
                          <i className="fa-solid fa-trash" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <form
                    className="flex gap-2 mt-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (subtaskTitle.trim()) {
                        void saveTask(selectedTaskForDetail.id, {
                          subtasks: [
                            ...selectedTaskForDetail.subtasks,
                            {
                              id: crypto.randomUUID(),
                              title: subtaskTitle.trim(),
                              completed: false,
                            },
                          ],
                        }).then((saved) => {
                          if (saved) setSubtaskTitle("");
                        });
                      }
                    }}
                  >
                    <input
                      aria-label="New subtask"
                      className="ui-field flex-1"
                      value={subtaskTitle}
                      onChange={(e) => setSubtaskTitle(e.target.value)}
                      placeholder="Add a subtask"
                    />
                    <Button
                      type="submit"
                      disabled={saving || !subtaskTitle.trim()}
                    >
                      Add
                    </Button>
                  </form>
                </div>

                {/* Subcontractor Outsourcing Box */}
                <div className="p-4 rounded-xl bg-accent-pale border border-line-purple-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-surface-purple-100 flex items-center justify-center shrink-0 text-accent">
                      <GitFork className="w-5 h-5" />
                    </div>
                    <div>
                      <h5 className="text-sm font-semibold text-content-neutral-900">
                        {selectedTaskForDetail.isOutsourced
                          ? `Outsourced to ${selectedTaskForDetail.outsourcedVendor || "Vendor"}`
                          : "Outsource this Task"}
                      </h5>
                      <p className="text-xs text-content-neutral-600 mt-0.5">
                        {selectedTaskForDetail.isOutsourced
                          ? `Budget: ${selectedTaskForDetail.currency || activeCurrency || "LKR"} ${selectedTaskForDetail.outsourceBudget?.toLocaleString() || "Not set"}. Open Outsourcing to agree the contractor fee.`
                          : "Delegate this task to an external specialist or engineering agency."}
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    onClick={() => handleOutsourceTask(selectedTaskForDetail)}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      {selectedTaskForDetail.isOutsourced
                        ? "Open Outsourcing"
                        : "Outsource Task"}
                    </span>
                  </Button>
                </div>

                {/* Status, Priority, Category, Due Date & Time Editable Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-line-neutral-100 text-xs">
                  <div>
                    <span className="text-content-neutral-400 block mb-1">
                      Status
                    </span>
                    <select
                      aria-label="Task status"
                      value={selectedTaskForDetail.status}
                      disabled={saving}
                      onChange={async (e) => {
                        const newStatus = e.target.value as TaskStatus;
                        if (
                          newStatus === "done" &&
                          selectedTaskForDetail.status !== "done"
                        ) {
                          setTaskForSubmitWork(selectedTaskForDetail);
                        } else {
                          const saved = await saveTask(
                            selectedTaskForDetail.id,
                            { status: newStatus },
                          );
                          if (saved) {
                            showToast(
                              `Updated task status to ${newStatus.replace("-", " ")}`,
                            );
                          }
                        }
                      }}
                      className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800"
                    >
                      <option value="todo">To Do</option>
                      <option value="in-progress">In Progress</option>
                      <option value="review">Review</option>
                      <option value="done">Done</option>
                    </select>
                  </div>

                  <div>
                    <span className="text-content-neutral-400 block mb-1">
                      Priority
                    </span>
                    <select
                      aria-label="Task priority"
                      value={selectedTaskForDetail.priority}
                      disabled={saving}
                      onChange={async (e) => {
                        const nextPriority = e.target.value as TaskPriority;
                        const saved = await saveTask(selectedTaskForDetail.id, {
                          priority: nextPriority,
                        });
                        if (saved) {
                          showToast(`Updated priority to ${nextPriority}`);
                        }
                      }}
                      className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>

                  <div>
                    <span className="text-content-neutral-400 block mb-1">
                      Category
                    </span>
                    <select
                      aria-label="Task category"
                      value={selectedTaskForDetail.category}
                      disabled={saving}
                      onChange={async (e) => {
                        const nextCategory = e.target.value as TaskCategory;
                        const saved = await saveTask(selectedTaskForDetail.id, {
                          category: nextCategory,
                        });
                        if (saved) {
                          showToast(`Updated category to ${nextCategory}`);
                        }
                      }}
                      className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800"
                    >
                      <option value="Development">Development</option>
                      <option value="Design">Design</option>
                      <option value="Infrastructure">Infrastructure</option>
                      <option value="Legal">Legal</option>
                      <option value="Client Ops">Client Ops</option>
                      <option value="Documentation">Documentation</option>
                    </select>
                  </div>

                  <div>
                    <span className="text-content-neutral-400 block mb-1">
                      Due Date
                    </span>
                    <input
                      type="date"
                      aria-label="Task due date"
                      value={
                        selectedTaskForDetail.dueDate
                          ? selectedTaskForDetail.dueDate.split("T")[0]
                          : ""
                      }
                      disabled={saving}
                      onChange={async (e) => {
                        const nextDate = e.target.value;
                        const saved = await saveTask(selectedTaskForDetail.id, {
                          dueDate: nextDate,
                        });
                        if (saved) {
                          showToast(`Updated due date to ${nextDate}`);
                        }
                      }}
                      className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800 cursor-pointer"
                    />
                  </div>

                  <div>
                    <span className="text-content-neutral-400 block mb-1">
                      Start Time
                    </span>
                    <TimePickerInput
                      aria-label="Task start time"
                      value={(() => {
                        const slot = getTaskTimeSlot(selectedTaskForDetail.id);
                        return slot !== null
                          ? (slot.startTime ?? "")
                          : (selectedTaskForDetail.startTime ?? "");
                      })()}
                      disabled={saving}
                      onChange={(e) => {
                        const currentSlot = getTaskTimeSlot(
                          selectedTaskForDetail.id,
                        );
                        const existingEnd =
                          currentSlot !== null
                            ? currentSlot.endTime
                            : (selectedTaskForDetail.endTime ?? null);
                        saveTaskTimeSlot(selectedTaskForDetail.id, {
                          startTime: e.target.value || null,
                          endTime: existingEnd,
                        });
                        setTimeSlotVersion((v) => v + 1);
                      }}
                      className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800"
                    />
                  </div>

                  <div>
                    <span className="text-content-neutral-400 block mb-1">
                      End Time
                    </span>
                    <TimePickerInput
                      aria-label="Task end time"
                      value={(() => {
                        const slot = getTaskTimeSlot(selectedTaskForDetail.id);
                        return slot !== null
                          ? (slot.endTime ?? "")
                          : (selectedTaskForDetail.endTime ?? "");
                      })()}
                      disabled={saving}
                      onChange={(e) => {
                        const currentSlot = getTaskTimeSlot(
                          selectedTaskForDetail.id,
                        );
                        const existingStart =
                          currentSlot !== null
                            ? currentSlot.startTime
                            : (selectedTaskForDetail.startTime ?? "09:00");
                        saveTaskTimeSlot(selectedTaskForDetail.id, {
                          startTime: existingStart,
                          endTime: e.target.value || null,
                        });
                        setTimeSlotVersion((v) => v + 1);
                      }}
                      className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800"
                    />
                  </div>
                </div>
              </div>

              {/* Footer with Delete Action */}
            </div>
            <div className="app-dialog-footer">
              <Button
                variant="danger"
                disabled={saving}
                onClick={() => handleDeleteTask(selectedTaskForDetail.id)}
              >
                <i className="fa-solid fa-trash" aria-hidden="true" />
                <span>Delete Task</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setCalendarTargetDate(
                      selectedTaskForDetail.dueDate || localDateKey(new Date()),
                    );
                    setCalendarTargetTaskId(selectedTaskForDetail.id);
                    setSelectedEventToEdit(null);
                    setIsEventModalOpen(true);
                  }}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Schedule Event</span>
                </Button>

                <Button
                  variant="primary"
                  onClick={() => setSelectedTaskForDetail(null)}
                >
                  Close
                </Button>
              </div>
            </div>
          </Dialog>
        )}
      </MotionPresence>

      {/* USER LOCAL CALENDAR EVENT MODAL */}
      <EventModal
        isOpen={isEventModalOpen}
        onClose={() => {
          setIsEventModalOpen(false);
          setSelectedEventToEdit(null);
        }}
        eventToEdit={selectedEventToEdit}
        initialDate={calendarTargetDate}
        initialTaskId={calendarTargetTaskId}
        onSaved={(msg) => showToast(msg)}
      />
      {/* SUBMIT WORK POPUP MODAL */}
      <MotionPresence>
        {taskForSubmitWork && (
          <SubmitWorkModal
            key={taskForSubmitWork.id}
            task={taskForSubmitWork}
            isOpen={Boolean(taskForSubmitWork)}
            onClose={handleCloseSubmitWork}
            onSubmit={handleSubmitWork}
            saving={saving}
          />
        )}
      </MotionPresence>

      {/* LINKED INVOICE PREVIEW SHEET */}
      <MotionPresence>
        {previewInvoice && (
          <InvoiceDocumentSheet
            invoice={previewInvoice}
            onClose={() => setPreviewInvoice(null)}
            onOpenPdf={() => {
              const inv = previewInvoice;
              if (workflow?.files?.openInvoicePdf) {
                void workflow.files.openInvoicePdf(inv.id);
              } else {
                window.print();
              }
            }}
            onRecordPayment={() => {
              const inv = previewInvoice;
              setPreviewInvoice(null);
              router.push(`/invoices?invoice=${encodeURIComponent(inv.id)}`);
            }}
          />
        )}
      </MotionPresence>
    </div>
  );
}
