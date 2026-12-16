"use client";
import { localDateKey } from "@/lib/visual-metrics";
import { useWorkspaceDraft } from "@/lib/useWorkspaceDraft";
import {
  useReportingData,
  ReportingGuard,
  ReportedMoney,
} from "@/context/ReportingContext";

import { useWorkspaceCommand } from "@/lib/use-workspace-command";
import { CURRENCY_OPTIONS } from "@/lib/options";
import { useTrashWithUndo } from "@/lib/use-trash-with-undo";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { useToast } from "@/context/ToastContext";
import { Dialog } from "@/components/ui/Dialog";
import { AnimatePresence, m } from "motion/react";
import { SPRING_NAV_GLIDE, SPRING_LIQUID_BUTTON } from "@/lib/motion";

import { formatCents } from "@/lib/format";
import { DataBreakdown } from "@/components/ui/DataGraphic";

import React, { useState, useRef } from "react";
import {
  Plus,
  Search,
  Code2,
  Pencil,
  Cloud,
  Briefcase,
  X,
  FileSpreadsheet,
  Trash2,
  FileText,
  RotateCcw,
} from "@/components/icons";
import {
  useCatalog,
  useClients,
  useInvoices,
  useActiveCurrency, useDesktop, useSettings,
} from "@/lib/data/DataProvider";
import { Button, PageHeader, EmptyState } from "@/components/ui/Workspace";
import type { CatalogItem, CatalogIconType, Currency } from "@/types/billing";
import "./catalog.css";
import { CatalogBulkImportControl } from "./CatalogBulkImport";

const CATALOG_CATEGORIES = [
  "Development",
  "Design",
  "Consulting",
  "Licensing",
] as const;

type CatalogItemCategory = (typeof CATALOG_CATEGORIES)[number];

const CATALOG_UNITS = [
  "/ Hourly",
  "/ Daily",
  "/ Unit",
  "/ Monthly",
  "/ Project",
] as const;

const ICON_TYPE_BY_CATEGORY: Record<CatalogItemCategory, CatalogIconType> = {
  Development: "code",
  Design: "design",
  Licensing: "cloud",
  Consulting: "consulting",
};

const categoryList = ["All Items", ...CATALOG_CATEGORIES] as const;

type Category = (typeof categoryList)[number];

interface CatalogFormDraft {
  title: string;
  category: CatalogItemCategory;
  sku: string;
  price: string;
  currency: Currency;
  unit: string;
  description: string;
}

function CatalogItemModal({
  mode,
  form,
  onChange,
  onSubmit,
  onClose,
  saving,
  draftAvailable,
  onRestoreDraft,
}: {
  mode: "create" | "edit";
  form: CatalogFormDraft;
  onChange: (patch: Partial<CatalogFormDraft>) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  saving: boolean;
  draftAvailable?: boolean;
  onRestoreDraft?: () => void;
}) {
  const isEdit = mode === "edit";
  const idPrefix = isEdit ? "catalog-view" : "catalog-view-new";
  const fieldCls =
    "w-full px-3.5 py-2 rounded-xl border border-line-neutral-200 text-sm text-content-neutral-900 focus:outline-none focus:ring-2 focus:ring-line-purple-500/20 focus:border-line-purple-600";
  const selectCls =
    "w-full px-3 py-2 rounded-xl border border-line-neutral-200 text-sm text-content-neutral-900 bg-surface focus:outline-none focus:ring-2 focus:ring-line-purple-500/20 focus:border-line-purple-600 cursor-pointer";
  const labelCls =
    "block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1.5";

  return (
    <Dialog key={`catalog-${mode}`} onClose={onClose} width={620}>
      <div className="app-dialog-header">
        <div>
          <h3 className="text-lg font-semibold text-content-neutral-900">
            {isEdit ? "Edit Catalog Item" : "New Catalog Item"}
          </h3>
          <p className="text-xs text-content-neutral-400 mt-0.5">
            {isEdit
              ? "Update item specifications, price, currency, or description."
              : "Define a standardized product, service, or pricing unit."}
          </p>
        </div>
        {!isEdit && draftAvailable && onRestoreDraft && (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="small"
              onClick={onRestoreDraft}
              className="text-xs gap-1.5 font-medium border-accent/40 text-accent hover:bg-accent/10"
              title="Restore previously typed item draft"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restore</span>
            </Button>
          </div>
        )}
      </div>
      <form onSubmit={onSubmit} className="app-dialog-form">
        <div className="app-dialog-body">
          <div>
            <label htmlFor={`${idPrefix}-item-title`} className={labelCls}>
              Item Title{" "}
              <span className="text-content-rose-500 font-bold">*</span>
            </label>
            <input
              id={`${idPrefix}-item-title`}
              type="text"
              required
              value={form.title}
              onChange={(e) => onChange({ title: e.target.value })}
              placeholder={
                isEdit ? undefined : "e.g. Senior Full-Stack Development"
              }
              className={fieldCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={`${idPrefix}-category`} className={labelCls}>
                Category
              </label>
              <select
                id={`${idPrefix}-category`}
                value={form.category}
                onChange={(e) =>
                  onChange({ category: e.target.value as CatalogItemCategory })
                }
                className={selectCls}
              >
                {CATALOG_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${idPrefix}-sku-code`} className={labelCls}>
                SKU Code{" "}
                <span className="text-content-rose-500 font-bold">*</span>{" "}
                <span className="normal-case font-normal text-content-neutral-400">
                  (Stock Keeping Unit)
                </span>
              </label>
              <input
                id={`${idPrefix}-sku-code`}
                type="text"
                required
                value={form.sku}
                onChange={(e) => onChange({ sku: e.target.value })}
                placeholder={isEdit ? undefined : "e.g. DEV-001"}
                className={fieldCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor={`${idPrefix}-price`} className={labelCls}>
                Price{" "}
                <span className="text-content-rose-500 font-bold">*</span>
              </label>
              <input
                id={`${idPrefix}-price`}
                type="number"
                step="0.01"
                required
                value={form.price}
                onChange={(e) => onChange({ price: e.target.value })}
                placeholder={isEdit ? undefined : "45000.00"}
                className={fieldCls}
              />
            </div>

            <div>
              <label htmlFor={`${idPrefix}-currency`} className={labelCls}>
                Currency
              </label>
              <select
                id={`${idPrefix}-currency`}
                value={form.currency}
                onChange={(e) =>
                  onChange({ currency: e.target.value as Currency })
                }
                className={selectCls}
              >
                {CURRENCY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.fullLabel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor={`${idPrefix}-pricing-unit`} className={labelCls}>
                Pricing Unit
              </label>
              <select
                id={`${idPrefix}-pricing-unit`}
                value={form.unit}
                onChange={(e) => onChange({ unit: e.target.value })}
                className={selectCls}
              >
                {CATALOG_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-item-description`}
              className={labelCls}
            >
              Item Description{" "}
              <span className="text-[10px] font-normal text-content-neutral-400 lowercase">
                (optional)
              </span>
            </label>
            <textarea
              id={`${idPrefix}-item-description`}
              rows={3}
              value={form.description}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="Describe the scope, deliverables, or specifications of this item..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-line-neutral-200 text-sm text-content-neutral-900 focus:outline-none focus:ring-2 focus:ring-line-purple-500/20 focus:border-line-purple-600"
            />
          </div>
        </div>
        <div className="app-dialog-footer">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={saving}>
            {isEdit ? "Save Changes" : "Create Item"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export default function CatalogView() {
  const {
    catalogItems,
    createCatalogItem,
    updateCatalogItem,
    deleteCatalogItem,
    bulkImportCatalogItems,
  } = useCatalog();
  const { clients } = useClients();
  const { createInvoice } = useInvoices();
  const { activeCurrency } = useActiveCurrency();
  const { settings } = useSettings();
  const { isElectron, refresh } = useDesktop();
  const reporting = useReportingData();

  const [saving, setSaving] = useState(false);
  const createRequest = useRef<string | null>(null);
  const invoiceRequest = useRef<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] =
    useState<Category>("All Items");
  const { showToast } = useToast();
  const trashWithUndo = useTrashWithUndo();

  // Modals state
  const [showNewItemModal, setShowNewItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<CatalogItem | null>(null);

  // Quick Create Invoice from Catalog Item State
  const [quickInvoiceItem, setQuickInvoiceItem] = useState<CatalogItem | null>(
    null,
  );
  const [invoiceClientId, setInvoiceClientId] = useState<string>("");
  const [invoiceAmount, setInvoiceAmount] = useState<string>("");
  const [invoiceCurrency, setInvoiceCurrency] = useState<string>(
    settings?.defaultCurrency || activeCurrency || "LKR",
  );
  const [invoiceDueDate, setInvoiceDueDate] = useState<string>("");

  const defaultCatalogCurrency = (settings?.defaultCurrency ||
    activeCurrency ||
    "LKR") as Currency;

  // New & Edit Item Form state
  const [newForm, setNewForm] = useState<CatalogFormDraft>({
    title: "",
    category: "Development",
    sku: "DEV-002",
    price: "",
    currency: defaultCatalogCurrency,
    unit: "/ Hourly",
    description: "",
  });
  const [editForm, setEditForm] = useState<CatalogFormDraft>({
    title: "",
    category: "Development",
    sku: "",
    price: "",
    currency: "LKR",
    unit: "/ Hourly",
    description: "",
  });
  const draftStore = useWorkspaceDraft("catalog");

  const isCatalogFormDirty = () =>
    Boolean(
      newForm.title.trim() ||
        newForm.price.trim() ||
        newForm.description.trim(),
    );

  const saveCatalogDraft = async () => {
    if (!isCatalogFormDirty()) return;
    return draftStore.save({
      newTitle: newForm.title,
      newCategory: newForm.category,
      newSku: newForm.sku,
      newPrice: newForm.price,
      newCurrency: newForm.currency,
      newUnit: newForm.unit,
      newDescription: newForm.description,
    });
  };

  const handleRestoreCatalogDraft = async () => {
    const draft = await draftStore.read();
    if (!draft) return;
    setNewForm({
      title: draft.newTitle,
      category: draft.newCategory,
      sku: draft.newSku,
      price: draft.newPrice,
      currency: draft.newCurrency,
      unit: draft.newUnit,
      description: draft.newDescription,
    });
    showToast("Draft restored");
  };

  const closeNewItemModal = async (saveDraft = true) => {
    if (saveDraft) {
      if ((await saveCatalogDraft()) === false) return;
    }
    setShowNewItemModal(false);
  };

  const openNewItemModal = async () => {
    await draftStore.read();
    setShowNewItemModal(true);
  };

  const filteredItems = catalogItems.filter((item) => {
    const matchesCategory =
      selectedCategory === "All Items" || item.category === selectedCategory;
    const matchesSearch =
      searchQuery.trim() === "" ||
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const categoryCounts: Record<string, number> = {
    "All Items": catalogItems.length,
    Development: catalogItems.filter((i) => i.category === "Development")
      .length,
    Design: catalogItems.filter((i) => i.category === "Design").length,
    Consulting: catalogItems.filter((i) => i.category === "Consulting").length,
    Licensing: catalogItems.filter((i) => i.category === "Licensing").length,
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    createRequest.current ||= crypto.randomUUID();
    try {
      await createCatalogItem({
        requestId: createRequest.current,
        title: newForm.title.trim() || "New Catalog Item",
        category: newForm.category,
        sku: newForm.sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
        description: newForm.description.trim() || "",
        price: newForm.price.trim(),
        currency: newForm.currency as Currency,
        unit: newForm.unit,
        iconType: ICON_TYPE_BY_CATEGORY[newForm.category] || "code",
      });
      createRequest.current = null;
      showToast("Catalog item created successfully!");
    } catch (err) {
      console.error("Failed to create catalog item:", err);
      showToast(
        err instanceof Error ? err.message : "Failed to create catalog item",
        "error",
      );
      return;
    } finally {
      setSaving(false);
    }

    await draftStore.clear();
    closeNewItemModal(false);

    setNewForm((prev) => ({
      ...prev,
      title: "",
      sku: `SKU-0${catalogItems.length + 50}`,
      price: "",
      description: "",
      currency: defaultCatalogCurrency,
    }));
  };

  const handleOpenEdit = (item: CatalogItem) => {
    setEditingItem(item);
    setEditForm({
      title: item.title,
      category: item.category,
      sku: item.sku,
      price: item.price.replace(/[^0-9.]/g, ""),
      currency: item.currency || "LKR",
      unit: item.unit,
      description: item.description,
    });
  };

  useWorkspaceCommand("create", () => {
    openNewItemModal();
    return true;
  });
  useWorkspaceCommand("item", (id) => {
    const item = catalogItems.find((record) => record.id === id);
    if (!item) return false;
    handleOpenEdit(item);
    return true;
  });

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || saving) return;
    setSaving(true);
    try {
      await updateCatalogItem(editingItem.id, {
        title: editForm.title.trim() || editingItem.title,
        category: editForm.category,
        sku: editForm.sku.trim() || editingItem.sku,
        price: editForm.price.trim(),
        currency: editForm.currency as Currency,
        unit: editForm.unit,
        description: editForm.description.trim(),
        iconType: ICON_TYPE_BY_CATEGORY[editForm.category] || editingItem.iconType,
      });
      showToast("Catalog item updated successfully!");
    } catch (err) {
      console.error("Failed to update item:", err);
      showToast(
        err instanceof Error ? err.message : "Failed to update item",
        "error",
      );
      return;
    } finally {
      setSaving(false);
    }

    setEditingItem(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem || saving) return;
    const target = deletingItem;
    const canTrash = Boolean(isElectron && window.billflow?.trash);
    setSaving(true);
    try {
      await trashWithUndo({
        kind: "catalog",
        ids: target.id,
        label: `"${target.title}"`,
        remove: async () => {
          if (canTrash) {
            await window.billflow!.trash!.move("catalog", [target.id]);
          } else {
            await deleteCatalogItem(target.id);
          }
        },
        refresh: canTrash ? () => refresh(["catalogItems"]) : undefined,
        onAfterRemove: () => setDeletingItem(null),
        undoable: canTrash,
        movedMessage: canTrash
          ? `Moved "${target.title}" to Trash.`
          : "Catalog item deleted successfully!",
        errorFallback: "Failed to delete item",
        restoreErrorFallback: "Could not restore item from Trash.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenCreateInvoice = (item: CatalogItem) => {
    invoiceRequest.current = null;
    setQuickInvoiceItem(item);
    setInvoiceAmount(item.price.replace(/[^0-9.]/g, ""));
    setInvoiceCurrency(item.currency || "LKR");
    const d = new Date();
    d.setDate(d.getDate() + 14);
    setInvoiceDueDate(localDateKey(d));
    const defaultClient = clients.find((client) => !client.archivedAt);
    if (defaultClient) {
      setInvoiceClientId(defaultClient.id);
    } else {
      setInvoiceClientId("");
    }
  };

  const handleCreateInvoiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInvoiceItem) return;
    if (!invoiceClientId) {
      showToast(
        "Please select a client or create one on the Clients page.",
        "error",
      );
      return;
    }

    const numericAmount = parseFloat(
      invoiceAmount.replace(/[^0-9.]/g, "") || "0",
    );
    const amountCents = Math.round(numericAmount * 100);

    if (saving) return;
    setSaving(true);
    invoiceRequest.current ||= crypto.randomUUID();
    try {
      await createInvoice({
        requestId: invoiceRequest.current,
        clientId: invoiceClientId,
        catalogItemId: quickInvoiceItem.id,
        title: quickInvoiceItem.title,
        amountCents,
        currency: invoiceCurrency as Currency,
        dueDate: invoiceDueDate || null,
        status: "UNPAID",
      });
      showToast(`Invoice created for "${quickInvoiceItem.title}"!`);
      setQuickInvoiceItem(null);
    } catch (err) {
      console.error("Failed to create invoice from catalog item:", err);
      showToast(
        err instanceof Error ? err.message : "Failed to create invoice",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  const renderIcon = (type: CatalogItem["iconType"]) => {
    switch (type) {
      case "code":
        return (
          <Code2
            className="w-5 h-5 text-content-neutral-700"
            strokeWidth={1.8}
          />
        );
      case "design":
        return (
          <Pencil
            className="w-4.5 h-4.5 text-content-neutral-700"
            strokeWidth={1.8}
          />
        );
      case "cloud":
        return (
          <Cloud
            className="w-5 h-5 text-content-neutral-700"
            strokeWidth={1.8}
          />
        );
      case "consulting":
      default:
        return (
          <Briefcase
            className="w-5 h-5 text-content-neutral-700"
            strokeWidth={1.8}
          />
        );
    }
  };

  return (
    <div className="workspace-page motion-page">
      {/* Top Header */}
      <PageHeader title="Catalog">
        <div className="flex items-center gap-3">
          <CatalogBulkImportControl
            existingSkus={new Set(catalogItems.map((item) => item.sku.trim().toLowerCase()))}
            defaultCurrency={(settings?.defaultCurrency || activeCurrency || "LKR") as Currency}
            bulkImportCatalogItems={bulkImportCatalogItems}
            onImported={(count, skippedCount) => {
              showToast(
                skippedCount > 0
                  ? `Imported ${count} new catalog ${count === 1 ? "item" : "items"}; ${skippedCount} duplicate SKU${skippedCount === 1 ? " was" : "s were"} skipped.`
                  : `Imported ${count} catalog ${count === 1 ? "item" : "items"}.`,
              );
            }}
            onError={(message) => showToast(message, "error")}
          />

          <Button
            variant="primary"
            onClick={() => {
              createRequest.current = null;
              openNewItemModal();
            }}
            className="gap-2"
          >
            <Plus className="w-4 h-4" strokeWidth={2.2} />
            <span>New Item</span>
          </Button>
        </div>
      </PageHeader>

      {/* =====================================================================
          ZENTRA 3-CARD CATALOG BENTO HEADER ROW
         ===================================================================== */}
      <ReportingGuard>
        {(() => {
          const items = reporting.catalogItems;
          const categories = [...new Set(items.map((item) => item.category))];
          const rates = items.map((item) =>
            Math.round(
              (parseFloat(item.price.replace(/[^0-9.]/g, "")) || 0) * 100,
            ),
          );
          return (
            <div className="kpi-strip grid grid-cols-1 lg:grid-cols-3 gap-3">
              <section className="ui-card kpi-strip-card">
                <h2>Service Catalog</h2>
                <div>
                  <div className="summary-value">{items.length}</div>
                  <p className="summary-caption">
                    Reusable prices · {activeCurrency}
                  </p>
                </div>
                <DataBreakdown
                  label="Services by category"
                  total={items.length}
                  columns={categories.length > 2 ? 2 : 1}
                  rows={categories.map((category) => ({
                    label: category,
                    value: items.filter((item) => item.category === category)
                      .length,
                    display: `${items.filter((item) => item.category === category).length}`,
                  }))}
                />
                {!items.length && (
                  <p className="summary-caption">
                    Add a service to see its category breakdown.
                  </p>
                )}
              </section>
              <section className="ui-card kpi-strip-card">
                <h2>Average Listed Price</h2>
                <div>
                  <div className="summary-value">
                    {formatCents(
                      rates.length
                        ? Math.round(
                            rates.reduce((sum, rate) => sum + rate, 0) /
                              rates.length,
                          )
                        : 0,
                      activeCurrency,
                    )}
                  </div>
                  <p className="summary-caption">
                    Mean default price across {items.length} services
                  </p>
                </div>
                <p className="summary-caption">
                  Customizable per invoice line item.
                </p>
              </section>
              <section className="ui-card kpi-strip-card">
                <h2>Price Range</h2>
                <div className="grid grid-cols-2 gap-3 items-end">
                  <div>
                    <div className="summary-value">
                      {formatCents(
                        rates.length ? Math.min(...rates) : 0,
                        activeCurrency,
                      )}
                    </div>
                    <p className="summary-caption">Lowest price</p>
                  </div>
                  <div>
                    <div className="summary-value">
                      {formatCents(
                        rates.length ? Math.max(...rates) : 0,
                        activeCurrency,
                      )}
                    </div>
                    <p className="summary-caption">
                      Highest · {activeCurrency}
                    </p>
                  </div>
                </div>
              </section>
            </div>
          );
        })()}
      </ReportingGuard>

      {/* Search & Category Filter Bar across the top */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shrink-0">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-content-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search deliverables by name, SKU, or description..."
            className="ui-field ui-search-input w-full pl-10 pr-9 !rounded-full border border-line-neutral-200/90 text-content-neutral-800 placeholder-content-neutral-400 focus:outline-none focus:border-accent transition-all text-xs"
            style={{ paddingLeft: "40px" }}
          />
          <AnimatePresence initial={false}>
            {searchQuery && (
              <m.div
                key="clear-catalog-search"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={SPRING_LIQUID_BUTTON}
                className="absolute right-2 top-1/2 -translate-y-1/2"
              >
                <Button
                  aria-label="Clear search"
                  variant="ghost"
                  size="icon"
                  onClick={() => setSearchQuery("")}
                  className="h-7 w-7 text-content-neutral-400 hover:text-content-neutral-600"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </m.div>
            )}
          </AnimatePresence>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 shrink-0">
          {categoryList.map((category) => {
            const isActive = selectedCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                aria-pressed={isActive}
                className="ui-filter-pill"
              >
                {isActive && (
                  <m.span
                    layoutId="catalog-category-pill"
                    transition={SPRING_NAV_GLIDE}
                    className="ui-filter-pill-active"
                  />
                )}
                <span className="relative z-10">
                  {category}{" "}
                  <span className="opacity-80 font-normal">
                    ({categoryCounts[category]})
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <section aria-label="Catalog deliverables" className="catalog-card-grid">
        {filteredItems.length === 0 ? (
          <div className="ui-card col-span-full">
            <EmptyState
              title={
                catalogItems.length === 0
                  ? "No catalog deliverables yet"
                  : "No deliverables match search"
              }
              description={
                catalogItems.length === 0
                  ? "Create reusable services and deliverables to auto-fill invoices."
                  : "Try another search or category."
              }
              icon={<FileSpreadsheet />}
            >
              {catalogItems.length === 0 && (
                <Button
                  variant="primary"
                  onClick={() => {
                    createRequest.current = null;
                    openNewItemModal();
                  }}
                  className="mt-4"
                >
                  <Plus className="w-4 h-4" /> Create First Item
                </Button>
              )}
            </EmptyState>
          </div>
        ) : (
          filteredItems.map((item) => (
            <article
              key={item.id}
              className="ui-card catalog-service-card motion-card"
            >
              <div className="catalog-service-topline">
                <div className="catalog-service-icon">
                  {renderIcon(item.iconType)}
                </div>
                <span className="record-category">{item.category}</span>
              </div>
              <div className="catalog-service-copy">
                <h2>{item.title}</h2>
                {item.description && <p>{item.description}</p>}
              </div>
              <div className="catalog-service-price">
                <div>
                  <strong>
                    <ReportedMoney
                      cents={item.priceCents}
                      currency={item.currency}
                    />
                  </strong>
                  <span>
                    {item.currency}
                    {item.unit
                      ? ` / ${item.unit.replace(/^\s*\/\s*/, "")}`
                      : ""}
                  </span>
                </div>
                {item.sku && (
                  <span className="catalog-service-sku" title="SKU">
                    {item.sku}
                  </span>
                )}
              </div>
              <div className="catalog-service-footer">
                <Button
                  variant="secondary"
                  size="small"
                  onClick={() => handleOpenCreateInvoice(item)}
                  title={`Create invoice with ${item.title}`}
                >
                  <FileText className="w-3.5 h-3.5" /> Create invoice
                </Button>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleOpenEdit(item)}
                    title={`Edit ${item.title}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeletingItem(item)}
                    title={`Delete ${item.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      <MotionPresence>
        {/* Edit Item Modal */}
        {editingItem && (
          <CatalogItemModal
            mode="edit"
            form={editForm}
            onChange={(patch) => setEditForm((prev) => ({ ...prev, ...patch }))}
            onSubmit={handleSaveEdit}
            onClose={() => setEditingItem(null)}
            saving={saving}
          />
        )}

        {/* Delete Item Confirmation Modal */}
        {deletingItem && (
          <Dialog
            key="catalog-delete"
            onClose={() => {
              if (!saving) setDeletingItem(null);
            }}
            width={560}
          >
            <div className="app-dialog-header">
              <div className="w-10 h-10 rounded-full bg-surface-rose-100 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-content-neutral-900">
                  {isElectron
                    ? "Move Catalog Item to Trash?"
                    : "Delete Catalog Item?"}
                </h3>
                <p className="text-xs text-content-neutral-500">
                  {isElectron
                    ? "You can restore or permanently delete this item from Trash at any time."
                    : "This action will permanently remove this item from your catalog."}
                </p>
              </div>
            </div>
            <div className="app-dialog-body">
              <p className="text-sm text-content-neutral-600 mt-2">
                {isElectron ? "Move " : "Are you sure you want to delete "}
                <strong className="text-content-neutral-900">
                  {deletingItem.title}
                </strong>{" "}
                ({deletingItem.sku}) valued at{" "}
                <strong className="text-content-neutral-900">
                  {deletingItem.price} {deletingItem.unit}
                </strong>
                {isElectron ? " to Trash?" : "?"}
              </p>
            </div>
            <div className="app-dialog-footer">
              <Button
                variant="secondary"
                type="button"
                disabled={saving}
                onClick={() => setDeletingItem(null)}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
              >
                {isElectron ? "Move to Trash" : "Delete Item"}
              </Button>
            </div>
          </Dialog>
        )}

        {/* New Item Modal */}
        {showNewItemModal && (
          <CatalogItemModal
            mode="create"
            form={newForm}
            onChange={(patch) => setNewForm((prev) => ({ ...prev, ...patch }))}
            onSubmit={handleCreateItem}
            onClose={() => void closeNewItemModal()}
            saving={saving}
            draftAvailable={draftStore.available}
            onRestoreDraft={handleRestoreCatalogDraft}
          />
        )}

        {/* Quick Create Invoice for Catalog Item Modal */}
        {quickInvoiceItem && (
          <Dialog
            key="catalog-invoice"
            onClose={() => setQuickInvoiceItem(null)}
            width={620}
          >
            <div className="app-dialog-header">
              <div>
                <h3 className="text-lg font-semibold text-content-neutral-900">
                  Create Invoice from Catalog Item
                </h3>
                <p className="text-xs text-content-neutral-400 mt-0.5">
                  Generate a draft invoice linked to this standardized
                  service/product.
                </p>
              </div>
            </div>
            <form
              onSubmit={handleCreateInvoiceSubmit}
              className="app-dialog-form"
            >
              <div className="app-dialog-body">
                {/* Item Summary Info Box */}
                <div className="p-3.5 bg-surface-neutral-50 rounded-xl border border-line-neutral-200/80 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-surface border border-line-neutral-200 flex items-center justify-center shrink-0">
                    {renderIcon(quickInvoiceItem.iconType)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-content-neutral-900 truncate">
                      {quickInvoiceItem.title}
                    </div>
                    <div className="text-xs text-content-neutral-500 flex items-center gap-2 mt-0.5">
                      <span>SKU: {quickInvoiceItem.sku}</span>
                      <span>•</span>
                      <span className="font-medium text-content-neutral-700">
                        Standard:{" "}
                        {formatCents(
                          quickInvoiceItem.priceCents,
                          quickInvoiceItem.currency,
                        )}{" "}
                        {quickInvoiceItem.unit}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Client Selection */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="catalog-invoice-client" className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500">
                      Billed Client{" "}
                      <span className="text-content-rose-500 font-bold">*</span>
                    </label>
                    <a
                      href="/clients"
                      className="text-xs text-content-purple-600 hover:text-content-purple-700 hover:underline"
                    >
                      + Manage Clients
                    </a>
                  </div>
                  {clients.length === 0 ? (
                    <div className="p-3 bg-surface-amber-50 border border-line-amber-200 rounded-xl text-xs text-content-amber-800">
                      No clients found. Please add a client first to create
                      invoices.
                    </div>
                  ) : (
                    <select id="catalog-invoice-client"
                      required
                      value={invoiceClientId}
                      onChange={(e) => setInvoiceClientId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-line-neutral-200 text-sm text-content-neutral-900 bg-surface focus:outline-none focus:ring-2 focus:ring-line-purple-500/20 focus:border-line-purple-600 cursor-pointer"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.category ? `(${c.category})` : ""}{" "}
                          {c.email ? `• ${c.email}` : ""}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Price and Currency */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="catalog-view-invoice-amount" className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1.5">
                      Invoice Amount
                    </label>
                    <input id="catalog-view-invoice-amount"
                      type="number"
                      step="0.01"
                      required
                      value={invoiceAmount}
                      onChange={(e) => setInvoiceAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3.5 py-2 rounded-xl border border-line-neutral-200 text-sm text-content-neutral-900 focus:outline-none focus:ring-2 focus:ring-line-purple-500/20 focus:border-line-purple-600"
                    />
                  </div>

                  <div>
                    <label htmlFor="catalog-view-currency-3" className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1.5">
                      Currency
                    </label>
                    <select id="catalog-view-currency-3"
                      value={invoiceCurrency}
                      onChange={(e) => setInvoiceCurrency(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-line-neutral-200 text-sm text-content-neutral-900 bg-surface focus:outline-none focus:ring-2 focus:ring-line-purple-500/20 focus:border-line-purple-600 cursor-pointer"
                    >
                      {CURRENCY_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.fullLabel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Due Date */}
                <div>
                  <label htmlFor="catalog-view-due-date" className="block text-[11px] font-bold uppercase tracking-wider text-content-neutral-500 mb-1.5">
                    Due Date
                  </label>
                  <input id="catalog-view-due-date"
                    type="date"
                    value={invoiceDueDate}
                    onChange={(e) => setInvoiceDueDate(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-line-neutral-200 text-sm text-content-neutral-900 focus:outline-none focus:ring-2 focus:ring-line-purple-500/20 focus:border-line-purple-600 cursor-pointer"
                  />
                </div>
              </div>
              <div className="app-dialog-footer">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => setQuickInvoiceItem(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={saving || clients.length === 0}
                >
                  Generate Invoice
                </Button>
              </div>
            </form>
          </Dialog>
        )}
      </MotionPresence>
    </div>
  );
}
