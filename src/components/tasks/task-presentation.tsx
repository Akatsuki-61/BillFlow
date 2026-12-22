import React from "react";
import {
  ArrowRight,
  CheckCircle2,
  Flag,
  GitFork,
  Link2,
  Receipt,
} from "@/components/icons";
import { Button } from "@/components/ui/Workspace";
import { nextTaskStage } from "@/lib/payment-summary";
import type {
  TaskCategory,
  TaskItem,
  TaskPriority,
  TaskStatus,
} from "@/types/tasks";
import type { SelectOption } from "@/components/ui/SelectDropdown";

export const TASK_PRIORITY_VALUES: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export const TASK_CATEGORY_VALUES: TaskCategory[] = [
  "Development",
  "Design",
  "Infrastructure",
  "Legal",
  "Client Ops",
  "Documentation",
];

export const PRIORITY_OPTIONS: SelectOption[] = [
  { value: "all", label: "Priority: All" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

export const CATEGORY_OPTIONS: SelectOption[] = [
  { value: "all", label: "Category: All" },
  ...TASK_CATEGORY_VALUES.map((c) => ({ value: c, label: c })),
];

export interface InvoiceLinkPalette {
  name: "emerald" | "indigo" | "amber" | "teal" | "violet";
  rgb: string;
  ringClass: string;
  glowShadow: string;
  activeChipClass: string;
}

export const INVOICE_LINK_PALETTES: InvoiceLinkPalette[] = [
  {
    name: "emerald",
    rgb: "16, 185, 129",
    ringClass: "ring-1 ring-emerald-500/45 !border-emerald-500/55",
    glowShadow: "0 6px 20px -6px rgba(16, 185, 129, 0.32)",
    activeChipClass:
      "text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/35",
  },
  {
    name: "indigo",
    rgb: "99, 102, 241",
    ringClass: "ring-1 ring-indigo-500/45 !border-indigo-500/55",
    glowShadow: "0 6px 20px -6px rgba(99, 102, 241, 0.32)",
    activeChipClass:
      "text-indigo-700 dark:text-indigo-300 bg-indigo-500/12 border-indigo-500/35",
  },
  {
    name: "amber",
    rgb: "245, 158, 11",
    ringClass: "ring-1 ring-amber-500/45 !border-amber-500/55",
    glowShadow: "0 6px 20px -6px rgba(245, 158, 11, 0.32)",
    activeChipClass:
      "text-amber-700 dark:text-amber-300 bg-amber-500/12 border-amber-500/35",
  },
  {
    name: "teal",
    rgb: "20, 184, 166",
    ringClass: "ring-1 ring-teal-500/45 !border-teal-500/55",
    glowShadow: "0 6px 20px -6px rgba(20, 184, 166, 0.32)",
    activeChipClass:
      "text-teal-700 dark:text-teal-300 bg-teal-500/12 border-teal-500/35",
  },
  {
    name: "violet",
    rgb: "139, 92, 246",
    ringClass: "ring-1 ring-violet-500/45 !border-violet-500/55",
    glowShadow: "0 6px 20px -6px rgba(139, 92, 246, 0.32)",
    activeChipClass:
      "text-violet-700 dark:text-violet-300 bg-violet-500/12 border-violet-500/35",
  },
];

export function getPriorityVisual(priority: TaskPriority): {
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

export function HighlightText({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const index = lowerText.indexOf(lowerQuery);
  if (index === -1) return <>{text}</>;

  return (
    <>
      {text.substring(0, index)}
      <mark className="bg-accent/25 text-accent rounded px-1 font-semibold">
        {text.substring(index, index + trimmed.length)}
      </mark>
      {text.substring(index + trimmed.length)}
    </>
  );
}

export const columnDefinitions: {
  id: TaskStatus;
  title: string;
  stripeClass: string;
}[] = [
  { id: "todo", title: "To Do", stripeClass: "zentra-stripe-amber" },
  { id: "in-progress", title: "In Progress", stripeClass: "zentra-stripe-blue" },
  { id: "review", title: "Under Review", stripeClass: "zentra-stripe-pink" },
  { id: "done", title: "Done", stripeClass: "zentra-stripe-green" },
];

export function TaskPriorityBadge({
  priority,
  showLabel = false,
}: {
  priority: TaskPriority;
  showLabel?: boolean;
}) {
  const visual = getPriorityVisual(priority);
  return (
    <span
      title={visual.title}
      aria-label={showLabel ? undefined : visual.title}
      className={`${showLabel ? "task-priority-pill" : "task-priority-badge"} task-priority-badge--${visual.tone}`}
    >
      <Flag
        className="w-3 h-3"
        strokeWidth={2.2}
        fill="currentColor"
        fillOpacity={0.28}
        aria-hidden="true"
      />
      {showLabel && <span>{visual.label}</span>}
    </span>
  );
}

export function TaskInvoiceChip({
  code,
  palette,
  highlighted,
  onClick,
  ariaLabel,
}: {
  code: string;
  palette: InvoiceLinkPalette;
  highlighted: boolean;
  onClick: (e: React.MouseEvent) => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Linked to Invoice ${code}`}
      aria-label={ariaLabel}
      className={`px-2 py-1 rounded text-[10px] font-mono tracking-tight border transition-all duration-150 cursor-pointer shrink-0 ${
        highlighted
          ? palette.activeChipClass
          : "text-content-neutral-500 bg-transparent border-transparent hover:border-line-neutral-200 hover:bg-surface-neutral-100 hover:text-content-neutral-900"
      }`}
    >
      #{code}
    </button>
  );
}

export function TaskRowActions({
  task,
  variant,
  isUnbilledDone,
  deliveryLink,
  deleteDisabled,
  onBillTask,
  onAdvanceStage,
  onSubmitWork,
  onOpenDelivery,
  onOutsource,
  onDelete,
}: {
  task: TaskItem;
  variant: "kanban" | "list";
  isUnbilledDone: boolean;
  deliveryLink?: { hasLink: boolean; label: string; url: string; formattedUrl: string };
  deleteDisabled: boolean;
  onBillTask: (task: TaskItem, e: React.MouseEvent) => void;
  onAdvanceStage?: (task: TaskItem, e: React.MouseEvent) => void;
  onSubmitWork: (task: TaskItem) => void;
  onOpenDelivery?: (url: string, e: React.MouseEvent) => void;
  onOutsource: (task: TaskItem) => void;
  onDelete: (taskId: string) => void;
}) {
  const iconCls = variant === "kanban" ? "w-3 h-3" : "w-3.5 h-3.5";
  const textCls = variant === "kanban" ? "text-[11px]" : "text-xs";
  const transition =
    variant === "kanban" ? nextTaskStage(task.status) : null;

  return (
    <div
      className={
        variant === "kanban"
          ? "flex items-center gap-2 flex-wrap"
          : "flex items-center justify-end gap-2"
      }
    >
      {isUnbilledDone && (
        <Button
          variant="ghost"
          size="small"
          onClick={(e) => onBillTask(task, e)}
          title="Bill Task — Create an invoice directly from this task"
          className={`${textCls} text-accent hover:bg-accent/10 flex items-center gap-1 font-semibold`}
        >
          <Receipt className={iconCls} />
          <span>Bill Task</span>
        </Button>
      )}
      {transition && transition.next !== "done" && onAdvanceStage && (
        <Button
          variant="ghost"
          size="small"
          onClick={(e) => onAdvanceStage(task, e)}
          title={`Move task to ${transition.next.replace("-", " ")}`}
          className="text-[11px] text-content-neutral-700 hover:text-content-neutral-950 flex items-center gap-1 font-medium"
        >
          <span>{transition.label}</span>
          <ArrowRight className="w-3 h-3" />
        </Button>
      )}
      <Button
        variant="ghost"
        size="small"
        onClick={(e) => {
          e.stopPropagation();
          onSubmitWork(task);
        }}
        title={
          task.status === "done"
            ? variant === "kanban"
              ? "View handover details or update link"
              : "View handover details"
            : variant === "kanban"
              ? "Submit work and move deliverable to Done"
              : "Submit work and complete deliverable"
        }
        className={`${textCls} text-content-emerald-700 dark:text-content-emerald-400 hover:bg-surface-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-1 font-medium`}
      >
        <CheckCircle2 className={iconCls} />
        <span>{task.status === "done" ? "Handover" : "Submit"}</span>
      </Button>
      {variant === "kanban" && deliveryLink?.hasLink && onOpenDelivery && (
        <Button
          variant="ghost"
          size="small"
          onClick={(e) => onOpenDelivery(deliveryLink.formattedUrl, e)}
          title={`${deliveryLink.label}: ${deliveryLink.url}`}
          className="text-[11px] text-accent flex items-center gap-1"
        >
          <Link2 className="w-3 h-3" />
          <span className="truncate max-w-[72px]">{deliveryLink.label}</span>
        </Button>
      )}
      <Button
        variant="secondary"
        size="small"
        onClick={(e) => {
          e.stopPropagation();
          onOutsource(task);
        }}
        title={
          variant === "kanban"
            ? task.isOutsourced
              ? `Outsourced to ${task.outsourcedVendor || "Vendor"}. Click to view or create voucher.`
              : "Outsource this task to external subcontractor"
            : undefined
        }
      >
        <GitFork
          className={`${iconCls} ${
            variant === "kanban"
              ? `transition-transform duration-200 ${task.isOutsourced ? "text-accent" : ""}`
              : ""
          }`}
        />
        <span className={variant === "kanban" ? "text-[11px]" : undefined}>
          {task.isOutsourced ? "Outsourced" : "Outsource"}
        </span>
      </Button>
      {variant === "kanban" ? (
        <button
          type="button"
          disabled={deleteDisabled}
          onClick={(e) => {
            e.stopPropagation();
            onDelete(task.id);
          }}
          title={`Delete task "${task.title}"`}
          aria-label={`Delete task ${task.title}`}
          className="min-w-8 min-h-8 inline-flex items-center justify-center p-1 rounded-lg text-content-neutral-400 hover:text-content-rose-600 hover:bg-surface-rose-50 transition-colors cursor-pointer"
        >
          <i className="fa-solid fa-trash" aria-hidden="true" />
        </button>
      ) : (
        <Button
          variant="ghost"
          size="small"
          disabled={deleteDisabled}
          onClick={(e) => {
            e.stopPropagation();
            onDelete(task.id);
          }}
          title={`Delete task "${task.title}"`}
          aria-label={`Delete task ${task.title}`}
          className="text-xs text-content-rose-600 hover:bg-surface-rose-50"
        >
          <i className="fa-solid fa-trash" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
