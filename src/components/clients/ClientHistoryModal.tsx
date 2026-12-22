"use client";

import Image from "next/image";
import { ArrowRight, ExternalLink, Plus } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Workspace";
import { openExternalLink } from "@/lib/deliveryUrl";
import { formatCents, formatDateDisplay } from "@/lib/format";
import type { ClientWithStats, InvoiceWithClient } from "@/types/billing";

interface ClientHistoryModalProps {
  client: ClientWithStats;
  invoices: InvoiceWithClient[];
  isElectron: boolean;
  exportingStatement: boolean;
  formatBalance: (
    client: ClientWithStats,
    field: "billed" | "paid" | "outstanding",
  ) => string;
  onExportStatement: (clientId: string) => void | Promise<void>;
  onNavigate: (href: string) => void;
  onClose: () => void;
}

export function ClientHistoryModal({
  client,
  invoices,
  isElectron,
  exportingStatement,
  formatBalance,
  onExportStatement,
  onNavigate,
  onClose,
}: ClientHistoryModalProps) {
  return (
    <Dialog onClose={onClose} width={820}>
      <div className="app-dialog-header">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-surface border border-line-neutral-200 flex items-center justify-center font-bold text-accent">
            {client.photoData ? (
              <Image
                unoptimized
                src={client.photoData}
                alt=""
                width={40}
                height={40}
                className="size-10 rounded-full object-cover"
              />
            ) : (
              client.name.charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <h3 className="text-base font-semibold text-content-neutral-900">
              {client.name}
            </h3>
            <p className="text-xs text-content-neutral-400">
              Client Ledger & Transaction History
            </p>
          </div>
        </div>
      </div>
      <div className="app-dialog-body">
        <div className="app-dialog-section p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 bg-surface-neutral-50 rounded-xl border border-line-neutral-100">
              <span className="text-[10px] text-content-neutral-400 font-bold uppercase tracking-wider block">
                TOTAL BILLED
              </span>
              <span className="text-base font-bold text-content-neutral-900 mt-1 block">
                {formatBalance(client, "billed")}
              </span>
            </div>
            <div className="p-3 bg-surface-emerald-50/50 rounded-xl border border-line-emerald-100">
              <span className="text-[10px] text-content-emerald-600 font-bold uppercase tracking-wider block">
                TOTAL PAID
              </span>
              <span className="text-base font-bold text-content-emerald-700 mt-1 block">
                {formatBalance(client, "paid")}
              </span>
            </div>
            <div className="p-3 bg-surface-rose-50/50 rounded-xl border border-line-rose-100">
              <span className="text-[10px] text-content-rose-600 font-bold uppercase tracking-wider block">
                OUTSTANDING
              </span>
              <span className="text-base font-bold text-content-rose-700 mt-1 block font-mono">
                {formatBalance(client, "outstanding")}
              </span>
            </div>
          </div>

          <div className="text-xs text-content-neutral-600 space-y-1 bg-surface-neutral-50/50 p-4 rounded-xl border border-line-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div>
                <strong>Contact:</strong> {client.contactPerson}
                {client.contactRole ? ` · ${client.contactRole}` : ""}
              </div>
              <div>
                <strong>Email:</strong> {client.email}
              </div>
            </div>
            <div className="space-y-1">
              <p>
                <strong>Average payment time</strong>{" "}
                {client.averagePaymentDays == null
                  ? "—"
                  : `${new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(client.averagePaymentDays)} days`}
              </p>
              {client.phone && (
                <p>
                  <strong>Phone</strong> {client.phone}
                </p>
              )}
              {client.whatsappPhone && (
                <p>
                  <strong>WhatsApp</strong> {client.whatsappPhone}
                </p>
              )}
              {client.billingAddress && (
                <p className="whitespace-pre-line">
                  <strong>Billing address</strong> {client.billingAddress}
                </p>
              )}
              {client.relationshipNotes && (
                <p className="whitespace-pre-line">
                  <strong>Relationship notes</strong> {client.relationshipNotes}
                </p>
              )}
            </div>
            {client.driveUrl && (
              <button
                type="button"
                onClick={(e) => openExternalLink(client.driveUrl, e)}
                className="inline-flex items-center gap-2 text-xs text-accent font-semibold hover:underline bg-transparent border-0 p-0 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Drive Folder</span>
              </button>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <h4 className="text-xs font-semibold text-content-neutral-900 uppercase tracking-wider whitespace-nowrap">
                Invoices & Payment Records
              </h4>
              <div className="flex flex-wrap items-center gap-2">
                {isElectron && (
                  <Button
                    variant="secondary"
                    size="small"
                    disabled={exportingStatement}
                    onClick={() => void onExportStatement(client.id)}
                  >
                    Export Statement PDF
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="small"
                  onClick={() => onNavigate(`/invoices?new=1&client=${client.id}`)}
                >
                  <Plus className="w-3 h-3" />
                  <span>New Invoice</span>
                </Button>
                <Button
                  variant="secondary"
                  size="small"
                  onClick={() => onNavigate(`/invoices?client=${client.id}`)}
                >
                  <span>View all</span>
                  <ArrowRight className="w-3 h-3" />
                </Button>
              </div>
            </div>

            <div className="border border-line-neutral-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-neutral-50 border-b border-line-neutral-200 text-content-neutral-600 sticky top-0">
                  <tr>
                    <th className="py-2 px-4 font-semibold">Invoice Code</th>
                    <th className="py-2 px-4 font-semibold">Issue Date</th>
                    <th className="py-2 px-4 font-semibold">Amount</th>
                    <th className="py-2 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-neutral-100">
                  {invoices.length > 0 ? (
                    invoices.map((inv) => (
                      <tr
                        key={inv.id}
                        onClick={() => onNavigate(`/invoices?invoice=${inv.id}`)}
                        className="hover:bg-surface-purple-50/40 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono font-medium text-content-neutral-900">
                          {inv.code}
                        </td>
                        <td className="py-3 px-4 text-content-neutral-500">
                          {formatDateDisplay(inv.issueDate)}
                        </td>
                        <td className="py-3 px-4 font-semibold text-content-neutral-900">
                          {formatCents(inv.amountCents, inv.currency)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`ui-status-pill ${
                              inv.status === "PAID"
                                ? "ui-status-pill--emerald"
                                : inv.status === "OVERDUE"
                                  ? "ui-status-pill--rose"
                                  : inv.status === "ADVANCE_PAID"
                                    ? "ui-status-pill--amber"
                                    : inv.status === "DRAFT"
                                      ? "ui-status-pill--neutral"
                                      : "ui-status-pill--blue"
                            }`}
                          >
                            {inv.status.replace("_", " ")}
                          </span>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-6 text-center text-content-neutral-400"
                      >
                        No invoices generated for this client yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
      <div className="app-dialog-footer">
        <Button variant="primary" onClick={onClose}>
          Close Ledger
        </Button>
      </div>
    </Dialog>
  );
}
