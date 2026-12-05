import type { Currency } from "./billing";

export type TrashItemKind =
  | "invoice"
  | "client"
  | "catalog"
  | "expense"
  | "vendor"
  | "workOrder"
  | "task"
  | "quote"
  | "recurring";

export interface UnifiedTrashItem {
  id: string;
  kind: TrashItemKind;
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  amountCents?: number | null;
  currency?: Currency | null;
  trashedAt: string;
}

export interface UnifiedTrashList {
  items: UnifiedTrashItem[];
  counts: Record<TrashItemKind, number>;
  total: number;
}

export interface TrashTarget {
  kind: TrashItemKind;
  id: string;
}
