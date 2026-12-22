"use client";

import type { ChangeEventHandler } from "react";
import { m } from "motion/react";
import {
  ChevronDown,
  CreditCard,
  ExternalLink,
  Eye,
  FileText,
  MoreHorizontal,
  Plus,
  Receipt,
} from "@/components/icons";
import type { InvoiceMenu } from "./InvoiceMenus";
import { workflowStages } from "./InvoiceStatusBulk";
import { openMenuOnArrow } from "@/components/ui/FloatingMenu";
import { PaginationBar } from "@/components/ui/PaginationBar";
import { Button, EmptyState } from "@/components/ui/Workspace";
import { ReportedMoney } from "@/context/ReportingContext";
import { openExternalLink, resolveDeliveryUrl } from "@/lib/deliveryUrl";
import { formatCents, formatDateDisplay } from "@/lib/format";
import { listRowTransition } from "@/lib/motion";
import type { ClientWithStats, InvoiceStatus, InvoiceWithClient } from "@/types/billing";

const ACCENT_ICON_CLASS = "text-accent-deep-solid dark:text-accent";

interface TrackingOffer {
  invoiceId: string;
}

interface InvoicesTableProps {
  allInvoiceCount: number;
  filteredInvoiceCount: number;
  visibleInvoices: InvoiceWithClient[];
  clients: ClientWithStats[];
  trackingOffers: TrackingOffer[];
  statusLabels: Record<InvoiceStatus, string>;
  isDeletedClientSnapshot: (snapshot?: string | null) => boolean;
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  selectedSet: Set<string>;
  isAllSelected: boolean;
  highlightedInvoiceId: string | null;
  loadingRows: boolean;
  hasLoadError: boolean;
  onRetryRows: () => void;
  reducedMotion: boolean;
  statusMenu: InvoiceMenu | null;
  setStatusMenu: (menu: InvoiceMenu | null) => void;
  actionMenu: InvoiceMenu | null;
  setActionMenu: (menu: InvoiceMenu | null) => void;
  onSelectAll: ChangeEventHandler<HTMLInputElement>;
  onToggleSelect: (id: string) => void;
  onOpenAddModal: () => void;
  onPreviewSample: () => void;
  onNavigateClient: (clientId: string) => void;
  onPreviewInvoice: (inv: InvoiceWithClient) => void;
  onOpenPayment: (inv: InvoiceWithClient) => void;
  onOpenPdf: (inv: InvoiceWithClient) => void;
}

export function InvoicesTable({
  allInvoiceCount,
  filteredInvoiceCount,
  visibleInvoices,
  clients,
  trackingOffers,
  statusLabels,
  isDeletedClientSnapshot,
  page,
  pageCount,
  onPageChange,
  selectedSet,
  isAllSelected,
  highlightedInvoiceId,
  loadingRows,
  hasLoadError,
  onRetryRows,
  reducedMotion,
  statusMenu,
  setStatusMenu,
  actionMenu,
  setActionMenu,
  onSelectAll,
  onToggleSelect,
  onOpenAddModal,
  onPreviewSample,
  onNavigateClient,
  onPreviewInvoice,
  onOpenPayment,
  onOpenPdf,
}: InvoicesTableProps) {
  return (
    <div className="record-table-scroll">
      <PaginationBar
        page={page}
        totalPages={pageCount}
        totalItems={filteredInvoiceCount}
        itemLabel="invoices"
        ariaLabel="Invoice pages"
        onPageChange={onPageChange}
      />
      <table className="record-table invoice-register">
        <caption className="sr-only">
          Invoices, collections and payment status
        </caption>
        <thead>
          <tr>
            <th scope="col" className="record-selection">
              <input
                type="checkbox"
                checked={isAllSelected}
                onChange={onSelectAll}
                aria-label="Select invoices on this page"
                disabled={!visibleInvoices.length}
                ref={(el) => {
                  if (el)
                    el.indeterminate =
                      !isAllSelected &&
                      visibleInvoices.some((i) => selectedSet.has(i.id));
                }}
              />
            </th>
            <th scope="col">Client / Invoice</th>
            <th scope="col">Work</th>
            <th scope="col">Collection</th>
            <th scope="col">Due date</th>
            <th scope="col">Status</th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {filteredInvoiceCount === 0 ? (
            <tr>
              <td colSpan={7} className="p-0 text-center">
                <EmptyState
                  title={
                    allInvoiceCount === 0
                      ? "No invoices yet"
                      : "No invoices found"
                  }
                  description={
                    allInvoiceCount === 0
                      ? "Create your first invoice to generate itemized PDFs and track payments."
                      : "No invoices matched the selected filter."
                  }
                  icon={<Receipt />}
                >
                  {allInvoiceCount === 0 && (
                    <div className="flex items-center gap-3 mt-4">
                      <Button variant="primary" onClick={onOpenAddModal}>
                        <Plus className="w-4 h-4" />
                        <span>New Invoice</span>
                      </Button>
                      <Button variant="secondary" onClick={onPreviewSample}>
                        <Eye className={`w-4 h-4 ${ACCENT_ICON_CLASS}`} />
                        <span>Preview Template Design</span>
                      </Button>
                    </div>
                  )}
                </EmptyState>
              </td>
            </tr>
          ) : loadingRows ? (
            <tr>
              <td colSpan={7} className="py-8 text-center text-sm">
                {hasLoadError ? (
                  <button type="button" onClick={onRetryRows}>
                    Could not load invoice details. Retry
                  </button>
                ) : (
                  <span role="status">Loading invoices…</span>
                )}
              </td>
            </tr>
          ) : (
            visibleInvoices.map((inv, idx) => {
              const isSelected = selectedSet.has(inv.id);
              const isHighlighted = highlightedInvoiceId === inv.id;
              const paidCents =
                inv.paidCents ?? (inv.status === "PAID" ? inv.amountCents : 0);
              const balanceDueCents = Math.max(0, inv.amountCents - paidCents);
              const paidPct =
                inv.amountCents > 0
                  ? Math.min(100, Math.round((paidCents / inv.amountCents) * 100))
                  : inv.status === "PAID"
                    ? 100
                    : 0;
              return (
                <m.tr
                  key={inv.id}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={listRowTransition(idx, reducedMotion)}
                  data-selected={isSelected || isHighlighted}
                >
                  <td className="record-selection">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(inv.id)}
                      aria-label={`Select invoice ${inv.code}`}
                    />
                  </td>
                  <td className="invoice-register-client">
                    <div className="record-identity">
                      <div className="record-avatar">
                        <Receipt className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        {inv.clientId ? (
                          <button
                            type="button"
                            className="record-title record-title-link"
                            onClick={() => onNavigateClient(inv.clientId!)}
                          >
                            {inv.clientName}
                          </button>
                        ) : (
                          <p className="record-title">{inv.clientName}</p>
                        )}
                        <button
                          type="button"
                          onClick={() => onPreviewInvoice(inv)}
                          className="record-meta hover:!text-accent-deep-solid dark:hover:!text-accent hover:underline font-mono cursor-pointer text-left inline-flex items-center gap-2"
                          title={`View invoice design ${inv.code}`}
                        >
                          <span>{inv.code}</span>
                          {!inv.clientId &&
                          !isDeletedClientSnapshot(inv.clientSnapshot)
                            ? " · Temporary"
                            : ""}
                        </button>
                        {inv.workflowStage && (
                          <p className="record-meta">
                            {workflowStages[inv.workflowStage]}
                          </p>
                        )}
                        {(() => {
                          const resolved = resolveDeliveryUrl(inv, { clients });
                          return resolved.hasLink ? (
                            <button
                              type="button"
                              className="record-link"
                              onClick={(e) =>
                                openExternalLink(resolved.formattedUrl, e)
                              }
                              title={`${resolved.label}: ${resolved.url}`}
                            >
                              {resolved.label}
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          ) : null;
                        })()}
                      </div>
                    </div>
                    {trackingOffers.some((offer) => offer.invoiceId === inv.id) && (
                      <button
                        type="button"
                        className="mt-1 text-xs font-medium text-accent"
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent("billflow:review-tracking", {
                              detail: inv.id,
                            }),
                          )
                        }
                      >
                        Review task tracking
                      </button>
                    )}
                  </td>
                  <td className="invoice-register-work">
                    <p
                      className="record-secondary record-scope-text"
                      title={
                        inv.items?.map((item) => item.description).join(" · ") ||
                        inv.title ||
                        undefined
                      }
                    >
                      {inv.items?.length
                        ? inv.items[0].description
                        : inv.title || "Freelance services"}
                    </p>
                    <p className="record-meta">
                      {inv.items && inv.items.length > 1
                        ? `+ ${inv.items.length - 1} more ${inv.items.length === 2 ? "deliverable" : "deliverables"}`
                        : inv.items?.[0]?.quantity && inv.items[0].quantity > 1
                          ? `Quantity ${inv.items[0].quantity}`
                          : "1 deliverable"}
                    </p>
                  </td>
                  <td className="invoice-register-collection">
                    <div className="record-collection-heading">
                      <strong className="record-amount">
                        <ReportedMoney
                          cents={inv.amountCents}
                          currency={inv.currency}
                        />
                      </strong>
                      <span className="record-meta">{paidPct}% paid</span>
                    </div>
                    <div
                      className="record-collection-track"
                      role="progressbar"
                      aria-label={`${inv.code} collected`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={paidPct}
                    >
                      <div style={{ width: `${paidPct}%` }} />
                    </div>
                    <p className="record-meta tabular-nums">
                      {paidCents > 0
                        ? `${formatCents(paidCents, inv.currency)} received`
                        : "No payments recorded"}
                    </p>
                    {balanceDueCents > 0 && paidCents > 0 && (
                      <p className="record-meta tabular-nums">
                        {formatCents(balanceDueCents, inv.currency)} remaining
                      </p>
                    )}
                  </td>
                  <td className="record-date">
                    {formatDateDisplay(inv.dueDate)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="record-status"
                      data-status={inv.status.toLowerCase()}
                      onKeyDown={openMenuOnArrow}
                      onClick={(e) => {
                        e.stopPropagation();
                        setStatusMenu(
                          statusMenu?.invoice.id === inv.id
                            ? null
                            : { invoice: inv, trigger: e.currentTarget },
                        );
                      }}
                      aria-haspopup="menu"
                      aria-expanded={statusMenu?.invoice.id === inv.id}
                      title="Change invoice status"
                    >
                      <span className="record-status-dot" aria-hidden="true" />
                      <span>{statusLabels[inv.status]}</span>
                      <ChevronDown className="w-3 h-3 opacity-50" />
                    </button>
                  </td>
                  <td>
                    <div className="record-actions">
                      {inv.status !== "PAID" && inv.status !== "DRAFT" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => onOpenPayment(inv)}
                          title={`Record payment for ${inv.code}`}
                        >
                          <CreditCard className="w-4 h-4" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setActionMenu(null);
                          setStatusMenu(null);
                          onPreviewInvoice(inv);
                        }}
                        title={`View invoice design ${inv.code}`}
                      >
                        <Eye className={`w-4 h-4 ${ACCENT_ICON_CLASS}`} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setActionMenu(null);
                          setStatusMenu(null);
                          onOpenPdf(inv);
                        }}
                        title={`Open PDF for ${inv.code}`}
                      >
                        <FileText className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onKeyDown={openMenuOnArrow}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActionMenu(
                            actionMenu?.invoice.id === inv.id
                              ? null
                              : { invoice: inv, trigger: e.currentTarget },
                          );
                        }}
                        aria-haspopup="menu"
                        aria-expanded={actionMenu?.invoice.id === inv.id}
                        title={`Actions for ${inv.code}`}
                      >
                        <MoreHorizontal className="w-4 h-4" />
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
  );
}
