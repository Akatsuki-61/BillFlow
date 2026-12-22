"use client";
import { hasActiveModal } from "@/lib/overlay-focus";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import type {
  AiDownloadProgressEvent,
  AiExtractedInvoiceDraft,
  AiModelTier,
  AiOllamaCheckResult,
  AiOllamaConfigInput,
  AiStatus,
} from "@/types/ai";

interface AiCaptureContextValue {
  isOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  toggleDrawer: () => void;
  aiStatus: AiStatus | null;
  refreshStatus: () => Promise<void>;
  setTier: (tier: AiModelTier) => Promise<AiStatus | null>;
  checkOllama: (baseUrl?: string) => Promise<AiOllamaCheckResult | null>;
  configureOllama: (input: AiOllamaConfigInput) => Promise<AiStatus | null>;
  downloadEnhancedModel: () => Promise<AiStatus | null>;
  cancelDownload: () => Promise<AiStatus | null>;
  removeEnhancedModel: () => Promise<AiStatus | null>;
  pendingInvoiceDraft: AiExtractedInvoiceDraft | null;
  handoffToInvoice: (draft: AiExtractedInvoiceDraft) => void;
  consumePendingInvoiceDraft: () => AiExtractedInvoiceDraft | null;
  pendingQuoteDraft: AiExtractedInvoiceDraft | null;
  handoffToQuote: (draft: AiExtractedInvoiceDraft) => void;
  consumePendingQuoteDraft: () => AiExtractedInvoiceDraft | null;
}

const AiCaptureContext = createContext<AiCaptureContextValue | null>(null);
const AiDownloadProgressContext =
  createContext<AiDownloadProgressEvent | null>(null);

export function AiCaptureProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const isOpenRef = useRef(false);
  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);
  const [downloadEvent, setDownloadEvent] =
    useState<AiDownloadProgressEvent | null>(null);
  const lastDownloadStateRef = useRef<string | null>(null);
  const [pendingInvoiceDraft, setPendingInvoiceDraft] =
    useState<AiExtractedInvoiceDraft | null>(null);
  const pendingRef = useRef<AiExtractedInvoiceDraft | null>(null);
  const [pendingQuoteDraft, setPendingQuoteDraft] =
    useState<AiExtractedInvoiceDraft | null>(null);
  const pendingQuoteRef = useRef<AiExtractedInvoiceDraft | null>(null);

  const refreshStatus = useCallback(async () => {
    const api = window.billflow?.ai;
    if (!api) return;
    try {
      const next = await api.status();
      setAiStatus(next);
    } catch {
      // Ignore if workspace is locked
    }
  }, []);

  useEffect(() => {
    let active = true;
    void window.billflow?.ai
      ?.status?.()
      .then((next) => {
        if (active) setAiStatus(next);
      })
      .catch(() => {});

    const cleanupProgress = window.billflow?.ai?.onDownloadProgress?.(
      (event) => {
        if (!active) return;
        setDownloadEvent(event);
        const stateChanged = lastDownloadStateRef.current !== event.state;
        lastDownloadStateRef.current = event.state;
        const isTerminal =
          event.progress === 100 || event.state !== "downloading";
        if (stateChanged || isTerminal) {
          setAiStatus((prev) =>
            prev
              ? {
                  ...prev,
                  downloadState: event.state,
                  downloadProgress: event.progress,
                  downloadMessage: event.message,
                  lastError: event.error ?? null,
                }
              : prev,
          );
        }
        if (isTerminal) {
          void window.billflow?.ai
            ?.status?.()
            .then((next) => {
              if (active) setAiStatus(next);
            })
            .catch(() => {});
        }
      },
    );

    const handleLocked = () => {
      setIsOpen(false);
      pendingRef.current = null;
      setPendingInvoiceDraft(null);
      pendingQuoteRef.current = null;
      setPendingQuoteDraft(null);
    };
    const cleanupLock = window.billflow?.onWorkspaceLocked?.(handleLocked);

    return () => {
      active = false;
      cleanupProgress?.();
      cleanupLock?.();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (hasActiveModal() && !document.querySelector("dialog.smart-capture-sheet[open]"))) return;
      if (
        (event.metaKey || event.ctrlKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === "i"
      ) {
        event.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const openDrawer = useCallback(() => {
    setIsOpen(true);
    void refreshStatus();
  }, [refreshStatus]);

  const closeDrawer = useCallback(() => {
    setIsOpen(false);
  }, []);

  const toggleDrawer = useCallback(() => {
    const next = !isOpenRef.current;
    isOpenRef.current = next;
    setIsOpen(next);
    if (next) void refreshStatus();
  }, [refreshStatus]);

  const setTier = useCallback(async (tier: AiModelTier) => {
    const api = window.billflow?.ai;
    if (!api) return null;
    const updated = await api.setTier(tier);
    setAiStatus(updated);
    return updated;
  }, []);

  const checkOllama = useCallback(async (baseUrl?: string) => {
    const api = window.billflow?.ai;
    if (!api?.checkOllama) return null;
    return api.checkOllama(baseUrl);
  }, []);

  const configureOllama = useCallback(async (input: AiOllamaConfigInput) => {
    const api = window.billflow?.ai;
    if (!api?.configureOllama) return null;
    const updated = await api.configureOllama(input);
    setAiStatus(updated);
    return updated;
  }, []);

  const downloadEnhancedModel = useCallback(async () => {
    const api = window.billflow?.ai;
    if (!api) return null;
    const updated = await api.downloadEnhancedModel();
    setAiStatus(updated);
    return updated;
  }, []);

  const cancelDownload = useCallback(async () => {
    const api = window.billflow?.ai;
    if (!api) return null;
    const updated = await api.cancelDownload();
    setAiStatus(updated);
    return updated;
  }, []);

  const removeEnhancedModel = useCallback(async () => {
    const api = window.billflow?.ai;
    if (!api) return null;
    const updated = await api.removeEnhancedModel();
    setAiStatus(updated);
    setDownloadEvent(null);
    return updated;
  }, []);

  const handoffToInvoice = useCallback(
    (draft: AiExtractedInvoiceDraft) => {
      pendingRef.current = draft;
      setPendingInvoiceDraft(draft);
      setIsOpen(false);
      router.push("/invoices");
    },
    [router],
  );

  const consumePendingInvoiceDraft = useCallback(() => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPendingInvoiceDraft(null);
    return current;
  }, []);

  const handoffToQuote = useCallback(
    (draft: AiExtractedInvoiceDraft) => {
      pendingQuoteRef.current = draft;
      setPendingQuoteDraft(draft);
      setIsOpen(false);
      router.push("/invoices?view=quotes");
    },
    [router],
  );

  const consumePendingQuoteDraft = useCallback(() => {
    const current = pendingQuoteRef.current;
    pendingQuoteRef.current = null;
    setPendingQuoteDraft(null);
    return current;
  }, []);

  const value = useMemo<AiCaptureContextValue>(
    () => ({
      isOpen,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      aiStatus,
      refreshStatus,
      setTier,
      checkOllama,
      configureOllama,
      downloadEnhancedModel,
      cancelDownload,
      removeEnhancedModel,
      pendingInvoiceDraft,
      handoffToInvoice,
      consumePendingInvoiceDraft,
      pendingQuoteDraft,
      handoffToQuote,
      consumePendingQuoteDraft,
    }),
    [
      isOpen,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      aiStatus,
      refreshStatus,
      setTier,
      checkOllama,
      configureOllama,
      downloadEnhancedModel,
      cancelDownload,
      removeEnhancedModel,
      pendingInvoiceDraft,
      handoffToInvoice,
      consumePendingInvoiceDraft,
      pendingQuoteDraft,
      handoffToQuote,
      consumePendingQuoteDraft,
    ],
  );

  return (
    <AiCaptureContext.Provider value={value}>
      <AiDownloadProgressContext.Provider value={downloadEvent}>
        {children}
      </AiDownloadProgressContext.Provider>
    </AiCaptureContext.Provider>
  );
}

export function useAiCapture() {
  const ctx = useContext(AiCaptureContext);
  if (!ctx) {
    throw new Error("useAiCapture must be used within AiCaptureProvider");
  }
  return ctx;
}

export function useAiDownloadProgress(): AiDownloadProgressEvent | null {
  return useContext(AiDownloadProgressContext);
}
