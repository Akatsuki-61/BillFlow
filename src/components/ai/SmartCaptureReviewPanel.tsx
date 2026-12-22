"use client";

import type { RefObject } from "react";
import {
  Calendar,
  Check,
  ChevronDown,
  ClipboardList,
  FileText,
  Link2,
  Package,
  Plus,
  Receipt,
  Trash2,
  User,
  UserCheck,
  UserPlus,
  Users,
} from "@/components/icons";
import type {
  AiCaptureIntent,
  AiExtractedDeliverable,
  AiExtractedInvoiceDraft,
} from "@/types/ai";
import type { CatalogItem, ClientWithStats } from "@/types/billing";

interface EditableDeliverable extends AiExtractedDeliverable {
  id: string;
  selected?: boolean;
}

interface SmartCaptureReviewPanelProps {
  result: AiExtractedInvoiceDraft;
  hasCatalogMatch: boolean;
  targetDestination: AiCaptureIntent;
  setTargetDestination: (dest: AiCaptureIntent) => void;
  clientPickerRef: RefObject<HTMLDivElement | null>;
  catalogPickerRef: RefObject<HTMLDivElement | null>;
  selectedSavedClient: ClientWithStats | null | undefined;
  clientInput: string;
  onClientInputChange: (value: string) => void;
  activeClients: ClientWithStats[];
  selectedClientId: string | null;
  clientMenuOpen: boolean;
  setClientMenuOpen: (updater: (prev: boolean) => boolean) => void;
  onSelectSavedClient: (client: ClientWithStats) => void;
  dueDateInput: string;
  setDueDateInput: (value: string) => void;
  effectiveCurrency: string;
  selectedCount: number;
  editableItems: EditableDeliverable[];
  catalogItems: CatalogItem[];
  catalogPickerItemId: string | null;
  setCatalogPickerItemId: (id: string | null) => void;
  onAddBlankItem: () => void;
  onUpdateItem: (id: string, patch: Partial<EditableDeliverable>) => void;
  onRemoveItem: (id: string) => void;
  onPickCatalogItemForRow: (rowId: string, cat: CatalogItem) => void;
  formattedEstimatedSubtotal: string | null;
}

export function SmartCaptureReviewPanel({
  result,
  hasCatalogMatch,
  targetDestination,
  setTargetDestination,
  clientPickerRef,
  catalogPickerRef,
  selectedSavedClient,
  clientInput,
  onClientInputChange,
  activeClients,
  selectedClientId,
  clientMenuOpen,
  setClientMenuOpen,
  onSelectSavedClient,
  dueDateInput,
  setDueDateInput,
  effectiveCurrency,
  selectedCount,
  editableItems,
  catalogItems,
  catalogPickerItemId,
  setCatalogPickerItemId,
  onAddBlankItem,
  onUpdateItem,
  onRemoveItem,
  onPickCatalogItemForRow,
  formattedEstimatedSubtotal,
}: SmartCaptureReviewPanelProps) {
  return (
    <div className="space-y-4">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[14px] font-semibold tracking-[-0.02em] text-content-neutral-950">
            Destination
          </h2>
          <div className="flex items-center gap-2">
            {hasCatalogMatch && (
              <span className="smart-capture-source-pill smart-capture-source-pill--catalog">
                Matched from catalog
              </span>
            )}
            <span className="smart-capture-engine-chip tabular-nums">
              {result.engineUsed === "ollama"
                ? "Local Ollama"
                : result.engineUsed === "enhanced"
                  ? "Enhanced AI"
                  : "Standard AI"}{" "}
              · {(result.durationMs / 1000).toFixed(1)}s
            </span>
          </div>
        </div>

        <div
          role="radiogroup"
          aria-label="Destination workspace workflow"
          className="smart-capture-segments"
        >
          {(
            [
              { id: "invoice", label: "Invoice", icon: Receipt },
              { id: "quote", label: "Proposal", icon: FileText },
              { id: "tasks", label: "Tasks", icon: ClipboardList },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = targetDestination === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setTargetDestination(opt.id)}
                className="smart-capture-segment"
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <p className="text-[12px] text-content-neutral-500 leading-relaxed">
          {result.intentReason}
        </p>
      </section>

      {result.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 px-3 py-2 space-y-1">
          {result.warnings.map((warning, idx) => (
            <p
              key={idx}
              className="text-[12px] text-content-amber-700 leading-relaxed"
            >
              {warning}
            </p>
          ))}
        </div>
      )}

      <section className="smart-capture-item-card smart-capture-item-card--interactive">
        <div ref={clientPickerRef} className="relative">
          <div className="smart-capture-item-top">
            {selectedSavedClient ? (
              <UserCheck className="w-4 h-4 text-content-emerald-600 shrink-0" />
            ) : clientInput.trim() ? (
              <UserPlus className="w-4 h-4 text-accent shrink-0" />
            ) : (
              <User className="w-4 h-4 text-content-neutral-400 shrink-0" />
            )}

            <input
              type="text"
              aria-label="Client name"
              value={clientInput}
              onChange={(e) => onClientInputChange(e.target.value)}
              placeholder="Add or select a client"
              className="smart-capture-item-title"
            />

            {activeClients.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCatalogPickerItemId(null);
                  setClientMenuOpen((prev) => !prev);
                }}
                aria-expanded={clientMenuOpen}
                aria-label="Choose from saved clients"
                title="Choose from saved clients"
                className="smart-capture-picker-btn"
                data-active={Boolean(selectedSavedClient)}
              >
                <Users className="w-3.5 h-3.5" />
                <ChevronDown className="w-3 h-3 transition-transform duration-150" />
              </button>
            )}
          </div>

          {clientMenuOpen && activeClients.length > 0 && (
            <div
              role="listbox"
              aria-label="Saved clients"
              className="smart-capture-inline-dropdown"
            >
              <div className="smart-capture-inline-dropdown-title">
                Saved Clients
              </div>
              {activeClients.map((client) => {
                const isPicked = selectedClientId === client.id;
                return (
                  <button
                    key={client.id}
                    type="button"
                    role="option"
                    aria-selected={isPicked}
                    onClick={() => onSelectSavedClient(client)}
                    className="smart-capture-inline-option"
                  >
                    <div className="min-w-0 flex-1 text-left">
                      <div className="text-[12.5px] font-medium text-content-neutral-900 truncate">
                        {client.name}
                      </div>
                      {(client.contactPerson || client.email) && (
                        <div className="text-[11px] text-content-neutral-500 truncate">
                          {client.contactPerson || client.email}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] font-semibold text-content-neutral-500 tabular-nums shrink-0">
                      {client.currency}
                    </span>
                    {isPicked && (
                      <Check className="w-3.5 h-3.5 text-accent shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="smart-capture-item-bottom">
          <label className="smart-capture-metric-box smart-capture-metric-box--date">
            <Calendar className="w-3.5 h-3.5 text-content-neutral-400 shrink-0" />
            <span className="smart-capture-metric-label">Due</span>
            <input
              type="date"
              aria-label="Due date"
              value={dueDateInput}
              onChange={(e) => setDueDateInput(e.target.value)}
              className="smart-capture-metric-input smart-capture-metric-input--date"
            />
          </label>

          <span className="smart-capture-currency-chip tabular-nums">
            {effectiveCurrency}
          </span>

          {result.deliveryUrl && (
            <span
              title={result.deliveryUrl}
              className="smart-capture-meta-chip max-w-full"
            >
              <Link2 className="w-3 h-3 shrink-0" />
              <span className="truncate">{result.deliveryUrl}</span>
            </span>
          )}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold tracking-[-0.02em] text-content-neutral-950">
            Deliverables ({selectedCount})
          </h2>
          <button
            type="button"
            onClick={onAddBlankItem}
            className="smart-capture-add-item-btn"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add item</span>
          </button>
        </div>

        <div className="space-y-3">
          {editableItems.map((item) => {
            const isCatalogOpen = catalogPickerItemId === item.id;
            return (
              <div
                key={item.id}
                className="smart-capture-item-card smart-capture-item-card--interactive"
              >
                <div
                  ref={isCatalogOpen ? catalogPickerRef : undefined}
                  className="relative"
                >
                  <div className="smart-capture-item-top">
                    <input
                      type="text"
                      aria-label="Deliverable name"
                      value={item.description}
                      onChange={(e) =>
                        onUpdateItem(item.id, {
                          description: e.target.value,
                          catalogId: null,
                          catalogTitle: null,
                          catalogMatchScore: null,
                          priceSource:
                            item.priceSource === "catalog"
                              ? null
                              : item.priceSource,
                        })
                      }
                      placeholder="Deliverable name"
                      className="smart-capture-item-title"
                    />

                    {catalogItems.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setClientMenuOpen(() => false);
                          setCatalogPickerItemId(isCatalogOpen ? null : item.id);
                        }}
                        aria-expanded={isCatalogOpen}
                        aria-label="Choose from Service Catalog"
                        title={
                          item.catalogTitle
                            ? `Catalog item: ${item.catalogTitle} (click to switch)`
                            : "Choose from Service Catalog"
                        }
                        className="smart-capture-picker-btn"
                        data-active={Boolean(item.catalogId)}
                      >
                        <Package className="w-3.5 h-3.5" />
                        <ChevronDown className="w-3 h-3 transition-transform duration-150" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      aria-label="Remove item"
                      className="smart-capture-item-remove"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isCatalogOpen && catalogItems.length > 0 && (
                    <div
                      role="listbox"
                      aria-label="Service Catalog items"
                      className="smart-capture-inline-dropdown"
                    >
                      <div className="smart-capture-inline-dropdown-title">
                        Service Catalog
                      </div>
                      {catalogItems.map((cat) => {
                        const isPicked = item.catalogId === cat.id;
                        const priceLabel =
                          cat.priceCents > 0
                            ? `${cat.currency} ${(cat.priceCents / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                            : cat.price || "";
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            role="option"
                            aria-selected={isPicked}
                            onClick={() => onPickCatalogItemForRow(item.id, cat)}
                            className="smart-capture-inline-option"
                          >
                            <div className="min-w-0 flex-1 text-left">
                              <div className="text-[12.5px] font-medium text-content-neutral-900 truncate">
                                {cat.title}
                              </div>
                              <div className="text-[11px] text-content-neutral-500 truncate">
                                {cat.category}
                              </div>
                            </div>
                            {priceLabel && (
                              <span className="text-[11.5px] font-medium text-content-neutral-600 tabular-nums shrink-0">
                                {priceLabel}
                              </span>
                            )}
                            {isPicked && (
                              <Check className="w-3.5 h-3.5 text-accent shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="smart-capture-item-bottom">
                  <label className="smart-capture-metric-box smart-capture-metric-box--qty">
                    <span className="smart-capture-metric-label">Qty</span>
                    <input
                      type="number"
                      inputMode="numeric"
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
                      className="smart-capture-metric-input smart-capture-metric-input--qty"
                    />
                  </label>

                  <label className="smart-capture-metric-box smart-capture-metric-box--price">
                    <span className="smart-capture-metric-label">
                      {effectiveCurrency}
                    </span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      value={item.unitPrice ?? ""}
                      placeholder="0.00"
                      onChange={(e) =>
                        onUpdateItem(item.id, {
                          unitPrice: e.target.value || null,
                        })
                      }
                      className="smart-capture-metric-input smart-capture-metric-input--price"
                    />
                  </label>

                  {item.priceSource === "catalog" && item.catalogTitle && (
                    <span className="text-[11.5px] font-medium text-accent shrink-0">
                      From catalog
                    </span>
                  )}
                  {item.priceSource === "message" && (
                    <span className="text-[11.5px] font-medium text-content-emerald-600 shrink-0">
                      From message
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {formattedEstimatedSubtotal && (
          <div className="smart-capture-total-bar">
            <span>Estimated total</span>
            <strong className="tabular-nums">
              {effectiveCurrency} {formattedEstimatedSubtotal}
            </strong>
          </div>
        )}
      </section>

      {result.ocrText && (
        <details className="group border-t border-line-neutral-200 pt-3">
          <summary className="flex items-center justify-between text-[12.5px] font-medium text-content-neutral-500 hover:text-content-neutral-900 cursor-pointer list-none select-none [&::-webkit-details-marker]:hidden">
            <span>Raw OCR text</span>
            <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <pre className="mt-3 p-3 rounded-xl bg-surface-neutral-50 border border-line-neutral-200 text-xs text-content-neutral-600 whitespace-pre-wrap max-h-40 overflow-y-auto">
            {result.ocrText}
          </pre>
        </details>
      )}
    </div>
  );
}
