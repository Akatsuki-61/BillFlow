"use client";

import dynamic from "next/dynamic";
import type { Dispatch, SetStateAction } from "react";
import { CheckCircle2, Eye, FolderOpen, Hash } from "@/components/icons";
import { Button } from "@/components/ui/Workspace";
import { CurrencyRateSettings } from "@/context/ReportingContext";
import { DEFAULT_INVOICE_DUE_DAYS } from "@/lib/invoice-terms";
import { INVOICE_TEMPLATE_OPTIONS } from "@/lib/options";
import type { InvoiceTemplateId } from "@/types/billing";
import type { UpdateSettingsInput } from "@/types/settings";

const SignatureEditor = dynamic(
  () =>
    import("@/components/settings/SignatureEditor").then(
      (m) => m.SignatureEditor,
    ),
  { ssr: false },
);
const WorkspaceActivityPanel = dynamic(
  () =>
    import("@/components/ui/WorkspaceActivityPanel").then(
      (m) => m.WorkspaceActivityPanel,
    ),
  { ssr: false },
);
const InvoiceTemplateMiniPreview = dynamic(
  () =>
    import("@/components/settings/InvoiceTemplateMiniPreview").then(
      (m) => m.InvoiceTemplateMiniPreview,
    ),
  { ssr: false },
);

interface InvoiceSettingsTabProps {
  formState: UpdateSettingsInput;
  setFormState: Dispatch<SetStateAction<UpdateSettingsInput>>;
  isElectron: boolean;
  isSaving: boolean;
  previewInvoiceCode: string;
  onSelectTemplate: (id: InvoiceTemplateId) => void | Promise<void>;
  onPreviewTemplate: (id: InvoiceTemplateId) => void;
  onSelectPdfDirectory: () => Promise<string | null | undefined>;
  onShowToast: (msg: string, variant?: "success" | "error") => void;
}

export function InvoiceSettingsTab({
  formState,
  setFormState,
  isElectron,
  isSaving,
  previewInvoiceCode,
  onSelectTemplate,
  onPreviewTemplate,
  onSelectPdfDirectory,
  onShowToast,
}: InvoiceSettingsTabProps) {
  return (
    <div className="settings-section space-y-6">
      <section className="ui-card space-y-4 p-6">
        <h2 className="text-sm font-semibold">Delivery and signature</h2>
        <label className="block space-y-1 text-xs font-medium">
          <span>Default delivery destination</span>
          <input
            type="url"
            value={formState.defaultDeliveryUrl ?? ""}
            placeholder="https://"
            className="ui-field w-full"
            onChange={(event) =>
              setFormState((previous) => ({
                ...previous,
                defaultDeliveryUrl: event.target.value || null,
              }))
            }
          />
        </label>
        <SignatureEditor
          value={formState.signatureData}
          onChange={(signatureData) =>
            setFormState((previous) => ({
              ...previous,
              signatureData,
            }))
          }
        />
      </section>
      {/* Default Invoice Template */}
      <div className="ui-card p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-content-neutral-900">
              Default Invoice Design Template
            </h2>
            <p className="text-xs text-content-neutral-500 mt-1">
              Pick the page layout used for invoice previews, exported PDFs,
              proposals, and vendor vouchers.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              onPreviewTemplate(
                formState.defaultInvoiceTemplate || "geometric-teal",
              )
            }
          >
            <Eye className="w-3.5 h-3.5" />
            Preview template
          </Button>
        </div>

        <div
          role="radiogroup"
          aria-label="Default Invoice Design Template"
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4"
        >
          {INVOICE_TEMPLATE_OPTIONS.map((tmpl) => {
            const isSelected =
              (formState.defaultInvoiceTemplate || "geometric-teal") ===
              tmpl.id;
            return (
              <div
                key={tmpl.id}
                className={`group relative flex flex-col rounded-xl border transition-all duration-150 ${
                  isSelected
                    ? "border-accent bg-accent/[0.04] ring-2 ring-accent/20"
                    : "border-line-neutral-200 dark:border-white/10 hover:border-line-neutral-300 dark:hover:border-white/20 bg-surface"
                }`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => void onSelectTemplate(tmpl.id)}
                  className="flex flex-col flex-1 text-left p-3 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {/* Miniature A4 Sheet Preview */}
                  <div className="relative w-full aspect-[180/232] rounded-lg overflow-hidden border border-black/10 dark:border-white/10 bg-white shadow-[0px_2px_6px_rgba(0,0,0,0.08)] mb-3 transition-transform duration-200 group-hover:scale-[1.01]">
                    <InvoiceTemplateMiniPreview templateId={tmpl.id} />
                  </div>

                  {/* Template Title & Summary */}
                  <div className="flex items-center gap-2 min-w-0 mb-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: tmpl.color }}
                    />
                    <span className="text-xs font-semibold text-content-neutral-900 truncate">
                      {tmpl.name}
                    </span>
                  </div>

                  <p className="text-[11px] text-content-neutral-500 leading-snug mb-3">
                    {tmpl.summary}
                  </p>

                  {/* Status Footer */}
                  <div className="mt-auto pt-3 border-t border-line-neutral-200/60 dark:border-white/10 flex items-center justify-between gap-2">
                    {isSelected ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Active default</span>
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-content-neutral-400 group-hover:text-content-neutral-700 transition-colors">
                        Set as default
                      </span>
                    )}
                    <span className="text-[10px] font-medium px-2 py-1 rounded bg-surface-neutral-100 text-content-neutral-500">
                      {tmpl.surfaceLabel}
                    </span>
                  </div>
                </button>

                {/* Quick Full-Size Preview Trigger */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPreviewTemplate(tmpl.id);
                  }}
                  title={`Preview ${tmpl.name}`}
                  aria-label={`Preview ${tmpl.name} template`}
                  className="absolute top-5 right-5 z-10 inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold bg-neutral-900/80 text-white backdrop-blur-sm border border-white/15 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-neutral-900 transition-opacity cursor-pointer shadow-sm"
                >
                  <Eye className="w-3 h-3" />
                  <span>Preview</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Invoice PDF Folder */}
      <div className="ui-card p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-content-neutral-900">
            Invoice PDF Folder
          </h2>
          <p className="text-xs text-content-neutral-500 mt-1">
            Choose where exported invoice PDFs are saved on your computer.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-surface-neutral-50 border border-line-neutral-200/80">
          <div className="flex items-center gap-3 min-w-0">
            <FolderOpen className="w-4 h-4 text-content-neutral-400 shrink-0" />
            <span className="text-xs font-mono text-content-neutral-700 truncate">
              {formState.pdfExportDirectory || "Downloads (default)"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={!isElectron || isSaving}
              onClick={async () => {
                try {
                  const folder = await onSelectPdfDirectory();
                  if (folder)
                    setFormState((previous) => ({
                      ...previous,
                      pdfExportDirectory: folder,
                    }));
                } catch (error) {
                  onShowToast(
                    error instanceof Error
                      ? error.message
                      : "Could not select folder",
                    "error",
                  );
                }
              }}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Choose folder
            </Button>
            {formState.pdfExportDirectory && (
              <Button
                type="button"
                variant="ghost"
                disabled={isSaving}
                onClick={() =>
                  setFormState((previous) => ({
                    ...previous,
                    pdfExportDirectory: null,
                  }))
                }
              >
                Reset to Downloads
              </Button>
            )}
          </div>
        </div>
      </div>

      <CurrencyRateSettings />
      <div className="ui-card space-y-4">
        <div>
          <h2 className="font-semibold text-content-neutral-900">
            Payment terms
          </h2>
          <p className="text-content-neutral-600">
            Set the due date offset and tax rate for new invoices.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="settings-payment-due-within"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Payment Due Within
            </label>
            <select
              id="settings-payment-due-within"
              value={String(
                formState.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS,
              )}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  defaultDueDays: parseInt(e.target.value, 10),
                })
              }
              className="ui-field w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors"
            >
              <option value="0">Due on Receipt (Immediate)</option>
              <option value="7">7 Days</option>
              <option value="14">14 Days (Recommended)</option>
              <option value="30">30 Days</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="settings-default-tax-rate"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Default Tax Rate (%)
            </label>
            <div className="relative">
              <input
                id="settings-default-tax-rate"
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={formState.defaultTaxRate ?? 0}
                onChange={(e) =>
                  setFormState({
                    ...formState,
                    defaultTaxRate: parseFloat(e.target.value) || 0,
                  })
                }
                className="ui-field w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors"
              />
              <span className="absolute right-3 top-2 text-sm text-content-neutral-400 pointer-events-none">
                %
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Invoice Numbers */}
      <div className="ui-card p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-content-neutral-900">
            Invoice Numbering
          </h2>
          <p className="text-xs text-content-neutral-500 mt-1">
            BillFlow automatically generates unique, sequential numbers for each
            invoice.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="settings-next-number"
              className="block text-xs font-medium text-content-neutral-700 mb-1"
            >
              Next Number
            </label>
            <input
              id="settings-next-number"
              type="number"
              min="1"
              value={formState.nextInvoiceSeq || 1}
              onChange={(e) =>
                setFormState({
                  ...formState,
                  nextInvoiceSeq: Math.max(
                    1,
                    parseInt(e.target.value, 10) || 1,
                  ),
                })
              }
              className="ui-field w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors font-mono"
            />
            <p className="text-[11px] text-content-neutral-400 mt-1">
              Change this if you want to start from a specific number.
            </p>
          </div>
        </div>

        {/* Visual Preview */}
        <div className="p-4 rounded-xl bg-surface-purple-50/60 border border-line-purple-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Hash className="w-4 h-4 text-accent" />
            <span className="text-xs font-medium text-content-purple-950">
              Your next invoice will be:
            </span>
          </div>
          <span className="font-mono text-xs font-semibold text-accent px-3 py-1 bg-surface rounded-lg border border-line-purple-200 shadow-xs">
            {previewInvoiceCode}
          </span>
        </div>
      </div>

      {/* Default Note */}
      <div className="ui-card p-6 space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-content-neutral-900">
            Default Note to Clients
          </h2>
          <p className="text-xs text-content-neutral-500 mt-1">
            Friendly text included at the bottom of all your invoices.
          </p>
        </div>

        <div>
          <textarea
            rows={3}
            value={formState.defaultNotes || ""}
            onChange={(e) =>
              setFormState({
                ...formState,
                defaultNotes: e.target.value,
              })
            }
            placeholder="Thank you for your business! Please reach out if you have any questions regarding this invoice."
            className="ui-field ui-textarea w-full px-3 border border-line-neutral-200 focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-colors resize-none leading-relaxed"
          />
        </div>
      </div>
      <WorkspaceActivityPanel />
    </div>
  );
}
