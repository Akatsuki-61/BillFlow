"use client";

import { useState } from "react";
import { CsvBulkImportDialog } from "@/components/ui/CsvBulkImportDialog";
import { MotionPresence } from "@/components/ui/MotionSurface";
import { downloadCsvFile } from "@/lib/csv-export";
import { formatCents, formatDateDisplay } from "@/lib/format";
import {
  INVOICE_CSV_SAMPLE,
  parseInvoiceCsv,
  type BulkInvoiceRowError,
  type ParsedBulkInvoice,
} from "@/lib/invoice-csv-import";
import type {
  ClientWithStats,
  Currency,
  InvoiceWithClient,
  NewInvoiceInput,
} from "@/types/billing";

interface InvoiceBulkImportControlProps {
  clients: ClientWithStats[];
  defaultCurrency: Currency;
  defaultDueDays: number;
  createInvoice: (input: NewInvoiceInput) => Promise<InvoiceWithClient>;
  onImported: (importedCount: number) => Promise<void> | void;
  onError: (message: string) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  returnFocusTo?: HTMLElement | null;
}

export function InvoiceBulkImportControl({
  clients,
  defaultCurrency,
  defaultDueDays,
  createInvoice,
  onImported,
  onError,
  open = false,
  onOpenChange,
  returnFocusTo,
}: InvoiceBulkImportControlProps) {
  const [copiedSample, setCopiedSample] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedInvoices, setParsedInvoices] = useState<ParsedBulkInvoice[]>([]);
  const [parseErrors, setParseErrors] = useState<BulkInvoiceRowError[]>([]);
  const [saveNewClients, setSaveNewClients] = useState(true);
  const [isImporting, setIsImporting] = useState(false);

  const handleCopySample = async () => {
    try {
      await navigator.clipboard.writeText(INVOICE_CSV_SAMPLE);
      setCopiedSample(true);
      setTimeout(() => setCopiedSample(false), 1800);
    } catch {
      onError("Could not copy CSV template.");
    }
  };

  const handleDownloadSample = () => {
    downloadCsvFile("billflow-invoices-sample.csv", INVOICE_CSV_SAMPLE);
  };

  const loadCsvFile = async (file: File) => {
    try {
      const text = await file.text();
      const result = parseInvoiceCsv(
        text,
        clients,
        defaultCurrency,
        defaultDueDays,
      );
      setFileName(file.name);
      setParsedInvoices(result.invoices);
      setParseErrors(result.errors);
    } catch {
      onError("Failed to read the selected CSV file.");
    }
  };

  const resetModal = () => {
    setFileName(null);
    setParsedInvoices([]);
    setParseErrors([]);
  };

  const closeModal = () => {
    if (isImporting) return;
    onOpenChange?.(false);
    resetModal();
  };

  const handleConfirmImport = async () => {
    if (parsedInvoices.length === 0 || isImporting) return;
    setIsImporting(true);
    let createdCount = 0;
    const createdClientIds = new Map<string, string>();

    try {
      for (const entry of parsedInvoices) {
        const emailKey = entry.clientEmail.trim().toLowerCase();
        const nameKey = entry.clientName.trim().toLowerCase();
        const reusedClientId =
          entry.matchedClientId ||
          createdClientIds.get(emailKey) ||
          createdClientIds.get(nameKey);

        const created = await createInvoice({
          requestId: crypto.randomUUID(),
          ...(reusedClientId
            ? { clientId: reusedClientId }
            : {
                newClient: {
                  name: entry.clientName,
                  email: entry.clientEmail,
                  currency: entry.currency,
                  contactPerson: entry.clientName,
                },
                saveAsPermanentClient: saveNewClients,
              }),
          ...(entry.code ? { code: entry.code } : {}),
          title: entry.items[0]?.description,
          items: entry.items,
          amountCents: entry.amountCents,
          advanceCents: entry.advanceCents,
          discountCents: 0,
          taxCents: 0,
          currency: entry.currency,
          issueDate: entry.issueDate,
          dueDate: entry.dueDate,
          status: entry.status,
          ...(entry.notes ? { notes: entry.notes } : {}),
        });

        if (saveNewClients && created.clientId) {
          createdClientIds.set(emailKey, created.clientId);
          createdClientIds.set(nameKey, created.clientId);
        }
        createdCount++;
      }

      onOpenChange?.(false);
      resetModal();
      await onImported(createdCount);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Bulk invoice import encountered an error.";
      onError(
        createdCount > 0
          ? `Imported ${createdCount} invoice(s), then stopped: ${msg}`
          : msg,
      );
      if (createdCount > 0) {
        await onImported(createdCount);
      }
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <MotionPresence>
      {open ? (
        <CsvBulkImportDialog
          key="invoice-bulk-import"
          title="Bulk Import Invoices from CSV"
      subtitle="Validate, preview, and import multiple invoices from a CSV file."
      fileName={fileName}
      dropLabel="Drop your invoices .csv file here, or click to browse"
      dropHint="Matches existing clients automatically by email or name"
      errors={parseErrors}
      isImporting={isImporting}
      canImport={parsedInvoices.length > 0}
      importButtonLabel={`Import ${parsedInvoices.length || ""} Invoice${parsedInvoices.length === 1 ? "" : "s"}`}
      onClose={closeModal}
      onFileSelected={loadCsvFile}
      onConfirmImport={handleConfirmImport}
      onDownloadSample={handleDownloadSample}
      onCopySample={handleCopySample}
      copiedSample={copiedSample}
      returnFocusTo={returnFocusTo}
      sampleBadges={
        <div className="flex flex-wrap gap-2 text-[10px]">
          <span className="px-2 py-1 rounded-md bg-accent/10 text-accent font-semibold">
            Required: client_name, client_email, item_description, unit_price
          </span>
          <span className="px-2 py-1 rounded-md bg-surface-neutral-100 text-content-neutral-600 font-medium">
            Optional: quantity, currency, issue_date, due_date, status,
            advance_percent, notes, invoice_code
          </span>
        </div>
      }
      beforePreview={
        <label className="inline-flex items-center gap-2 text-xs text-content-neutral-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={saveNewClients}
            onChange={(e) => setSaveNewClients(e.target.checked)}
            className="rounded border-line-neutral-300"
          />
          <span>Save unmatched new clients permanently to Client Directory</span>
        </label>
      }
      previewSummary={
        parsedInvoices.length > 0
          ? `Ready to import: ${parsedInvoices.length} invoice${parsedInvoices.length === 1 ? "" : "s"}`
          : undefined
      }
      previewTable={
        parsedInvoices.length > 0 ? (
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-neutral-50 border-b border-line-neutral-200 text-content-neutral-500">
              <tr>
                <th className="py-2 px-3 font-medium">Client</th>
                <th className="py-2 px-3 font-medium">Line Items</th>
                <th className="py-2 px-3 font-medium">Total</th>
                <th className="py-2 px-3 font-medium">Due Date</th>
                <th className="py-2 px-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-neutral-100">
              {parsedInvoices.map((inv) => (
                <tr key={inv.key}>
                  <td className="py-2 px-3">
                    <div className="font-medium text-content-neutral-900 flex items-center gap-2">
                      <span>{inv.clientName}</span>
                      <span
                        className={`px-2 py-1 rounded text-[10px] font-semibold ${
                          inv.matchedClientId
                            ? "bg-surface-emerald-50 text-content-emerald-700"
                            : "bg-surface-purple-100 text-content-purple-700"
                        }`}
                      >
                        {inv.matchedClientId ? "Existing" : "New"}
                      </span>
                    </div>
                    <div className="text-[11px] text-content-neutral-400">
                      {inv.clientEmail}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-content-neutral-700">
                    {inv.items[0]?.description}
                    {inv.items.length > 1
                      ? ` (+${inv.items.length - 1} more)`
                      : ""}
                  </td>
                  <td className="py-2 px-3 font-medium tabular-nums">
                    {formatCents(inv.amountCents, inv.currency)}
                  </td>
                  <td className="py-2 px-3 text-content-neutral-500 tabular-nums">
                    {formatDateDisplay(inv.dueDate)}
                  </td>
                  <td className="py-2 px-3 font-medium">{inv.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : undefined
      }
        />
      ) : null}
    </MotionPresence>
  );
}
