import type { TaskStatus, TaskPriority } from "@/types/tasks";
import type { EventCategory, EventColor } from "@/types/calendar";

export const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const PRIORITY_COLORS: Record<
  TaskPriority,
  { dot: string; text: string; bg: string }
> = {
  urgent: {
    dot: "bg-surface-red-500",
    text: "text-content-red-700",
    bg: "bg-surface-red-50",
  },
  high: {
    dot: "bg-surface-amber-500",
    text: "text-content-amber-700",
    bg: "bg-surface-amber-50",
  },
  medium: {
    dot: "bg-surface-blue-500",
    text: "text-content-blue-700",
    bg: "bg-surface-blue-50",
  },
  low: {
    dot: "bg-surface-neutral-400",
    text: "text-content-neutral-600",
    bg: "bg-surface-neutral-100",
  },
};

export const STATUS_BADGES: Record<
  TaskStatus,
  { label: string; badgeClass: string }
> = {
  todo: {
    label: "To Do",
    badgeClass:
      "bg-surface-neutral-100 text-content-neutral-700 border-line-neutral-300",
  },
  "in-progress": {
    label: "In Progress",
    badgeClass: "bg-surface-blue-50 text-content-blue-700 border-line-blue-200",
  },
  review: {
    label: "Review",
    badgeClass:
      "bg-surface-amber-50 text-content-amber-700 border-line-amber-200",
  },
  done: {
    label: "Done",
    badgeClass:
      "bg-surface-emerald-50 text-content-emerald-700 border-line-emerald-200",
  },
};

export const EVENT_CATEGORY_ICONS: Record<EventCategory, string> = {
  meeting: "👥",
  milestone: "🚩",
  review: "🔍",
  deadline: "⏰",
  reminder: "🔔",
  general: "📅",
};

export const COLOR_PILL_CLASSES: Record<
  EventColor,
  { border: string; bg: string; text: string }
> = {
  blue: {
    border: "border-line-blue-400",
    bg: "bg-surface-blue-50/80",
    text: "text-content-blue-900",
  },
  emerald: {
    border: "border-line-emerald-400",
    bg: "bg-surface-emerald-50/80",
    text: "text-content-emerald-900",
  },
  amber: {
    border: "border-line-amber-400",
    bg: "bg-surface-amber-50/80",
    text: "text-content-amber-900",
  },
  purple: {
    border: "border-line-purple-400",
    bg: "bg-surface-purple-50/80",
    text: "text-content-purple-900",
  },
  rose: {
    border: "border-line-rose-400",
    bg: "bg-surface-rose-50/80",
    text: "text-content-rose-900",
  },
  cyan: {
    border: "border-line-cyan-400",
    bg: "bg-surface-cyan-50/80",
    text: "text-content-cyan-900",
  },
};

export function formatMonthYear(year: number, month: number): string {
  const d = new Date(year, month, 1);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function formatDateString(
  year: number,
  month: number,
  day: number,
): string {
  const y = String(year);
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr) return "Unscheduled";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    const d = new Date(
      Number(parts[0]),
      Number(parts[1]) - 1,
      Number(parts[2]),
    );
    return d.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  }
  return dateStr;
}
