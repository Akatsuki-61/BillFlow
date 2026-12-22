"use client";

import { Children, isValidElement, useCallback, useLayoutEffect, useMemo, useRef, type FC, type ReactNode } from "react";
import { LineChart, type LineSeriesOption } from "echarts/charts";
import { DataZoomComponent, GridComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import {
  seriesPaint,
  withAlpha,
  type ChartConfig,
  type ResolvedColors,
} from "@/components/evilcharts/ui/echarts-chart";
import { buildBrushDataZoom } from "@/components/evilcharts/ui/echarts-brush";
import { dotStyle, type DotVariant } from "@/components/evilcharts/ui/echarts-dot";
import {
  ActiveDot,
  Brush,
  buildCartesianAxes,
  buildCartesianLayout,
  buildCartesianTooltip,
  CartesianChartShell,
  cartesianSlotSignature,
  collectCartesianSlots,
  Dot,
  GRAY,
  Grid,
  Legend,
  SELECTION_DIM,
  Tooltip,
  useCartesianEChart,
  useSelectionState,
  useStableCartesianSlots,
  XAxis,
  YAxis,
  type EChartsInstance,
} from "@/components/evilcharts/ui/echarts-cartesian";

export type { ChartConfig };

echarts.use([LineChart, DataZoomComponent, GridComponent, TooltipComponent]);

interface LineProps {
  dataKey: string;
  strokeVariant?: "solid";
  strokeWidth?: number;
  isClickable?: boolean;
  children?: ReactNode;
}
interface LineConfig {
  dataKey: string;
  strokeWidth: number;
  isClickable: boolean;
  dotVariant: DotVariant;
  activeDotVariant: DotVariant;
}
interface EChartsLineChartProps<TData extends Record<string, unknown>> {
  data: TData[];
  config: ChartConfig;
  xDataKey?: string;
  className?: string;
  children: ReactNode;
}

const Line: FC<LineProps> = () => null;

export function EChartsLineChart<TData extends Record<string, unknown>>({
  data,
  config,
  xDataKey,
  className,
  children,
}: EChartsLineChartProps<TData>) {
  const {
    slots: { showGrid, xAxis, yAxis, tooltip, legend, brush },
    extra: lines,
  } = useStableCartesianSlots(() => {
    const parsed: LineConfig[] = [];
    const slots = collectCartesianSlots(children, (child) => {
      if (child.type !== Line) return;
      const p = child.props as LineProps;
      let dotVariant: DotVariant = "none";
      let activeDotVariant: DotVariant = "default";
      Children.forEach(p.children, (nested) => {
        if (!isValidElement(nested)) return;
        const variant = (nested.props as { variant?: DotVariant }).variant ?? "default";
        if (nested.type === Dot) dotVariant = variant;
        else if (nested.type === ActiveDot) activeDotVariant = variant;
      });
      parsed.push({
        dataKey: p.dataKey,
        strokeWidth: p.strokeWidth ?? 0.8,
        isClickable: p.isClickable ?? false,
        dotVariant,
        activeDotVariant,
      });
    });
    return {
      slots,
      extra: parsed,
      signature: cartesianSlotSignature(slots, parsed),
    };
  });

  const seriesKeys = useMemo(() => lines.map((l) => l.dataKey), [lines]);
  const clickableKeys = useMemo(
    () => new Set(lines.filter((l) => l.isClickable).map((l) => l.dataKey)),
    [lines],
  );
  const clickableRef = useRef(clickableKeys);
  useLayoutEffect(() => {
    clickableRef.current = clickableKeys;
  }, [clickableKeys]);

  const { selectedKey, toggle } = useSelectionState(undefined);
  const xCategoryKey = xDataKey ?? xAxis.dataKey ?? Object.keys(data[0] ?? {})[0] ?? "name";
  const hostLiveRef = useRef<{ categories: string[]; brushGeom: { bottom: number; height: number } | null; brushRange: { start: number; end: number } } | null>(null);

  const buildOption = useCallback(
    (resolved: ResolvedColors) => {
      const categories = data.map((row) => String(row[xCategoryKey]));
      const hasSelection = selectedKey !== null;
      const { grid, brushBottom } = buildCartesianLayout(legend, xAxis, brush);
      if (hostLiveRef.current) {
        hostLiveRef.current.categories = categories;
        hostLiveRef.current.brushGeom = brush.present ? { bottom: brushBottom, height: brush.height } : null;
      }

      const axes = buildCartesianAxes({
        categories,
        boundaryGap: false,
        showGrid,
        xAxis,
        yAxis,
        tokens: resolved.tokens,
      });

      const mainSeries: LineSeriesOption[] = lines.map((line) => {
        const key = line.dataKey;
        const slots = resolved.series[key] ?? [GRAY];
        const paint = seriesPaint(slots);
        const isSelected = selectedKey === key;
        const dim = hasSelection && !isSelected ? SELECTION_DIM : 1;
        const resting = dotStyle(line.dotVariant, paint, resolved.tokens.background);
        const active = dotStyle(line.activeDotVariant, paint, resolved.tokens.background);
        const showSymbol = line.dotVariant !== "none";
        return {
          id: key,
          name: typeof config[key]?.label === "string" ? config[key]?.label : key,
          type: "line",
          data: data.map((row) => Number(row[key]) || 0),
          smooth: false,
          cursor: line.isClickable ? "pointer" : "default",
          triggerEvent: line.isClickable,
          showSymbol,
          symbol: "circle",
          symbolSize: showSymbol ? resting.size : active.size,
          z: isSelected ? 3 : hasSelection ? 1 : 2,
          lineStyle: { color: paint, width: line.strokeWidth, opacity: dim, type: "solid" },
          itemStyle: { ...(showSymbol ? resting.itemStyle : active.itemStyle), opacity: dim },
          emphasis: {
            focus: "none",
            scale: showSymbol ? active.size / Math.max(resting.size, 1) : 1,
            itemStyle: { ...active.itemStyle, opacity: 1 },
          },
        };
      });

      const miniSeries: LineSeriesOption[] = brush.present
        ? lines.map((line) => {
            const key = line.dataKey;
            const base = (resolved.series[key] ?? [])[0] ?? GRAY;
            const dim = hasSelection && selectedKey !== key ? SELECTION_DIM : 1;
            return {
              id: `__mini-${key}`,
              type: "line",
              xAxisIndex: 1,
              yAxisIndex: 1,
              data: data.map((row) => Number(row[key]) || 0),
              smooth: false,
              showSymbol: false,
              silent: true,
              emphasis: { disabled: true },
              tooltip: { show: false },
              lineStyle: { color: base, width: 1, opacity: 0.5 * dim },
              z: 0,
              animation: false,
            };
          })
        : [];

      const brushRange = hostLiveRef.current?.brushRange ?? { start: 0, end: 100 };
      return {
        grid: brush.present
          ? [grid, { left: 8, right: 8, bottom: brushBottom, height: brush.height, outerBoundsMode: "none" }]
          : grid,
        xAxis: brush.present
          ? [axes.xAxis, { type: "category" as const, gridIndex: 1, boundaryGap: false, show: false, data: categories, axisPointer: { show: false } }]
          : axes.xAxis,
        yAxis: brush.present ? [axes.yAxis, { type: "value" as const, gridIndex: 1, show: false }] : axes.yAxis,
        tooltip: buildCartesianTooltip({
          config,
          tooltip,
          tokens: resolved.tokens,
          selectedKey,
          getHoveredKey: () => null,
        }),
        dataZoom: brush.present
          ? buildBrushDataZoom({
              brushBottom,
              brushHeight: brush.height,
              brushRange,
              fillerColor: withAlpha(resolved.tokens.foreground, 0),
            })
          : undefined,
        series: [...mainSeries, ...miniSeries],
      };
    },
    [data, xCategoryKey, selectedKey, legend, xAxis, yAxis, brush, showGrid, lines, config, tooltip],
  );

  const onChartInit = useCallback(
    (chart: EChartsInstance) => {
      chart.on("click", (params) => {
        const id = (params as { seriesId?: string }).seriesId;
        if (typeof id === "string" && clickableRef.current.has(id)) toggle(id);
      });
    },
    [toggle],
  );

  const host = useCartesianEChart({
    config,
    seriesKeys,
    brush,
    revealDuration: 1000,
    buildOption,
    onChartInit,
  });
  useLayoutEffect(() => {
    hostLiveRef.current = host.live;
  }, [host.live]);

  return (
    <CartesianChartShell
      chartId={host.chartId}
      css={host.css}
      className={className}
      containerRef={host.containerRef}
      mountRef={host.mountRef}
      legend={legend}
      seriesKeys={seriesKeys}
      config={config}
      selectedKey={selectedKey}
      hoveredKey={null}
      onToggle={toggle}
    />
  );
}

EChartsLineChart.Line = Line;
EChartsLineChart.Dot = Dot;
EChartsLineChart.ActiveDot = ActiveDot;
EChartsLineChart.XAxis = XAxis;
EChartsLineChart.YAxis = YAxis;
EChartsLineChart.Grid = Grid;
EChartsLineChart.Tooltip = Tooltip;
EChartsLineChart.Legend = Legend;
EChartsLineChart.Brush = Brush;
