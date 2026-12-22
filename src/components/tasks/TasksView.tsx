"use client";
import {
  PRIORITY_OPTIONS,
  CATEGORY_OPTIONS,
  getInvoiceLinkPalette,
  HighlightText,
  columnDefinitions,
  TaskPriorityBadge,
  TaskInvoiceChip,
  TaskRowActions,
} from "./task-presentation";
import { useTrashWithUndo } from "@/lib/use-trash-with-undo";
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
import { useWorkspaceDraft } from "@/lib/useWorkspaceDraft";

import { profileStorageKey } from "@/lib/profile-scope";
import { compareBoardTasks } from "@/lib/task-order";
import { openMessageDraft, smsDraft } from "@/lib/message-drafts";
import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { TaskFormModal, type NewTaskDraft } from "./TaskFormModal";
import { TaskDetailModal } from "./TaskDetailModal";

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
  CheckSquare,
  Receipt,
  ListChecks,
} from "@/components/icons";
import { nextTaskStage } from "@/lib/payment-summary";
import {
  TaskItem,
  TaskStatus,
} from "@/types/tasks";
import type {
  CalendarEventItem,
} from "@/types/calendar";
import dynamic from "next/dynamic";
import { useData, isTaskEligibleForInvoicing } from "@/lib/data/DataProvider";
import type { InvoiceWithClient } from "@/types/billing";
import type { TaskPatchInput } from "@/types/workflow";
import { resolveDeliveryUrl, openExternalLink } from "@/lib/deliveryUrl";
import { SelectDropdown } from "@/components/ui/SelectDropdown";
import {
  saveTaskTimeSlot,
  normalizeAndAutoFixDate,
  normalizeAndAutoFixTimeRange,
} from "@/lib/local-calendar";
const TaskCalendarView = dynamic(
  () => import("@/components/tasks/TaskCalendarView"),
  { ssr: false },
);
const EventModal = dynamic(() => import("@/components/tasks/EventModal"), {
  ssr: false,
});
const SubmitWorkModal = dynamic(
  () => import("@/components/tasks/SubmitWorkModal"),
  { ssr: false },
);
const InvoiceDocumentSheet = dynamic(
  () => import("@/components/invoices/InvoiceDocumentSheet"),
  { ssr: false },
);

const INITIAL_TASK_DRAFT: NewTaskDraft = {
  newRecordType: "task",
  newTitle: "",
  newDescription: "",
  newStatus: "todo",
  newPriority: "medium",
  newCategory: "Development",
  newDueDate: "",
  newStartTime: "10:00",
  newEndTime: "11:00",
  newIsAllDay: false,
  newEventCategory: "meeting",
  newEventColor: "blue",
  newEventLocation: "",
  newClientName: "",
  newIsOutsourced: false,
  newOutsourcedVendor: "",
  newOutsourceBudget: "",
};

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
      if (
        typeof window !== "undefined" &&
        window.location.hash === "#calendar"
      ) {
        return "calendar";
      }
      return resolvedDefaultView;
    },
  );
  const [prevViewParam, setPrevViewParam] = useState(viewParam);
  if (prevViewParam !== viewParam) {
    setPrevViewParam(viewParam);
    if (
      viewParam === "calendar" ||
      viewParam === "list" ||
      viewParam === "kanban"
    ) {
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
  const [hasOpenedEventModal, setHasOpenedEventModal] = useState(false);
  if (isEventModalOpen && !hasOpenedEventModal) {
    setHasOpenedEventModal(true);
  }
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
  const trashWithUndo = useTrashWithUndo();

  const leadFreelancerName =
    settings?.businessName?.trim() || "Lead Freelancer";
  const buildLeadAssignee = () => ({
    name: leadFreelancerName,
    avatarLetter: (leadFreelancerName[0] || "L").toUpperCase(),
    bgColor: "bg-surface-purple-100",
    textColor: "text-content-purple-700",
  });

  const openEventModal = (
    date: string,
    taskId = "",
    eventToEdit: CalendarEventItem | null = null,
  ) => {
    setCalendarTargetDate(date);
    setCalendarTargetTaskId(taskId);
    setSelectedEventToEdit(eventToEdit);
    setIsEventModalOpen(true);
  };

  // Form State for Unified New Task / Event Creation Modal
  const [newDraft, setNewDraft] = useState<NewTaskDraft>(INITIAL_TASK_DRAFT);
  const patchDraft = (patch: Partial<NewTaskDraft>) =>
    setNewDraft((prev) => ({ ...prev, ...patch }));
  const draftStore = useWorkspaceDraft("task");
  const [timeSlotVersion, setTimeSlotVersion] = useState(0);

  const isTaskFormDirty = () =>
    Boolean(
      newDraft.newTitle.trim() ||
        newDraft.newDescription.trim() ||
        newDraft.newDueDate.trim() ||
        newDraft.newClientName.trim() ||
        newDraft.newOutsourcedVendor.trim() ||
        newDraft.newOutsourceBudget.trim(),
    );

  const saveTaskDraft = async () => {
    if (!isTaskFormDirty()) return;
    return draftStore.save(newDraft);
  };

  const handleRestoreTaskDraft = async () => {
    const draft = await draftStore.read();
    if (!draft) return;
    setNewDraft((prev) => ({ ...prev, ...draft }));
    showToast("Draft restored");
  };

  const closeAddTaskModal = async (saveDraft = true) => {
    if (saveDraft) {
      if ((await saveTaskDraft()) === false) return;
    }
    setIsAddModalOpen(false);
  };

  const openAddTaskModal = async (
    status: TaskStatus = "todo",
    extra?: Partial<NewTaskDraft>,
  ) => {
    patchDraft({ newStatus: status, ...extra });
    await draftStore.read();
    setIsAddModalOpen(true);
  };

  useWorkspaceCommand("create", () => {
    void openAddTaskModal("todo", { newRecordType: "task" });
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
        type === "error" ? undefined : /\b(deleted|removed)\b/i.test(
            message,
          ) ? (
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
    let todo = 0;
    let inProgress = 0;
    let review = 0;
    let completed = 0;
    let outsourced = 0;
    let outsourcedInDelivery = 0;
    let outsourcedDone = 0;
    for (const t of tasks) {
      if (t.status === "todo") todo++;
      else if (t.status === "in-progress") inProgress++;
      else if (t.status === "review") review++;
      else if (t.status === "done") completed++;
      if (t.isOutsourced) {
        outsourced++;
        if (t.status === "done") outsourcedDone++;
        else outsourcedInDelivery++;
      }
    }
    const completionRate =
      total > 0 ? Math.round((completed / total) * 100) : 0;
    const completedByMonth = recentMonths().map((month) => ({
      ...month,
      value: tasks.filter(
        (task) =>
          task.status === "done" && task.completedAt?.startsWith(month.key),
      ).length,
    }));

    return {
      total,
      todo,
      inProgress,
      review,
      outsourced,
      outsourcedInDelivery,
      outsourcedDone,
      completed,
      completionRate,
      completedByMonth,
    };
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
      showToast(
        `Moved "${task.title}" to ${transition.next.replace("-", " ")}`,
      );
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
      setSelectedBatchTaskIds(unbilledTasks.map((t) => t.id));
    }
  };

  const handleToggleBatchTaskSelection = (
    taskId: string,
    e?: React.MouseEvent,
  ) => {
    e?.stopPropagation();
    setSelectedBatchTaskIds((prev) =>
      prev.includes(taskId)
        ? prev.filter((id) => id !== taskId)
        : [...prev, taskId],
    );
  };

  /**
   * Navigates to `/invoices` with the selected unbilled task IDs so they can be
   * imported as line items into a new client invoice (Workflow B: Task-First Invoicing).
   */
  const handleSubmitBatchInvoice = () => {
    if (selectedBatchTaskIds.length === 0) {
      showToast("Select at least one task to invoice");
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
      router.push("/trash");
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
    const {
      newRecordType,
      newTitle,
      newDescription,
      newStatus,
      newPriority,
      newCategory,
      newDueDate,
      newStartTime,
      newEndTime,
      newIsAllDay,
      newEventCategory,
      newEventColor,
      newEventLocation,
      newClientName,
      newIsOutsourced,
      newOutsourcedVendor,
      newOutsourceBudget,
    } = newDraft;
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
        await draftStore.clear();
        closeAddTaskModal(false);
        patchDraft({ newTitle: "", newDescription: "", newEventLocation: "" });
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
      assignee: buildLeadAssignee(),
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
    await draftStore.clear();
    closeAddTaskModal(false);

    // Reset Form
    const createdTitle = newTitle.trim();
    patchDraft({
      newTitle: "",
      newDescription: "",
      newClientName: "",
      newDueDate: "",
      newIsOutsourced: false,
      newOutsourcedVendor: "",
      newOutsourceBudget: "",
    });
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
   * Soft-deletes tasks into Trash (sets `deletedAt` + deletion token)
   * and shows a 6-second Undo action toast to restore them immediately.
   */
  const softDeleteTasks = async (
    taskIds: string[],
    opts: {
      singleTitle?: string;
      onAfterRemove: () => void;
    },
  ) => {
    if (!taskIds.length || saving) return;
    const isSingle = taskIds.length === 1 && opts.singleTitle !== undefined;
    setSaving(true);
    let undoToken: string | null = null;
    let deletedCount = 0;
    try {
      await trashWithUndo({
        kind: "task",
        ids: taskIds,
        label: isSingle ? `"${opts.singleTitle}"` : "tasks",
        remove: async () => {
          if (isElectron) {
            const result = await workflow.tasks.removeMany(taskIds);
            deletedCount = result.deleted;
            if (result.deleted) {
              undoToken = result.token;
              rememberTaskDeletion(result.token);
            }
          } else if (taskIds.length === 1) {
            await workflow.tasks.remove(taskIds[0]);
            deletedCount = 1;
          } else {
            const result = await workflow.tasks.removeMany(taskIds);
            deletedCount = result.deleted;
          }
        },
        onAfterRemove: opts.onAfterRemove,
        restore: async () => {
          if (!undoToken) return { restored: 0 };
          const res = await workflow.tasks.undoRemove(undoToken);
          rememberTaskDeletion(null);
          return res;
        },
        undoable: () => isElectron && deletedCount > 0,
        movedMessage: () =>
          isElectron
            ? isSingle
              ? opts.singleTitle
                ? `Moved "${opts.singleTitle}" to Trash.`
                : "Moved task to Trash."
              : deletedCount === 1
                ? "Moved task to Trash."
                : `Moved ${deletedCount} tasks to Trash.`
            : isSingle
              ? opts.singleTitle
                ? `Task "${opts.singleTitle}" deleted`
                : "Task deleted"
              : `Deleted ${deletedCount} tasks.`,
        restoredMessage: (res) => {
          const restoredCount =
            (res as { restored?: number } | undefined)?.restored ?? deletedCount;
          if (isSingle) {
            return opts.singleTitle
              ? `Restored "${opts.singleTitle}" from Trash.`
              : "Task restored from Trash.";
          }
          return restoredCount === 1
            ? "Restored 1 task."
            : `Restored ${restoredCount} tasks.`;
        },
        errorFallback: isSingle
          ? "Could not delete task."
          : "Could not delete the tasks.",
        restoreErrorFallback: isSingle
          ? "Could not restore task from Trash."
          : "Could not restore tasks from Trash.",
      });
    } finally {
      setSaving(false);
    }
  };

  const deleteSelectedTasks = () =>
    softDeleteTasks(selectedForDeletion, {
      onAfterRemove: () => {
        setSelectedForDeletion([]);
        setSelectingTasks(false);
      },
    });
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
    const target = tasks.find((t) => t.id === taskId);
    await softDeleteTasks([taskId], {
      singleTitle: target?.title ?? "",
      onAfterRemove: () => setSelectedTaskForDetail(null),
    });
  };

  return (
    <div className="workspace-page motion-page">
      {error && (
        <p role="alert" className="ui-card p-4 text-content-rose-700">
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
        <div className="flex items-center gap-3 flex-wrap">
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

          {/* Create Event Button (hidden in Calendar view where Schedule Event is shown right below) */}
          {viewMode !== "calendar" && (
            <Button
              variant="secondary"
              onClick={() => openEventModal(localDateKey(new Date()))}
              title="Schedule a client meeting, milestone review, or deadline"
            >
              <Calendar className="w-4 h-4" />
              <span>New Event</span>
            </Button>
          )}

          {/* Create Task Button */}
          <Button
            variant="primary"
            onClick={() => openAddTaskModal("todo")}
            className="flex items-center gap-2"
          >
            <i className="fa-solid fa-plus text-xs" aria-hidden="true" />
            <span>New Task</span>
          </Button>
        </div>
      </PageHeader>
      {/* ==============================================================          ZENTRA 3-CARD SPRINT BENTO HEADER ROW
         ===================================================================== */}
      {viewMode !== "calendar" && (
      <>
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
                value: stats.todo,
                display: `${stats.todo}`,
              },
              {
                label: "In progress",
                value: stats.inProgress,
                display: `${stats.inProgress}`,
              },
              {
                label: "Review",
                value: stats.review,
                display: `${stats.review}`,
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
            points={stats.completedByMonth}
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
                value: stats.outsourcedInDelivery,
                display: `${stats.outsourcedInDelivery} ${stats.outsourcedInDelivery === 1 ? "task" : "tasks"}`,
                tone: "pink",
              },
              {
                label: "Completed",
                value: stats.outsourcedDone,
                display: `${stats.outsourcedDone} ${stats.outsourcedDone === 1 ? "task" : "tasks"}`,
                tone: "green",
              },
            ]}
          />
        </section>
      </div>

      {/* Filter & Search Bar */}
      <div className="ui-card p-4 px-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input - Strictly searches task title */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-content-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
        <div className="flex items-center gap-3 flex-wrap">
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

          {isElectron && (
            <>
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
            </>
          )}
        </div>
      </div>
      </>
      )}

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
            const colStripeClass = col.stripeClass;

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
                        className={`zentra-pill-badge !px-2 !py-1 !text-[11px] ${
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

                    <div className="flex items-center gap-2">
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
                    <div className="mb-3 p-2 rounded-xl bg-accent/8 border border-accent/25 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const eligible = columnTasks.filter(
                              isTaskEligibleForInvoicing,
                            );
                            setSelectedBatchTaskIds(eligible.map((t) => t.id));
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
                        className="!h-6 !px-3 !text-[10.5px] gap-1"
                      >
                        <Receipt className="w-3 h-3" />
                        <span>
                          Create Invoice ({selectedBatchTaskIds.length})
                        </span>
                      </Button>
                    </div>
                  )}

                  {/* Mini Diagonal-Striped Column Strip */}
                  <div className="w-full h-[8px] rounded-full bg-surface-neutral-100 flex items-center overflow-hidden">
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
                        className="flex items-center gap-2"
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
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                {col.id === "done" &&
                                  isBatchInvoicingMode &&
                                  isUnbilledDone && (
                                    <input
                                      type="checkbox"
                                      checked={isBatchSelected}
                                      onChange={() => {}}
                                      onClick={(e) =>
                                        handleToggleBatchTaskSelection(
                                          task.id,
                                          e,
                                        )
                                      }
                                      aria-label={`Select ${task.title} for batch invoice`}
                                      className="w-3.5 h-3.5 rounded text-accent focus:ring-accent cursor-pointer"
                                    />
                                  )}
                                <span className="task-category-tag">
                                  {task.category}
                                </span>

                                <TaskPriorityBadge priority={task.priority} />

                                {matched && (
                                  <span className="text-[9px] font-bold px-2 py-1 rounded-full bg-accent-soft text-accent uppercase tracking-wider">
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
                            <div className="mt-3 pt-3 border-t border-line-neutral-100">
                              <div className="flex items-center justify-between text-[11px] text-content-neutral-500 mb-1">
                                <span className="flex items-center gap-1 font-medium">
                                  <CheckSquare className="w-3 h-3 text-content-neutral-400" />
                                  <span>
                                    {task.subtasks.length > 0
                                      ? `Subtasks (${completedSubtasks}/${task.subtasks.length})`
                                      : task.status === "done"
                                        ? "Completed"
                                        : "No subtasks"}
                                  </span>
                                </span>
                                <span className="font-semibold tabular-nums text-content-neutral-900">
                                  {taskProgressPct === null
                                    ? "—"
                                    : `${taskProgressPct}%`}
                                </span>
                              </div>
                              <div className="w-full h-[14px] rounded-[5px] bg-surface border border-line-neutral-200/60 flex items-center overflow-hidden">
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
                            <div className="mt-3 pt-3 border-t border-line-neutral-100 flex items-center justify-between gap-2 flex-wrap">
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
                                  <TaskInvoiceChip
                                    code={resolvedInvoiceCode}
                                    palette={invoicePalette}
                                    highlighted={isInvoiceHoverLinked}
                                    ariaLabel={`Linked to Invoice ${resolvedInvoiceCode}`}
                                    onClick={(e) =>
                                      handleOpenLinkedInvoicePreview(task, e)
                                    }
                                  />
                                )}
                              </div>

                              <TaskRowActions
                                task={task}
                                variant="kanban"
                                isUnbilledDone={isUnbilledDone}
                                deliveryLink={resolveDeliveryUrl(task, {
                                  invoices,
                                  clients,
                                })}
                                deleteDisabled={
                                  !isElectron || isLoading || saving
                                }
                                onBillTask={handleBillSingleTask}
                                onAdvanceStage={(t, e) =>
                                  void handleAdvanceStage(t, e)
                                }
                                onSubmitWork={setTaskForSubmitWork}
                                onOpenDelivery={openExternalLink}
                                onOutsource={handleOutsourceTask}
                                onDelete={(id) => void handleDeleteTask(id)}
                              />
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
                      <td className="py-3 px-4 font-medium text-content-neutral-900 max-w-xs">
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
                            <TaskInvoiceChip
                              code={resolvedInvoiceCode}
                              palette={invoicePalette}
                              highlighted={isInvoiceHoverLinked}
                              onClick={(e) =>
                                handleOpenLinkedInvoicePreview(task, e)
                              }
                            />
                          )}
                        </div>
                        <div className="text-xs text-content-neutral-400 truncate">
                          {task.clientName
                            ? `Client: ${task.clientName}`
                            : task.description}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className="task-category-tag">
                          {task.category}
                        </span>
                      </td>
                      <td className="py-3 px-4">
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
                      <td className="py-3 px-4">
                        <TaskPriorityBadge
                          priority={task.priority}
                          showLabel
                        />
                      </td>
                      <td className="py-3 px-4 text-xs text-content-neutral-500">
                        {task.dueDate || "No due date"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <TaskRowActions
                          task={task}
                          variant="list"
                          isUnbilledDone={isUnbilledDone}
                          deleteDisabled={!isElectron || isLoading || saving}
                          onBillTask={handleBillSingleTask}
                          onSubmitWork={setTaskForSubmitWork}
                          onOutsource={handleOutsourceTask}
                          onDelete={(id) => void handleDeleteTask(id)}
                        />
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-accent-soft/60 dark:bg-accent-soft/20 text-accent border border-accent/30 flex items-center justify-center shrink-0 shadow-2xs">
                <Calendar className="w-4 h-4 text-accent" />
              </span>
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <h2 className="text-lg font-newspaper font-semibold text-content-neutral-900">
                  Calendar &amp; Schedule
                </h2>
                <span className="inline-flex items-center gap-2 px-2 py-1 text-[11px] font-semibold rounded-full bg-accent/10 text-accent border border-accent/20">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
                  Live Sync
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                variant="secondary"
                size="small"
                onClick={() => openEventModal(localDateKey(new Date()))}
                className="gap-2"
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
              void openAddTaskModal("todo", { newDueDate: dateStr });
            }}
            onAddEventForDate={(dateStr) => openEventModal(dateStr)}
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
                  err instanceof Error
                    ? err.message
                    : "Could not delete event.",
                  "error",
                );
              }
            }}
            onQuickCreateTask={async (input) => {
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
                assignee: buildLeadAssignee(),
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
          <TaskFormModal
            draft={newDraft}
            patchDraft={patchDraft}
            draftAvailable={draftStore.available}
            onRestoreDraft={handleRestoreTaskDraft}
            clients={clients}
            vendors={vendors}
            defaultCurrency={settings?.defaultCurrency}
            activeCurrency={activeCurrency}
            saving={saving}
            onSubmit={handleCreateTask}
            onClose={() => closeAddTaskModal()}
          />
        )}
      </MotionPresence>

      {/* TASK DETAIL & SUBTASK CHECKLIST DRAWER/MODAL */}
      <MotionPresence>
        {selectedTaskForDetail && (
          <TaskDetailModal
            task={selectedTaskForDetail}
            selectedTaskInvoice={selectedTaskInvoice}
            invoices={invoices}
            clients={clients}
            activeCurrency={activeCurrency}
            isElectron={isElectron}
            saving={saving}
            detailGroup={detailGroup}
            detailPosition={detailPosition}
            subtaskTitle={subtaskTitle}
            setSubtaskTitle={setSubtaskTitle}
            onTimeSlotChanged={() => setTimeSlotVersion((v) => v + 1)}
            saveTask={saveTask}
            reorderOnBoard={reorderOnBoard}
            onSendCompletionDraft={sendCompletionDraft}
            onToggleSubtask={handleToggleSubtask}
            onOutsourceTask={handleOutsourceTask}
            onBillSingleTask={handleBillSingleTask}
            onSubmitWork={setTaskForSubmitWork}
            onDeleteTask={handleDeleteTask}
            onScheduleEvent={openEventModal}
            onShowToast={showToast}
            onClose={() => setSelectedTaskForDetail(null)}
          />
        )}
      </MotionPresence>

      {/* USER LOCAL CALENDAR EVENT MODAL */}
      {(hasOpenedEventModal || isEventModalOpen || Boolean(selectedEventToEdit)) && (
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
      )}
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
