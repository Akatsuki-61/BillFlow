"use client";

import React, { useState } from "react";
import {
  Calendar,
  Clock,
  MapPin,
  Link2,
  CheckSquare,
  Trash2,
  Video,
  RefreshCw,
} from "@/components/icons";
import { Button } from "@/components/ui/Workspace";
import { TimePickerInput } from "@/components/ui/TimePickerInput";
import { Dialog } from "@/components/ui/Dialog";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { useData } from "@/lib/data/DataProvider";
import {
  normalizeAndAutoFixDate,
  normalizeAndAutoFixTimeRange,
} from "@/lib/local-calendar";
import type {
  CalendarEventItem,
  NewCalendarEventInput,
  EventCategory,
  EventColor,
} from "@/types/calendar";

interface EventModalProps {
  isOpen: boolean;
  onClose: () => void;
  eventToEdit?: CalendarEventItem | null;
  initialDate?: string;
  initialTaskId?: string;
  onSaved?: (message: string) => void;
}

const CATEGORY_OPTIONS: { id: EventCategory; label: string; icon: string }[] = [
  { id: "meeting", label: "Client Meeting", icon: "👥" },
  { id: "milestone", label: "Project Milestone", icon: "🚩" },
  { id: "review", label: "Deliverable Review", icon: "🔍" },
  { id: "deadline", label: "Hard Deadline", icon: "⏰" },
  { id: "reminder", label: "Follow-up / Reminder", icon: "🔔" },
  { id: "general", label: "General Event", icon: "📅" },
];

const COLOR_OPTIONS: {
  id: EventColor;
  label: string;
  bgClass: string;
  borderClass: string;
  hex: string;
}[] = [
  {
    id: "blue",
    label: "Blue",
    bgClass: "bg-blue-500",
    borderClass: "border-blue-400",
    hex: "#3b82f6",
  },
  {
    id: "emerald",
    label: "Emerald",
    bgClass: "bg-emerald-500",
    borderClass: "border-emerald-400",
    hex: "#10b981",
  },
  {
    id: "purple",
    label: "Purple",
    bgClass: "bg-purple-500",
    borderClass: "border-purple-400",
    hex: "#a855f7",
  },
  {
    id: "amber",
    label: "Amber",
    bgClass: "bg-amber-500",
    borderClass: "border-amber-400",
    hex: "#f59e0b",
  },
  {
    id: "rose",
    label: "Rose",
    bgClass: "bg-rose-500",
    borderClass: "border-rose-400",
    hex: "#f43f5e",
  },
  {
    id: "cyan",
    label: "Cyan",
    bgClass: "bg-cyan-500",
    borderClass: "border-cyan-400",
    hex: "#06b6d4",
  },
];

function EventForm({
  onClose,
  eventToEdit,
  initialDate,
  initialTaskId,
  onSaved,
}: EventModalProps) {
  const { clients, tasks, createEvent, updateEvent, deleteEvent } = useData();

  const [title, setTitle] = useState(eventToEdit?.title || "");
  const [description, setDescription] = useState(
    eventToEdit?.description || "",
  );
  const [startDate, setStartDate] = useState(() =>
    normalizeAndAutoFixDate(eventToEdit?.startDate || initialDate),
  );
  const [endDate, setEndDate] = useState(eventToEdit?.endDate || "");
  const [startTime, setStartTime] = useState(
    eventToEdit ? eventToEdit.startTime || "" : "10:00",
  );
  const [endTime, setEndTime] = useState(
    eventToEdit ? eventToEdit.endTime || "" : "11:00",
  );
  const [isAllDay, setIsAllDay] = useState(eventToEdit?.isAllDay || false);
  const [category, setCategory] = useState<EventCategory>(
    eventToEdit?.category || "meeting",
  );
  const [color, setColor] = useState<EventColor>(eventToEdit?.color || "blue");
  const [clientId, setClientId] = useState(eventToEdit?.clientId || "");
  const [taskId, setTaskId] = useState(
    eventToEdit?.taskId || initialTaskId || "",
  );
  const [location, setLocation] = useState(eventToEdit?.location || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Please provide an event title");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      // Internal silent auto-fixing of dates, time ranges, and Task <-> Client links
      const fixedStart = normalizeAndAutoFixDate(startDate);
      let fixedEnd = endDate
        ? normalizeAndAutoFixDate(endDate, fixedStart)
        : null;
      if (fixedEnd && fixedEnd < fixedStart) {
        fixedEnd = fixedStart;
      }
      const fixedTimes = normalizeAndAutoFixTimeRange(
        startTime,
        endTime,
        isAllDay,
      );

      const selectedTask = tasks.find((t) => t.id === taskId);
      const resolvedClientId = clientId || selectedTask?.clientId || "";
      const selectedClient = clients.find((c) => c.id === resolvedClientId);

      const input: NewCalendarEventInput = {
        title: title.trim(),
        description: description.trim(),
        startDate: fixedStart,
        endDate: fixedEnd,
        startTime: fixedTimes.startTime,
        endTime: fixedTimes.endTime,
        isAllDay: fixedTimes.isAllDay,
        category,
        color,
        clientId: resolvedClientId || null,
        clientName: selectedClient?.name || selectedTask?.clientName || null,
        taskId: taskId || null,
        taskTitle: selectedTask?.title || null,
        location: location.trim() || null,
      };

      if (eventToEdit) {
        await updateEvent(eventToEdit.id, input);
        onSaved?.(`Updated event "${title.trim()}"`);
      } else {
        await createEvent(input);
        onSaved?.(`Created event "${title.trim()}"`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save event");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!eventToEdit) return;
    if (!confirm(`Are you sure you want to delete "${eventToEdit.title}"?`))
      return;

    setSaving(true);
    try {
      await deleteEvent(eventToEdit.id);
      onSaved?.(`Deleted event "${eventToEdit.title}"`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete event");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      width={620}
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <div className="app-dialog-header">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
            {eventToEdit ? (
              <i
                className="fa-solid fa-pen-to-square text-base"
                aria-hidden="true"
              />
            ) : (
              <Calendar className="w-5 h-5" />
            )}
          </div>
          <div>
            <h2
              id="event-modal-title"
              className="text-base font-semibold text-content-neutral-900"
            >
              {eventToEdit ? "Edit Calendar Event" : "Schedule New Event"}
            </h2>
            <p className="text-xs text-content-neutral-500">
              Track meetings, consulting sessions, deadlines, and milestone
              reviews.
            </p>
          </div>
        </div>
      </div>
      <form onSubmit={handleSubmit} className="app-dialog-form">
        <div className="app-dialog-body space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 text-xs rounded-xl bg-surface-red-50 text-content-red-700 border border-line-red-200"
            >
              {error}
            </div>
          )}

          {/* Event Title */}
          <div>
            <label
              htmlFor="event-title"
              className="block text-xs font-semibold uppercase tracking-wider text-content-neutral-600 mb-1.5"
            >
              Event Title *
            </label>
            <input
              id="event-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Client Kickoff Call, Architecture Review, AI Demo..."
              className="ui-field w-full px-3.5 py-2 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-900 placeholder:text-content-neutral-400 focus:outline-none focus:border-accent"
            />
          </div>

          {/* Category & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="event-category"
                className="block text-xs font-semibold uppercase tracking-wider text-content-neutral-600 mb-1.5"
              >
                Category
              </label>
              <select
                id="event-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="ui-field w-full px-3.5 py-2 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-800 bg-surface focus:outline-none focus:border-accent cursor-pointer"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.icon} {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold uppercase tracking-wider text-content-neutral-600 mb-1.5">
                Badge Color
              </span>
              <div className="flex items-center gap-2.5 pt-1">
                {COLOR_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.label}
                    aria-pressed={color === opt.id}
                    aria-label={`Badge color: ${opt.label}`}
                    onClick={() => setColor(opt.id)}
                    style={{ backgroundColor: opt.hex }}
                    className={`w-6 h-6 rounded-full ${opt.bgClass} transition-transform cursor-pointer border border-black/15 dark:border-white/25 ${
                      color === opt.id
                        ? "scale-120 ring-2 ring-accent ring-offset-2 ring-offset-surface"
                        : "opacity-85 hover:opacity-100"
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Date & Time Settings */}
          <div className="p-3.5 rounded-xl border border-line-neutral-200/80 bg-surface-neutral-50/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-content-neutral-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-accent" /> Date &amp;
                Schedule
              </span>
              <label className="flex items-center gap-2 text-xs text-content-neutral-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isAllDay}
                  onChange={(e) => setIsAllDay(e.target.checked)}
                  className="rounded text-accent focus:ring-accent"
                />
                All-day event
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="event-start-date"
                  className="block text-xs text-content-neutral-500 mb-1"
                >
                  Start Date *
                </label>
                <input
                  id="event-start-date"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="ui-field w-full px-3 py-1.5 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-800 bg-surface focus:outline-none focus:border-accent cursor-pointer"
                />
              </div>

              <div>
                <label
                  htmlFor="event-end-date"
                  className="block text-xs text-content-neutral-500 mb-1"
                >
                  End Date (Optional)
                </label>
                <input
                  id="event-end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="ui-field w-full px-3 py-1.5 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-800 bg-surface focus:outline-none focus:border-accent cursor-pointer"
                />
              </div>
            </div>

            {!isAllDay && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label
                    htmlFor="event-start-time"
                    className="block text-xs text-content-neutral-500 mb-1"
                  >
                    Start Time
                  </label>
                  <TimePickerInput
                    id="event-start-time"
                    aria-label="Start Time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="ui-field w-full px-3 py-1.5 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-800 bg-surface focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label
                    htmlFor="event-end-time"
                    className="block text-xs text-content-neutral-500 mb-1"
                  >
                    End Time
                  </label>
                  <TimePickerInput
                    id="event-end-time"
                    aria-label="End Time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="ui-field w-full px-3 py-1.5 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-800 bg-surface focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Links: Connect with Client & Kanban Task */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="event-task"
                className="block text-xs font-semibold uppercase tracking-wider text-content-neutral-600 mb-1.5 flex items-center gap-1.5"
              >
                <CheckSquare className="w-3.5 h-3.5 text-accent" /> Link Kanban
                Task
              </label>
              <select
                id="event-task"
                value={taskId}
                onChange={(e) => {
                  const newTid = e.target.value;
                  setTaskId(newTid);
                  if (newTid) {
                    const task = tasks.find((t) => t.id === newTid);
                    if (task?.clientId && !clientId) {
                      setClientId(task.clientId);
                    }
                  }
                }}
                className="ui-field w-full px-3.5 py-2 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-800 bg-surface focus:outline-none focus:border-accent cursor-pointer truncate"
              >
                <option value="">No linked task</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.status.toUpperCase()}] {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="event-client"
                className="block text-xs font-semibold uppercase tracking-wider text-content-neutral-600 mb-1.5 flex items-center gap-1.5"
              >
                <Link2 className="w-3.5 h-3.5 text-accent" /> Link Client
              </label>
              <select
                id="event-client"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                className="ui-field w-full px-3.5 py-2 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-800 bg-surface focus:outline-none focus:border-accent cursor-pointer truncate"
              >
                <option value="">No client assigned</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Location / Meeting URL */}
          <div>
            <label
              htmlFor="event-location"
              className="block text-xs font-semibold uppercase tracking-wider text-content-neutral-600 mb-1.5 flex items-center gap-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-accent" /> Location or Video
              Link
            </label>
            <div className="relative">
              <input
                id="event-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Google Meet URL, Zoom link, or client headquarters..."
                className="ui-field w-full pl-9 pr-3.5 py-2 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-900 placeholder:text-content-neutral-400 focus:outline-none focus:border-accent"
              />
              <Video className="w-4 h-4 text-content-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Description & Notes */}
          <div>
            <label
              htmlFor="event-desc"
              className="block text-xs font-semibold uppercase tracking-wider text-content-neutral-600 mb-1.5"
            >
              Description &amp; Agenda Notes
            </label>
            <textarea
              id="event-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Meeting agenda, topics to discuss, or prep items..."
              className="ui-field w-full px-3.5 py-2 text-sm border border-line-neutral-200/90 rounded-xl text-content-neutral-900 placeholder:text-content-neutral-400 focus:outline-none focus:border-accent resize-none"
            />
          </div>
        </div>
        <div className="app-dialog-footer">
          {eventToEdit ? (
            <Button
              type="button"
              variant="danger"
              size="small"
              onClick={handleDelete}
              disabled={saving}
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Syncing...</span>
                </>
              ) : eventToEdit ? (
                <span className="flex items-center gap-1.5">
                  <i
                    className="fa-solid fa-pen-to-square text-xs"
                    aria-hidden="true"
                  />
                  <span>Update Event</span>
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <i className="fa-solid fa-plus text-xs" aria-hidden="true" />
                  <span>Create Event</span>
                </span>
              )}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

export default function EventModal(props: EventModalProps) {
  return (
    <MotionPresence>
      {props.isOpen && (
        <EventForm
          key={
            props.eventToEdit?.id ||
            `${props.initialDate}-${props.initialTaskId}`
          }
          {...props}
        />
      )}
    </MotionPresence>
  );
}
