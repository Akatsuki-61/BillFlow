"use client";

import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FolderOpen,
  Upload,
} from "@/components/icons";
import { IconCrossfade } from "@/components/ui/MotionSurface";
import { Button } from "@/components/ui/Workspace";

const EncryptedBackupCard = dynamic(
  () =>
    import("@/components/settings/EncryptedBackupCard").then(
      (m) => m.EncryptedBackupCard,
    ),
  { ssr: false, loading: () => null },
);

interface BackupStatus {
  lastBackupAt: string | null;
  hasChanges: boolean;
}

interface BackupDataTabProps {
  isElectron: boolean;
  dbPath: string;
  copiedPath: boolean;
  backupStatus: BackupStatus | null;
  savingBackup: boolean;
  activeProfileName: string;
  onCopyPath: () => void;
  onRevealDbFile: () => void;
  onExportWorkspaceCsv: () => void | Promise<void>;
  onExportJson: () => void;
  onOpenRestoreModal: () => void;
  onOpenResetDialog: (scope: "profile" | "application") => void;
}

export function BackupDataTab({
  isElectron,
  dbPath,
  copiedPath,
  backupStatus,
  savingBackup,
  activeProfileName,
  onCopyPath,
  onRevealDbFile,
  onExportWorkspaceCsv,
  onExportJson,
  onOpenRestoreModal,
  onOpenResetDialog,
}: BackupDataTabProps) {
  return (
    <div className="settings-section space-y-6">
      {/* Local Storage Card */}
      <div className="ui-card p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-sm font-semibold text-content-neutral-900">
              Offline & Private Storage
            </h2>
            <p className="text-xs text-content-neutral-500 mt-1">
              {isElectron
                ? "Your business records and receipts are stored on this computer in the BillFlow app."
                : "You are viewing the browser preview. Open the desktop app to manage its SQLite database and complete backups."}
            </p>
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-surface-emerald-50 text-content-emerald-700 border border-line-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-surface-emerald-500" />
            {isElectron ? "Saved Locally" : "Browser Preview"}
          </span>
        </div>

        <div className="p-4 rounded-xl bg-surface-neutral-50 border border-line-neutral-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <span className="text-[11px] font-medium text-content-neutral-400 block uppercase tracking-wider">
              Database File Location
            </span>
            <code className="text-xs font-mono text-content-neutral-800 block truncate mt-1">
              {dbPath || "Loading database path..."}
            </code>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              type="button"
              disabled={!isElectron}
              onClick={onCopyPath}
            >
              <IconCrossfade
                iconKey={copiedPath ? "copied" : "copy"}
                className="w-3.5 h-3.5"
              >
                {copiedPath ? (
                  <Check className="w-3.5 h-3.5 text-content-emerald-600 success-confirm-pulse rounded-full" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-content-neutral-500" />
                )}
              </IconCrossfade>
              {copiedPath ? "Copied" : "Copy Path"}
            </Button>

            <Button
              variant="secondary"
              type="button"
              disabled={!isElectron}
              onClick={onRevealDbFile}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Open Folder
            </Button>
          </div>
        </div>
      </div>

      <section className="ui-card flex flex-wrap items-center justify-between gap-3 p-6">
        <div>
          <h2 className="text-sm font-semibold">Workspace CSV</h2>
          <p className="text-xs text-content-neutral-600">
            Export record data in a single spreadsheet file.
          </p>
        </div>
        <Button
          variant="secondary"
          disabled={!isElectron}
          onClick={() => void onExportWorkspaceCsv()}
        >
          <Upload className="w-4 h-4" /> Export Workspace CSV
        </Button>
      </section>
      {/* Backup & Restore */}
      <div className="ui-card p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-content-neutral-900">
            Backup & Restore
          </h2>
          <p className="text-xs text-content-neutral-500 mt-1">
            Save a copy of your records or restore from an earlier backup file.
          </p>
        </div>

        {isElectron && backupStatus && (
          <div
            className="rounded-xl border border-line-neutral-200 p-3 text-xs text-content-neutral-700"
            role="status"
          >
            <p className="font-medium">
              {backupStatus.lastBackupAt
                ? `Last backup ${new Date(backupStatus.lastBackupAt).toLocaleString()}`
                : "No backup saved yet"}
            </p>
            {backupStatus.lastBackupAt && (
              <p className="mt-1">
                {backupStatus.hasChanges
                  ? "Workspace changed since this backup."
                  : "Backup is up to date."}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-line-neutral-200 flex flex-col justify-between gap-3 bg-surface-neutral-50/30">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-content-neutral-900">
                <Download className="w-4 h-4 text-accent" />
                Download Backup File
              </div>
              <p className="text-xs text-content-neutral-500 mt-1 leading-relaxed">
                Saves all workflow records, profile settings and receipt files
                into one complete backup.
              </p>
            </div>
            <Button
              variant="secondary"
              type="button"
              disabled={!isElectron || savingBackup}
              onClick={onExportJson}
              className="w-full"
            >
              <Download className="w-3.5 h-3.5" />
              Save Backup
            </Button>
          </div>

          <div className="p-4 rounded-xl border border-line-neutral-200 flex flex-col justify-between gap-3 bg-surface-neutral-50/30">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-content-neutral-900">
                <Upload className="w-4 h-4 text-accent" />
                Restore from Backup
              </div>
              <p className="text-xs text-content-neutral-500 mt-1 leading-relaxed">
                Replace business records and profile settings with a complete
                backup, including managed receipts.
              </p>
            </div>
            <Button
              variant="secondary"
              type="button"
              disabled={!isElectron}
              onClick={onOpenRestoreModal}
              className="w-full"
            >
              <Upload className="w-3.5 h-3.5" />
              Choose File to Restore
            </Button>
          </div>
        </div>
      </div>

      <EncryptedBackupCard />

      <section
        className="ui-card ui-card--danger space-y-4"
        aria-labelledby="reset-data-heading"
      >
        <div className="flex items-center gap-3">
          <AlertTriangle
            className="size-5 shrink-0 text-content-rose-600"
            aria-hidden="true"
          />
          <h2
            id="reset-data-heading"
            className="font-semibold text-content-rose-950"
          >
            Reset data
          </h2>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-rose-200 pt-4">
          <div>
            <h3 className="text-sm font-semibold text-content-rose-950">
              Active profile records
            </h3>
            <p className="mt-1 text-content-rose-700">
              Delete business records and managed receipts for{" "}
              {activeProfileName}. Keep its settings and passcode.
            </p>
          </div>
          <Button
            variant="danger"
            type="button"
            disabled={!isElectron}
            onClick={() => onOpenResetDialog("profile")}
          >
            Clear profile records
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-rose-200 pt-4">
          <div>
            <h3 className="text-sm font-semibold text-content-rose-950">
              Entire application
            </h3>
            <p className="mt-1 text-content-rose-700">
              Delete every profile, all records, receipts, and local
              preferences. BillFlow restarts at first-time setup.
            </p>
          </div>
          <Button
            variant="danger"
            type="button"
            disabled={!isElectron}
            onClick={() => onOpenResetDialog("application")}
          >
            Clear full application
          </Button>
        </div>
      </section>
    </div>
  );
}
