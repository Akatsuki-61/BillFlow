"use client";

import React from "react";
import { AnimatePresence, m } from "motion/react";
import {
  CheckCircle2,
  Clock,
  Link2,
  MapPin,
  Pencil,
} from "@/components/icons";
import { Button } from "@/components/ui/Workspace";
import {
  EXIT_MENU_POPOVER,
  POPOVER_INITIAL_SCALE,
  SPRING_MENU_POPOVER,
} from "@/lib/motion";
import type { CalendarEventItem } from "@/types/calendar";
import type { TaskItem } from "@/types/tasks";
import {
  COLOR_PILL_CLASSES,
  EVENT_CATEGORY_ICONS,
  PRIORITY_COLORS,
  STATUS_BADGES,
  formatDisplayDate,
} from "./calendar-presentation";

export function CalendarPopover({
  open,
  align,
  widthClass,
  ariaLabel,
  reducedMotion,
  className = "",
  children,
}: {
  open: boolean;
  align: "left" | "right";
  widthClass: string;
  ariaLabel: string;
  reducedMotion: boolean | null;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <m.div
          role="dialog"
          aria-label={ariaLabel}
          initial={
            reducedMotion
              ? { opacity: 0 }
              : { opacity: 0, scale: POPOVER_INITIAL_SCALE, y: -6 }
          }
          animate={
            reducedMotion
              ? { opacity: 1, transition: { duration: 0 } }
              : { opacity: 1, scale: 1, y: 0, transition: SPRING_MENU_POPOVER }
          }
          exit={
            reducedMotion
              ? { opacity: 0, transition: { duration: 0 } }
              : {
                  opacity: 0,
                  scale: POPOVER_INITIAL_SCALE,
                  y: -6,
                  transition: EXIT_MENU_POPOVER,
                }
          }
          style={{ transformOrigin: align === "left" ? "top left" : "top right" }}
          className={`absolute ${align === "left" ? "left-0" : "right-0"} mt-2 ${widthClass} z-50 bg-[var(--ui-surface-pure)]/96 backdrop-blur-md rounded-[18px] p-3 shadow-[0_14px_34px_-8px_rgba(0,0,0,0.16)] dark:shadow-[0_18px_40px_-8px_rgba(0,0,0,0.62)] border border-[var(--ui-border)] ${className}`}
        >
          {children}
        </m.div>
      )}
    </AnimatePresence>
  );
}

export function CalendarTaskRow({
  task,
  dateStr,
  variant,
  onSelect,
  onInlineEdit,
  onDelete,
}: {
  task: TaskItem;
  dateStr: string;
  variant: "agenda" | "workbench";
  onSelect: (task: TaskItem) => void;
  onInlineEdit?: (task: TaskItem) => void;
  onDelete?: (taskId: string) => void;
}) {
  const priorityStyle = PRIORITY_COLORS[task.priority];
  const statusBadge = STATUS_BADGES[task.status];
  const isAgenda = variant === "agenda";
  const dateCls = isAgenda ? "text-xs" : "text-[11px]";

  const content = (
    <div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`${dateCls} font-mono font-semibold px-2 py-1 rounded bg-surface-neutral-100 text-content-neutral-700`}>
          {formatDisplayDate(dateStr)}
        </span>
        {task.startTime && (
          <span
            className={`${dateCls} font-mono ${isAgenda ? "font-medium text-content-neutral-800" : "text-content-neutral-700"} px-2 py-1 rounded bg-surface-neutral-100 flex items-center gap-1`}
          >
            <Clock className="w-3 h-3 text-accent" />
            {task.startTime}
            {task.endTime ? ` - ${task.endTime}` : ""}
          </span>
        )}
        <span
          className={`text-[10px] uppercase font-semibold px-2 py-1 rounded border ${statusBadge.badgeClass}`}
        >
          {statusBadge.label}
        </span>
        <span
          className={`text-[10px] font-semibold px-2 py-1 rounded flex items-center gap-1 ${priorityStyle.bg} ${priorityStyle.text}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${priorityStyle.dot}`} />
          {task.priority}
        </span>
        {isAgenda && task.clientName && (
          <span className="text-[11px] text-content-neutral-500 font-medium">
            Client: {task.clientName}
          </span>
        )}
      </div>
      <h4
        className={`${isAgenda ? "text-sm" : "text-xs truncate"} font-semibold mt-1 text-content-neutral-900 ${
          task.status === "done" ? "line-through opacity-70" : ""
        }`}
      >
        {task.title}
      </h4>
      {isAgenda && task.description && (
        <p className="text-xs text-content-neutral-500 line-clamp-1 mt-1">
          {task.description}
        </p>
      )}
      {!isAgenda && task.clientName && (
        <p className="text-[11px] text-content-neutral-500 truncate">
          Client: {task.clientName}
        </p>
      )}
    </div>
  );

  return (
    <div
      onClick={isAgenda ? () => onSelect(task) : undefined}
      className={
        isAgenda
          ? "p-4 rounded-xl border border-line-neutral-200/80 bg-surface hover:bg-surface-neutral-50/70 cursor-pointer transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
          : "p-3 rounded-xl border border-line-neutral-200/80 bg-surface hover:bg-surface-neutral-50/70 transition-all flex items-start justify-between gap-3"
      }
    >
      {isAgenda ? (
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-surface-neutral-100 text-content-neutral-700 shrink-0 mt-1">
            <CheckCircle2 className="w-4 h-4 text-accent" />
          </div>
          {content}
        </div>
      ) : (
        <div
          className="flex-1 min-w-0 cursor-pointer"
          onClick={() => onSelect(task)}
        >
          {content}
        </div>
      )}

      {isAgenda ? (
        <div
          className="flex items-center gap-2 shrink-0 self-end sm:self-center"
          onClick={(e) => e.stopPropagation()}
        >
          <Button
            variant="ghost"
            size="small"
            onClick={() => onSelect(task)}
            className="text-xs flex items-center gap-2"
          >
            <i className="fa-solid fa-pen-to-square text-xs" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          {onDelete && (
            <Button
              variant="ghost"
              size="small"
              onClick={() => onDelete(task.id)}
              className="text-xs text-content-rose-600 hover:bg-surface-rose-50"
              title="Delete task"
            >
              <i className="fa-solid fa-trash" aria-hidden="true" />
            </Button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1 shrink-0">
          {onInlineEdit && (
            <button
              type="button"
              onClick={() => onInlineEdit(task)}
              title="Edit task"
              className="p-1 rounded-lg text-content-neutral-500 hover:text-accent hover:bg-surface-neutral-100 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-pen-to-square text-xs" aria-hidden="true" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(task.id)}
              title="Delete task"
              className="p-1 rounded-lg text-content-neutral-400 hover:text-content-rose-600 hover:bg-surface-rose-50 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-trash" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function CalendarEventRow({
  event,
  dateStr,
  variant,
  onSelect,
  onDelete,
}: {
  event: CalendarEventItem;
  dateStr: string;
  variant: "agenda" | "workbench";
  onSelect: (event: CalendarEventItem) => void;
  onDelete?: (eventId: string) => void;
}) {
  const pillStyle = COLOR_PILL_CLASSES[event.color] || COLOR_PILL_CLASSES.blue;
  const isAgenda = variant === "agenda";
  const dateCls = isAgenda ? "text-xs" : "text-[11px]";

  const content = (
    <div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className={`${dateCls} font-mono font-semibold px-2 py-1 rounded bg-surface-neutral-100 text-content-neutral-700`}>
          {formatDisplayDate(dateStr)}
        </span>
        {event.startTime && !event.isAllDay ? (
          <span
            className={`${dateCls} font-mono px-2 py-1 rounded bg-surface-neutral-100 ${
              isAgenda ? "font-medium text-content-neutral-800 flex items-center gap-1" : "text-content-neutral-700"
            }`}
          >
            {isAgenda && <Clock className="w-3 h-3 text-accent" />}
            {event.startTime}
            {event.endTime ? ` - ${event.endTime}` : ""}
          </span>
        ) : (
          <span className="text-[10px] font-semibold uppercase px-2 py-1 rounded bg-surface-neutral-100 text-content-neutral-700">
            All-Day
          </span>
        )}
        <span
          className={`text-[10px] uppercase font-semibold px-2 py-1 rounded ${pillStyle.bg} ${pillStyle.text}`}
        >
          {!isAgenda && `${EVENT_CATEGORY_ICONS[event.category]} `}
          {event.category}
        </span>
        {isAgenda && event.clientName && (
          <span className="text-[11px] text-content-neutral-500 font-medium flex items-center gap-1">
            <Link2 className="w-3 h-3" /> {event.clientName}
          </span>
        )}
      </div>
      <h4 className={`${isAgenda ? "text-sm" : "text-xs truncate"} font-semibold mt-1 text-content-neutral-900`}>
        {event.title}
      </h4>
      {isAgenda && event.description && (
        <p className="text-xs text-content-neutral-500 line-clamp-1 mt-1">
          {event.description}
        </p>
      )}
      {isAgenda && event.location && (
        <p className="text-xs text-accent font-medium flex items-center gap-1 mt-1">
          <MapPin className="w-3 h-3" /> {event.location}
        </p>
      )}
      {!isAgenda && event.taskTitle && (
        <p className="text-[11px] text-accent truncate">
          Linked Task: {event.taskTitle}
        </p>
      )}
    </div>
  );

  return (
    <div
      onClick={isAgenda ? () => onSelect(event) : undefined}
      className={`${
        isAgenda
          ? "p-4 rounded-xl border border-line-neutral-200/80 bg-surface hover:bg-surface-neutral-50/70 cursor-pointer transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs border-l-4"
          : "p-3 rounded-xl border border-line-neutral-200/80 bg-surface hover:bg-surface-neutral-50/70 transition-all flex items-start justify-between gap-3 border-l-4"
      } ${pillStyle.border}`}
    >
      {isAgenda ? (
        <div className="flex items-start gap-3">
          <div className="text-xl p-1 shrink-0">
            {EVENT_CATEGORY_ICONS[event.category]}
          </div>
          {content}
        </div>
      ) : (
        <div
          className="flex-1 min-w-0 cursor-pointer"
          onClick={() => onSelect(event)}
        >
          {content}
        </div>
      )}

      {isAgenda ? (
        <div
          className="flex items-center gap-2 shrink-0 self-end sm:self-center"
          onClick={(e) => e.stopPropagation()}
        >
          {event.taskTitle && (
            <span className="text-[11px] font-medium px-2 py-1 rounded bg-surface-blue-50 text-content-blue-700 border border-line-blue-200">
              Task: {event.taskTitle}
            </span>
          )}
          <Button
            variant="ghost"
            size="small"
            onClick={() => onSelect(event)}
            className="text-xs flex items-center gap-2"
          >
            <i className="fa-solid fa-pen-to-square text-xs" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          {onDelete && (
            <Button
              variant="ghost"
              size="small"
              onClick={() => onDelete(event.id)}
              className="text-xs text-content-rose-600 hover:bg-surface-rose-50"
              title="Delete event"
            >
              <i className="fa-solid fa-trash" aria-hidden="true" />
            </Button>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSelect(event)}
            title="Edit calendar event"
            className="p-1 rounded-lg text-content-neutral-500 hover:text-accent hover:bg-surface-neutral-100 transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(event.id)}
              title="Delete calendar event"
              className="p-1 rounded-lg text-content-neutral-400 hover:text-content-rose-600 hover:bg-surface-rose-50 transition-colors cursor-pointer"
            >
              <i className="fa-solid fa-trash" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
