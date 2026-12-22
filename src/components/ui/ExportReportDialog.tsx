"use client";

import type { ReactNode } from "react";
import { Dialog } from "./Dialog";
import { Button } from "./Workspace";

export interface ExportReportOption {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  tone?: "default" | "accent";
  disabled?: boolean;
  onClick: () => void | Promise<void>;
}

interface ExportReportDialogProps {
  title: string;
  subtitle?: ReactNode;
  options: ExportReportOption[];
  onClose: () => void;
  closeLabel?: string;
  width?: number;
}

export function ExportReportDialog({
  title,
  subtitle,
  options,
  onClose,
  closeLabel = "Close",
  width = 440,
}: ExportReportDialogProps) {
  return (
    <Dialog onClose={onClose} width={width} compact>
      <div className="app-dialog-header">
        <div>
          <h2 className="text-[17px] font-medium tracking-[-0.02em] text-content-neutral-950">
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs text-content-neutral-500 mt-1">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="app-dialog-body space-y-3">
        {options.map((opt) => {
          const isAccent = opt.tone === "accent";
          return (
            <button
              key={opt.id}
              type="button"
              disabled={opt.disabled}
              onClick={() => void opt.onClick()}
              className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                isAccent
                  ? "border-accent/30 bg-accent-faint/40 hover:bg-accent-faint text-content-neutral-950"
                  : "border-line-neutral-200 bg-surface hover:bg-surface-neutral-50 text-content-neutral-900"
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  isAccent
                    ? "bg-accent text-white"
                    : "bg-surface-neutral-100 text-content-neutral-700"
                }`}
              >
                {opt.icon}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold">{opt.title}</div>
                <div className="text-xs text-content-neutral-500 truncate">
                  {opt.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="app-dialog-footer">
        <Button variant="secondary" type="button" onClick={onClose}>
          {closeLabel}
        </Button>
      </div>
    </Dialog>
  );
}
