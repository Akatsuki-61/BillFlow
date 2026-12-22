"use client";

import type { ChangeEvent, DragEvent, FormEvent } from "react";
import { AlertCircle, AlertTriangle, Upload } from "@/components/icons";
import { Dialog } from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Workspace";
import type { ExportDataPayload } from "@/types/settings";

interface RestoreBackupModalProps {
  isDraggingBackup: boolean;
  setIsDraggingBackup: (value: boolean) => void;
  selectedDiskBackup: {
    fileName: string;
    importedClients: number;
    importedInvoices: number;
    receiptsCount: number;
  } | null;
  importFile: File | null;
  parsedImport: ExportDataPayload | null;
  importError: string | null;
  importMode: "replace" | "merge";
  isImporting: boolean;
  isValidatingImport: boolean;
  onChooseDiskBackup: () => void | Promise<void>;
  onDropDiskBackup: (e: DragEvent<HTMLButtonElement>) => void | Promise<void>;
  onFileChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onImportModeChange: (mode: "replace" | "merge") => void | Promise<void>;
  onConfirmImport: () => void | Promise<void>;
  onClose: () => void;
}

export function RestoreBackupModal({
  isDraggingBackup,
  setIsDraggingBackup,
  selectedDiskBackup,
  importFile,
  parsedImport,
  importError,
  importMode,
  isImporting,
  isValidatingImport,
  onChooseDiskBackup,
  onDropDiskBackup,
  onFileChange,
  onImportModeChange,
  onConfirmImport,
  onClose,
}: RestoreBackupModalProps) {
  return (
    <Dialog onClose={onClose} width={560}>
      <div className="app-dialog-header app-dialog-header--stack">
        <h3 className="text-base font-semibold text-content-neutral-900">
          Restore Data from Backup
        </h3>
        <p className="text-xs text-content-neutral-500 mt-1">
          Select a complete backup, then choose how to import its records.
        </p>
      </div>
      <div className="app-dialog-body">
        <div className="space-y-3">
          {window.billflow?.settings?.chooseBackupFile ? (
            <button
              type="button"
              onClick={() => void onChooseDiskBackup()}
              onDragOver={(e) => {
                if (e.dataTransfer?.types?.includes("Files")) {
                  e.preventDefault();
                  setIsDraggingBackup(true);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setIsDraggingBackup(false);
                }
              }}
              onDrop={(e) => void onDropDiskBackup(e)}
              className={`w-full block border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition-colors ${
                isDraggingBackup
                  ? "border-accent bg-accent-faint/40"
                  : "border-line-neutral-200 hover:border-accent bg-surface-neutral-50/50"
              }`}
            >
              <Upload className="w-5 h-5 text-content-neutral-400 mx-auto mb-1" />
              <span className="text-xs font-medium text-content-neutral-700 block">
                {isDraggingBackup
                  ? "Drop backup file here"
                  : selectedDiskBackup
                    ? selectedDiskBackup.fileName
                    : "Select or drop backup file"}
              </span>
            </button>
          ) : (
            <label className="block border-2 border-dashed border-line-neutral-200 hover:border-accent rounded-xl p-5 text-center cursor-pointer transition-colors bg-surface-neutral-50/50">
              <Upload className="w-5 h-5 text-content-neutral-400 mx-auto mb-1" />
              <span className="text-xs font-medium text-content-neutral-700 block">
                {importFile ? importFile.name : "Select backup file"}
              </span>
              <input
                type="file"
                accept=".json"
                onChange={onFileChange}
                className="hidden"
              />
            </label>
          )}

          {importError && (
            <div className="p-3 rounded-xl bg-surface-rose-50 border border-line-rose-200 text-xs text-content-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          <fieldset className="space-y-2 text-sm">
            <legend className="mb-2 font-medium">Import mode</legend>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="backup-import-mode"
                checked={importMode === "replace"}
                onChange={() => void onImportModeChange("replace")}
              />{" "}
              Replace workspace records
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                name="backup-import-mode"
                checked={importMode === "merge"}
                onChange={() => void onImportModeChange("merge")}
              />{" "}
              Merge into this workspace
            </label>
            <p className="text-xs text-content-neutral-600">
              {importMode === "merge"
                ? "Adds new records, skips identical records and keeps current workspace settings. Conflicts stop the import."
                : "Replaces the active workspace records and settings."}
            </p>
          </fieldset>
          {(selectedDiskBackup || parsedImport) && (
            <div className="p-4 rounded-xl bg-surface-purple-50 border border-line-purple-100 text-xs text-content-purple-950 space-y-1">
              <div className="font-semibold text-accent">
                Records, links and receipt hashes verified
              </div>
              <div className="text-content-neutral-700">
                Contains{" "}
                <strong>
                  {selectedDiskBackup
                    ? selectedDiskBackup.importedClients
                    : parsedImport?.clients?.length || 0}{" "}
                  clients
                </strong>{" "}
                and{" "}
                <strong>
                  {selectedDiskBackup
                    ? selectedDiskBackup.importedInvoices
                    : parsedImport?.invoices?.length || 0}{" "}
                  invoices
                </strong>
                .
              </div>
              <p>
                {selectedDiskBackup ? (
                  <>{selectedDiskBackup.receiptsCount} receipts</>
                ) : (
                  <>
                    {parsedImport?.files?.length || 0} receipts · Currencies:{" "}
                    {[
                      ...new Set(
                        [
                          ...(parsedImport?.records?.invoices || []),
                          ...(parsedImport?.records?.expenses || []),
                          ...(parsedImport?.records?.work_orders || []),
                        ].map((row) => String(row.currency)),
                      ),
                    ].join(", ") || "No financial records"}
                  </>
                )}
              </p>
              <p>
                A complete recovery backup is saved locally before replacing
                this workspace.
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="app-dialog-footer">
        <Button variant="secondary" type="button" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          type="button"
          disabled={
            (!selectedDiskBackup && !parsedImport) ||
            isImporting ||
            isValidatingImport ||
            Boolean(importError)
          }
          onClick={() => void onConfirmImport()}
        >
          {isImporting
            ? "Importing…"
            : importMode === "merge"
              ? "Merge Backup"
              : "Restore Data"}
        </Button>
      </div>
    </Dialog>
  );
}

interface ResetWorkspaceModalProps {
  resetScope: "profile" | "application";
  activeProfileName: string;
  confirmationPhrase: string;
  resetConfirmation: string;
  setResetConfirmation: (value: string) => void;
  resetError: string | null;
  isResetting: boolean;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export function ResetWorkspaceModal({
  resetScope,
  activeProfileName,
  confirmationPhrase,
  resetConfirmation,
  setResetConfirmation,
  resetError,
  isResetting,
  onSubmit,
  onClose,
}: ResetWorkspaceModalProps) {
  return (
    <Dialog
      onClose={() => {
        if (!isResetting) onClose();
      }}
      width={480}
    >
      <form onSubmit={onSubmit} aria-labelledby="reset-confirmation-title">
        <div className="app-dialog-header">
          <div className="p-2 rounded-xl bg-surface-rose-50 text-content-rose-600 shrink-0">
            <AlertTriangle className="size-4" aria-hidden="true" />
          </div>
          <div>
            <h3 id="reset-confirmation-title" className="text-sm font-semibold">
              {resetScope === "application"
                ? "Clear full application?"
                : "Clear profile records?"}
            </h3>
            <p className="mt-1 text-xs text-content-neutral-600">
              {resetScope === "application"
                ? "This permanently deletes all profiles, passcodes, records, managed attachments, preferences, and backups stored inside BillFlow. BillFlow will restart and open first-time setup. Files exported to other folders stay there."
                : `This permanently deletes the business records and managed receipts for ${activeProfileName}. This profile keeps its settings and passcode.`}
            </p>
          </div>
        </div>
        <div className="app-dialog-body space-y-3">
          <label
            htmlFor="reset-confirmation"
            className="block text-xs font-medium"
          >
            Type{" "}
            <strong className="font-mono text-content-rose-700">
              {confirmationPhrase}
            </strong>{" "}
            to confirm.
          </label>
          <input
            id="reset-confirmation"
            name="confirmation"
            type="text"
            value={resetConfirmation}
            onChange={(event) => setResetConfirmation(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            required
            disabled={isResetting}
            className="ui-field w-full font-mono"
          />
          {resetError && (
            <p role="alert" className="text-sm text-content-rose-700">
              {resetError}
            </p>
          )}
        </div>
        <div className="app-dialog-footer">
          <Button
            variant="secondary"
            type="button"
            disabled={isResetting}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            type="submit"
            disabled={resetConfirmation !== confirmationPhrase || isResetting}
          >
            {isResetting
              ? resetScope === "application"
                ? "Restarting…"
                : "Clearing…"
              : resetScope === "application"
                ? "Clear and restart"
                : "Clear profile records"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
