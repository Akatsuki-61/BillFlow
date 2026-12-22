"use client";

import type { ComponentProps, FormEvent } from "react";
import { Eye, ListChecks, Pencil, Receipt } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { DraftRestoreButton } from "@/components/ui/DraftRestoreButton";
import { PhoneField } from "@/components/ui/PhoneField";
import { Button } from "@/components/ui/Workspace";
import { CURRENCY_OPTIONS } from "@/lib/options";
import {
  CLIENT_CATEGORY_OPTIONS,
  type ClientWithStats,
  type Currency,
  type InvoiceStatus,
  type InvoiceWithClient,
  type InvoiceWorkflowStage,
} from "@/types/billing";
import {
  InvoiceDeliveryAndNotesSection,
  InvoiceLineItemsEditor,
  type EditableLineItem,
} from "./InvoiceFormSections";

type TotalsSummary = ComponentProps<typeof InvoiceDeliveryAndNotesSection>["totals"];

interface InvoiceEditorCreateProps {
  mode: "create";
  code: string;
  setCode: (v: string) => void;
  status: InvoiceStatus;
  clientMode: "existing" | "new";
  setClientMode: (v: "existing" | "new") => void;
  clientId: string;
  setClientId: (v: string) => void;
  clientName: string;
  setClientName: (v: string) => void;
  clientEmail: string;
  setClientEmail: (v: string) => void;
  clientContact: string;
  setClientContact: (v: string) => void;
  clientCategory: string;
  setClientCategory: (v: string) => void;
  clientPhone: string;
  setClientPhone: (v: string) => void;
  clientWhatsApp: string;
  setClientWhatsApp: (v: string) => void;
  saveAsPermanentClient: boolean;
  setSaveAsPermanentClient: (v: boolean) => void;
  clients: ClientWithStats[];
  currency: Currency;
  setCurrency: (v: Currency) => void;
  dueDate: string;
  setDueDate: (v: string) => void;
  lineItems: EditableLineItem[];
  catalogItems: Parameters<typeof InvoiceLineItemsEditor>[0]["catalogItems"];
  onUpdateItem: Parameters<typeof InvoiceLineItemsEditor>[0]["onUpdateItem"];
  onAddItem: () => void;
  onRemoveItem: (id: string) => void;
  onSelectCatalogItem: (id: string) => void;
  unbilledTasksCount: number;
  onOpenImportTasks: () => void;
  deliveryUrl: string;
  setDeliveryUrl: (v: string) => void;
  defaultDeliveryUrl?: string | null;
  paymentUrl: string;
  setPaymentUrl: (v: string) => void;
  workflowStage: InvoiceWorkflowStage | null;
  setWorkflowStage: (v: InvoiceWorkflowStage | null) => void;
  discount: string;
  setDiscount: (v: string) => void;
  taxRate: string;
  setTaxRate: (v: string) => void;
  totals: TotalsSummary;
  requireAdvance: boolean;
  setRequireAdvance: (v: boolean) => void;
  advancePercent: number;
  setAdvancePercent: (v: number) => void;
  notes: string;
  setNotes: (v: string) => void;
  draftAvailable: boolean;
  onRestoreDraft: () => void;
  onFormChangeCapture: () => void;
  onPreviewDesign: () => void;
  isSubmitting: boolean;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

interface InvoiceEditorEditProps {
  mode: "edit";
  invoice: InvoiceWithClient;
  deletedClientSnapshot: boolean;
  code: string;
  setCode: (v: string) => void;
  status: InvoiceStatus;
  setStatus: (v: InvoiceStatus) => void;
  clientId: string;
  setClientId: (v: string) => void;
  clients: ClientWithStats[];
  currency: Currency;
  setCurrency: (v: Currency) => void;
  dueDate: string;
  setDueDate: (v: string) => void;
  lineItems: EditableLineItem[];
  catalogItems: Parameters<typeof InvoiceLineItemsEditor>[0]["catalogItems"];
  onUpdateItem: Parameters<typeof InvoiceLineItemsEditor>[0]["onUpdateItem"];
  onAddItem: () => void;
  onRemoveItem: (id: string) => void;
  onSelectCatalogItem: (id: string) => void;
  deliveryUrl: string;
  setDeliveryUrl: (v: string) => void;
  defaultDeliveryUrl?: string | null;
  paymentUrl: string;
  setPaymentUrl: (v: string) => void;
  workflowStage: InvoiceWorkflowStage | null;
  setWorkflowStage: (v: InvoiceWorkflowStage | null) => void;
  discount: string;
  setDiscount: (v: string) => void;
  taxRate: string;
  setTaxRate: (v: string) => void;
  totals: TotalsSummary;
  requireAdvance: boolean;
  setRequireAdvance: (v: boolean) => void;
  advancePercent: number;
  setAdvancePercent: (v: number) => void;
  notes: string;
  setNotes: (v: string) => void;
  isSubmitting: boolean;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export type InvoiceEditorModalProps =
  | InvoiceEditorCreateProps
  | InvoiceEditorEditProps;

export function InvoiceEditorModal(props: InvoiceEditorModalProps) {
  const isCreate = props.mode === "create";

  return (
    <Dialog onClose={props.onClose} width={820}>
      <div className="app-dialog-header">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-accent-faint text-accent flex items-center justify-center">
            {isCreate ? (
              <Receipt className="w-4 h-4" />
            ) : (
              <Pencil className="w-4 h-4" />
            )}
          </div>
          <div>
            <h3 className="text-base font-semibold text-content-neutral-900">
              {isCreate
                ? props.status === "DRAFT"
                  ? "Invoice draft"
                  : "New invoice"
                : "Edit Invoice"}
            </h3>
            <p className="text-xs text-content-neutral-400">
              {isCreate
                ? "Add services, set an advance, and create the invoice."
                : `Modify itemized deliverables, pricing, and terms for ${props.invoice.code}.`}
            </p>
          </div>
        </div>
        {isCreate && (
          <div className="flex items-center gap-2">
            <DraftRestoreButton
              visible={props.draftAvailable}
              onRestore={props.onRestoreDraft}
              label="Restore"
            />
          </div>
        )}
      </div>

      <form
        onChangeCapture={isCreate ? props.onFormChangeCapture : undefined}
        onSubmit={props.onSubmit}
        className="app-dialog-form"
      >
        <div className="app-dialog-body">
          {isCreate ? (
            <>
              {/* Client Selection */}
              <div className="space-y-2">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500">
                  Client Selection
                </span>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={
                      props.clientMode === "existing" ? "primary" : "secondary"
                    }
                    onClick={() => props.setClientMode("existing")}
                  >
                    Existing client
                  </Button>
                  <Button
                    type="button"
                    variant={
                      props.clientMode === "new" ? "primary" : "secondary"
                    }
                    onClick={() => props.setClientMode("new")}
                  >
                    Add new client
                  </Button>
                </div>
              </div>

              {props.clientMode === "new" ? (
                <div className="grid grid-cols-2 gap-3 p-3 bg-surface-neutral-50 rounded-xl border border-line-neutral-200/80">
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-content-neutral-700">
                      Client name{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </span>
                    <input
                      aria-label="New client name"
                      className="ui-field w-full px-3"
                      required
                      value={props.clientName}
                      onChange={(e) => props.setClientName(e.target.value)}
                      placeholder="e.g. Kandy Spice Co."
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-content-neutral-700">
                      Email{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </span>
                    <input
                      aria-label="New client email"
                      className="ui-field w-full px-3"
                      type="email"
                      required
                      value={props.clientEmail}
                      onChange={(e) => props.setClientEmail(e.target.value)}
                      placeholder="accounts@kandyspice.lk"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-content-neutral-700">
                      Contact person
                    </span>
                    <input
                      aria-label="New client contact"
                      className="ui-field w-full px-3"
                      value={props.clientContact}
                      onChange={(e) => props.setClientContact(e.target.value)}
                      placeholder="e.g. Kavinda Fernando"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-semibold text-content-neutral-700">
                      Category
                    </span>
                    <select
                      aria-label="New client category"
                      className="ui-field w-full px-3"
                      value={props.clientCategory}
                      onChange={(e) => props.setClientCategory(e.target.value)}
                    >
                      {CLIENT_CATEGORY_OPTIONS.map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>

                  <label className="col-span-2 flex items-center gap-2 pt-1 text-xs text-content-neutral-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={props.saveAsPermanentClient}
                      onChange={(e) =>
                        props.setSaveAsPermanentClient(e.target.checked)
                      }
                      className="w-4 h-4 rounded border-line-neutral-300 text-purple-600 focus:ring-purple-500/20 cursor-pointer accent-purple-600"
                    />
                    <span>
                      Save to permanent clients directory (uncheck for temporary
                      one-off client)
                    </span>
                  </label>
                  <PhoneField
                    label="Phone number"
                    value={props.clientPhone}
                    onChange={props.setClientPhone}
                  />
                  <PhoneField
                    label="WhatsApp number"
                    value={props.clientWhatsApp}
                    onChange={props.setClientWhatsApp}
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="invoices-view-target-client"
                      className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                    >
                      Target Client{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <select
                      id="invoices-view-target-client"
                      required
                      value={props.clientId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        props.setClientId(cid);
                        const chosen = props.clients.find((c) => c.id === cid);
                        if (chosen) {
                          props.setCurrency(chosen.currency);
                          if (chosen.driveUrl)
                            props.setDeliveryUrl(chosen.driveUrl);
                        }
                      }}
                      className="ui-field w-full px-3 border border-line-neutral-200 text-content-neutral-900 focus:outline-none focus:ring-2 focus:ring-accent/40 cursor-pointer"
                    >
                      <option value="">Select a client...</option>
                      {props.clients
                        .filter((c) => !c.archivedAt)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.currency})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="invoices-view-invoice-code"
                      className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                    >
                      Invoice Code{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <input
                      id="invoices-view-invoice-code"
                      type="text"
                      required
                      value={props.code}
                      onChange={(e) => props.setCode(e.target.value)}
                      placeholder="INV-2026-001"
                      className="ui-field w-full px-3 border border-line-neutral-200 text-content-neutral-900 focus:outline-none focus:ring-2 focus:ring-accent/40 font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Currency & Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="new-invoice-currency"
                    className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                  >
                    Currency
                  </label>
                  <select
                    id="new-invoice-currency"
                    value={props.currency}
                    onChange={(e) =>
                      props.setCurrency(e.target.value as Currency)
                    }
                    className="ui-field w-full px-3 border border-line-neutral-200 text-content-neutral-900 focus:outline-none focus:ring-2 focus:ring-accent/40 cursor-pointer"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="invoices-view-due-date"
                    className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                  >
                    Due Date
                  </label>
                  <input
                    id="invoices-view-due-date"
                    type="date"
                    value={props.dueDate}
                    onChange={(e) => props.setDueDate(e.target.value)}
                    className="ui-field w-full px-3 border border-line-neutral-200 text-content-neutral-900 focus:outline-none focus:ring-2 focus:ring-accent/40 cursor-pointer"
                  />
                </div>
              </div>

              <InvoiceLineItemsEditor
                items={props.lineItems}
                currency={props.currency}
                catalogItems={props.catalogItems}
                subtitle="Each item will become a tracked task upon advance payment."
                descriptionPlaceholder="Deliverable description (e.g. Business website development)"
                onUpdateItem={props.onUpdateItem}
                onAddItem={props.onAddItem}
                onRemoveItem={props.onRemoveItem}
                onSelectCatalogItem={props.onSelectCatalogItem}
                headerActions={
                  <Button
                    variant="secondary"
                    size="small"
                    type="button"
                    onClick={props.onOpenImportTasks}
                    className="text-xs gap-2 border-accent/30 text-accent hover:bg-accent/10"
                    title="Import unbilled tasks from your Tasks board"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    <span>Import Tasks</span>
                    {props.unbilledTasksCount > 0 && (
                      <span className="px-2 py-1 rounded-full bg-accent/15 text-accent text-[10px] font-bold tabular-nums">
                        {props.unbilledTasksCount}
                      </span>
                    )}
                  </Button>
                }
              />

              <InvoiceDeliveryAndNotesSection
                mode="create"
                currency={props.currency}
                deliveryUrl={props.deliveryUrl}
                onDeliveryUrlChange={props.setDeliveryUrl}
                defaultDeliveryUrl={props.defaultDeliveryUrl}
                paymentUrl={props.paymentUrl}
                onPaymentUrlChange={props.setPaymentUrl}
                workflowStage={props.workflowStage}
                onWorkflowStageChange={props.setWorkflowStage}
                discount={props.discount}
                onDiscountChange={props.setDiscount}
                discountPlaceholder="e.g. 10000 (First-time client discount)"
                taxRate={props.taxRate}
                onTaxRateChange={props.setTaxRate}
                totals={props.totals}
                requireAdvance={props.requireAdvance}
                onRequireAdvanceChange={props.setRequireAdvance}
                advancePercent={props.advancePercent}
                onAdvancePercentChange={props.setAdvancePercent}
                notes={props.notes}
                onNotesChange={props.setNotes}
              />
            </>
          ) : (
            <div className="app-dialog-section p-6 space-y-4 text-xs font-medium text-content-neutral-700 overflow-y-auto flex-1">
              {/* Invoice Code & Client & Currency */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="invoices-view-invoice-code-2"
                    className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                  >
                    Invoice Code{" "}
                    <span className="text-content-rose-500 font-bold">*</span>
                  </label>
                  <input
                    id="invoices-view-invoice-code-2"
                    type="text"
                    required
                    value={props.code}
                    onChange={(e) => props.setCode(e.target.value)}
                    className="ui-field w-full px-3 font-mono"
                  />
                </div>

                <div>
                  <label
                    htmlFor="invoices-view-client"
                    className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                  >
                    Client
                  </label>
                  <select
                    id="invoices-view-client"
                    value={props.clientId}
                    onChange={(e) => {
                      const cid = e.target.value;
                      props.setClientId(cid);
                      const chosen = props.clients.find((c) => c.id === cid);
                      if (chosen) {
                        props.setCurrency(chosen.currency);
                        if (chosen.driveUrl)
                          props.setDeliveryUrl(chosen.driveUrl);
                      }
                    }}
                    className="ui-field w-full px-3 cursor-pointer"
                  >
                    <option value="">
                      {props.deletedClientSnapshot
                        ? `${props.invoice.clientName} (Deleted Client)`
                        : "(Temporary / Unlinked Client)"}
                    </option>
                    {props.clients
                      .filter((c) => !c.archivedAt || c.id === props.clientId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.currency})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-invoice-currency"
                    className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                  >
                    Currency
                  </label>
                  <select
                    id="edit-invoice-currency"
                    value={props.currency}
                    onChange={(e) =>
                      props.setCurrency(e.target.value as Currency)
                    }
                    className="ui-field w-full px-3 cursor-pointer"
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Due Date & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="invoices-view-due-date-2"
                    className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                  >
                    Due Date
                  </label>
                  <input
                    id="invoices-view-due-date-2"
                    type="date"
                    value={props.dueDate}
                    onChange={(e) => props.setDueDate(e.target.value)}
                    className="ui-field w-full px-3 cursor-pointer"
                  />
                </div>

                <div>
                  <label
                    htmlFor="invoices-view-status"
                    className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="invoices-view-status"
                    value={props.status}
                    onChange={(e) =>
                      props.setStatus(e.target.value as InvoiceStatus)
                    }
                    className="ui-field w-full px-3 cursor-pointer"
                  >
                    <option value="DRAFT">Draft</option>
                    <option value="UNPAID">Unpaid</option>
                    <option value="ADVANCE_PAID">Advance Paid</option>
                    <option value="PAID">Paid</option>
                    <option value="OVERDUE">Overdue</option>
                  </select>
                </div>
              </div>

              <InvoiceLineItemsEditor
                items={props.lineItems}
                currency={props.currency}
                catalogItems={props.catalogItems}
                subtitle="Modify line items, quantities, or prices."
                descriptionPlaceholder="Deliverable description"
                onUpdateItem={props.onUpdateItem}
                onAddItem={props.onAddItem}
                onRemoveItem={props.onRemoveItem}
                onSelectCatalogItem={props.onSelectCatalogItem}
              />

              <InvoiceDeliveryAndNotesSection
                mode="edit"
                currency={props.currency}
                deliveryUrl={props.deliveryUrl}
                onDeliveryUrlChange={props.setDeliveryUrl}
                defaultDeliveryUrl={props.defaultDeliveryUrl}
                paymentUrl={props.paymentUrl}
                onPaymentUrlChange={props.setPaymentUrl}
                workflowStage={props.workflowStage}
                onWorkflowStageChange={props.setWorkflowStage}
                discount={props.discount}
                onDiscountChange={props.setDiscount}
                taxRate={props.taxRate}
                onTaxRateChange={props.setTaxRate}
                totals={props.totals}
                requireAdvance={props.requireAdvance}
                onRequireAdvanceChange={props.setRequireAdvance}
                advancePercent={props.advancePercent}
                onAdvancePercentChange={props.setAdvancePercent}
                notes={props.notes}
                onNotesChange={props.setNotes}
              />
            </div>
          )}
        </div>

        <div className="app-dialog-footer">
          <Button variant="secondary" type="button" onClick={props.onClose}>
            Cancel
          </Button>
          {isCreate && (
            <Button
              variant="secondary"
              type="button"
              onClick={props.onPreviewDesign}
              className="gap-2"
            >
              <Eye className="w-3.5 h-3.5 text-accent-deep-solid dark:text-accent" />
              <span>Preview Design</span>
            </Button>
          )}
          <Button
            variant="primary"
            type="submit"
            disabled={props.isSubmitting}
          >
            {isCreate
              ? props.isSubmitting
                ? "Saving…"
                : props.status === "DRAFT"
                  ? "Save draft"
                  : "Create Invoice"
              : props.isSubmitting
                ? "Updating..."
                : "Save Changes"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
