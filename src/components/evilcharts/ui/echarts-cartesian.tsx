"use client";

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FC,
  type ReactElement,
  type ReactNode,
} from "react";
import { useReducedMotion } from "motion/react";
import * as echarts from "echarts/core";
import type { GridComponentOption, TooltipComponentOption } from "echarts/components";
import {
  buildChartCss,
  flattenColor,
  getColorsCount,
  resolveColors,
  subscribeThemeChange,
  type ChartConfig,
  type ResolvedColors,
} from "@/components/evilcharts/ui/echarts-chart";
import {
  Brush,
  syncBrushOverlay,
  type BrushGeometry,
  type BrushOverlayElements,
  type BrushProps,
  type BrushRange,
} from "@/components/evilcharts/ui/echarts-brush";
import type { DotVariant } from "@/components/evilcharts/ui/echarts-dot";
import { LegendOverlay, type LegendVariant } from "@/components/evilcharts/ui/echarts-legend";
import {
  tooltipBaseOption,
  tooltipIndicatorHtml,
  tooltipRow,
  tooltipShell,
  type TooltipVariant,
} from "@/components/evilcharts/ui/echarts-tooltip";

export type EChartsInstance = ReturnType<typeof echarts.init>;
export const DEFAULT_BRUSH_HEIGHT = 56;
export const GRAY = "rgba(120, 120, 120, 1)";
export const SELECTION_DIM = 0.3;

export interface AxisProps {
  dataKey?: string;
  label?: string;
  tickFormatter?: (value: string, index: number) => string;
}
export interface TooltipSlotProps {
  variant?: TooltipVariant;
  cursor?: boolean;
}
export interface LegendSlotProps {
  variant?: LegendVariant;
  align?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
  isClickable?: boolean;
}
export interface DotProps {
  variant?: DotVariant;
}

export const Grid: FC = () => null;
export const XAxis: FC<AxisProps> = () => null;
export const YAxis: FC<AxisProps> = () => null;
export const Tooltip: FC<TooltipSlotProps> = () => null;
export const Legend: FC<LegendSlotProps> = () => null;
export const Dot: FC<DotProps> = () => null;
export const ActiveDot: FC<DotProps> = () => null;
export { Brush };

export type AxisSlot = {
  present: boolean;
  dataKey?: string;
  label?: string;
  tickFormatter?: (value: string, index: number) => string;
};
export type TooltipSlot = {
  present: boolean;
  variant: TooltipVariant;
  cursor: boolean;
};
export type LegendSlot = {
  present: boolean;
  variant: LegendVariant;
  align: "left" | "center" | "right";
  verticalAlign: "top" | "middle" | "bottom";
  isClickable: boolean;
};
export type BrushSlot = {
  present: boolean;
  height: number;
  formatLabel?: (value: string, index: number) => string;
  onChange?: (range: { startIndex: number; endIndex: number }) => void;
};

export function collectCartesianSlots(
  children: ReactNode,
  onCustomChild: (child: ReactElement) => void,
) {
  let showGrid = false;
  let xAxis: AxisSlot = { present: false };
  let yAxis: AxisSlot = { present: false };
  let tooltip: TooltipSlot = { present: false, variant: "default", cursor: true };
  let legend: LegendSlot = {
    present: false,
    variant: "rounded-square",
    align: "right",
    verticalAlign: "top",
    isClickable: false,
  };
  let brush: BrushSlot = { present: false, height: DEFAULT_BRUSH_HEIGHT };

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const { type } = child;
    if (type === Grid) {
      showGrid = true;
    } else if (type === XAxis) {
      const p = child.props as AxisProps;
      xAxis = { present: true, dataKey: p.dataKey, label: p.label, tickFormatter: p.tickFormatter };
    } else if (type === YAxis) {
      const p = child.props as AxisProps;
      yAxis = { present: true, dataKey: p.dataKey, label: p.label, tickFormatter: p.tickFormatter };
    } else if (type === Tooltip) {
      const p = child.props as TooltipSlotProps;
      tooltip = { present: true, variant: p.variant ?? "default", cursor: p.cursor ?? true };
    } else if (type === Legend) {
      const p = child.props as LegendSlotProps;
      legend = {
        present: true,
        variant: p.variant ?? "rounded-square",
        align: p.align ?? "right",
        verticalAlign: p.verticalAlign ?? "top",
        isClickable: p.isClickable ?? false,
      };
    } else if (type === Brush) {
      const p = child.props as BrushProps;
      brush = {
        present: true,
        height: p.height ?? DEFAULT_BRUSH_HEIGHT,
        formatLabel: p.formatLabel,
        onChange: p.onChange,
      };
    } else {
      onCustomChild(child);
    }
  });

  return { showGrid, xAxis, yAxis, tooltip, legend, brush };
}

export function cartesianSlotSignature(
  slots: ReturnType<typeof collectCartesianSlots>,
  extra: unknown,
): string {
  return JSON.stringify({
    showGrid: slots.showGrid,
    xAxis: {
      present: slots.xAxis.present,
      dataKey: slots.xAxis.dataKey,
      label: slots.xAxis.label,
      hasFmt: Boolean(slots.xAxis.tickFormatter),
    },
    yAxis: {
      present: slots.yAxis.present,
      dataKey: slots.yAxis.dataKey,
      label: slots.yAxis.label,
      hasFmt: Boolean(slots.yAxis.tickFormatter),
    },
    tooltip: slots.tooltip,
    legend: slots.legend,
    brush: {
      present: slots.brush.present,
      height: slots.brush.height,
      hasFmt: Boolean(slots.brush.formatLabel),
      hasChange: Boolean(slots.brush.onChange),
    },
    extra,
  });
}

export function useStableCartesianSlots<TExtra>(
  parse: () => {
    slots: ReturnType<typeof collectCartesianSlots>;
    extra: TExtra;
    signature: string;
  },
): {
  slots: ReturnType<typeof collectCartesianSlots>;
  extra: TExtra;
} {
  const parsed = parse();
  const xFmtRef = useRef(parsed.slots.xAxis.tickFormatter);
  const yFmtRef = useRef(parsed.slots.yAxis.tickFormatter);
  const brushFmtRef = useRef(parsed.slots.brush.formatLabel);
  const brushChangeRef = useRef(parsed.slots.brush.onChange);

  useLayoutEffect(() => {
    xFmtRef.current = parsed.slots.xAxis.tickFormatter;
    yFmtRef.current = parsed.slots.yAxis.tickFormatter;
    brushFmtRef.current = parsed.slots.brush.formatLabel;
    brushChangeRef.current = parsed.slots.brush.onChange;
  });

  const stableRef = useRef<{
    signature: string;
    value: { slots: ReturnType<typeof collectCartesianSlots>; extra: TExtra };
  } | null>(null);

  return useMemo(() => {
    if (stableRef.current?.signature === parsed.signature) {
      return stableRef.current.value;
    }
    const nextSlots = {
      ...parsed.slots,
      xAxis: {
        ...parsed.slots.xAxis,
        tickFormatter: parsed.slots.xAxis.tickFormatter
          ? (value: string, index: number) =>
              xFmtRef.current ? xFmtRef.current(value, index) : value
          : undefined,
      },
      yAxis: {
        ...parsed.slots.yAxis,
        tickFormatter: parsed.slots.yAxis.tickFormatter
          ? (value: string, index: number) =>
              yFmtRef.current ? yFmtRef.current(value, index) : value
          : undefined,
      },
      brush: {
        ...parsed.slots.brush,
        formatLabel: parsed.slots.brush.formatLabel
          ? (value: string, index: number) =>
              brushFmtRef.current ? brushFmtRef.current(value, index) : value
          : undefined,
        onChange: parsed.slots.brush.onChange
          ? (range: { startIndex: number; endIndex: number }) =>
              brushChangeRef.current?.(range)
          : undefined,
      },
    };
    const nextValue = { slots: nextSlots, extra: parsed.extra };
    stableRef.current = { signature: parsed.signature, value: nextValue };
    return nextValue;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed.signature]);
}

export function buildCartesianLayout(
  legend: LegendSlot,
  xAxis: AxisSlot,
  brush: BrushSlot,
): { grid: GridComponentOption; brushBottom: number } {
  const legendTop = legend.present && legend.verticalAlign === "top";
  const legendBottom = legend.present && legend.verticalAlign === "bottom";
  const brushGap = brush.present ? brush.height + 30 + (xAxis.label ? 22 : 0) : 0;
  return {
    grid: {
      left: 8,
      right: 8,
      top: legendTop ? 42 : 16,
      bottom: 8 + brushGap + (legendBottom ? 34 : 0),
    },
    brushBottom: legendBottom ? 34 : 6,
  };
}

export function buildCartesianAxes(params: {
  categories: string[];
  boundaryGap: boolean;
  showGrid: boolean;
  xAxis: AxisSlot;
  yAxis: AxisSlot;
  tokens: ResolvedColors["tokens"];
}) {
  const { categories, boundaryGap, showGrid, xAxis, yAxis, tokens } = params;
  const tickDotColor = flattenColor(tokens.border, tokens.background);
  return {
    xAxis: {
      type: "category" as const,
      boundaryGap,
      show: true,
      data: categories,
      name: xAxis.label,
      nameLocation: "middle" as const,
      nameGap: 30,
      nameTextStyle: { color: tokens.mutedForeground, fontSize: 10 },
      axisLine: { show: false },
      axisTick: {
        show: xAxis.present,
        alignWithLabel: true,
        length: 0.5,
        lineStyle: { color: tickDotColor, width: 3, cap: "round" as const },
      },
      splitLine: { show: false },
      axisLabel: {
        show: xAxis.present,
        color: tokens.mutedForeground,
        fontSize: 10,
        margin: 8,
        formatter: xAxis.tickFormatter
          ? (value: string, index: number) => xAxis.tickFormatter!(value, index)
          : undefined,
      },
    },
    yAxis: {
      type: "value" as const,
      show: yAxis.present || showGrid,
      name: yAxis.label,
      nameLocation: "middle" as const,
      nameGap: 38,
      nameTextStyle: { color: tokens.mutedForeground, fontSize: 10 },
      axisLine: { show: false },
      axisTick: {
        show: yAxis.present,
        length: 0.5,
        lineStyle: { color: tickDotColor, width: 3, cap: "round" as const },
      },
      splitLine: {
        show: showGrid,
        lineStyle: { color: tokens.border, type: [3, 3] as [number, number], width: 1 },
      },
      axisLabel: {
        show: yAxis.present,
        color: tokens.mutedForeground,
        fontSize: 10,
        margin: 8,
      },
    },
  };
}

export function buildCartesianTooltip(params: {
  config: ChartConfig;
  tooltip: TooltipSlot;
  tokens: ResolvedColors["tokens"];
  selectedKey: string | null;
  getHoveredKey: () => string | null;
  cursor?: boolean;
  strokeWidth?: number;
}): TooltipComponentOption {
  const { config, tooltip, tokens, selectedKey, getHoveredKey, strokeWidth = 0.8 } = params;
  return {
    ...tooltipBaseOption({
      present: tooltip.present,
      cursor: params.cursor ?? tooltip.cursor,
      tokens,
      position: "variable",
      axisPointerColor: tokens.border,
      strokeWidth,
    }),
    formatter: (rawParams: unknown): string => {
      const rows = Array.isArray(rawParams) ? rawParams : [rawParams];
      if (!rows.length) return "";
      const first = rows[0] as { axisValue?: string | number; name?: string };
      const label = String(first.axisValue ?? first.name ?? "");
      const seen = new Set<string>();
      const hovered = getHoveredKey();
      const body = rows
        .map((param) => {
          const p = param as {
            seriesId?: string;
            seriesName?: string;
            value?: number | string | null;
          };
          const rawId = String(p.seriesId ?? "");
          const key = rawId.startsWith("__") ? "" : (p.seriesId ?? p.seriesName ?? "");
          if (!key || p.value === null || p.value === undefined || seen.has(key)) return "";
          seen.add(key);
          const item = config[key];
          const colorsCount = item ? getColorsCount(item) : 1;
          const labelText = typeof item?.label === "string" ? item.label : (p.seriesName ?? key);
          const dimmed =
            (selectedKey != null && selectedKey !== key) ||
            (hovered != null && hovered !== key)
              ? " opacity-30"
              : "";
          const valueText =
            typeof p.value === "number" ? p.value.toLocaleString() : String(p.value ?? "");
          return tooltipRow({
            indicatorHtml: tooltipIndicatorHtml(key, colorsCount),
            labelText,
            valueText,
            dimmed,
          });
        })
        .join("");
      return tooltipShell({ label, body, roundness: "lg", variant: tooltip.variant });
    },
  };
}

export interface CartesianLiveState {
  resolved: ResolvedColors | null;
  hoveredKey: string | null;
  hasRevealed: boolean;
  categories: string[];
  brushRange: BrushRange;
  brushGeom: BrushGeometry | null;
  brushOverlay: BrushOverlayElements | null;
  brushHover: { inside: boolean; left: boolean; right: boolean };
  brushFormatLabel?: (value: string, index: number) => string;
  onBrushChange?: (range: { startIndex: number; endIndex: number }) => void;
  repush: () => void;
}

export function useCartesianEChart<TOption extends Record<string, unknown>>(params: {
  config: ChartConfig;
  seriesKeys: string[];
  brush?: BrushSlot;
  chartOptions?: Record<string, unknown>;
  revealDuration: number;
  buildOption: (
    resolved: ResolvedColors,
    size: { width: number; height: number },
  ) => TOption;
  onChartInit?: (chart: EChartsInstance) => (() => void) | void;
}) {
  const { config, seriesKeys, brush, chartOptions, revealDuration, buildOption, onChartInit } =
    params;
  const rawId = useId();
  const chartId = `echarts-${rawId.replace(/:/g, "")}`;
  const shouldReduceMotion = useReducedMotion() ?? false;
  const containerRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const echartsRef = useRef<EChartsInstance | null>(null);
  const liveRef = useRef<CartesianLiveState>({
    resolved: null,
    hoveredKey: null,
    hasRevealed: false,
    categories: [],
    brushRange: { start: 0, end: 100 },
    brushGeom: null,
    brushOverlay: null,
    brushHover: { inside: false, left: false, right: false },
    repush: () => {},
  });
  const live = liveRef.current;

  const onChartInitRef = useRef(onChartInit);
  useLayoutEffect(() => {
    live.brushFormatLabel = brush?.formatLabel;
    live.onBrushChange = brush?.onChange;
    onChartInitRef.current = onChartInit;
  }, [live, brush?.formatLabel, brush?.onChange, onChartInit]);

  const syncBrushOverlayNow = useCallback(() => {
    const chart = echartsRef.current;
    if (!chart) return;
    const geom = live.brushGeom;
    const tokens = live.resolved?.tokens;
    if (!geom || !tokens) {
      syncBrushOverlay(chart, live, null);
      return;
    }
    const { brushRange: range, categories } = live;
    const format = live.brushFormatLabel;
    const lastIndex = Math.max(categories.length - 1, 0);
    const startIndex = Math.round((range.start / 100) * lastIndex);
    const endIndex = Math.round((range.end / 100) * lastIndex);
    const labels =
      format && categories.length
        ? {
            start: format(categories[startIndex] ?? "", startIndex),
            end: format(categories[endIndex] ?? "", endIndex),
          }
        : null;
    syncBrushOverlay(chart, live, {
      range,
      geom,
      size: { width: chart.getWidth(), height: chart.getHeight() },
      tokens,
      labels,
      showLabels: live.brushHover.inside,
      hover: live.brushHover,
    });
  }, [live]);

  useEffect(() => {
    const mount = mountRef.current;
    const container = containerRef.current;
    if (!mount || !container) return;

    live.hoveredKey = null;
    live.brushHover = { inside: false, left: false, right: false };
    const chart = echarts.init(mount, null, { renderer: "canvas" });
    echartsRef.current = chart;

    let resizeRafId: number | null = null;
    const resizeObserver = new ResizeObserver(() => {
      if (resizeRafId !== null) return;
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = null;
        if (
          !echartsRef.current ||
          (mount.clientWidth === chart.getWidth() &&
            mount.clientHeight === chart.getHeight())
        ) {
          return;
        }
        chart.resize();
        live.repush();
      });
    });
    resizeObserver.observe(mount);

    const unsubscribeTheme = subscribeThemeChange(() => live.repush());

    const zr = chart.getZr();
    const applyBrushHover = (next: { inside: boolean; left: boolean; right: boolean }) => {
      const prev = live.brushHover;
      if (prev.inside === next.inside && prev.left === next.left && prev.right === next.right) {
        return;
      }
      live.brushHover = next;
      syncBrushOverlayNow();
    };
    const onZrMove = (event: { offsetX?: number; offsetY?: number }) => {
      const geom = live.brushGeom;
      if (!geom) return;
      const x = event.offsetX ?? -1;
      const y = event.offsetY ?? -1;
      const top = chart.getHeight() - geom.bottom - geom.height;
      const inside = y >= top - 4 && y <= top + geom.height + 4;
      const trackWidth = Math.max(chart.getWidth() - 16, 1);
      const leftEdge = 8 + (trackWidth * live.brushRange.start) / 100;
      const rightEdge = 8 + (trackWidth * live.brushRange.end) / 100;
      applyBrushHover({
        inside,
        left: inside && Math.abs(x - leftEdge) <= 8,
        right: inside && Math.abs(x - rightEdge) <= 8,
      });
    };
    const onZrOut = () => applyBrushHover({ inside: false, left: false, right: false });
    zr.on("mousemove", onZrMove);
    zr.on("globalout", onZrOut);

    const onDataZoom = (rawParams: unknown) => {
      const p = rawParams as
        | { start?: number; end?: number; batch?: Array<{ start?: number; end?: number }> }
        | undefined;
      const entry = p?.batch?.[0] ?? p;
      let start = entry?.start;
      let end = entry?.end;
      if (typeof start !== "number" || typeof end !== "number") {
        const option = chart.getOption() as {
          dataZoom?: Array<{ start?: number; end?: number }>;
        };
        const zoom = option?.dataZoom?.[0];
        if (typeof zoom?.start === "number" && typeof zoom?.end === "number") {
          start = zoom.start;
          end = zoom.end;
        }
      }
      if (typeof start !== "number" || typeof end !== "number") return;
      const clampedStart = Math.max(0, Math.min(100, start));
      const clampedEnd = Math.max(clampedStart, Math.min(100, end));
      live.brushRange = { start: clampedStart, end: clampedEnd };
      syncBrushOverlayNow();
      const lastIndex = Math.max(live.categories.length - 1, 0);
      live.onBrushChange?.({
        startIndex: Math.round((clampedStart / 100) * lastIndex),
        endIndex: Math.round((clampedEnd / 100) * lastIndex),
      });
    };
    chart.on("datazoom", onDataZoom);

    const extraCleanup = onChartInitRef.current?.(chart);

    return () => {
      extraCleanup?.();
      chart.off("datazoom", onDataZoom);
      zr.off("mousemove", onZrMove);
      zr.off("globalout", onZrOut);
      if (resizeRafId !== null) cancelAnimationFrame(resizeRafId);
      resizeObserver.disconnect();
      unsubscribeTheme();
      chart.dispose();
      echartsRef.current = null;
      live.brushOverlay = null;
      live.hasRevealed = false;
    };
  }, [live, syncBrushOverlayNow]);

  const chartOptionsKey = useMemo(
    () => (chartOptions ? JSON.stringify(chartOptions) : ""),
    [chartOptions],
  );
  const stableChartOptions = useMemo(
    () => (chartOptionsKey ? (JSON.parse(chartOptionsKey) as Record<string, unknown>) : undefined),
    [chartOptionsKey],
  );

  useEffect(() => {
    const chart = echartsRef.current;
    const container = containerRef.current;
    if (!chart || !container) return;

    const push = (withEntrance: boolean) => {
      const resolved = resolveColors(container, config, seriesKeys);
      live.resolved = resolved;
      const option = buildOption(resolved, {
        width: chart.getWidth() || mountRef.current?.clientWidth || 0,
        height: chart.getHeight() || mountRef.current?.clientHeight || 0,
      });
      const merged = stableChartOptions
        ? { ...option, ...stableChartOptions }
        : { ...option };
      Object.assign(merged, {
        animation: withEntrance,
        animationDuration: revealDuration,
        animationDurationUpdate: 0,
      });
      chart.setOption(merged as echarts.EChartsCoreOption, { notMerge: true });
      syncBrushOverlayNow();
    };

    const shouldReveal = !live.hasRevealed && !shouldReduceMotion;
    live.hasRevealed = true;
    push(shouldReveal);
    live.repush = () => push(false);
  }, [live, config, seriesKeys, buildOption, stableChartOptions, revealDuration, shouldReduceMotion, syncBrushOverlayNow]);

  const css = useMemo(() => buildChartCss(chartId, config), [chartId, config]);
  return { chartId, css, containerRef, mountRef, echartsRef, live };
}

export function useSelectionState(
  controlledKey: string | null | undefined,
  onSelectionChange?: (key: string | null) => void,
) {
  const [internalKey, setInternalKey] = useState<string | null>(null);
  const selectedKey = controlledKey !== undefined ? controlledKey : internalKey;
  const selectedRef = useRef(selectedKey);
  const onChangeRef = useRef(onSelectionChange);
  useLayoutEffect(() => {
    selectedRef.current = selectedKey;
    onChangeRef.current = onSelectionChange;
  }, [selectedKey, onSelectionChange]);

  const toggle = useCallback((key: string) => {
    const next = selectedRef.current === key ? null : key;
    setInternalKey(next);
    onChangeRef.current?.(next);
  }, []);

  return { selectedKey, selectedRef, toggle };
}

export function CartesianChartShell({
  chartId,
  css,
  className,
  containerRef,
  mountRef,
  legend,
  seriesKeys,
  config,
  selectedKey,
  hoveredKey,
  onToggle,
}: {
  chartId: string;
  css: string;
  className?: string;
  containerRef: React.RefObject<HTMLDivElement | null>;
  mountRef: React.RefObject<HTMLDivElement | null>;
  legend?: LegendSlot;
  seriesKeys: string[];
  config: ChartConfig;
  selectedKey: string | null;
  hoveredKey: string | null;
  onToggle: (key: string) => void;
}) {
  const legendStyle: CSSProperties =
    legend?.verticalAlign === "bottom"
      ? { position: "absolute", bottom: 6, left: 8, right: 8, fontSize: 12 }
      : { position: "absolute", top: 6, left: 8, right: 8, fontSize: 12 };

  return (
    <div
      ref={containerRef}
      data-chart={chartId}
      className={`relative h-[300px] w-full text-xs ${className ?? ""}`}
    >
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <div ref={mountRef} className="h-full w-full" />
      {legend?.present && (
        <LegendOverlay
          seriesKeys={seriesKeys}
          config={config}
          variant={legend.variant}
          align={legend.align}
          verticalAlign={legend.verticalAlign}
          selectedKey={selectedKey}
          hoveredKey={hoveredKey}
          isClickable={legend.isClickable}
          onToggle={onToggle}
          style={legendStyle}
        />
      )}
    </div>
  );
}
