"use client";

import type { ReactNode } from "react";
import { m } from "motion/react";
import { Paperclip, Pencil, Plus, Receipt, Trash2 } from "@/components/icons";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { Button, EmptyState, Switch } from "@/components/ui/Workspace";
import { ReportedMoney } from "@/context/ReportingContext";
import { formatDateDisplay } from "@/lib/format";
import { listRowTransition } from "@/lib/motion";
import type { InvoiceWithClient } from "@/types/billing";
import type { ExpenseItem } from "@/types/expenses";

interface ExpensesTableProps {
  totalExpenseCount: number;
  searchedExpenseCount: number;
  paginatedExpenses: ExpenseItem[];
  invoiceMap: Map<string, InvoiceWithClient>;
  reducedMotion: boolean;
  dragOverExpenseId: string | null;
  setDragOverExpenseId: (id: string | null | ((cur: string | null) => string | null)) => void;
  getCategoryIcon: (category: string, merchant: string) => ReactNode;
  safePage: number;
  totalPages: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  onOpenLogModal: () => void;
  onClearSearch: () => void;
  onToggleDeductible: (item: ExpenseItem) => void;
  onDropReceiptToRow: (item: ExpenseItem, file: File) => void | Promise<void>;
  onAttachReceiptClick: (item: ExpenseItem) => void;
  onEditExpense: (item: ExpenseItem) => void;
  onDeleteExpense: (target: { id: string; merchant: string }) => void;
}

export function ExpensesTable({
  totalExpenseCount,
  searchedExpenseCount,
  paginatedExpenses,
  invoiceMap,
  reducedMotion,
  dragOverExpenseId,
  setDragOverExpenseId,
  getCategoryIcon,
  safePage,
  totalPages,
  itemsPerPage,
  onPageChange,
  onOpenLogModal,
  onClearSearch,
  onToggleDeductible,
  onDropReceiptToRow,
  onAttachReceiptClick,
  onEditExpense,
  onDeleteExpense,
}: ExpensesTableProps) {
  return (
    <div className="ui-card !p-0 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="record-table w-full text-left border-collapse">
          <thead>
            <tr>
              <th className="w-16"></th>
              <th>Date</th>
              <th>Merchant &amp; Description</th>
              <th>Category</th>
              <th>Amount</th>
              <th className="text-center">Deductible</th>
              <th className="text-center">Receipt</th>
              <th className="w-24"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-neutral-100 text-xs">
            {searchedExpenseCount === 0 ? (
              <tr>
                <td colSpan={8} className="p-0 text-center">
                  <EmptyState
                    title={
                      totalExpenseCount === 0
                        ? "No expenses logged"
                        : "No matching expenses"
                    }
                    description={
                      totalExpenseCount === 0
                        ? "Track business, travel, software, and office expenses for tax deductions."
                        : "Try clearing or adjusting your search query."
                    }
                    icon={<Receipt />}
                  >
                    {totalExpenseCount === 0 ? (
                      <Button
                        variant="primary"
                        onClick={onOpenLogModal}
                        className="mt-4"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Log Expense</span>
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        onClick={onClearSearch}
                        className="mt-4"
                      >
                        Clear search
                      </Button>
                    )}
                  </EmptyState>
                </td>
              </tr>
            ) : (
              paginatedExpenses.map((item, idx) => {
                const hasReceipt = Boolean(
                  item.attachments && item.attachments.length > 0,
                );
                const receiptName = hasReceipt
                  ? item.attachments![0].originalName
                  : null;
                const linkedInvoice = item.invoiceId
                  ? invoiceMap.get(item.invoiceId)
                  : undefined;

                return (
                  <m.tr
                    key={item.id}
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={listRowTransition(idx, reducedMotion)}
                    className="hover:bg-surface-neutral-50/70 transition-colors group"
                  >
                    {/* Icon */}
                    <td className="py-4 px-6">
                      <div className="w-10 h-10 rounded-xl bg-surface-neutral-100/90 border border-line-neutral-200/60 flex items-center justify-center text-content-neutral-600 transition-all duration-300 group-hover:bg-accent-faint group-hover:border-border-accent group-hover:text-accent">
                        {getCategoryIcon(item.category, item.merchant)}
                      </div>
                    </td>

                    {/* Date */}
                    <td className="py-4 px-4 text-content-neutral-600 font-medium whitespace-nowrap">
                      {formatDateDisplay(item.incurredAt)}
                    </td>

                    {/* Merchant & Description */}
                    <td className="py-4 px-4">
                      <div className="font-semibold text-content-neutral-900 text-sm">
                        {item.merchant}
                      </div>
                      <div className="text-content-neutral-400 text-xs mt-1 max-w-md truncate font-normal">
                        {item.description || "Operational expense"}
                      </div>
                      {linkedInvoice && (
                        <div className="mt-1">
                          <span className="inline-flex items-center px-2 py-1 rounded-md text-[10px] font-medium bg-accent-faint/70 text-accent border border-border-accent/40">
                            {linkedInvoice.code}
                            {linkedInvoice.clientName
                              ? ` · ${linkedInvoice.clientName}`
                              : ""}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Category */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="inline-block px-2 py-1 rounded text-[10px] font-semibold tracking-wider text-content-neutral-600 bg-surface-neutral-100 border border-line-neutral-200 uppercase">
                        {item.category}
                      </span>
                    </td>

                    {/* Amount */}
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="font-bold text-sm text-content-neutral-900 tabular-nums">
                        <ReportedMoney
                          cents={item.amountCents}
                          currency={item.currency}
                        />
                      </span>
                    </td>

                    {/* Deductible Switch */}
                    <td className="py-4 px-4 text-center">
                      <Switch
                        checked={item.deductible}
                        onChange={() => onToggleDeductible(item)}
                        label={`Deductible expense from ${item.merchant}`}
                      />
                    </td>

                    {/* Receipt */}
                    <td
                      className="py-4 px-6 text-center"
                      onDragOver={(e) => {
                        if (e.dataTransfer?.types?.includes("Files")) {
                          e.preventDefault();
                          setDragOverExpenseId(item.id);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(
                            e.relatedTarget as Node | null,
                          )
                        ) {
                          setDragOverExpenseId((cur) =>
                            cur === item.id ? null : cur,
                          );
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverExpenseId(null);
                        const file = e.dataTransfer.files?.[0];
                        if (file) void onDropReceiptToRow(item, file);
                      }}
                    >
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => onAttachReceiptClick(item)}
                        className={
                          dragOverExpenseId === item.id
                            ? "ring-2 ring-accent bg-accent-faint/60"
                            : ""
                        }
                        title={
                          hasReceipt
                            ? `View ${receiptName}`
                            : "Click or drop PDF/image receipt"
                        }
                      >
                        <Paperclip
                          className={`w-4.5 h-4.5 ${hasReceipt ? "text-accent" : "text-content-neutral-400"}`}
                        />
                      </Button>
                    </td>

                    {/* Actions */}
                    <td className="py-4 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onEditExpense(item)}
                          title="Edit expense"
                          aria-label={`Edit expense for ${item.merchant}`}
                        >
                          <Pencil className="w-4 h-4 text-content-neutral-400 hover:text-content-neutral-900 transition-colors" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            onDeleteExpense({
                              id: item.id,
                              merchant: item.merchant,
                            })
                          }
                          title="Delete expense"
                          aria-label={`Delete expense for ${item.merchant}`}
                        >
                          <Trash2 className="w-4 h-4 text-content-neutral-400 hover:text-red-600 transition-colors" />
                        </Button>
                      </div>
                    </td>
                  </m.tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        variant="numbered"
        layoutGroupId="expenses-pagination"
        page={safePage}
        totalPages={totalPages}
        totalItems={searchedExpenseCount}
        pageSize={itemsPerPage}
        itemLabel="entries"
        ariaLabel="Expenses pagination"
        onPageChange={onPageChange}
      />
    </div>
  );
}
