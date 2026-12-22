"use client";

import type { FormEvent } from "react";
import { Calendar, CheckSquare, GitFork } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { DraftRestoreButton } from "@/components/ui/DraftRestoreButton";
import { TimePickerInput } from "@/components/ui/TimePickerInput";
import { Button } from "@/components/ui/Workspace";
import type { ClientWithStats, Currency } from "@/types/billing";
import type { EventCategory, EventColor } from "@/types/calendar";
import type { VendorItem } from "@/types/outsourcing";
import type { TaskCategory, TaskPriority, TaskStatus } from "@/types/tasks";
import {
  EVENT_CATEGORY_OPTIONS,
  EVENT_COLOR_OPTIONS,
} from "./calendar-presentation";
import {
  TASK_CATEGORY_VALUES,
  TASK_PRIORITY_VALUES,
  columnDefinitions,
} from "./task-presentation";

export interface NewTaskDraft {
  newRecordType: "task" | "event";
  newTitle: string;
  newDescription: string;
  newStatus: TaskStatus;
  newPriority: TaskPriority;
  newCategory: TaskCategory;
  newDueDate: string;
  newStartTime: string;
  newEndTime: string;
  newIsAllDay: boolean;
  newEventCategory: EventCategory;
  newEventColor: EventColor;
  newEventLocation: string;
  newClientName: string;
  newIsOutsourced: boolean;
  newOutsourcedVendor: string;
  newOutsourceBudget: string;
}

interface TaskFormModalProps {
  draft: NewTaskDraft;
  patchDraft: (patch: Partial<NewTaskDraft>) => void;
  draftAvailable: boolean;
  onRestoreDraft: () => void;
  clients: ClientWithStats[];
  vendors: VendorItem[];
  defaultCurrency?: Currency;
  activeCurrency?: Currency;
  saving: boolean;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export function TaskFormModal({
  draft,
  patchDraft,
  draftAvailable,
  onRestoreDraft,
  clients,
  vendors,
  defaultCurrency,
  activeCurrency,
  saving,
  onSubmit,
  onClose,
}: TaskFormModalProps) {
  return (
    <Dialog onClose={onClose} width={700}>
      <div className="app-dialog-header">
        <div>
          <h2 className="text-xl font-newspaper font-semibold text-content-neutral-900">
            {draft.newRecordType === "task"
              ? "Create New Deliverable"
              : "Schedule Calendar Event"}
          </h2>
          <p className="text-xs text-content-neutral-500 mt-1">
            {draft.newRecordType === "task"
              ? "Add a task with scheduled date, time, and optional subcontractor outsourcing."
              : "Schedule a local calendar event with date, start/end time, and client link."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <DraftRestoreButton
            visible={draftAvailable}
            onRestore={onRestoreDraft}
            label="Restore"
          />
        </div>
      </div>
      <form onSubmit={onSubmit} className="app-dialog-form">
        <div className="app-dialog-body">
          {/* Record Type Selector (Select Task or Event inside the creation modal) */}
          <div>
            <span className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1">
              Select Type (Task or Event)
            </span>
            <div className="grid grid-cols-2 gap-3 p-1 rounded-xl bg-surface-neutral-100 border border-line-neutral-200/80">
              {(
                [
                  { id: "task", label: "Task Deliverable", Icon: CheckSquare },
                  { id: "event", label: "Calendar Event", Icon: Calendar },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => patchDraft({ newRecordType: id })}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    draft.newRecordType === id
                      ? "bg-accent-solid text-white shadow-xs"
                      : "text-content-neutral-700 hover:text-content-neutral-900"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label
              htmlFor="new-task-title"
              className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
            >
              {draft.newRecordType === "task" ? "Task Title" : "Event Title"}{" "}
              <span className="text-content-rose-500 font-bold">*</span>
            </label>
            <input
              id="new-task-title"
              type="text"
              required
              value={draft.newTitle}
              onChange={(e) => patchDraft({ newTitle: e.target.value })}
              placeholder={
                draft.newRecordType === "task"
                  ? "e.g. Production Database Migration"
                  : "e.g. Client Sprint Review & AI Architecture Demo"
              }
              className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all"
            />
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor="tasks-view-description"
              className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
            >
              Description
            </label>
            <textarea
              id="tasks-view-description"
              rows={3}
              value={draft.newDescription}
              onChange={(e) => patchDraft({ newDescription: e.target.value })}
              placeholder="Detailed requirements, acceptance criteria, or external links..."
              className="ui-field ui-textarea w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all resize-none"
            />
          </div>

          {/* Date & Time Row (Available for BOTH Task and Event) */}
          <div className="p-4 rounded-xl bg-surface-neutral-50/80 border border-line-neutral-200/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content-neutral-700 uppercase tracking-wider">
                Scheduled Date &amp; Time
              </span>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-content-neutral-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.newIsAllDay}
                  onChange={(e) =>
                    patchDraft({ newIsAllDay: e.target.checked })
                  }
                  className="w-3.5 h-3.5 rounded text-accent focus:ring-accent"
                />
                <span>All-day (no specific time)</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label
                  htmlFor="new-task-date"
                  className="block text-[11px] font-semibold text-content-neutral-600 mb-1"
                >
                  {draft.newRecordType === "task" ? "Due Date" : "Event Date"}
                </label>
                <input
                  id="new-task-date"
                  type="date"
                  value={draft.newDueDate}
                  onChange={(e) => patchDraft({ newDueDate: e.target.value })}
                  className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all cursor-pointer"
                />
              </div>

              {!draft.newIsAllDay && (
                <>
                  <div>
                    <label
                      htmlFor="tasks-view-start-time"
                      className="block text-[11px] font-semibold text-content-neutral-600 mb-1"
                    >
                      Start Time
                    </label>
                    <TimePickerInput
                      id="tasks-view-start-time"
                      aria-label="Start time"
                      value={draft.newStartTime}
                      onChange={(e) =>
                        patchDraft({ newStartTime: e.target.value })
                      }
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="tasks-view-end-time"
                      className="block text-[11px] font-semibold text-content-neutral-600 mb-1"
                    >
                      End Time
                    </label>
                    <TimePickerInput
                      id="tasks-view-end-time"
                      aria-label="End time"
                      value={draft.newEndTime}
                      onChange={(e) =>
                        patchDraft({ newEndTime: e.target.value })
                      }
                      className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent transition-all"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {draft.newRecordType === "task" ? (
            <>
              {/* Status & Priority Row */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="tasks-view-initial-column-status"
                    className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
                  >
                    Initial Column / Status
                  </label>
                  <select
                    id="tasks-view-initial-column-status"
                    value={draft.newStatus}
                    onChange={(e) =>
                      patchDraft({
                        newStatus: e.target.value as TaskStatus,
                      })
                    }
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                  >
                    {columnDefinitions.map((col) => (
                      <option key={col.id} value={col.id}>
                        {col.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tasks-view-priority"
                    className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
                  >
                    Priority
                  </label>
                  <select
                    id="tasks-view-priority"
                    value={draft.newPriority}
                    onChange={(e) =>
                      patchDraft({
                        newPriority: e.target.value as TaskPriority,
                      })
                    }
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                  >
                    {TASK_PRIORITY_VALUES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Category & Client Row */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="tasks-view-category"
                    className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="tasks-view-category"
                    value={draft.newCategory}
                    onChange={(e) =>
                      patchDraft({
                        newCategory: e.target.value as TaskCategory,
                      })
                    }
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                  >
                    {TASK_CATEGORY_VALUES.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tasks-view-client-association"
                    className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
                  >
                    Client Association
                  </label>
                  <select
                    id="tasks-view-client-association"
                    value={draft.newClientName}
                    onChange={(e) =>
                      patchDraft({ newClientName: e.target.value })
                    }
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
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
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.newIsOutsourced}
                    onChange={(e) =>
                      patchDraft({ newIsOutsourced: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-accent focus:ring-accent border-line-neutral-300"
                  />
                  <div className="flex items-center gap-2 text-sm font-semibold text-content-neutral-900">
                    <GitFork className="w-3.5 h-3.5 text-accent" />
                    <span>Outsource this task to an external vendor</span>
                  </div>
                </label>

                {draft.newIsOutsourced && (
                  <div className="motion-page mt-4 p-4 bg-surface-tinted rounded-xl border border-line-purple-200/60 grid grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="tasks-view-subcontractor-vendor"
                        className="block text-xs font-medium text-content-neutral-700 mb-1"
                      >
                        Subcontractor Vendor
                      </label>
                      <select
                        id="tasks-view-subcontractor-vendor"
                        value={draft.newOutsourcedVendor}
                        onChange={(e) =>
                          patchDraft({
                            newOutsourcedVendor: e.target.value,
                          })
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
                      <label
                        htmlFor="tasks-view-estimated-budget"
                        className="block text-xs font-medium text-content-neutral-700 mb-1"
                      >
                        Estimated Budget (
                        {clients.find(
                          (client) => client.id === draft.newClientName,
                        )?.currency ||
                          defaultCurrency ||
                          activeCurrency ||
                          "LKR"}
                        )
                      </label>
                      <input
                        id="tasks-view-estimated-budget"
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.newOutsourceBudget}
                        onChange={(e) =>
                          patchDraft({
                            newOutsourceBudget: e.target.value,
                          })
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
                  <label
                    htmlFor="tasks-view-event-type"
                    className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
                  >
                    Event Type
                  </label>
                  <select
                    id="tasks-view-event-type"
                    value={draft.newEventCategory}
                    onChange={(e) =>
                      patchDraft({
                        newEventCategory: e.target.value as EventCategory,
                      })
                    }
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                  >
                    {EVENT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.icon} {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tasks-view-client-association-2"
                    className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
                  >
                    Client Association
                  </label>
                  <select
                    id="tasks-view-client-association-2"
                    value={draft.newClientName}
                    onChange={(e) =>
                      patchDraft({ newClientName: e.target.value })
                    }
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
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
                  <label
                    htmlFor="tasks-view-badge-color"
                    className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
                  >
                    Badge Color
                  </label>
                  <select
                    id="tasks-view-badge-color"
                    value={draft.newEventColor}
                    onChange={(e) =>
                      patchDraft({
                        newEventColor: e.target.value as EventColor,
                      })
                    }
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent cursor-pointer"
                  >
                    {EVENT_COLOR_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.selectLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="tasks-view-location-meeting-link"
                    className="block text-xs font-semibold text-content-neutral-700 uppercase tracking-wider mb-1"
                  >
                    Location / Meeting Link
                  </label>
                  <input
                    id="tasks-view-location-meeting-link"
                    type="text"
                    value={draft.newEventLocation}
                    onChange={(e) =>
                      patchDraft({ newEventLocation: e.target.value })
                    }
                    placeholder="e.g. Google Meet, Zoom, or Office"
                    className="ui-field w-full px-3 border border-line-neutral-200 focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            </>
          )}
        </div>
        <div className="app-dialog-footer">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            disabled={saving}
            className="flex items-center gap-2"
          >
            <i className="fa-solid fa-plus text-xs" aria-hidden="true" />
            <span>
              {draft.newRecordType === "task"
                ? "Create Deliverable"
                : "Schedule Event"}
            </span>
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
