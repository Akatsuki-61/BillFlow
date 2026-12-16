"use client";

import type { ReactNode } from "react";
import { Plus, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/Workspace";
import { formatCents, parseAmountToCents } from "@/lib/format";
import type {
  CatalogItem,
  Currency,
  InvoiceWorkflowStage,
} from "@/types/billing";
import { InvoiceWorkflowSelect } from "./InvoiceStatusBulk";

export interface EditableLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: string;
  catalogId?: string | null;
}

interface InvoiceLineItemsEditorProps {
  items: EditableLineItem[];
  currency: Currency;
  catalogItems: CatalogItem[];
  onUpdateItem: (
    id: string,
    patch: Partial<Pick<EditableLineItem, "description" | "quantity" | "unitPrice">>,
  ) => void;
  onAddItem: () => void;
  onRemoveItem: (id: string) => void;
  onSelectCatalogItem: (catalogId: string) => void;
  variant?: "invoice" | "compact";
  title?: string;
  subtitle?: string;
  descriptionPlaceholder?: string | ((index: number) => string);
  addButtonLabel?: string;
  headerActions?: ReactNode;
  formatCatalogOption?: (item: CatalogItem) => string;
}

export function InvoiceLineItemsEditor({
  items,
  currency,
  catalogItems,
  onUpdateItem,
  onAddItem,
  onRemoveItem,
  onSelectCatalogItem,
  variant = "invoice",
  title = "Itemized Services & Deliverables",
  subtitle,
  descriptionPlaceholder = "Deliverable description",
  addButtonLabel = variant === "invoice"
    ? "Add Another Deliverable"
    : "Add Line Item",
  headerActions,
  formatCatalogOption = (ci) => `${ci.title} (${ci.currency} ${ci.price})`,
}: InvoiceLineItemsEditorProps) {
  const placeholderFor = (idx: number) =>
    typeof descriptionPlaceholder === "function"
      ? descriptionPlaceholder(idx)
      : descriptionPlaceholder;

  if (variant === "compact") {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-content-neutral-700">
            {title} *
          </span>
          {catalogItems.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) onSelectCatalogItem(e.target.value);
              }}
              className="ui-field px-2.5 text-xs max-w-[220px]"
            >
              <option value="">+ Add from Catalog...</option>
              {catalogItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {formatCatalogOption(item)}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
              <input
                type="text"
                required
                value={item.description}
                onChange={(e) =>
                  onUpdateItem(item.id, { description: e.target.value })
                }
                placeholder={placeholderFor(idx)}
                className="ui-field col-span-6 px-3 text-xs"
              />
              <input
                type="number"
                min={1}
                value={item.quantity}
                onChange={(e) =>
                  onUpdateItem(item.id, {
                    quantity: Math.max(
                      1,
                      Number.parseInt(e.target.value, 10) || 1,
                    ),
                  })
                }
                className="ui-field col-span-2 px-2 text-xs text-center"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={item.unitPrice}
                onChange={(e) =>
                  onUpdateItem(item.id, { unitPrice: e.target.value })
                }
                className="ui-field col-span-3 px-2.5 text-xs text-right"
              />
              <button
                type="button"
                onClick={() => onRemoveItem(item.id)}
                className="col-span-1 text-content-neutral-400 hover:text-content-rose-600 cursor-pointer flex justify-center"
                title="Remove line item"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
        <Button type="button" variant="ghost" size="small" onClick={onAddItem}>
          <Plus className="w-3.5 h-3.5" />
          <span>{addButtonLabel}</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 pt-2 border-t border-line-neutral-100">
      <div className="flex items-center justify-between">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-content-neutral-700">
            {title} <span className="text-content-rose-500 font-bold">*</span>
          </h4>
          {subtitle && (
            <p className="text-[11px] text-content-neutral-400">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {headerActions}
          {catalogItems.length > 0 && (
            <div className="w-52">
              <select
                aria-label="Add service from catalog"
                className="ui-field w-full px-3.5 text-xs"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) {
                    onSelectCatalogItem(e.target.value);
                    e.target.value = "";
                  }
                }}
              >
                <option value="" disabled>
                  + Add from Catalog...
                </option>
                {catalogItems.map((ci) => (
                  <option key={ci.id} value={ci.id}>
                    {formatCatalogOption(ci)}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {items.map((item, index) => {
          const q = item.quantity > 0 ? item.quantity : 1;
          const p = parseAmountToCents(item.unitPrice);
          const lineTotal = q * p;

          return (
            <div
              key={item.id}
              className="flex items-center gap-2 p-2.5 rounded-xl border border-line-neutral-200 bg-surface-neutral-50/50"
            >
              <span className="text-[11px] font-bold text-content-neutral-400 w-4">
                {index + 1}.
              </span>

              <input
                type="text"
                required
                placeholder={placeholderFor(index)}
                aria-label={`Description for line ${index + 1}`}
                value={item.description}
                onChange={(e) =>
                  onUpdateItem(item.id, { description: e.target.value })
                }
                className="ui-field flex-1 px-3.5"
              />

              <div className="w-20">
                <input
                  type="number"
                  min="1"
                  required
                  placeholder="Qty"
                  aria-label={`Quantity for line ${index + 1}`}
                  value={item.quantity}
                  onChange={(e) =>
                    onUpdateItem(item.id, {
                      quantity: parseInt(e.target.value, 10) || 1,
                    })
                  }
                  className="ui-field w-full px-2 text-center"
                />
              </div>

              <div className="w-28">
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  placeholder="Unit Price"
                  aria-label={`Unit price for line ${index + 1}`}
                  value={item.unitPrice}
                  onChange={(e) =>
                    onUpdateItem(item.id, { unitPrice: e.target.value })
                  }
                  className="ui-field w-full px-3.5"
                />
              </div>

              <div className="w-24 text-right font-semibold text-content-neutral-800 text-xs">
                {formatCents(lineTotal, currency)}
              </div>

              <Button
                variant="ghost"
                size="icon"
                type="button"
                disabled={items.length <= 1}
                onClick={() => onRemoveItem(item.id)}
                title="Remove item"
              >
                <Trash2 className="w-3.5 h-3.5 text-content-rose-500" />
              </Button>
            </div>
          );
        })}
      </div>

      <Button
        variant="secondary"
        type="button"
        onClick={onAddItem}
        className="text-xs"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>{addButtonLabel}</span>
      </Button>
    </div>
  );
}

interface InvoiceFinancialSummaryProps {
  currency: Currency;
  discount: string;
  onDiscountChange: (val: string) => void;
  discountPlaceholder?: string;
  taxRate: string;
  onTaxRateChange: (val: string) => void;
  totals: {
    subtotal: number;
    discountCents: number;
    taxCents: number;
    amountCents: number;
    advanceCents: number;
    balance: number;
  };
  requireAdvance: boolean;
  onRequireAdvanceChange: (checked: boolean) => void;
  advancePercent: number;
  onAdvancePercentChange: (pct: number) => void;
  mode: "create" | "edit";
}

export function InvoiceFinancialSummary({
  currency,
  discount,
  onDiscountChange,
  discountPlaceholder = "0",
  taxRate,
  onTaxRateChange,
  totals,
  requireAdvance,
  onRequireAdvanceChange,
  advancePercent,
  onAdvancePercentChange,
  mode,
}: InvoiceFinancialSummaryProps) {
  const isCreate = mode === "create";
  return (
    <div className="p-4 rounded-xl border border-line-neutral-200 bg-surface-neutral-50/80 space-y-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="text-[11px] uppercase font-bold text-content-neutral-500">
            Discount ({currency})
          </span>
          <input
            type="number"
            step="any"
            min="0"
            placeholder={discountPlaceholder}
            value={discount}
            onChange={(e) => onDiscountChange(e.target.value)}
            className="ui-field w-full px-3.5"
          />
        </label>

        <label className="space-y-1">
          <span className="text-[11px] uppercase font-bold text-content-neutral-500">
            Tax Rate (%)
          </span>
          <input
            type="number"
            step="any"
            min="0"
            placeholder="0"
            value={taxRate}
            onChange={(e) => onTaxRateChange(e.target.value)}
            className="ui-field w-full px-3.5"
          />
        </label>
      </div>

      <div className="pt-2 border-t border-line-neutral-200/60 space-y-1.5 text-xs">
        <div className="flex justify-between text-content-neutral-600">
          <span>Services Subtotal:</span>
          <span>{formatCents(totals.subtotal, currency)}</span>
        </div>

        {totals.discountCents > 0 && (
          <div className="flex justify-between text-content-emerald-700 font-medium">
            <span>Discount:</span>
            <span>-{formatCents(totals.discountCents, currency)}</span>
          </div>
        )}

        {totals.taxCents > 0 && (
          <div className="flex justify-between text-content-neutral-600">
            <span>{isCreate ? `Tax (${taxRate}%):` : "Tax:"}</span>
            <span>+{formatCents(totals.taxCents, currency)}</span>
          </div>
        )}

        <div className="flex justify-between text-sm font-bold text-content-neutral-900 pt-1 border-t border-line-neutral-200">
          <span>Final Invoice Total:</span>
          <span>{formatCents(totals.amountCents, currency)}</span>
        </div>
      </div>

      <div className={`${isCreate ? "pt-3" : "pt-2"} border-t border-line-neutral-200/80 space-y-2`}>
        <div className={isCreate ? "space-y-2" : "flex items-center justify-between"}>
          <label className={`flex items-center gap-2 cursor-pointer ${isCreate ? "font-semibold text-content-neutral-900" : ""}`}>
            <input
              type="checkbox"
              checked={requireAdvance}
              onChange={(e) => onRequireAdvanceChange(e.target.checked)}
              className="w-4 h-4 rounded border-line-neutral-300 text-purple-600 focus:ring-purple-500/20 cursor-pointer accent-purple-600"
            />
            <span className={isCreate ? undefined : "text-xs font-semibold text-content-neutral-800"}>
              {isCreate
                ? "Require an advance deposit before starting work"
                : "Require Upfront Advance / Deposit"}
            </span>
          </label>

          {requireAdvance && (
            <label className={`flex items-center gap-1.5 text-xs ${isCreate ? "font-medium gap-2" : "text-content-neutral-600"}`}>
              <span>{isCreate ? "Deposit (%)" : "Deposit"}</span>
              <input
                type="number"
                aria-label="Deposit (%)"
                required
                min="0.000001"
                max="100"
                step="any"
                className="ui-field w-28 px-2 tabular-nums"
                value={advancePercent || ""}
                onChange={(event) =>
                  onAdvancePercentChange(
                    Math.min(100, Math.max(0, Number(event.target.value))),
                  )
                }
              />
              {!isCreate && <span>%</span>}
            </label>
          )}
        </div>

        {requireAdvance && (
          <div
            className={`grid grid-cols-2 gap-2 p-2.5 rounded-lg text-xs border ${
              isCreate
                ? "bg-surface-amber-50/60 border-border-amber-200"
                : "bg-surface border-line-neutral-200"
            }`}
          >
            <div>
              <span
                className={
                  isCreate
                    ? "text-[11px] text-content-amber-800 block"
                    : "text-[10px] text-content-neutral-400 uppercase font-bold block"
                }
              >
                {isCreate
                  ? `Advance due (${advancePercent}%)`
                  : `Agreed advance (${advancePercent}%)`}
              </span>
              <span
                className={`font-bold text-sm ${
                  isCreate ? "text-content-amber-900" : "text-accent"
                }`}
              >
                {formatCents(totals.advanceCents, currency)}
              </span>
            </div>
            <div className={isCreate ? undefined : "text-right"}>
              <span
                className={
                  isCreate
                    ? "text-[11px] text-content-neutral-600 block"
                    : "text-[10px] text-content-neutral-400 uppercase font-bold block"
                }
              >
                {isCreate ? "Remaining on Delivery:" : "Remaining Balance"}
              </span>
              <span
                className={`text-sm text-content-neutral-800 ${
                  isCreate ? "font-bold" : "font-semibold"
                }`}
              >
                {formatCents(totals.balance, currency)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

interface InvoiceDeliveryAndNotesSectionProps {
  mode: "create" | "edit";
  currency: Currency;
  deliveryUrl: string;
  onDeliveryUrlChange: (val: string) => void;
  defaultDeliveryUrl?: string | null;
  paymentUrl: string;
  onPaymentUrlChange: (val: string) => void;
  workflowStage: InvoiceWorkflowStage | null;
  onWorkflowStageChange: (stage: InvoiceWorkflowStage | null) => void;
  discount: string;
  onDiscountChange: (val: string) => void;
  discountPlaceholder?: string;
  taxRate: string;
  onTaxRateChange: (val: string) => void;
  totals: InvoiceFinancialSummaryProps["totals"];
  requireAdvance: boolean;
  onRequireAdvanceChange: (checked: boolean) => void;
  advancePercent: number;
  onAdvancePercentChange: (pct: number) => void;
  notes: string;
  onNotesChange: (val: string) => void;
}

export function InvoiceDeliveryAndNotesSection({
  mode,
  currency,
  deliveryUrl,
  onDeliveryUrlChange,
  defaultDeliveryUrl,
  paymentUrl,
  onPaymentUrlChange,
  workflowStage,
  onWorkflowStageChange,
  discount,
  onDiscountChange,
  discountPlaceholder,
  taxRate,
  onTaxRateChange,
  totals,
  requireAdvance,
  onRequireAdvanceChange,
  advancePercent,
  onAdvancePercentChange,
  notes,
  onNotesChange,
}: InvoiceDeliveryAndNotesSectionProps) {
  const isCreate = mode === "create";
  const deliveryInputId = isCreate
    ? "invoice-delivery-url"
    : "invoice-delivery-url-2";
  const notesInputId = isCreate
    ? "invoices-view-internal-notes"
    : "invoices-view-internal-notes-2";

  return (
    <>
      <div className="space-y-1.5 pt-2 border-t border-line-neutral-100">
        <label
          htmlFor={deliveryInputId}
          className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500"
        >
          Delivery Location URL (Google Drive, GitHub repo, or Staging URL)
        </label>
        <input
          id={deliveryInputId}
          type="url"
          value={deliveryUrl}
          onChange={(e) => onDeliveryUrlChange(e.target.value)}
          placeholder={
            defaultDeliveryUrl || "https://drive.google.com/drive/folders/..."
          }
          className="ui-field w-full px-3.5 font-mono text-xs"
        />
        {isCreate && (
          <p className="text-[11px] text-content-neutral-400">
            Links directly to client deliverables, PDF invoice, and tasks board.
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-xs font-medium">
          <span>Online payment URL</span>
          <input
            type="url"
            className="ui-field w-full"
            placeholder="https://"
            value={paymentUrl}
            onChange={(event) => onPaymentUrlChange(event.target.value)}
          />
        </label>
        <InvoiceWorkflowSelect
          value={workflowStage}
          onChange={onWorkflowStageChange}
        />
      </div>

      <InvoiceFinancialSummary
        mode={mode}
        currency={currency}
        discount={discount}
        onDiscountChange={onDiscountChange}
        discountPlaceholder={discountPlaceholder}
        taxRate={taxRate}
        onTaxRateChange={onTaxRateChange}
        totals={totals}
        requireAdvance={requireAdvance}
        onRequireAdvanceChange={onRequireAdvanceChange}
        advancePercent={advancePercent}
        onAdvancePercentChange={onAdvancePercentChange}
      />

      <div
        className={
          isCreate ? undefined : "space-y-1.5 pt-2 border-t border-line-neutral-100"
        }
      >
        <label
          htmlFor={notesInputId}
          className={`block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500${isCreate ? " mb-1.5" : ""}`}
        >
          Internal Notes
        </label>
        <textarea
          id={notesInputId}
          rows={2}
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          placeholder="e.g. Estimate assumptions or project reminders"
          className="ui-field w-full px-3.5 py-2.5 text-xs resize-none"
        />
      </div>
    </>
  );
}
