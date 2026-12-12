import { TaskStatus, TaskPriority } from "@/types/tasks";
import { SelectOption } from "@/components/ui/SelectDropdown";

export const PRIORITY_OPTIONS: SelectOption[] = [
  { value: "all", label: "Priority: All" },
  { value: "urgent", label: "Urgent" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

export const CATEGORY_OPTIONS: SelectOption[] = [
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

export const INVOICE_LINK_PALETTES: InvoiceLinkPalette[] = [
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

export const columnDefinitions: {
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
