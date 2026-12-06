import type { TaskItem, TaskPriority } from "../types/tasks";

const priorityOrder: Record<TaskPriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

function parseDueDateTimestamp(dueDate?: string | null): number {
  if (!dueDate) return Number.POSITIVE_INFINITY;
  const trimmed = dueDate.trim();
  if (!trimmed) return Number.POSITIVE_INFINITY;
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  const parsed = Date.parse(isoMatch ? `${isoMatch[1]}T00:00:00` : trimmed);
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

export function compareBoardTasks(
  a: Pick<TaskItem, "priority" | "boardPosition" | "dueDate">,
  b: Pick<TaskItem, "priority" | "boardPosition" | "dueDate">,
) {
  const priorityDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
  if (priorityDiff !== 0) return priorityDiff;

  const dueDiff =
    parseDueDateTimestamp(a.dueDate) - parseDueDateTimestamp(b.dueDate);
  if (dueDiff !== 0) return dueDiff;

  return (
    (a.boardPosition ?? Number.MAX_SAFE_INTEGER) -
    (b.boardPosition ?? Number.MAX_SAFE_INTEGER)
  );
}
