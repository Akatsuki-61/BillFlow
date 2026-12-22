"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { Plus } from "@/components/icons";
import { useToast, type ToastAction } from "@/context/ToastContext";
import {
  WIDGET_CATALOG,
  canPinToDashboard,
  DEFAULT_DASHBOARD_WIDGET_IDS,
  DEFAULT_ANALYTICS_WIDGET_IDS,
  ALL_ANALYTICS_WIDGET_IDS,
} from "@/lib/widgets/widgetDefinitions";
import { WidgetDisplaySize } from "@/types/widgets";
import {
  loadWidgetPreferences,
  getScopedWidgetStorageKeys,
} from "@/lib/widgets/widgetStorage";
import { rubberbandOffset } from "@/lib/motion";

export interface WidgetDragStartPayload {
  widgetId: string;
  source: "dashboard" | "analytics";
  element: HTMLElement;
  clientX: number;
  clientY: number;
}

interface WidgetContextType {
  dashboardWidgets: string[];
  analyticsWidgets: string[];
  widgetSizes: Record<string, WidgetDisplaySize>;
  isDashboardEditing: boolean;
  canUndo: boolean;
  undoDashboard: () => void;
  setIsDashboardEditing: (editing: boolean) => void;
  pinToDashboard: (id: string) => void;
  removeFromDashboard: (id: string) => void;
  toggleDashboard: (id: string) => void;
  isPinnedToDashboard: (id: string) => boolean;
  toggleAnalytics: (id: string) => void;
  showAllAnalytics: () => void;
  resetToDefaults: () => void;
  toggleWidgetSize: (id: string) => void;
  moveDashboardWidget: (fromIndex: number, toIndex: number) => void;
  moveDashboardWidgetById: (fromId: string, toId: string) => void;
  moveAnalyticsWidget: (fromId: string, toId: string) => void;
  showToast: (msg: string, action?: ToastAction) => void;
}

interface WidgetDragActionsType {
  setIsHomeDropOver: (over: boolean) => void;
  startWidgetDrag: (payload: WidgetDragStartPayload) => void;
  endWidgetDrag: () => void;
}

interface WidgetDragStateType extends WidgetDragActionsType {
  isDragging: boolean;
  draggedWidgetId: string | null;
  dragSource: "dashboard" | "analytics" | null;
  isHomeDropOver: boolean;
}

const WidgetContext = createContext<WidgetContextType | null>(null);
const WidgetDragActionsContext = createContext<WidgetDragActionsType | null>(
  null,
);
const WidgetDragStateContext = createContext<WidgetDragStateType | null>(null);

const subscribeToHydration = () => () => {};
const clientHydrationSnapshot = () => true;
const serverHydrationSnapshot = () => false;

function widgetTitle(id: string) {
  return WIDGET_CATALOG.find((w) => w.id === id)?.title ?? "Widget";
}

function moveItemById(prev: string[], fromId: string, toId: string): string[] {
  const fromIndex = prev.indexOf(fromId);
  const toIndex = prev.indexOf(toId);
  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return prev;
  const updated = [...prev];
  const [moved] = updated.splice(fromIndex, 1);
  updated.splice(toIndex, 0, moved);
  return updated;
}

export function WidgetProvider({ children }: { children: React.ReactNode }) {
  const { showToast: pushToast } = useToast();
  const [dashboardWidgets, setDashboardWidgets] = useState<string[]>(
    DEFAULT_DASHBOARD_WIDGET_IDS,
  );
  const [analyticsWidgets, setAnalyticsWidgets] = useState<string[]>(
    DEFAULT_ANALYTICS_WIDGET_IDS,
  );
  const [widgetSizes, setWidgetSizes] = useState<
    Record<string, WidgetDisplaySize>
  >({});
  const [isDashboardEditing, setIsDashboardEditing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [draggedWidgetId, setDraggedWidgetId] = useState<string | null>(null);
  const [dragSource, setDragSource] = useState<"dashboard" | "analytics" | null>(
    null,
  );
  const [isHomeDropOver, setIsHomeDropOver] = useState(false);

  const dragOverlayRef = useRef<HTMLDivElement | null>(null);
  const dragCloneHostRef = useRef<HTMLDivElement | null>(null);
  const dragBadgeRef = useRef<HTMLDivElement | null>(null);
  const dragMetricsRef = useRef<{
    width: number;
    height: number;
    offsetX: number;
    offsetY: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const isHomeDropOverRef = useRef(false);
  useEffect(() => {
    isHomeDropOverRef.current = isHomeDropOver;
  }, [isHomeDropOver]);

  const [dashboardHistory, setDashboardHistory] = useState<string[][]>([]);
  const [activeProfileScope, setActiveProfileScope] = useState("default");
  const [isInitialized, setIsInitialized] = useState(false);
  const dashboardWidgetsRef = useRef(dashboardWidgets);
  const analyticsWidgetsRef = useRef(analyticsWidgets);
  const dashboardHistoryRef = useRef(dashboardHistory);
  useEffect(() => {
    dashboardWidgetsRef.current = dashboardWidgets;
  }, [dashboardWidgets]);
  useEffect(() => {
    analyticsWidgetsRef.current = analyticsWidgets;
  }, [analyticsWidgets]);
  useEffect(() => {
    dashboardHistoryRef.current = dashboardHistory;
  }, [dashboardHistory]);

  const showToast = useCallback(
    (msg: string, action?: ToastAction) => {
      pushToast(msg, { type: "info", durationMs: 4500, action });
    },
    [pushToast],
  );

  const undoDashboard = useCallback(() => {
    const history = dashboardHistoryRef.current;
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    const nextHistory = history.slice(0, -1);
    dashboardHistoryRef.current = nextHistory;
    dashboardWidgetsRef.current = previous;
    setDashboardHistory(nextHistory);
    setDashboardWidgets(previous);
    showToast("Reverted dashboard change");
  }, [showToast]);

  const canUndo = dashboardHistory.length > 0;

  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    clientHydrationSnapshot,
    serverHydrationSnapshot,
  );

  useEffect(() => {
    if (!hydrated || isInitialized) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const saved = loadWidgetPreferences(localStorage, activeProfileScope);
        dashboardWidgetsRef.current = saved.dashboardWidgets;
        analyticsWidgetsRef.current = saved.analyticsWidgets;
        setDashboardWidgets(saved.dashboardWidgets);
        setAnalyticsWidgets(saved.analyticsWidgets);
        setWidgetSizes(saved.widgetSizes);
      } catch {
        // Fallback to defaults on error
      } finally {
        setIsInitialized(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, isInitialized, activeProfileScope]);

  useEffect(() => {
    const handleProfileSwitch = (event: Event) => {
      const nextScope =
        (event as CustomEvent<{ profileId?: string }>).detail?.profileId ||
        "default";
      setActiveProfileScope(nextScope);
      try {
        const saved = loadWidgetPreferences(localStorage, nextScope);
        dashboardWidgetsRef.current = saved.dashboardWidgets;
        analyticsWidgetsRef.current = saved.analyticsWidgets;
        dashboardHistoryRef.current = [];
        setDashboardWidgets(saved.dashboardWidgets);
        setAnalyticsWidgets(saved.analyticsWidgets);
        setWidgetSizes(saved.widgetSizes);
        setDashboardHistory([]);
      } catch {
        // Ignore read error
      }
    };
    window.addEventListener("billflow:profile-switched", handleProfileSwitch);
    return () =>
      window.removeEventListener(
        "billflow:profile-switched",
        handleProfileSwitch,
      );
  }, []);

  useEffect(() => {
    if (!isInitialized) return;
    try {
      const keys = getScopedWidgetStorageKeys(activeProfileScope);
      localStorage.setItem(keys.dashboard, JSON.stringify(dashboardWidgets));
      localStorage.setItem(keys.analytics, JSON.stringify(analyticsWidgets));
      localStorage.setItem(keys.sizes, JSON.stringify(widgetSizes));
    } catch {
      // Ignore write errors
    }
  }, [dashboardWidgets, analyticsWidgets, widgetSizes, isInitialized, activeProfileScope]);

  const pinToDashboard = useCallback(
    (id: string) => {
      if (!canPinToDashboard(id)) return;
      const title = widgetTitle(id);
      const prev = dashboardWidgetsRef.current;
      if (prev.includes(id)) {
        showToast(`"${title}" is already on your Dashboard`);
        return;
      }
      const next = [...prev, id];
      const nextHistory = [...dashboardHistoryRef.current.slice(-15), prev];
      dashboardHistoryRef.current = nextHistory;
      dashboardWidgetsRef.current = next;
      setDashboardHistory(nextHistory);
      setDashboardWidgets(next);
      showToast(`Added "${title}" to Dashboard`, {
        label: "Undo",
        onClick: undoDashboard,
      });
    },
    [showToast, undoDashboard],
  );

  const removeFromDashboard = useCallback(
    (id: string) => {
      const title = widgetTitle(id);
      const prev = dashboardWidgetsRef.current;
      if (!prev.includes(id)) return;
      const next = prev.filter((item) => item !== id);
      const nextHistory = [...dashboardHistoryRef.current.slice(-15), prev];
      dashboardHistoryRef.current = nextHistory;
      dashboardWidgetsRef.current = next;
      setDashboardHistory(nextHistory);
      setDashboardWidgets(next);
      showToast(`Removed "${title}" from Dashboard`, {
        label: "Undo",
        onClick: undoDashboard,
      });
    },
    [showToast, undoDashboard],
  );

  const toggleDashboard = useCallback(
    (id: string) => {
      if (dashboardWidgets.includes(id)) removeFromDashboard(id);
      else pinToDashboard(id);
    },
    [dashboardWidgets, pinToDashboard, removeFromDashboard],
  );

  const isPinnedToDashboard = useCallback(
    (id: string) => dashboardWidgets.includes(id),
    [dashboardWidgets],
  );

  const toggleAnalytics = useCallback(
    (id: string) => {
      const title = widgetTitle(id);
      const prev = analyticsWidgetsRef.current;
      const isVisible = prev.includes(id);
      const next = isVisible
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      analyticsWidgetsRef.current = next;
      setAnalyticsWidgets(next);
      showToast(
        isVisible
          ? `Hidden "${title}" from Analytics`
          : `Showing "${title}" in Analytics`,
      );
    },
    [showToast],
  );

  const showAllAnalytics = useCallback(() => {
    analyticsWidgetsRef.current = ALL_ANALYTICS_WIDGET_IDS;
    setAnalyticsWidgets(ALL_ANALYTICS_WIDGET_IDS);
    showToast(`All ${ALL_ANALYTICS_WIDGET_IDS.length} analytics widgets enabled`);
  }, [showToast]);

  const resetToDefaults = useCallback(() => {
    const prev = dashboardWidgetsRef.current;
    const nextHistory = [...dashboardHistoryRef.current.slice(-15), prev];
    dashboardHistoryRef.current = nextHistory;
    dashboardWidgetsRef.current = DEFAULT_DASHBOARD_WIDGET_IDS;
    analyticsWidgetsRef.current = DEFAULT_ANALYTICS_WIDGET_IDS;
    setDashboardHistory(nextHistory);
    setDashboardWidgets(DEFAULT_DASHBOARD_WIDGET_IDS);
    setAnalyticsWidgets(DEFAULT_ANALYTICS_WIDGET_IDS);
    setWidgetSizes({});
    showToast("Widgets reset to default arrangement", {
      label: "Undo",
      onClick: undoDashboard,
    });
  }, [showToast, undoDashboard]);

  const toggleWidgetSize = useCallback(
    (id: string) => {
      const next: WidgetDisplaySize =
        (widgetSizes[id] || "normal") === "compact" ? "normal" : "compact";
      setWidgetSizes((prev) => ({ ...prev, [id]: next }));
      const title = widgetTitle(id);
      showToast(
        next === "compact"
          ? `Resized "${title}" to Compact (Half)`
          : `Resized "${title}" to Standard`,
      );
    },
    [widgetSizes, showToast],
  );

  const moveDashboardWidget = useCallback(
    (fromIndex: number, toIndex: number) => {
      const prev = dashboardWidgetsRef.current;
      if (
        fromIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex < 0 ||
        toIndex >= prev.length ||
        fromIndex === toIndex
      ) {
        return;
      }
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      const nextHistory = [...dashboardHistoryRef.current.slice(-15), prev];
      dashboardHistoryRef.current = nextHistory;
      dashboardWidgetsRef.current = updated;
      setDashboardHistory(nextHistory);
      setDashboardWidgets(updated);
      showToast(`Moved "${widgetTitle(moved)}"`, {
        label: "Undo",
        onClick: undoDashboard,
      });
    },
    [showToast, undoDashboard],
  );

  const moveDashboardWidgetById = useCallback((fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    setDashboardWidgets((prev) => moveItemById(prev, fromId, toId));
  }, []);

  const moveAnalyticsWidget = useCallback((fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    setAnalyticsWidgets((prev) => moveItemById(prev, fromId, toId));
  }, []);

  const updateDragPreviewPosition = useCallback(
    (clientX: number, clientY: number) => {
      const overlay = dragOverlayRef.current;
      const metrics = dragMetricsRef.current;
      if (!overlay || !metrics || (clientX === 0 && clientY === 0)) return;

      metrics.lastX = clientX;
      metrics.lastY = clientY;

      const rawProgress = Math.max(0, Math.min(1, (260 - clientY) / 190));
      const eased = rawProgress * rawProgress * (3 - 2 * rawProgress);
      const overHome = isHomeDropOverRef.current;

      const baseScale = 0.92;
      const minScale = overHome ? 0.24 : 0.28;
      const scale = baseScale - eased * (baseScale - minScale);

      const anchorX =
        metrics.offsetX * scale * (1 - eased) + metrics.width * scale * 0.5 * eased;
      const anchorY = metrics.offsetY * scale * (1 - eased) - 14 * eased;

      const rawX = clientX - anchorX;
      const rawY = clientY - anchorY;
      const pad = 12;
      const maxX =
        typeof window !== "undefined"
          ? Math.max(pad, window.innerWidth - metrics.width * scale - pad)
          : rawX;
      const maxY =
        typeof window !== "undefined"
          ? Math.max(pad, window.innerHeight - metrics.height * scale - pad)
          : rawY;
      const clampEdge = (val: number, max: number) =>
        val < pad
          ? Math.round(pad + rubberbandOffset(val - pad, 140))
          : val > max
            ? Math.round(max + rubberbandOffset(val - max, 140))
            : Math.round(val);

      overlay.style.transform = `translate3d(${clampEdge(rawX, maxX)}px, ${clampEdge(rawY, maxY)}px, 0) scale(${scale.toFixed(4)})`;
      overlay.style.opacity = overHome ? "0.98" : eased > 0.2 ? "0.95" : "0.92";

      if (dragBadgeRef.current) {
        dragBadgeRef.current.style.opacity = eased > 0.25 || overHome ? "1" : "0";
        dragBadgeRef.current.style.transform = `translateX(-50%) scale(${(1 / scale).toFixed(3)})`;
      }
    },
    [],
  );

  const startWidgetDrag = useCallback(
    ({ widgetId, source, element, clientX, clientY }: WidgetDragStartPayload) => {
      const rect = element.getBoundingClientRect();
      const width = Math.max(220, Math.round(rect.width));
      const height = Math.max(120, Math.round(rect.height));
      dragMetricsRef.current = {
        width,
        height,
        offsetX: Math.max(24, Math.min(width - 24, clientX - rect.left)),
        offsetY: Math.max(20, Math.min(height - 20, clientY - rect.top)),
        lastX: clientX,
        lastY: clientY,
      };

      setDraggedWidgetId(widgetId);
      setDragSource(source);
      setIsDragging(true);

      requestAnimationFrame(() => {
        const host = dragCloneHostRef.current;
        const overlay = dragOverlayRef.current;
        if (!host || !overlay) return;
        host.innerHTML = "";
        const clone = element.cloneNode(true) as HTMLElement;
        clone.removeAttribute("draggable");
        clone.style.width = `${width}px`;
        clone.style.height = `${height}px`;
        clone.style.margin = "0";
        clone.style.pointerEvents = "none";

        const srcCanvases = element.querySelectorAll("canvas");
        const destCanvases = clone.querySelectorAll("canvas");
        srcCanvases.forEach((srcCanvas, idx) => {
          const destCanvas = destCanvases[idx];
          if (destCanvas && srcCanvas.width > 0 && srcCanvas.height > 0) {
            destCanvas.width = srcCanvas.width;
            destCanvas.height = srcCanvas.height;
            try {
              destCanvas.getContext("2d")?.drawImage(srcCanvas, 0, 0);
            } catch {
              // Ignore cross-origin canvas errors
            }
          }
        });

        host.appendChild(clone);
        overlay.style.width = `${width}px`;
        overlay.style.height = `${height}px`;
        updateDragPreviewPosition(clientX, clientY);
      });
    },
    [updateDragPreviewPosition],
  );

  const endWidgetDrag = useCallback(() => {
    setIsDragging(false);
    setDraggedWidgetId(null);
    setDragSource(null);
    setIsHomeDropOver(false);
    dragMetricsRef.current = null;
    if (dragCloneHostRef.current) dragCloneHostRef.current.innerHTML = "";
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const handleWindowDragOver = (e: DragEvent) => {
      e.preventDefault();
      updateDragPreviewPosition(e.clientX, e.clientY);
    };
    window.addEventListener("dragover", handleWindowDragOver, { passive: false });
    window.addEventListener("dragend", endWidgetDrag);
    window.addEventListener("drop", endWidgetDrag);
    return () => {
      window.removeEventListener("dragover", handleWindowDragOver);
      window.removeEventListener("dragend", endWidgetDrag);
      window.removeEventListener("drop", endWidgetDrag);
    };
  }, [isDragging, updateDragPreviewPosition, endWidgetDrag]);

  const draggedMeta = draggedWidgetId
    ? WIDGET_CATALOG.find((w) => w.id === draggedWidgetId)
    : null;

  const contextValue = useMemo<WidgetContextType>(
    () => ({
      dashboardWidgets,
      analyticsWidgets,
      widgetSizes,
      isDashboardEditing,
      canUndo,
      undoDashboard,
      setIsDashboardEditing,
      pinToDashboard,
      removeFromDashboard,
      toggleDashboard,
      isPinnedToDashboard,
      toggleAnalytics,
      showAllAnalytics,
      resetToDefaults,
      toggleWidgetSize,
      moveDashboardWidget,
      moveDashboardWidgetById,
      moveAnalyticsWidget,
      showToast,
    }),
    [
      dashboardWidgets,
      analyticsWidgets,
      widgetSizes,
      isDashboardEditing,
      canUndo,
      undoDashboard,
      pinToDashboard,
      removeFromDashboard,
      toggleDashboard,
      isPinnedToDashboard,
      toggleAnalytics,
      showAllAnalytics,
      resetToDefaults,
      toggleWidgetSize,
      moveDashboardWidget,
      moveDashboardWidgetById,
      moveAnalyticsWidget,
      showToast,
    ],
  );

  const dragActionsValue = useMemo<WidgetDragActionsType>(
    () => ({
      setIsHomeDropOver,
      startWidgetDrag,
      endWidgetDrag,
    }),
    [startWidgetDrag, endWidgetDrag],
  );

  const dragStateValue = useMemo<WidgetDragStateType>(
    () => ({
      isDragging,
      draggedWidgetId,
      dragSource,
      isHomeDropOver,
      setIsHomeDropOver,
      startWidgetDrag,
      endWidgetDrag,
    }),
    [
      isDragging,
      draggedWidgetId,
      dragSource,
      isHomeDropOver,
      startWidgetDrag,
      endWidgetDrag,
    ],
  );

  return (
    <WidgetContext.Provider value={contextValue}>
      <WidgetDragActionsContext.Provider value={dragActionsValue}>
        <WidgetDragStateContext.Provider value={dragStateValue}>
          {children}
        </WidgetDragStateContext.Provider>
      </WidgetDragActionsContext.Provider>
      {hydrated &&
        isDragging &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={dragOverlayRef}
            aria-hidden="true"
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              zIndex: 9998,
              pointerEvents: "none",
              transformOrigin: "0 0",
              willChange: "transform, opacity",
              transition: "opacity 120ms ease",
            }}
          >
            <div
              ref={dragBadgeRef}
              style={{
                position: "absolute",
                top: -14,
                left: "50%",
                transform: "translateX(-50%)",
                transformOrigin: "bottom center",
                opacity: 0,
                transition: "opacity 140ms ease",
                zIndex: 30,
              }}
              className={`${canPinToDashboard(draggedWidgetId) ? "inline-flex" : "hidden"} items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap shadow-lg border ${
                isHomeDropOver
                  ? "bg-accent-solid text-white border-white/40 ring-4 ring-accent/30"
                  : "bg-[#1c1c1f] text-white dark:bg-white dark:text-[#111115] border-white/15"
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {isHomeDropOver
                  ? `Release to Pin "${draggedMeta?.title || "Widget"}" to Home`
                  : "Drag to Home in Navbar to Pin"}
              </span>
            </div>
            <div
              ref={dragCloneHostRef}
              className={`rounded-[24px] overflow-hidden shadow-[0_28px_60px_-12px_rgba(0,0,0,0.45)] ring-2 transition-shadow ${
                isHomeDropOver ? "ring-accent-solid" : "ring-accent/60"
              }`}
            />
          </div>,
          document.body,
        )}
    </WidgetContext.Provider>
  );
}

export function useWidgetContext() {
  const ctx = useContext(WidgetContext);
  if (!ctx) {
    throw new Error("useWidgetContext must be used within a WidgetProvider");
  }
  return ctx;
}

export function useWidgetDragActions() {
  const ctx = useContext(WidgetDragActionsContext);
  if (!ctx) {
    throw new Error(
      "useWidgetDragActions must be used within a WidgetProvider",
    );
  }
  return ctx;
}

export function useWidgetDrag() {
  const ctx = useContext(WidgetDragStateContext);
  if (!ctx) {
    throw new Error("useWidgetDrag must be used within a WidgetProvider");
  }
  return ctx;
}
