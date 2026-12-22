"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, type FC, type ReactNode } from "react";
import { BarChart, type BarSeriesOption } from "echarts/charts";
import { DataZoomComponent, GridComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import {
  withAlpha,
  type ChartConfig,
  type ResolvedColors,
} from "@/components/evilcharts/ui/echarts-chart";
import { buildBrushDataZoom } from "@/components/evilcharts/ui/echarts-brush";
import {
  Brush,
  buildCartesianAxes,
  buildCartesianLayout,
  buildCartesianTooltip,
  CartesianChartShell,
  cartesianSlotSignature,
  collectCartesianSlots,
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

echarts.use([BarChart, DataZoomComponent, GridComponent, TooltipComponent]);

interface BarProps {
  dataKey: string;
  variant?: "default";
  isClickable?: boolean;
}
interface EChartsBarChartProps<TData extends Record<string, unknown>> {
  data: TData[];
  config: ChartConfig;
  xDataKey?: string;
  className?: string;
  children: ReactNode;
}

const Bar: FC<BarProps> = () => null;

export function EChartsBarChart<TData extends Record<string, unknown>>({
  data,
  config,
  xDataKey,
  className,
  children,
}: EChartsBarChartProps<TData>) {
  const {
    slots: { showGrid, xAxis, yAxis, tooltip, legend, brush },
    extra: bars,
  } = useStableCartesianSlots(() => {
    const parsed: { dataKey: string; isClickable: boolean }[] = [];
    const slots = collectCartesianSlots(children, (child) => {
      if (child.type !== Bar) return;
      const p = child.props as BarProps;
      parsed.push({ dataKey: p.dataKey, isClickable: p.isClickable ?? false });
    });
    return {
      slots,
      extra: parsed,
      signature: cartesianSlotSignature(slots, parsed),
    };
  });

  const seriesKeys = useMemo(() => bars.map((b) => b.dataKey), [bars]);
  const clickableKeys = useMemo(
    () => new Set(bars.filter((b) => b.isClickable).map((b) => b.dataKey)),
    [bars],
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
        boundaryGap: true,
        showGrid,
        xAxis,
        yAxis,
        tokens: resolved.tokens,
      });

      const mainSeries: BarSeriesOption[] = bars.map((bar) => {
        const key = bar.dataKey;
        const base = (resolved.series[key] ?? [])[0] ?? GRAY;
        const isSelected = selectedKey === key;
        const dim = hasSelection && !isSelected ? SELECTION_DIM : 1;
        return {
          id: key,
          name: typeof config[key]?.label === "string" ? config[key]?.label : key,
          type: "bar",
          data: data.map((row) => Number(row[key]) || 0),
          cursor: bar.isClickable ? "pointer" : "default",
          z: isSelected ? 3 : hasSelection ? 1 : 2,
          itemStyle: { color: base, borderRadius: [2, 2, 0, 0], opacity: dim },
          emphasis: { disabled: true },
          animationDuration: 500,
          animationEasing: "cubicOut",
          animationDelay: (idx: number) => idx * 50,
        };
      });

      const miniSeries: BarSeriesOption[] = brush.present
        ? bars.map((bar) => {
            const key = bar.dataKey;
            const base = (resolved.series[key] ?? [])[0] ?? GRAY;
            const dim = hasSelection && selectedKey !== key ? SELECTION_DIM : 1;
            return {
              id: `__mini-${key}`,
              type: "bar",
              xAxisIndex: 1,
              yAxisIndex: 1,
              data: data.map((row) => Number(row[key]) || 0),
              silent: true,
              barCategoryGap: "20%",
              emphasis: { disabled: true },
              tooltip: { show: false },
              itemStyle: { color: base, opacity: 0.3 * dim, borderRadius: 1 },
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
          ? [axes.xAxis, { type: "category" as const, gridIndex: 1, boundaryGap: true, show: false, data: categories, axisPointer: { show: false } }]
          : axes.xAxis,
        yAxis: brush.present ? [axes.yAxis, { type: "value" as const, gridIndex: 1, show: false }] : axes.yAxis,
        tooltip: buildCartesianTooltip({
          config,
          tooltip,
          tokens: resolved.tokens,
          selectedKey,
          getHoveredKey: () => null,
          cursor: false,
          strokeWidth: 1,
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
    [data, xCategoryKey, selectedKey, legend, xAxis, yAxis, brush, showGrid, bars, config, tooltip],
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
    revealDuration: 500,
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

EChartsBarChart.Bar = Bar;
EChartsBarChart.XAxis = XAxis;
EChartsBarChart.YAxis = YAxis;
EChartsBarChart.Grid = Grid;
EChartsBarChart.Tooltip = Tooltip;
EChartsBarChart.Legend = Legend;
EChartsBarChart.Brush = Brush;
