"use client";

import { DEFAULT_INVOICE_DUE_DAYS } from "@/lib/invoice-terms";
import React, { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  ChevronUp,
  Cpu,
  Download,
  Loader2,
  Server,
  Settings,
  X,
  Zap,
} from "@/components/icons";
import {
  useAiCapture,
  useAiDownloadProgress,
} from "@/context/AiCaptureContext";
import { useProfiles } from "@/context/ProfileContext";
import { useToast } from "@/context/ToastContext";
import { useData } from "@/lib/data/DataProvider";
import { preprocessScreenshotForOcr } from "@/lib/image-preprocess";
import { useIsMac } from "@/lib/platform-shortcuts";
import { localDateKey } from "@/lib/visual-metrics";
import type {
  AiCaptureActivity,
  AiCaptureIntent,
  AiExtractedDeliverable,
  AiExtractedInvoiceDraft,
  AiModelTier,
} from "@/types/ai";
import type { CatalogItem, ClientWithStats } from "@/types/billing";
import { SmartCaptureInputPanel } from "./SmartCaptureInputPanel";
import { SmartCaptureReviewPanel } from "./SmartCaptureReviewPanel";
import "./smart-capture.css";

function sendCaptureActivity(event: AiCaptureActivity) {
    void window.billflow?.ai?.captureActivity?.(event).catch(() => {});
}

export function SmartCaptureDrawer() {
  const router = useRouter();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const engineMenuRef = useRef<HTMLDivElement>(null);
  const clientPickerRef = useRef<HTMLDivElement>(null);
  const catalogPickerRef = useRef<HTMLDivElement>(null);

  const {
    isOpen,
    closeDrawer,
    aiStatus,
    setTier,
    downloadEnhancedModel,
    handoffToInvoice,
    handoffToQuote,
  } = useAiCapture();
  const downloadEvent = useAiDownloadProgress();
  const {
    isElectron,
    workflow,
    activeCurrency,
    settings,
    clients,
    catalogItems,
  } = useData();
  const { activeProfile } = useProfiles();
  const { showToast } = useToast();
  const isMac = useIsMac();

  const [engineMenuOpen, setEngineMenuOpen] = useState(false);
  const [isSwitchingEngine, setIsSwitchingEngine] = useState(false);

  const [rawText, setRawText] = useState("");
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageOcrDataUrl, setImageOcrDataUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<Blob | null>(null);
  const [wasDarkInverted, setWasDarkInverted] = useState(false);
  const [autoInvertDark, setAutoInvertDark] = useState(true);
  const [isDragging, setIsDragging] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeStep, setAnalyzeStep] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<AiExtractedInvoiceDraft | null>(null);
  const [editableItems, setEditableItems] = useState<AiExtractedDeliverable[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [clientInput, setClientInput] = useState("");
  const [dueDateInput, setDueDateInput] = useState("");
  const [clientMenuOpen, setClientMenuOpen] = useState(false);
  const [catalogPickerItemId, setCatalogPickerItemId] = useState<string | null>(
    null,
  );
  const [targetDestination, setTargetDestination] =
    useState<AiCaptureIntent>("invoice");
  const [isCreatingTasks, setIsCreatingTasks] = useState(false);

  const activeClients = clients.filter((c) => !c.archivedAt);

  const captureWasOpen = useRef(false);
  const lastInteraction = useRef(0);
  const hasDraft = Boolean(rawText.trim() || imageFile || imageOcrDataUrl || result || isAnalyzing || isCreatingTasks);
  const hasDraftRef = useRef(hasDraft);
  useEffect(() => {
    hasDraftRef.current = hasDraft;
  }, [hasDraft]);
  const sendCaptureClose = useEffectEvent(() => {
    sendCaptureActivity(hasDraftRef.current ? "close-draft" : "close-empty");
  });
  useEffect(() => {
    if (captureWasOpen.current && !isOpen) sendCaptureClose();
    captureWasOpen.current = isOpen;
  }, [isOpen]);
  useEffect(() => {
    return () => {
      if (captureWasOpen.current) {
        captureWasOpen.current = false;
        sendCaptureActivity(hasDraftRef.current ? "close-draft" : "close-empty");
      }
    };
  }, []);
  useEffect(() => {
    if (isOpen && aiStatus?.activeTier === "enhanced") {
      lastInteraction.current = Date.now();
      sendCaptureActivity("open");
    }
  }, [isOpen, aiStatus?.activeTier]);

  const noteCaptureInteraction = () => {
    if (!isOpen || aiStatus?.activeTier !== "enhanced") return;
    const now = Date.now();
    if (now - lastInteraction.current < 1000) return;
    lastInteraction.current = now;
    sendCaptureActivity("interact");
  };


  // Sync native <dialog> showModal() / close() with React state
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      const timer = setTimeout(() => textareaRef.current?.focus(), 40);
      return () => clearTimeout(timer);
    }
    if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const loadImageBlob = useCallback(
    async (blob: Blob, invertDark = autoInvertDark) => {
      setError(null);
      try {
        const processed = await preprocessScreenshotForOcr(blob, {
          autoInvertDark: invertDark,
        });
        setImageFile(blob);
        setImagePreviewUrl(processed.previewUrl);
        setImageOcrDataUrl(processed.dataUrl);
        setWasDarkInverted(processed.wasInverted);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not read screenshot image.",
        );
      }
    },
    [autoInvertDark],
  );

  const handleToggleDarkInvert = async (checked: boolean) => {
    setAutoInvertDark(checked);
    if (imageFile) {
      await loadImageBlob(imageFile, checked);
    }
  };

  // Global clipboard paste handler while sheet is open
  useEffect(() => {
    if (!isOpen) return;
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            event.preventDefault();
            void loadImageBlob(blob);
            return;
          }
        }
      }
      const activeTag = (document.activeElement?.tagName || "").toLowerCase();
      if (activeTag !== "textarea" && activeTag !== "input") {
        const pastedText = event.clipboardData?.getData("text/plain");
        if (pastedText && pastedText.trim()) {
          event.preventDefault();
          setRawText((prev) => (prev ? `${prev}\n${pastedText}` : pastedText));
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [isOpen, loadImageBlob]);

  const handleClear = () => {
    setRawText("");
    setImagePreviewUrl(null);
    setImageOcrDataUrl(null);
    setImageFile(null);
    setWasDarkInverted(false);
    setResult(null);
    setEditableItems([]);
    setSelectedClientId(null);
    setClientInput("");
    setDueDateInput("");
    setClientMenuOpen(false);
    setCatalogPickerItemId(null);
    setError(null);
    textareaRef.current?.focus();
  };

  const handleClearImage = () => {
    setImagePreviewUrl(null);
    setImageOcrDataUrl(null);
    setImageFile(null);
    setWasDarkInverted(false);
  };

  // Close inline popovers (engine switcher, client picker, catalog picker) on outside click
  useEffect(() => {
    if (!isOpen || (!engineMenuOpen && !clientMenuOpen && !catalogPickerItemId)) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        engineMenuOpen &&
        engineMenuRef.current &&
        !engineMenuRef.current.contains(target)
      ) {
        setEngineMenuOpen(false);
      }
      if (
        clientMenuOpen &&
        clientPickerRef.current &&
        !clientPickerRef.current.contains(target)
      ) {
        setClientMenuOpen(false);
      }
      if (
        catalogPickerItemId &&
        catalogPickerRef.current &&
        !catalogPickerRef.current.contains(target)
      ) {
        setCatalogPickerItemId(null);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [isOpen, engineMenuOpen, clientMenuOpen, catalogPickerItemId]);

  const handleSelectEngine = async (tier: AiModelTier) => {
    if (!isElectron) {
      setError("Local AI engine selection requires the BillFlow desktop app.");
      setEngineMenuOpen(false);
      return;
    }

    if (tier === "enhanced" && !aiStatus?.enhancedModelDownloaded) {
      if (
        aiStatus?.downloadState === "downloading" ||
        downloadEvent?.state === "downloading"
      ) {
        return;
      }
      setIsSwitchingEngine(true);
      setError(null);
      try {
        const updated = await downloadEnhancedModel();
        if (updated?.enhancedModelDownloaded) {
          showToast("Enhanced Offline AI pack downloaded and enabled.");
          setEngineMenuOpen(false);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not download the Enhanced Offline AI pack.",
        );
      } finally {
        setIsSwitchingEngine(false);
      }
      return;
    }

    if (tier === "ollama" && !aiStatus?.ollamaModel) {
      setEngineMenuOpen(false);
      closeDrawer();
      router.push("/settings?tab=ai");
      return;
    }

    if (tier === (aiStatus?.activeTier ?? "standard")) {
      setEngineMenuOpen(false);
      return;
    }

    setIsSwitchingEngine(true);
    setError(null);
    try {
      await setTier(tier);
      setEngineMenuOpen(false);
      const label =
        tier === "enhanced"
          ? "Enhanced Offline AI"
          : tier === "ollama"
            ? `Local Ollama (${aiStatus?.ollamaModel || "model"})`
            : "Standard Offline AI";
      showToast(`Switched Smart Capture to ${label}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not switch AI engine.",
      );
    } finally {
      setIsSwitchingEngine(false);
    }
  };

  const handleAnalyze = async () => {
    if (!isElectron || !window.billflow?.ai) {
      setError("Local AI capture requires the BillFlow desktop application.");
      return;
    }
    if (!imageOcrDataUrl && !rawText.trim()) {
      setError("Paste a screenshot or client message first.");
      return;
    }

    setError(null);
    setIsAnalyzing(true);
    setAnalyzeStep(
      imageOcrDataUrl
        ? "Reading screenshot…"
        : aiStatus?.activeTier === "ollama"
          ? "Analyzing with Local Ollama…"
          : aiStatus?.activeTier === "enhanced"
            ? "Analyzing with Enhanced AI…"
            : "Extracting details…",
    );

    try {
      const extracted = await window.billflow.ai.extractInvoice({
        ...(rawText.trim() ? { text: rawText.trim() } : {}),
        ...(imageOcrDataUrl
          ? { imageBase64: imageOcrDataUrl, imageMimeType: "image/png" }
          : {}),
      });
      setResult(extracted);
      setTargetDestination(extracted.detectedIntent || "invoice");
      setEditableItems(extracted.items.map((item) => ({ ...item })));
      setSelectedClientId(extracted.matchedClientId ?? null);
      setClientInput(
        extracted.matchedClientName || extracted.suggestedClient?.name || "",
      );
      setDueDateInput(extracted.dueDate || "");
      setClientMenuOpen(false);
      setCatalogPickerItemId(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not analyze this message. Try clearer text or another screenshot.",
      );
    } finally {
      setIsAnalyzing(false);
      setAnalyzeStep("");
    }
  };

  const buildCuratedItems = (): AiExtractedDeliverable[] =>
    editableItems
      .filter((item) => item.description.trim().length > 0)
      .map((item) => ({
        id: item.id,
        description: item.description.trim(),
        quantity: Math.max(1, item.quantity || 1),
        unitPrice: item.unitPrice,
        priceSource: item.priceSource,
        catalogId: item.catalogId,
        catalogTitle: item.catalogTitle,
        catalogMatchScore: item.catalogMatchScore,
        confidence: item.confidence,
      }));

  const handleSelectSavedClient = (client: ClientWithStats) => {
    setSelectedClientId(client.id);
    setClientInput(client.name);
    setClientMenuOpen(false);
  };

  const handleClientInputChange = (value: string) => {
    setClientInput(value);
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) {
      setSelectedClientId(null);
      return;
    }
    const exactMatch = activeClients.find(
      (c) => c.name.trim().toLowerCase() === trimmed,
    );
    setSelectedClientId(exactMatch ? exactMatch.id : null);
  };

  const handlePickCatalogItemForRow = (rowId: string, cat: CatalogItem) => {
    const formattedPrice =
      cat.priceCents > 0 ? (cat.priceCents / 100).toFixed(2) : cat.price || null;
    handleUpdateItem(rowId, {
      description: cat.title,
      unitPrice: formattedPrice,
      priceSource: "catalog",
      catalogId: cat.id,
      catalogTitle: cat.title,
      catalogMatchScore: 1,
    });
    setCatalogPickerItemId(null);
  };

  const handleDispatchAction = async () => {
    if (!result) return;
    const chosenItems = buildCuratedItems();
    const trimmedClient = clientInput.trim();
    const matchedClientRecord =
      (selectedClientId
        ? activeClients.find((c) => c.id === selectedClientId)
        : undefined) ??
      (trimmedClient
        ? activeClients.find(
            (c) => c.name.trim().toLowerCase() === trimmedClient.toLowerCase(),
          )
        : undefined);

    const resolvedDueDate = dueDateInput.trim() || null;
    const curatedDraft: AiExtractedInvoiceDraft = {
      ...result,
      matchedClientId: matchedClientRecord?.id ?? null,
      matchedClientName: matchedClientRecord?.name ?? null,
      suggestedClient: matchedClientRecord
        ? null
        : trimmedClient
          ? {
              ...(result.suggestedClient ?? {}),
              name: trimmedClient,
            }
          : null,
      currency:
        result.currency ??
        matchedClientRecord?.currency ??
        settings?.defaultCurrency ??
        activeCurrency ??
        null,
      dueDate: resolvedDueDate,
      deliveryUrl: result.deliveryUrl ?? matchedClientRecord?.driveUrl ?? null,
      items: chosenItems,
    };

    if (targetDestination === "invoice") {
      handleClear();
      handoffToInvoice(curatedDraft);
      return;
    }

    if (targetDestination === "quote") {
      handleClear();
      handoffToQuote(curatedDraft);
      return;
    }

    if (chosenItems.length === 0) {
      setError("Add at least one deliverable to send to the Kanban board.");
      return;
    }
    setIsCreatingTasks(true);
    setError(null);
    try {
      const due = new Date();
      due.setDate(due.getDate() + (settings?.defaultDueDays ?? DEFAULT_INVOICE_DUE_DAYS));
      const dueDate = curatedDraft.dueDate || localDateKey(due);
      const currency =
        curatedDraft.currency ||
        settings?.defaultCurrency ||
        activeCurrency ||
        "USD";
      const ownerName = activeProfile?.name || "You";
      const assignee = {
        name: ownerName,
        avatarLetter: ownerName.slice(0, 1).toUpperCase() || "B",
        bgColor: "bg-indigo-100",
        textColor: "text-indigo-700",
      };

      for (const item of chosenItems) {
        await workflow.tasks.create({
          id: `task-${crypto.randomUUID().slice(0, 8)}`,
          title: item.description.slice(0, 140),
          description: result.notes || result.cleanedText.slice(0, 300),
          status: "todo",
          priority: "medium",
          category: "Development",
          assignee,
          dueDate,
          currency,
          ...(curatedDraft.matchedClientId
            ? { clientId: curatedDraft.matchedClientId }
            : {}),
          ...(curatedDraft.matchedClientName ||
          curatedDraft.suggestedClient?.name
            ? {
                clientName:
                  curatedDraft.matchedClientName ||
                  curatedDraft.suggestedClient?.name,
              }
            : {}),
          ...(curatedDraft.deliveryUrl
            ? { deliveryUrl: curatedDraft.deliveryUrl }
            : {}),
          subtasks: [],
        });
      }

      showToast(
        `Added ${chosenItems.length} task${chosenItems.length === 1 ? "" : "s"} to your Kanban board.`,
      );
      handleClear();
      closeDrawer();
      router.push("/tasks");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not create tasks on the board.",
      );
    } finally {
      setIsCreatingTasks(false);
    }
  };

  const handleUpdateItem = (
    id: string,
    patch: Partial<AiExtractedDeliverable>,
  ) => {
    setEditableItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const handleAddBlankItem = () => {
    setEditableItems((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        description: "",
        quantity: 1,
        unitPrice: null,
        priceSource: null,
        catalogId: null,
        catalogTitle: null,
        catalogMatchScore: null,
        confidence: 1,
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    setEditableItems((prev) => prev.filter((item) => item.id !== id));
    if (catalogPickerItemId === id) {
      setCatalogPickerItemId(null);
    }
  };

  const hasContent = Boolean(rawText.trim() || imageOcrDataUrl);
  const activeDeliverables = editableItems.filter(
    (item) => item.description.trim().length > 0,
  );
  const selectedCount = activeDeliverables.length;
  const hasCatalogMatch = editableItems.some(
    (item) => Boolean(item.catalogId || item.priceSource === "catalog"),
  );
  const selectedSavedClient = selectedClientId
    ? activeClients.find((c) => c.id === selectedClientId) ?? null
    : null;
  const effectiveCurrency =
    result?.currency ||
    selectedSavedClient?.currency ||
    settings?.defaultCurrency ||
    activeCurrency ||
    "USD";
  const estimatedSubtotal = activeDeliverables.reduce((sum, item) => {
    const price = item.unitPrice ? Number.parseFloat(item.unitPrice) : Number.NaN;
    if (!Number.isFinite(price) || price <= 0) return sum;
    return sum + price * Math.max(1, item.quantity || 1);
  }, 0);
  const formattedEstimatedSubtotal =
    estimatedSubtotal > 0
      ? new Intl.NumberFormat(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(estimatedSubtotal)
      : null;
  const activeTier: AiModelTier = aiStatus?.activeTier ?? "standard";
  const isDownloadingEnhanced =
    aiStatus?.downloadState === "downloading" ||
    downloadEvent?.state === "downloading";
  const downloadProgress =
    downloadEvent?.state === "downloading"
      ? downloadEvent.progress
      : (aiStatus?.downloadProgress ?? 0);
  const expectedEnhancedMb = Math.round(
    (aiStatus?.enhancedModelExpectedBytes ?? 282_621_541) / (1024 * 1024),
  );
  const activeEngineLabel =
    activeTier === "ollama"
      ? aiStatus?.ollamaModel
        ? `Ollama · ${aiStatus.ollamaModel}`
        : "Local Ollama"
      : activeTier === "enhanced"
        ? "Enhanced Offline AI"
        : "Standard Offline AI";

  const dialogProps = {
    closedby: "closerequest",
  } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="smart-capture-sheet app-no-drag"
      onKeyDownCapture={noteCaptureInteraction}
      onPointerDownCapture={noteCaptureInteraction}
      onInputCapture={noteCaptureInteraction}
      onScrollCapture={noteCaptureInteraction}
      onDropCapture={noteCaptureInteraction}
      onPasteCapture={noteCaptureInteraction}
      onCancel={(e) => {
        if (engineMenuOpen || clientMenuOpen || catalogPickerItemId) {
          e.preventDefault();
          setEngineMenuOpen(false);
          setClientMenuOpen(false);
          setCatalogPickerItemId(null);
        }
      }}
      onClose={() => {
        setEngineMenuOpen(false);
        setClientMenuOpen(false);
        setCatalogPickerItemId(null);
        if (dialogRef.current) dialogRef.current.returnValue = "";
        if (isOpen) closeDrawer();
      }}
      {...dialogProps}
    >
      {/* Clean Editorial Header */}
      <header className="smart-capture-header">
          <div className="min-w-0">
            <h2 id={titleId} className="smart-capture-title">
              Smart Capture
            </h2>
            <p className="smart-capture-subtitle">
              Drop a screenshot or paste a client message.
            </p>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close Smart Capture"
            className="smart-capture-close"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Scrollable Sheet Body */}
        <div className="smart-capture-body">
          <SmartCaptureInputPanel
            isMac={isMac}
            isDragging={isDragging}
            setIsDragging={setIsDragging}
            fileInputRef={fileInputRef}
            textareaRef={textareaRef}
            imagePreviewUrl={imagePreviewUrl}
            imageOcrDataUrl={imageOcrDataUrl}
            autoInvertDark={autoInvertDark}
            wasDarkInverted={wasDarkInverted}
            rawText={rawText}
            setRawText={setRawText}
            hasContent={hasContent}
            isAnalyzing={isAnalyzing}
            analyzeStep={analyzeStep}
            error={error}
            showGuide={!result && !isAnalyzing}
            onLoadImageBlob={loadImageBlob}
            onClearImage={handleClearImage}
            onToggleDarkInvert={handleToggleDarkInvert}
            onClear={handleClear}
            onAnalyze={handleAnalyze}
          />

          {result && (
            <SmartCaptureReviewPanel
              result={result}
              hasCatalogMatch={hasCatalogMatch}
              targetDestination={targetDestination}
              setTargetDestination={setTargetDestination}
              clientPickerRef={clientPickerRef}
              catalogPickerRef={catalogPickerRef}
              selectedSavedClient={selectedSavedClient}
              clientInput={clientInput}
              onClientInputChange={handleClientInputChange}
              activeClients={activeClients}
              selectedClientId={selectedClientId}
              clientMenuOpen={clientMenuOpen}
              setClientMenuOpen={setClientMenuOpen}
              onSelectSavedClient={handleSelectSavedClient}
              dueDateInput={dueDateInput}
              setDueDateInput={setDueDateInput}
              effectiveCurrency={effectiveCurrency}
              selectedCount={selectedCount}
              editableItems={editableItems}
              catalogItems={catalogItems}
              catalogPickerItemId={catalogPickerItemId}
              setCatalogPickerItemId={setCatalogPickerItemId}
              onAddBlankItem={handleAddBlankItem}
              onUpdateItem={handleUpdateItem}
              onRemoveItem={handleRemoveItem}
              onPickCatalogItemForRow={handlePickCatalogItemForRow}
              formattedEstimatedSubtotal={formattedEstimatedSubtotal}
            />
          )}
        </div>

        {/* Minimal Footer with In-Place AI Engine Switcher */}
        <footer className="smart-capture-footer">
          <div ref={engineMenuRef} className="smart-capture-engine-switcher">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={engineMenuOpen}
              aria-label="Switch Smart Capture AI engine"
              disabled={isSwitchingEngine && !isDownloadingEnhanced}
              onClick={() => setEngineMenuOpen((prev) => !prev)}
              className="smart-capture-engine-trigger"
            >
              {isDownloadingEnhanced || isSwitchingEngine ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-accent shrink-0" />
              ) : activeTier === "ollama" ? (
                <Server className="w-3.5 h-3.5 text-accent shrink-0" />
              ) : activeTier === "enhanced" ? (
                <Cpu className="w-3.5 h-3.5 text-accent shrink-0" />
              ) : (
                <Zap className="w-3.5 h-3.5 text-accent shrink-0" />
              )}
              <span className="truncate max-w-[180px]">
                {isDownloadingEnhanced
                  ? `Downloading Enhanced (${downloadProgress}%)…`
                  : activeEngineLabel}
              </span>
              <ChevronUp
                className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                  engineMenuOpen ? "" : ""
                }`}
              />
            </button>

            {engineMenuOpen && (
              <div
                role="listbox"
                aria-label="Select AI engine"
                className="smart-capture-engine-popover"
              >
                <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-content-neutral-400">
                  Local AI Engine
                </div>

                <button
                  type="button"
                  role="option"
                  aria-selected={activeTier === "standard"}
                  onClick={() => void handleSelectEngine("standard")}
                  className="smart-capture-engine-option"
                >
                  <Zap className="w-4 h-4 text-accent shrink-0 mt-1" />
                  <div className="min-w-0 flex-1 text-left">
                    <div className="text-[12.5px] font-medium text-content-neutral-900">
                      Standard Offline AI
                    </div>
                    <div className="text-[11px] text-content-neutral-500">
                      Built-in MiniLM · Instant
                    </div>
                  </div>
                  {activeTier === "standard" && (
                    <Check className="w-4 h-4 text-accent shrink-0 mt-1" />
                  )}
                </button>

                <button
                  type="button"
                  role="option"
                  aria-selected={activeTier === "enhanced"}
                  onClick={() => void handleSelectEngine("enhanced")}
                  className="smart-capture-engine-option"
                >
                  {isDownloadingEnhanced ? (
                    <Loader2 className="w-4 h-4 text-accent animate-spin shrink-0 mt-1" />
                  ) : aiStatus?.enhancedModelDownloaded ? (
                    <Cpu className="w-4 h-4 text-accent shrink-0 mt-1" />
                  ) : (
                    <Download className="w-4 h-4 text-content-neutral-500 shrink-0 mt-1" />
                  )}
                  <div className="min-w-0 flex-1 text-left">
                    <div className="text-[12.5px] font-medium text-content-neutral-900">
                      Enhanced Offline AI
                    </div>
                    <div className="text-[11px] text-content-neutral-500">
                      {isDownloadingEnhanced
                        ? `Downloading pack (${downloadProgress}%)…`
                        : aiStatus?.enhancedModelDownloaded
                          ? "BGE-Base + DeBERTa NLI · High precision"
                          : `Click to download (~${expectedEnhancedMb} MB) & enable`}
                    </div>
                    {isDownloadingEnhanced && (
                      <div className="mt-1 h-1.5 w-full rounded-full bg-surface-neutral-200 overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full transition-[width] duration-200"
                          style={{ width: `${Math.max(4, downloadProgress)}%` }}
                        />
                      </div>
                    )}
                  </div>
                  {activeTier === "enhanced" && (
                    <Check className="w-4 h-4 text-accent shrink-0 mt-1" />
                  )}
                </button>

                <button
                  type="button"
                  role="option"
                  aria-selected={activeTier === "ollama"}
                  onClick={() => void handleSelectEngine("ollama")}
                  className="smart-capture-engine-option"
                >
                  <Server className="w-4 h-4 text-content-neutral-500 shrink-0 mt-1" />
                  <div className="min-w-0 flex-1 text-left">
                    <div className="text-[12.5px] font-medium text-content-neutral-900">
                      Local Ollama
                    </div>
                    <div className="text-[11px] text-content-neutral-500 truncate">
                      {aiStatus?.ollamaModel
                        ? `${aiStatus.ollamaModel} · 127.0.0.1`
                        : "Set up local Ollama in Settings"}
                    </div>
                  </div>
                  {activeTier === "ollama" && (
                    <Check className="w-4 h-4 text-accent shrink-0 mt-1" />
                  )}
                </button>

                <div className="mt-1 pt-1 border-t border-line-neutral-200">
                  <Link
                    href="/settings?tab=ai"
                    onClick={() => {
                      setEngineMenuOpen(false);
                      closeDrawer();
                    }}
                    className="smart-capture-engine-settings"
                  >
                    <Settings className="w-3.5 h-3.5 shrink-0" />
                    <span>Manage AI models in Settings…</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {result && (
            <button
              type="button"
              disabled={isCreatingTasks}
              onClick={() => void handleDispatchAction()}
              className="smart-capture-cta"
            >
              {isCreatingTasks ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Adding tasks…</span>
                </>
              ) : targetDestination === "quote" ? (
                <>
                  <span>Create proposal</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              ) : targetDestination === "tasks" ? (
                <>
                  <span>
                    Add {selectedCount || 1} task
                    {selectedCount === 1 ? "" : "s"}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  <span>Create invoice</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </footer>
    </dialog>
  );
}
