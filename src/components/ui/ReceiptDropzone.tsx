"use client";

import type { DragEvent, ReactNode } from "react";
import { FileText, Loader2, Sparkles, Upload, X } from "@/components/icons";

interface ReceiptDropzoneProps {
  isDragging: boolean;
  onDraggingChange: (dragging: boolean) => void;
  onFileDrop: (file: File) => void | Promise<void>;
  onPick?: () => void | Promise<void>;
  file?: { name: string; size?: number } | null;
  onClear?: () => void;
  onRescan?: () => void | Promise<void>;
  isScanning?: boolean;
  prompt?: string;
  hint?: string;
  variant?: "large" | "compact";
  clearLabel?: string;
  children?: ReactNode;
}

export function ReceiptDropzone({
  isDragging,
  onDraggingChange,
  onFileDrop,
  onPick,
  file,
  onClear,
  onRescan,
  isScanning = false,
  prompt = "Click, drag & drop, or paste (Cmd/Ctrl+V) file",
  hint,
  variant = "compact",
  clearLabel = "Remove staged file",
  children,
}: ReceiptDropzoneProps) {
  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    onDraggingChange(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      onDraggingChange(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    onDraggingChange(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) void onFileDrop(dropped);
  };

  if (variant === "large") {
    return (
      <div className="space-y-2">
        {!file ? (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => void onPick?.()}
            className={`p-4 rounded-xl border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center gap-2 text-center ${
              isDragging
                ? "border-accent bg-accent/5 ring-2 ring-accent/20"
                : "border-line-neutral-200 hover:border-accent/50 bg-surface-neutral-50/50 hover:bg-surface-neutral-100/50"
            }`}
          >
            <div className="w-9 h-9 rounded-full bg-surface-neutral-100 flex items-center justify-center text-content-neutral-500">
              <Upload className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-content-neutral-800">
                {prompt}
              </p>
              {hint && (
                <p className="text-[11px] text-content-neutral-400">{hint}</p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between p-3 rounded-xl border border-line-neutral-200 bg-surface-neutral-50/70">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-8 h-8 rounded-lg bg-surface-purple-100 text-content-purple-700 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-content-neutral-900 truncate">
                  {file.name}
                </p>
                {typeof file.size === "number" && (
                  <p className="text-[11px] text-content-neutral-400">
                    {(file.size / 1024).toFixed(1)} KB
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {onRescan && !file.name.toLowerCase().endsWith(".pdf") && (
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void onRescan()}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-accent hover:bg-accent-faint cursor-pointer"
                >
                  {isScanning ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>Re-scan</span>
                </button>
              )}
              {onClear && (
                <button
                  type="button"
                  aria-label={clearLabel}
                  onClick={onClear}
                  className="p-1 rounded hover:bg-surface-neutral-200 text-content-neutral-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
        {children}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={onPick ? () => void onPick() : undefined}
        className={`rounded-lg border border-dashed px-3 py-2 text-xs transition-colors flex items-center justify-between gap-2 ${
          onPick ? "cursor-pointer" : ""
        } ${
          isDragging
            ? "border-accent bg-accent-faint/50 text-accent"
            : "border-line-neutral-200 bg-surface text-content-neutral-500"
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          <Upload className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {file ? `Ready to attach: ${file.name}` : prompt}
          </span>
        </span>
        {file && (
          <div className="flex items-center gap-1 shrink-0">
            {onRescan && !file.name.toLowerCase().endsWith(".pdf") && (
              <button
                type="button"
                disabled={isScanning}
                onClick={(e) => {
                  e.stopPropagation();
                  void onRescan();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-accent hover:bg-accent-faint cursor-pointer"
              >
                {isScanning ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>Re-scan</span>
              </button>
            )}
            {onClear && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                aria-label={clearLabel}
                className="p-1 rounded hover:bg-surface-neutral-100 text-content-neutral-500 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
