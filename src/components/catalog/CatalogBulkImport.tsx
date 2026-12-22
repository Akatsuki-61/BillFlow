"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Info,
} from "@/components/icons";
import { CsvBulkImportDialog } from "@/components/ui/CsvBulkImportDialog";
import { MotionPresence } from "@/components/ui/MotionSurface";
import {
  CATALOG_CSV_SAMPLE,
  parseCatalogCsvPreview,
  type BulkCatalogRowError,
  type ParsedBulkCatalogItem,
} from "@/lib/catalog-import";
import { downloadCsvFile } from "@/lib/csv-export";
import type { Currency, NewCatalogItemInput } from "@/types/billing";

interface CatalogBulkImportControlProps {
  existingSkus: ReadonlySet<string>;
  defaultCurrency: Currency;
  bulkImportCatalogItems: (items: NewCatalogItemInput[]) => Promise<number>;
  onImported: (importedCount: number, skippedCount: number) => Promise<void> | void;
  onError: (message: string) => void;
}

export function CatalogBulkImportControl({
  existingSkus,
  defaultCurrency,
  bulkImportCatalogItems,
  onImported,
  onError,
}: CatalogBulkImportControlProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [copiedSample, setCopiedSample] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedItems, setParsedItems] = useState<ParsedBulkCatalogItem[]>([]);
  const [parseErrors, setParseErrors] = useState<BulkCatalogRowError[]>([]);
  const [isImporting, setIsImporting] = useState(false);

  const handleCopySample = async () => {
    try {
      await navigator.clipboard.writeText(CATALOG_CSV_SAMPLE);
      setCopiedSample(true);
      setTimeout(() => setCopiedSample(false), 1800);
    } catch {
      onError("Could not copy CSV template.");
    }
  };

  const handleDownloadSample = () => {
    downloadCsvFile("billflow-catalog-template.csv", CATALOG_CSV_SAMPLE);
  };

  const loadCsvFile = async (file: File) => {
    try {
      if (!file.name.toLowerCase().endsWith(".csv")) {
        onError("Export Excel as CSV, then select the CSV file.");
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        onError("CSV files must be under 5 MB.");
        return;
      }
      const text = await file.text();
      const result = parseCatalogCsvPreview(text, existingSkus, defaultCurrency);
      setFileName(file.name);
      setParsedItems(result.items);
      setParseErrors(result.errors);
    } catch {
      onError("Failed to read the selected CSV file.");
    }
  };

  const resetModal = () => {
    setFileName(null);
    setParsedItems([]);
    setParseErrors([]);
  };

  const closeModal = () => {
    if (isImporting) return;
    setModalOpen(false);
    resetModal();
  };

  const newItems = parsedItems.filter((item) => !item.isDuplicateSku);
  const newItemsCount = newItems.length;
  const duplicateSkuCount = parsedItems.length - newItemsCount;

  const handleConfirmImport = async () => {
    if (newItems.length === 0 || isImporting) return;
    setIsImporting(true);
    try {
      const importedCount = await bulkImportCatalogItems(
        newItems.map((entry) => entry.input),
      );
      setModalOpen(false);
      resetModal();
      await onImported(importedCount, duplicateSkuCount);
    } catch (err: unknown) {
      onError(
        err instanceof Error
          ? err.message
          : "Could not import Catalog items.",
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <div
        className="relative inline-flex items-stretch"
        onMouseLeave={() => setInfoOpen(false)}
      >
        <div className="zentra-control-pill !p-0 !gap-0 overflow-hidden hover:!border-accent/50">
          <button
            type="button"
            onClick={() => {
              setInfoOpen(false);
              setModalOpen(true);
            }}
            className="h-full inline-flex items-center gap-2 px-3 text-[13px] font-medium hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
            title="Import multiple catalog items from a CSV spreadsheet"
          >
            <Download className="w-3.5 h-3.5 text-accent-deep-solid dark:text-accent" />
            <span>Bulk Import CSV</span>
          </button>
          <span aria-hidden="true" className="w-px h-5 bg-[var(--ui-border)]" />
          <button
            type="button"
            onMouseEnter={() => setInfoOpen(true)}
            onFocus={() => setInfoOpen(true)}
            onBlur={(e) => {
              if (!e.currentTarget.parentElement?.parentElement?.contains(e.relatedTarget)) {
                setInfoOpen(false);
              }
            }}
            onClick={() => setInfoOpen((prev) => !prev)}
            aria-label="CSV format guide and sample template"
            aria-expanded={infoOpen}
            className="h-full inline-flex items-center justify-center px-3 text-content-neutral-500 hover:text-accent hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
          </button>
        </div>

        {infoOpen && (
          <div className="absolute right-0 top-full pt-2 z-50 w-[470px] max-w-[92vw]">
            <div className="rounded-2xl border border-[var(--ui-border-strong)] bg-surface p-4 shadow-xl text-left space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-lg bg-accent/12 text-accent flex items-center justify-center shrink-0 mt-1">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-semibold text-content-neutral-950">
                    Bulk Catalog CSV Import Guide
                  </h4>
                  <p className="text-[11px] text-content-neutral-500 mt-1 leading-relaxed">
                    Upload a CSV spreadsheet to add multiple services or products
                    in one step. Rows with an existing{" "}
                    <code className="font-mono text-accent">sku</code> are
                    automatically skipped.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-[10px]">
                <span className="px-2 py-1 rounded-md bg-accent/10 text-accent font-semibold">
                  Required: title, category, sku, price
                </span>
                <span className="px-2 py-1 rounded-md bg-surface-neutral-100 text-content-neutral-600 font-medium">
                  Optional: currency, unit, description
                </span>
                <span className="px-2 py-1 rounded-md bg-surface-neutral-100 text-content-neutral-600 font-medium">
                  Categories: Development, Design, Consulting, Licensing
                </span>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-content-neutral-700">
                    CSV Sample Template
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopySample()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-line-neutral-200 text-[10.5px] font-medium text-content-neutral-700 hover:bg-surface-neutral-50 cursor-pointer"
                    >
                      {copiedSample ? (
                        <>
                          <Check className="w-3 h-3 text-content-emerald-600" />
                          <span className="text-content-emerald-700">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadSample}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-accent/12 text-accent hover:bg-accent/20 text-[10.5px] font-semibold cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Sample .csv</span>
                    </button>
                  </div>
                </div>
                <pre className="p-3 rounded-xl bg-surface-neutral-50 border border-line-neutral-200 text-[10.5px] font-mono text-content-neutral-800 overflow-x-auto leading-relaxed whitespace-pre">
                  {CATALOG_CSV_SAMPLE}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>

      <MotionPresence>
        {modalOpen && (
          <CsvBulkImportDialog
            key="catalog-bulk-import"
            title="Bulk Import Catalog from CSV"
          subtitle="Validate, preview, and import multiple catalog items from a CSV file."
          fileName={fileName}
          dropLabel="Drop your catalog .csv file here, or click to browse"
          dropHint="Supports CSV; export Excel sheets as CSV first. Existing SKUs are skipped automatically."
          errors={parseErrors}
          isImporting={isImporting}
          canImport={newItemsCount > 0}
          importButtonLabel={`Import ${newItemsCount > 0 ? `${newItemsCount} ` : ""}Item${newItemsCount === 1 ? "" : "s"}`}
          onClose={closeModal}
          onFileSelected={loadCsvFile}
          onConfirmImport={handleConfirmImport}
          onDownloadSample={handleDownloadSample}
          previewSummary={
            parsedItems.length > 0
              ? `Ready to import: ${newItemsCount} new item${newItemsCount === 1 ? "" : "s"}${
                  duplicateSkuCount > 0
                    ? ` (${duplicateSkuCount} duplicate SKU${duplicateSkuCount === 1 ? "" : "s"} will be skipped)`
                    : ""
                }`
              : undefined
          }
          previewTable={
            parsedItems.length > 0 ? (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-neutral-50 border-b border-line-neutral-200 text-content-neutral-500">
                  <tr>
                    <th className="py-2 px-3 font-medium">Title &amp; SKU</th>
                    <th className="py-2 px-3 font-medium">Category</th>
                    <th className="py-2 px-3 font-medium">Price</th>
                    <th className="py-2 px-3 font-medium">Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-neutral-100">
                  {parsedItems.map((entry) => (
                    <tr key={entry.key}>
                      <td className="py-2 px-3">
                        <div className="font-medium text-content-neutral-900 flex items-center gap-2">
                          <span>{entry.input.title}</span>
                          <span
                            className={`px-2 py-1 rounded text-[10px] font-semibold ${
                              entry.isDuplicateSku
                                ? "bg-surface-neutral-100 text-content-neutral-600"
                                : "bg-surface-emerald-50 text-content-emerald-700"
                            }`}
                          >
                            {entry.isDuplicateSku ? "Existing SKU" : "New"}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-content-neutral-400">
                          {entry.input.sku}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-content-neutral-700">
                        {entry.input.category}
                      </td>
                      <td className="py-2 px-3 font-medium tabular-nums">
                        {entry.input.currency} {entry.input.price}
                      </td>
                      <td className="py-2 px-3 text-content-neutral-500">
                        {entry.input.unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : undefined
          }
        />
        )}
      </MotionPresence>
    </>
  );
}
