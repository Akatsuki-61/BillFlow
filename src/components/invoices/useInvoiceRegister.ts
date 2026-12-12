import React, { useState, useEffect } from "react";
import { invoiceDescriptions } from "@/lib/invoice-summary";
import { INVOICE_PAGE_SIZE } from "@/lib/invoice-limits";
import { isPastDue, localDateKey } from "@/lib/visual-metrics";
import type { InvoiceWithClient } from "@/types/billing";

export type FilterTab =
  | "All Invoices"
  | "Advance Paid"
  | "Drafts"
  | "Overdue"
  | "Paid";

export function useInvoiceRegister(
  allInvoices: InvoiceWithClient[],
  viewMode: string,
  searchQuery: string,
  activeTab: FilterTab,
  clientFilterParam: string | null,
  isElectron: boolean,
) {
  const [selection, setSelectedIds] = useState<string[]>([]);
  // Filter invoices according to selected client, search query and tabs
  const [invoicePage, setInvoicePage] = useState(1);
  const todayKey = localDateKey();
  const q = searchQuery.trim().toLowerCase();
  const filteredInvoices = React.useMemo(
    () =>
      allInvoices.filter((inv) => {
        if (clientFilterParam && inv.clientId !== clientFilterParam) {
          return false;
        }
        if (activeTab === "Advance Paid" && inv.status !== "ADVANCE_PAID")
          return false;
        if (activeTab === "Drafts" && inv.status !== "DRAFT") return false;
        if (activeTab === "Overdue" && !isPastDue(inv, todayKey)) return false;
        if (activeTab === "Paid" && inv.status !== "PAID") return false;

        if (q) {
          const codeMatch = inv.code.toLowerCase().includes(q);
          const clientMatch = inv.clientName.toLowerCase().includes(q);
          const titleMatch = inv.title?.toLowerCase().includes(q);
          const itemsMatch = invoiceDescriptions(inv).some((description) =>
            description.toLowerCase().includes(q),
          );
          if (!codeMatch && !clientMatch && !titleMatch && !itemsMatch) {
            return false;
          }
        }

        return true;
      }),
    [activeTab, allInvoices, clientFilterParam, q, todayKey],
  );

  const selectionScope = JSON.stringify([
    viewMode,
    searchQuery,
    activeTab,
    clientFilterParam,
  ]);
  const [lastScope, setLastScope] = useState(selectionScope);
  if (selectionScope !== lastScope) {
    setLastScope(selectionScope);
    setSelectedIds([]);
    setInvoicePage(1);
  }
  const matchingIds = React.useMemo(
    () => new Set(filteredInvoices.map((row) => row.id)),
    [filteredInvoices],
  );
  const selectedIds = React.useMemo(
    () => selection.filter((id) => matchingIds.has(id)),
    [selection, matchingIds],
  );
  const selectedSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);
  const invoicePageCount = Math.max(
    1,
    Math.ceil(filteredInvoices.length / INVOICE_PAGE_SIZE),
  );
  const visibleInvoicePage = Math.min(invoicePage, invoicePageCount);
  const visibleInvoiceIndex = filteredInvoices.slice(
    (visibleInvoicePage - 1) * INVOICE_PAGE_SIZE,
    visibleInvoicePage * INVOICE_PAGE_SIZE,
  );

  const visibleInvoiceIds = JSON.stringify(
    visibleInvoiceIndex.map((invoice) => invoice.id),
  );
  const [invoicePageDetails, setInvoicePageDetails] = useState<{
    source: InvoiceWithClient[];
    ids: string;
    records: Map<string, InvoiceWithClient>;
    error?: string;
  } | null>(null);
  const [invoicePageRetry, retryInvoicePage] = useState(0);
  useEffect(() => {
    const ids = JSON.parse(visibleInvoiceIds) as string[];
    if (!isElectron || !ids.length || !window.billflow?.invoices.details)
      return;
    let active = true;
    void window.billflow.invoices
      .details(ids)
      .then((records) => {
        if (!active) return;
        setInvoicePageDetails({
          source: allInvoices,
          ids: visibleInvoiceIds,
          records: new Map(records.map((record) => [record.id, record])),
        });
      })
      .catch(() => {
        if (!active) return;
        setInvoicePageDetails({
          source: allInvoices,
          ids: visibleInvoiceIds,
          records: new Map(),
          error: "Could not load invoice details.",
        });
      });
    return () => {
      active = false;
    };
  }, [allInvoices, visibleInvoiceIds, isElectron, invoicePageRetry]);
  const currentPage =
    invoicePageDetails?.source === allInvoices &&
    invoicePageDetails.ids === visibleInvoiceIds
      ? invoicePageDetails
      : null;
  const visibleInvoices = visibleInvoiceIndex.flatMap((invoice) => {
    const detail = currentPage?.records.get(invoice.id);
    return detail ? [detail] : invoice.items !== undefined ? [invoice] : [];
  });
  const loadingInvoiceRows = Boolean(
    visibleInvoiceIndex.length && !visibleInvoices.length,
  );

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = new Set(selectedSet);
    for (const row of visibleInvoices) {
      if (e.target.checked) next.add(row.id);
      else next.delete(row.id);
    }
    setSelectedIds([...next]);
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const isAllSelected =
    visibleInvoices.length > 0 &&
    visibleInvoices.every((inv) => selectedSet.has(inv.id));

  return {
    filteredInvoices,
    selectedIds,
    selectedSet,
    setSelectedIds,
    matchingIds,
    visibleInvoicePage,
    invoicePageCount,
    setInvoicePage,
    visibleInvoices,
    currentPage,
    loadingInvoiceRows,
    retryInvoicePage,
    handleSelectAll,
    handleToggleSelect,
    isAllSelected,
  };
}
