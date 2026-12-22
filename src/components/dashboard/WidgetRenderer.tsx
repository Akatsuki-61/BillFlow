"use client";

import React, { useId, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Maximize2,
  Minimize2,
  X,
} from "@/components/icons";
import { ReportingGuard } from "@/context/ReportingContext";
import { useWidgetDragActions } from "@/context/WidgetContext";
import { DashboardPeriod } from "@/types/dashboard";
import { WidgetDisplaySize } from "@/types/widgets";
import "../analytics/analytics.css";
import { useDashboardMetrics } from "./DashboardMetricsContext";
import { LedgerWidget } from "./LedgerWidget";
import { renderChartWidget } from "./widgets/ChartWidgets";
import { renderFinancialWidget } from "./widgets/FinancialWidgets";
import { renderOperationsWidget } from "./widgets/OperationsWidgets";

let sharedTransparentDragCanvas: HTMLCanvasElement | null = null;
function getTransparentDragCanvas(): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  if (!sharedTransparentDragCanvas) {
    sharedTransparentDragCanvas = document.createElement("canvas");
    sharedTransparentDragCanvas.width = 1;
    sharedTransparentDragCanvas.height = 1;
  }
  return sharedTransparentDragCanvas;
}

interface WidgetRendererProps {
  widgetId: string;
  source: "dashboard" | "analytics";
  period?: DashboardPeriod;
  displaySize?: WidgetDisplaySize;
  isDraggable?: boolean;
  isEditing?: boolean;
  isBeingDragged?: boolean;
  onToggleSize?: () => void;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  onRemove?: () => void;
  onContextMenu?: (e: React.MouseEvent, widgetId: string) => void;
  onNavigateToInvoice?: (id: string) => void;
}

function WidgetContent({
  widgetId,
  source,
  period = "quarter",
  displaySize = "normal",
  isDraggable = false,
  isEditing = false,
  isBeingDragged = false,
  onToggleSize,
  onMoveLeft,
  onMoveRight,
  onRemove,
  onContextMenu,
  onNavigateToInvoice,
}: WidgetRendererProps) {
  const router = useRouter();
  const svgUid = useId().replaceAll(":", "");
  const metrics = useDashboardMetrics(period);
  const { startWidgetDrag, endWidgetDrag } = useWidgetDragActions();

  const displayInvoices = useMemo(
    () => metrics.filteredInvoices.slice(0, displaySize === "compact" ? 2 : 4),
    [metrics.filteredInvoices, displaySize],
  );

  const isCompact = displaySize === "compact";
  const isDashboard = source === "dashboard";
  const onNavigate = (href: string) => router.push(href);

  const renderContent = () => {
    const financial = renderFinancialWidget({
      widgetId,
      metrics,
      isCompact,
      isDashboard,
      onNavigate,
      onRemove,
    });
    if (financial !== undefined) return financial;

    const operations = renderOperationsWidget({
      widgetId,
      metrics,
      displayInvoices,
      isCompact,
      onNavigate,
      onNavigateToInvoice,
    });
    if (operations !== undefined) return operations;

    const chart = renderChartWidget({
      widgetId,
      svgUid,
      metrics,
      isCompact,
      isDashboard,
      onNavigate,
      onRemove,
    });
    return chart ?? null;
  };

  return (
    <div
      data-size={isDashboard ? displaySize : undefined}
      draggable={isDraggable}
      onDragStart={(e) => {
        if (!isDraggable) return;
        e.dataTransfer.clearData();
        e.dataTransfer.setData("text/plain", widgetId);
        e.dataTransfer.effectAllowed = "copyMove";
        const emptyCanvas = getTransparentDragCanvas();
        if (emptyCanvas) {
          e.dataTransfer.setDragImage(emptyCanvas, 0, 0);
        }
        startWidgetDrag({
          widgetId,
          source,
          element: e.currentTarget,
          clientX: e.clientX,
          clientY: e.clientY,
        });
      }}
      onDragEnd={() => {
        endWidgetDrag();
      }}
      onContextMenu={(e) => {
        if (onContextMenu) {
          e.preventDefault();
          onContextMenu(e, widgetId);
        }
      }}
      className={`${isDashboard ? "dashboard-widget " : ""}group relative h-full transition-[opacity,box-shadow,translate] duration-200 ${
        isDraggable
          ? "cursor-grab active:cursor-grabbing hover:-translate-y-0.5"
          : ""
      } ${
        isBeingDragged
          ? "opacity-35 scale-[0.985] ring-2 ring-dashed ring-accent/65 rounded-[24px]"
          : ""
      } ${
        isEditing
          ? "ring-2 ring-dashed ring-accent/50 rounded-[24px] bg-accent/[0.04] p-1"
          : ""
      }`}
    >
      {isDashboard && isDraggable && !isEditing && (
        <div
          aria-hidden="true"
          className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center justify-center px-3 py-1 opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none"
        >
          <div className="w-9 h-1 rounded-full bg-content-neutral-400/45 dark:bg-white/25" />
        </div>
      )}
      {isDashboard && isEditing && (
        <div className="dashboard-widget-controls absolute top-3 right-3 z-30 flex items-center gap-1 p-1 bg-surface/95 rounded-full border border-line-neutral-200 shadow-md backdrop-blur-xs select-none">
          {isEditing && onMoveLeft && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveLeft();
              }}
              title="Move Left / Earlier"
              className="p-1 text-content-neutral-500 hover:text-content-neutral-900 rounded-full hover:bg-surface-neutral-100 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          {isEditing && onMoveRight && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoveRight();
              }}
              title="Move Right / Later"
              className="p-1 text-content-neutral-500 hover:text-content-neutral-900 rounded-full hover:bg-surface-neutral-100 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}

          {onToggleSize && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSize();
              }}
              title={isCompact ? "Expand to Standard" : "Shrink to Compact"}
              className="p-1 text-accent hover:bg-accent-faint rounded-full transition-colors cursor-pointer"
            >
              {isCompact ? (
                <Maximize2 className="w-3.5 h-3.5" />
              ) : (
                <Minimize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {onRemove && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              title="Remove from Dashboard"
              className="p-1 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-full transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {isDraggable && source === "analytics" && !isEditing && (
        <div className="absolute top-3 right-3 z-20 opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-opacity p-1 rounded-full bg-surface/90 shadow-xs border border-line-neutral-200 pointer-events-none">
          <GripVertical className="w-3.5 h-3.5 text-content-neutral-500" />
        </div>
      )}

      {isDashboard &&
      (widgetId === "cash-flow" || widgetId === "collected-revenue") ? (
        <LedgerWidget widgetId={widgetId} />
      ) : (
        renderContent()
      )}
    </div>
  );
}

export const WidgetRenderer = React.memo(function WidgetRenderer(
  props: WidgetRendererProps,
) {
  return (
    <ReportingGuard>
      <WidgetContent {...props} />
    </ReportingGuard>
  );
});
