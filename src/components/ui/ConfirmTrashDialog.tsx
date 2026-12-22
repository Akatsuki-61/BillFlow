"use client";

import type { ReactNode } from "react";
import { Trash2 } from "@/components/icons";
import { Dialog } from "./Dialog";
import { Button } from "./Workspace";

interface ConfirmTrashDialogProps {
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  busyLabel?: string;
  cancelLabel?: string;
  isBusy?: boolean;
  isElectron?: boolean;
  showIcon?: boolean;
  width?: number;
}

export function ConfirmTrashDialog({
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  busyLabel,
  cancelLabel = "Cancel",
  isBusy = false,
  isElectron = true,
  showIcon = true,
  width = 460,
}: ConfirmTrashDialogProps) {
  const resolvedConfirm = confirmLabel ?? (isElectron ? "Move to Trash" : "Delete");
  const resolvedLabel = isBusy ? (busyLabel ?? resolvedConfirm) : resolvedConfirm;

  return (
    <Dialog
      onClose={() => {
        if (!isBusy) onClose();
      }}
      width={width}
      compact
    >
      <div className="app-dialog-body app-dialog-confirmation">
        {showIcon && (
          <div className="w-11 h-11 rounded-xl bg-surface-rose-50 text-content-rose-600 flex items-center justify-center mx-auto mb-3">
            <Trash2 className="w-5 h-5" />
          </div>
        )}
        <h3 className="text-base font-semibold text-content-neutral-900">
          {title}
        </h3>
        <div className="text-sm text-content-neutral-600 mt-2">
          {description}
        </div>
      </div>
      <div className="app-dialog-footer">
        <Button
          variant="secondary"
          type="button"
          disabled={isBusy}
          onClick={onClose}
        >
          {cancelLabel}
        </Button>
        <Button
          variant="danger"
          type="button"
          disabled={isBusy}
          onClick={() => void onConfirm()}
        >
          {resolvedLabel}
        </Button>
      </div>
    </Dialog>
  );
}
