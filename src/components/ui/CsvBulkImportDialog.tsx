"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Loader2,
} from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Workspace";

export interface CsvImportRowError {
  rowNumber: number;
  message: string;
}

interface CsvBulkImportDialogProps {
  title: string;
  subtitle: string;
  fileName: string | null;
  dropLabel: string;
  dropHint: string;
  errors: CsvImportRowError[];
  isImporting: boolean;
  canImport: boolean;
  importButtonLabel: string;
  onClose: () => void;
  onFileSelected: (file: File) => void | Promise<void>;
  onConfirmImport: () => void | Promise<void>;
  onDownloadSample: () => void;
  onCopySample?: () => void | Promise<void>;
  copiedSample?: boolean;
  sampleBadges?: ReactNode;
  beforePreview?: ReactNode;
  previewSummary?: string;
  previewTable?: ReactNode;
  returnFocusTo?: HTMLElement | null;
}

export function CsvBulkImportDialog({
  title,
  subtitle,
  fileName,
  dropLabel,
  dropHint,
  errors,
  isImporting,
  canImport,
  importButtonLabel,
  onClose,
  onFileSelected,
  onConfirmImport,
  onDownloadSample,
  onCopySample,
  copiedSample = false,
  sampleBadges,
  beforePreview,
  previewSummary,
  previewTable,
  returnFocusTo,
}: CsvBulkImportDialogProps) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <Dialog returnFocusTo={returnFocusTo} onClose={onClose} width={760}>
      <div className="app-dialog-header">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-accent-faint text-accent flex items-center justify-center">
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-content-neutral-900">
              {title}
            </h3>
            <p className="text-xs text-content-neutral-400">{subtitle}</p>
          </div>
        </div>
      </div>

      <div className="app-dialog-body space-y-4 max-h-[72vh] overflow-y-auto p-6">
        <div className="space-y-2 rounded-xl border border-line-neutral-200 bg-surface-neutral-50/50 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-content-neutral-600">
              Need a starter spreadsheet with valid headers?
            </p>
            <div className="flex items-center gap-1.5">
              {onCopySample && (
                <Button
                  variant="secondary"
                  size="small"
                  type="button"
                  onClick={() => void onCopySample()}
                >
                  {copiedSample ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-content-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Sample</span>
                    </>
                  )}
                </Button>
              )}
              <Button
                variant="secondary"
                size="small"
                type="button"
                onClick={onDownloadSample}
              >
                <Download className="w-3.5 h-3.5 text-accent" />
                <span>Download Sample CSV</span>
              </Button>
            </div>
          </div>
          {sampleBadges}
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void onFileSelected(dropped);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
            isDragging
              ? "border-accent bg-accent/5"
              : "border-line-neutral-200 hover:border-accent/50 bg-surface-neutral-50/30"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) void onFileSelected(chosen);
              e.target.value = "";
            }}
          />
          <Download className="w-6 h-6 text-accent mx-auto mb-2" />
          <p className="text-sm font-medium text-content-neutral-900">
            {fileName ? `Selected: ${fileName}` : dropLabel}
          </p>
          <p className="text-xs text-content-neutral-400 mt-1">{dropHint}</p>
        </div>

        {beforePreview}

        {errors.length > 0 && (
          <div className="rounded-xl border border-line-rose-200 bg-surface-rose-50/60 p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-content-rose-700">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {errors.length} row{errors.length === 1 ? "" : "s"} skipped due
                to validation errors
              </span>
            </div>
            <ul className="text-xs text-content-rose-700 space-y-0.5 max-h-28 overflow-y-auto pl-5 list-disc">
              {errors.map((err, idx) => (
                <li key={`${err.rowNumber}-${idx}`}>
                  Row {err.rowNumber}: {err.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {previewTable && (
          <div className="space-y-2">
            {previewSummary && (
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-content-neutral-900">
                  {previewSummary}
                </span>
              </div>
            )}
            <div className="rounded-xl border border-line-neutral-200 overflow-hidden max-h-60 overflow-y-auto">
              {previewTable}
            </div>
          </div>
        )}
      </div>

      <div className="app-dialog-footer">
        <Button
          variant="secondary"
          type="button"
          onClick={onClose}
          disabled={isImporting}
        >
          Cancel
        </Button>
        <Button
          variant="primary"
          type="button"
          disabled={!canImport || isImporting}
          onClick={() => void onConfirmImport()}
        >
          {isImporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Importing...</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>{importButtonLabel}</span>
            </>
          )}
        </Button>
      </div>
    </Dialog>
  );
}
