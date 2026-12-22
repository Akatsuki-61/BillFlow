"use client";

import type { RefObject } from "react";
import {
  AlertTriangle,
  Image as ImageIcon,
  Loader2,
  Receipt,
  Sparkles,
} from "@/components/icons";
import { formatShortcut } from "@/lib/platform-shortcuts";

interface SmartCaptureInputPanelProps {
  isMac: boolean;
  isDragging: boolean;
  setIsDragging: (dragging: boolean) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  imagePreviewUrl: string | null;
  imageOcrDataUrl: string | null;
  autoInvertDark: boolean;
  wasDarkInverted: boolean;
  rawText: string;
  setRawText: (value: string) => void;
  hasContent: boolean;
  isAnalyzing: boolean;
  analyzeStep: string;
  error: string | null;
  showGuide: boolean;
  onLoadImageBlob: (file: File) => void | Promise<void>;
  onClearImage: () => void;
  onToggleDarkInvert: (checked: boolean) => void | Promise<void>;
  onClear: () => void;
  onAnalyze: () => void | Promise<void>;
}

export function SmartCaptureInputPanel({
  isMac,
  isDragging,
  setIsDragging,
  fileInputRef,
  textareaRef,
  imagePreviewUrl,
  imageOcrDataUrl,
  autoInvertDark,
  wasDarkInverted,
  rawText,
  setRawText,
  hasContent,
  isAnalyzing,
  analyzeStep,
  error,
  showGuide,
  onLoadImageBlob,
  onClearImage,
  onToggleDarkInvert,
  onClear,
  onAnalyze,
}: SmartCaptureInputPanelProps) {
  return (
    <>
      <div
        data-dragging={isDragging}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setIsDragging(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file && file.type.startsWith("image/")) {
            void onLoadImageBlob(file);
          }
        }}
        className="smart-capture-composer"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/bmp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onLoadImageBlob(file);
            e.target.value = "";
          }}
        />

        {imagePreviewUrl && (
          <div className="px-3 pt-4 space-y-2">
            <div className="relative rounded-xl overflow-hidden border border-line-neutral-200 bg-canvas max-h-44 flex items-center justify-center">
              <img
                src={imagePreviewUrl}
                alt="Pasted client screenshot"
                className="max-h-44 w-auto object-contain"
              />
              <button
                type="button"
                onClick={onClearImage}
                aria-label="Remove screenshot"
                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 text-white hover:bg-black flex items-center justify-center cursor-pointer"
              >
                <span className="text-sm leading-none" aria-hidden="true">×</span>
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-content-neutral-500">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoInvertDark}
                  onChange={(e) => void onToggleDarkInvert(e.target.checked)}
                  className="rounded cursor-pointer"
                />
                <span>Invert dark screenshot for OCR</span>
              </label>
              {wasDarkInverted && (
                <span className="text-accent font-medium">Inverted</span>
              )}
            </div>
          </div>
        )}

        <textarea
          ref={textareaRef}
          aria-label="Client message text or screenshot notes"
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              void onAnalyze();
            }
          }}
          placeholder={
            imagePreviewUrl
              ? "Add optional context or click Scan & extract..."
              : `Paste message text or press ${formatShortcut("Cmd+V", isMac)} with a screenshot...`
          }
          className="smart-capture-textarea"
        />

        <div className="smart-capture-toolbar">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="smart-capture-tool-btn"
              title="Attach or drop a screenshot (PNG, JPG, WebP)"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{imagePreviewUrl ? "Replace image" : "Screenshot"}</span>
              {!imagePreviewUrl && (
                <span className="smart-capture-kbd">
                  {formatShortcut("Cmd+V", isMac)}
                </span>
              )}
            </button>

            {hasContent && (
              <button
                type="button"
                onClick={onClear}
                className="smart-capture-tool-btn"
              >
                Clear
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isAnalyzing || !hasContent}
            onClick={() => void onAnalyze()}
            className="smart-capture-extract-btn"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{analyzeStep || "Analyzing…"}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{imageOcrDataUrl ? "Scan & extract" : "Extract"}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-line-rose-200 bg-surface-rose-50/80 px-3 py-2 text-[13px] text-content-rose-700 flex items-start gap-3"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-1" />
          <span>{error}</span>
        </div>
      )}

      {showGuide && (
        <div className="smart-capture-guide">
          <div className="smart-capture-guide-row">
            <ImageIcon className="w-4 h-4 smart-capture-guide-icon" />
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium text-content-neutral-900">
                Offline screenshot OCR
              </p>
              <p className="text-[13px] text-content-neutral-500 mt-1 leading-relaxed">
                Drop or paste any chat screenshot. Dark themes are
                automatically inverted for clean reading.
              </p>
            </div>
          </div>
          <div className="smart-capture-guide-row">
            <Receipt className="w-4 h-4 smart-capture-guide-icon" />
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium text-content-neutral-900">
                Client &amp; catalog matching
              </p>
              <p className="text-[13px] text-content-neutral-500 mt-1 leading-relaxed">
                Matches saved clients, extracts due dates and links, and
                suggests rates from your Service Catalog.
              </p>
            </div>
          </div>
          <div className="smart-capture-guide-row">
            <Sparkles className="w-4 h-4 smart-capture-guide-icon" />
            <div className="min-w-0">
              <p className="text-[13.5px] font-medium text-content-neutral-900">
                Intent-aware routing
              </p>
              <p className="text-[13px] text-content-neutral-500 mt-1 leading-relaxed">
                Detects whether to pre-fill a New Invoice, Proposal / Quote, or
                create Kanban Tasks directly.
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
