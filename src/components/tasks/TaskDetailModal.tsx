"use client";

import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  GitFork,
  Receipt,
} from "@/components/icons";
import TaskTiming from "@/components/tasks/TaskTiming";
import { Dialog } from "@/components/ui/Dialog";
import { TimePickerInput } from "@/components/ui/TimePickerInput";
import { Button } from "@/components/ui/Workspace";
import { isTaskEligibleForInvoicing } from "@/lib/data/DataProvider";
import { openExternalLink, resolveDeliveryUrl } from "@/lib/deliveryUrl";
import { getTaskTimeSlot, saveTaskTimeSlot } from "@/lib/local-calendar";
import { localDateKey } from "@/lib/visual-metrics";
import type { ClientWithStats, Currency, InvoiceWithClient } from "@/types/billing";
import type {
  TaskCategory,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from "@/types/tasks";
import type { TaskPatchInput } from "@/types/workflow";
import {
  TASK_CATEGORY_VALUES,
  TASK_PRIORITY_VALUES,
  TaskPriorityBadge,
} from "./task-presentation";

interface TaskDetailModalProps {
  task: TaskItem;
  selectedTaskInvoice: InvoiceWithClient | null | undefined;
  invoices: InvoiceWithClient[];
  clients: ClientWithStats[];
  activeCurrency?: Currency;
  isElectron: boolean;
  saving: boolean;
  detailGroup: TaskItem[];
  detailPosition: number;
  subtaskTitle: string;
  setSubtaskTitle: (value: string) => void;
  onTimeSlotChanged: () => void;
  saveTask: (id: string, patch: TaskPatchInput) => Promise<boolean>;
  reorderOnBoard: (
    taskId: string,
    targetTaskId: string,
    position: "before" | "after",
  ) => Promise<void>;
  onSendCompletionDraft: (task: TaskItem) => void | Promise<void>;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onOutsourceTask: (task: TaskItem) => void;
  onBillSingleTask: (task: TaskItem) => void;
  onSubmitWork: (task: TaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onScheduleEvent: (date: string, taskId: string) => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

export function TaskDetailModal({
  task,
  selectedTaskInvoice,
  invoices,
  clients,
  activeCurrency,
  isElectron,
  saving,
  detailGroup,
  detailPosition,
  subtaskTitle,
  setSubtaskTitle,
  onTimeSlotChanged,
  saveTask,
  reorderOnBoard,
  onSendCompletionDraft,
  onToggleSubtask,
  onOutsourceTask,
  onBillSingleTask,
  onSubmitWork,
  onDeleteTask,
  onScheduleEvent,
  onShowToast,
  onClose,
}: TaskDetailModalProps) {
  return (
    <Dialog onClose={onClose} width={820}>
      <div className="app-dialog-header">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="task-category-tag">{task.category}</span>
            <TaskPriorityBadge priority={task.priority} showLabel />
            {task.clientName && (
              <span className="text-xs text-content-neutral-400">
                Client: {task.clientName}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-content-neutral-900 leading-snug">
              {task.title}
            </h2>
            <div className="flex items-center gap-2 shrink-0">
              {isTaskEligibleForInvoicing(task) && (
                <Button
                  variant="secondary"
                  size="small"
                  onClick={() => {
                    onClose();
                    onBillSingleTask(task);
                  }}
                  className="shrink-0 text-xs text-accent border-accent/30 hover:bg-accent/10 flex items-center gap-2 font-semibold"
                  title="Bill Task — Create an invoice directly from this task"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Bill Task</span>
                </Button>
              )}
              <Button
                variant="ghost"
                size="small"
                onClick={() => onSubmitWork(task)}
                className="shrink-0 text-xs text-content-emerald-700 dark:text-content-emerald-400 hover:bg-surface-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-2 font-medium border border-line-emerald-200/80"
                title={
                  task.status === "done"
                    ? "View deliverable handover details"
                    : "Submit work and mark deliverable Done"
                }
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-content-emerald-600" />
                <span>
                  {task.status === "done" ? "Handover Details" : "Submit Work"}
                </span>
              </Button>
            </div>
          </div>
        </div>
      </div>
      <div className="app-dialog-body">
        <div className="app-dialog-section p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Description */}
          <div>
            <h4 className="text-xs font-semibold text-content-neutral-400 uppercase tracking-wider mb-2">
              Description
            </h4>
            <label className="block text-sm">
              Title
              <input
                key={`${task.id}-title`}
                aria-label="Task title"
                className="ui-field w-full"
                defaultValue={task.title}
                disabled={saving}
                onBlur={(e) => {
                  if (e.target.value.trim() && e.target.value !== task.title)
                    void saveTask(task.id, { title: e.target.value });
                }}
              />
            </label>
            <textarea
              key={`${task.id}-description`}
              aria-label="Task description"
              className="ui-field ui-textarea w-full mt-3"
              defaultValue={task.description}
              disabled={saving}
              onBlur={(e) => {
                if (e.target.value !== task.description)
                  void saveTask(task.id, { description: e.target.value });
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
                        task.id,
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
                    disabled={saving || detailPosition >= detailGroup.length - 1}
                    onClick={() =>
                      void reorderOnBoard(
                        task.id,
                        detailGroup[detailPosition + 1].id,
                        "after",
                      )
                    }
                  >
                    Move down in priority
                  </Button>
                </>
              )}
              {task.status === "done" && (
                <Button
                  variant="secondary"
                  size="small"
                  onClick={() => void onSendCompletionDraft(task)}
                >
                  Completion SMS draft
                </Button>
              )}
            </div>
            <div className="flex gap-4 mt-3 text-sm">
              {task.invoiceId && (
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
              {task.clientId && (
                <Link
                  href={`/clients?client=${encodeURIComponent(task.clientId)}`}
                >
                  Open client
                </Link>
              )}
              {(() => {
                const resolved = resolveDeliveryUrl(task, {
                  invoices,
                  clients,
                });
                if (!resolved.hasLink) return null;
                return (
                  <Button
                    variant="secondary"
                    size="small"
                    type="button"
                    onClick={(e) => openExternalLink(resolved.formattedUrl, e)}
                    className="inline-flex items-center gap-2 text-xs text-accent font-semibold"
                    title={`${resolved.label}: ${resolved.url}`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{resolved.label}</span>
                  </Button>
                );
              })()}
            </div>
            <TaskTiming task={task} />
          </div>

          {/* Subtasks Checklist */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-semibold text-content-neutral-400 uppercase tracking-wider">
                Checklist & Subtasks
              </h4>
              <span className="text-xs text-content-neutral-500 font-medium">
                {task.subtasks.filter((s) => s.completed).length} of{" "}
                {task.subtasks.length} done
              </span>
            </div>

            <div className="space-y-2">
              {task.subtasks.map((st) => (
                <div
                  key={st.id}
                  onClick={() => onToggleSubtask(task.id, st.id)}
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
                  <span className="text-sm font-normal flex-1">{st.title}</span>
                  <Button
                    size="icon"
                    disabled={saving}
                    data-trash-popup="Delete Subtask"
                    aria-label={`Delete subtask ${st.title}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void saveTask(task.id, {
                        subtasks: task.subtasks.filter(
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
                  void saveTask(task.id, {
                    subtasks: [
                      ...task.subtasks,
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
              <Button type="submit" disabled={saving || !subtaskTitle.trim()}>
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
                  {task.isOutsourced
                    ? `Outsourced to ${task.outsourcedVendor || "Vendor"}`
                    : "Outsource this Task"}
                </h5>
                <p className="text-xs text-content-neutral-600 mt-1">
                  {task.isOutsourced
                    ? `Budget: ${task.currency || activeCurrency || "LKR"} ${task.outsourceBudget?.toLocaleString() || "Not set"}. Open Outsourcing to agree the contractor fee.`
                    : "Delegate this task to an external specialist or engineering agency."}
                </p>
              </div>
            </div>

            <Button variant="primary" onClick={() => onOutsourceTask(task)}>
              <ExternalLink className="w-3.5 h-3.5" />
              <span>
                {task.isOutsourced ? "Open Outsourcing" : "Outsource Task"}
              </span>
            </Button>
          </div>

          {/* Status, Priority, Category, Due Date & Time Editable Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-3 border-t border-line-neutral-100 text-xs">
            <div>
              <span className="text-content-neutral-400 block mb-1">Status</span>
              <select
                aria-label="Task status"
                value={task.status}
                disabled={saving}
                onChange={async (e) => {
                  const newStatus = e.target.value as TaskStatus;
                  if (newStatus === "done" && task.status !== "done") {
                    onSubmitWork(task);
                  } else {
                    const saved = await saveTask(task.id, {
                      status: newStatus,
                    });
                    if (saved) {
                      onShowToast(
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
                value={task.priority}
                disabled={saving}
                onChange={async (e) => {
                  const nextPriority = e.target.value as TaskPriority;
                  const saved = await saveTask(task.id, {
                    priority: nextPriority,
                  });
                  if (saved) {
                    onShowToast(`Updated priority to ${nextPriority}`);
                  }
                }}
                className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800"
              >
                {TASK_PRIORITY_VALUES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="text-content-neutral-400 block mb-1">
                Category
              </span>
              <select
                aria-label="Task category"
                value={task.category}
                disabled={saving}
                onChange={async (e) => {
                  const nextCategory = e.target.value as TaskCategory;
                  const saved = await saveTask(task.id, {
                    category: nextCategory,
                  });
                  if (saved) {
                    onShowToast(`Updated category to ${nextCategory}`);
                  }
                }}
                className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800"
              >
                {TASK_CATEGORY_VALUES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="text-content-neutral-400 block mb-1">
                Due Date
              </span>
              <input
                type="date"
                aria-label="Task due date"
                value={task.dueDate ? task.dueDate.split("T")[0] : ""}
                disabled={saving}
                onChange={async (e) => {
                  const nextDate = e.target.value;
                  const saved = await saveTask(task.id, {
                    dueDate: nextDate,
                  });
                  if (saved) {
                    onShowToast(`Updated due date to ${nextDate}`);
                  }
                }}
                className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800 cursor-pointer"
              />
            </div>

            {(
              [
                {
                  field: "startTime",
                  label: "Start Time",
                  ariaLabel: "Task start time",
                },
                {
                  field: "endTime",
                  label: "End Time",
                  ariaLabel: "Task end time",
                },
              ] as const
            ).map(({ field, label, ariaLabel }) => {
              const slot = getTaskTimeSlot(task.id);
              const startVal =
                slot !== null ? slot.startTime : (task.startTime ?? null);
              const endVal =
                slot !== null ? slot.endTime : (task.endTime ?? null);
              const currentVal = field === "startTime" ? startVal : endVal;
              return (
                <div key={field}>
                  <span className="text-content-neutral-400 block mb-1">
                    {label}
                  </span>
                  <TimePickerInput
                    aria-label={ariaLabel}
                    value={currentVal ?? ""}
                    disabled={saving}
                    onChange={(e) => {
                      const nextValue = e.target.value || null;
                      saveTaskTimeSlot(
                        task.id,
                        field === "startTime"
                          ? { startTime: nextValue, endTime: endVal }
                          : {
                              startTime: startVal ?? "09:00",
                              endTime: nextValue,
                            },
                      );
                      onTimeSlotChanged();
                    }}
                    className="ui-field w-full px-2 border border-line-neutral-200 font-medium text-content-neutral-800"
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="app-dialog-footer">
        <Button
          variant="danger"
          disabled={saving}
          onClick={() => onDeleteTask(task.id)}
        >
          <i className="fa-solid fa-trash" aria-hidden="true" />
          <span>Delete Task</span>
        </Button>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              onScheduleEvent(task.dueDate || localDateKey(new Date()), task.id)
            }
          >
            <Calendar className="w-3.5 h-3.5" />
            <span>Schedule Event</span>
          </Button>

          <Button variant="primary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
