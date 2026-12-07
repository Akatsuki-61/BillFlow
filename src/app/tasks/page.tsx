"use client";
/**
 * Tasks Route Page (`/tasks`)
 *
 * Mounts the 4-stage Kanban execution board, List view, and Local Calendar
 * workspace (`TasksView`) inside a Suspense boundary for query-param deep links
 * (e.g. `?taskId=...` or `?action=create`).
 */
import { Suspense } from "react";
import TasksView from "@/components/tasks/TasksView";

export default function TasksPage() {
  return (
    <Suspense
      fallback={
        <div className="workspace-page motion-page">
          <div className="h-10 w-48 bg-surface-neutral-200 rounded-xl" />
        </div>
      }
    >
      <TasksView defaultView="kanban" />
    </Suspense>
  );
}
