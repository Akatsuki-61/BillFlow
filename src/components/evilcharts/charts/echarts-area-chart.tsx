"use client";

import { Children, isValidElement, useCallback, useLayoutEffect, useMemo, useRef, type FC, type ReactNode } from "react";
import { LineChart, type LineSeriesOption } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import {
  seriesPaint,
  withAlpha,
  type ChartConfig,
  type ResolvedColors,
} from "@/components/evilcharts/ui/echarts-chart";
import {
  dotItemStyle,
  dotStyle,
  sampleGradient,
  type DotVariant,
} from "@/components/evilcharts/ui/echarts-dot";
import {
  ActiveDot,
  buildCartesianAxes,
  buildCartesianLayout,
  buildCartesianTooltip,
  CartesianChartShell,
  cartesianSlotSignature,
  collectCartesianSlots,
  GRAY,
  Grid,
  Tooltip,
  useCartesianEChart,
  useSelectionState,
  useStableCartesianSlots,
  XAxis,
  YAxis,
  type EChartsInstance,
} from "@/components/evilcharts/ui/echarts-cartesian";

export type { ChartConfig };

echarts.use([LineChart, GridComponent, TooltipComponent]);

type AreaVariant = "gradient" | "dotted" | "lines";
type CurveType = "monotone" | "linear" | "step";
type ImagePatternObject = {
  image: HTMLCanvasElement;
  repeat: "repeat" | "no-repeat";
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
};

interface AreaProps {
  dataKey: string;
  variant?: AreaVariant;
  strokeVariant?: "solid";
  strokeWidth?: number;
  isClickable?: boolean;
  children?: ReactNode;
}
interface AreaConfig {
  dataKey: string;
  variant: AreaVariant;
  strokeWidth: number;
  isClickable: boolean;
  activeDotVariant: DotVariant;
}
interface EChartsAreaChartProps<TData extends Record<string, unknown>> {
  data: TData[];
  config: ChartConfig;
  xDataKey?: string;
  className?: string;
  curveType?: CurveType;
  enableHoverHighlight?: boolean;
  enableHoverReveal?: boolean;
  selectedDataKey?: string | null;
  onSelectionChange?: (key: string | null) => void;
  chartOptions?: Record<string, unknown>;
  children: ReactNode;
}

const Area: FC<AreaProps> = () => null;
const REVEAL_PREFIX = "__reveal-";

function patternFill(kind: "dotted" | "lines" | "stripe", color: string): ImagePatternObject | null {
  if (typeof document === "undefined") return null;
  const dpr = Math.max(window.devicePixelRatio || 1, 1);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const size = (w: number, h: number) => {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
  };
  const pattern = (rotation = 0): ImagePatternObject => ({
    image: canvas,
    repeat: "repeat",
    rotation,
    scaleX: 1 / dpr,
    scaleY: 1 / dpr,
  });

  if (kind === "dotted") {
    size(6, 6);
    ctx.fillStyle = withAlpha(color, 0.7);
    ctx.beginPath();
    ctx.arc(3, 3, 0.85, 0, Math.PI * 2);
    ctx.fill();
    return pattern();
  }
  size(5, 5);
  ctx.strokeStyle = withAlpha(color, 0.3);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(2.5, -1);
  ctx.lineTo(2.5, 6);
  ctx.stroke();
  return pattern(-Math.PI / 4);
}

function gradientFillTexture(slots: string[], width: number, height: number): HTMLCanvasElement | null {
  if (typeof document === "undefined" || width < 1 || height < 1) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const colors = ctx.createLinearGradient(0, 0, canvas.width, 0);
  slots.forEach((color, i) => colors.addColorStop(i / (slots.length - 1), color));
  ctx.fillStyle = colors;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const fade = ctx.createLinearGradient(0, 0, 0, canvas.height);
  fade.addColorStop(0, "rgba(0, 0, 0, 0.1)");
  fade.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function patternFadeTexture(
  kind: "dotted" | "lines",
  color: string,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  const patternObj = patternFill(kind, color);
  if (!patternObj || typeof document === "undefined" || width < 1 || height < 1) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  const ctx = canvas.getContext("2d");
  const pat = ctx?.createPattern(patternObj.image, "repeat");
  if (!ctx || !pat) return null;
  if (typeof pat.setTransform === "function") {
    const m = new DOMMatrix();
    m.rotateSelf(((patternObj.rotation ?? 0) * 180) / Math.PI);
    m.scaleSelf(patternObj.scaleX ?? 1, patternObj.scaleY ?? 1);
    pat.setTransform(m);
  }
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const fade = ctx.createLinearGradient(0, 0, 0, canvas.height);
  fade.addColorStop(0, "rgba(0, 0, 0, 1)");
  fade.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function fillPaint(
  variant: AreaVariant,
  unselected: boolean,
  slots: string[],
  size: { width: number; height: number },
): string | echarts.graphic.LinearGradient | ImagePatternObject {
  const base = slots[0] ?? GRAY;
  if (unselected) return patternFill("stripe", base) ?? withAlpha(base, 0.1);
  if (variant === "gradient") {
    if (slots.length > 1) {
      const texture = gradientFillTexture(slots, size.width, size.height);
      if (texture) return { image: texture, repeat: "no-repeat" };
    }
    return new echarts.graphic.LinearGradient(0, 0, 0, 1, [
      { offset: 0, color: withAlpha(base, 0.1) },
      { offset: 1, color: withAlpha(base, 0) },
    ]);
  }
  const texture = patternFadeTexture(variant, base, size.width, size.height);
  return texture ? { image: texture, repeat: "no-repeat" } : (patternFill(variant, base) ?? withAlpha(base, 0.1));
}

function resolveAreaAtPixel(
  chart: EChartsInstance,
  tops: Record<string, number[]>,
  keys: string[],
  x: number,
  y: number,
): string | null {
  if (keys.length < 2 || !chart.containPixel({ gridIndex: 0 }, [x, y])) return null;
  const index = Math.round(chart.convertFromPixel({ gridIndex: 0 }, [x, y])[0]);
  let nearest: string | null = null;
  let nearestDist = Infinity;
  let above: string | null = null;
  let abovePixelY = -Infinity;
  for (const key of keys) {
    const value = tops[key]?.[index];
    if (value === undefined) continue;
    const pixelY = chart.convertToPixel({ gridIndex: 0 }, [index, value])[1];
    const dist = Math.abs(pixelY - y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = key;
    }
    if (pixelY <= y && pixelY > abovePixelY) {
      abovePixelY = pixelY;
      above = key;
    }
  }
  return nearestDist <= 10 ? nearest : above;
}

const sliceToNull = <T,>(vals: readonly T[], idx: number) => vals.map((v, i) => (i > idx ? null : v));
const sliceFrom = <T,>(vals: readonly T[], idx: number) => vals.map((v, i) => (i < idx ? null : v));

export function EChartsAreaChart<TData extends Record<string, unknown>>({
  data,
  config,
  xDataKey,
  className,
  curveType = "monotone",
  enableHoverHighlight = false,
  enableHoverReveal = false,
  selectedDataKey: controlledKey,
  onSelectionChange,
  chartOptions,
  children,
}: EChartsAreaChartProps<TData>) {
  const {
    slots: { showGrid, xAxis, yAxis, tooltip, legend, brush },
    extra: areas,
  } = useStableCartesianSlots(() => {
    const parsedAreas: AreaConfig[] = [];
    const slots = collectCartesianSlots(children, (child) => {
      if (child.type !== Area) return;
      const p = child.props as AreaProps;
      let activeDotVariant: DotVariant = "default";
      Children.forEach(p.children, (nested) => {
        if (isValidElement(nested) && nested.type === ActiveDot) {
          activeDotVariant = (nested.props as { variant?: DotVariant }).variant ?? "default";
        }
      });
      parsedAreas.push({
        dataKey: p.dataKey,
        variant: p.variant ?? "gradient",
        strokeWidth: p.strokeWidth ?? 0.8,
        isClickable: p.isClickable ?? false,
        activeDotVariant,
      });
    });
    return {
      slots,
      extra: parsedAreas,
      signature: cartesianSlotSignature(slots, parsedAreas),
    };
  });

  const seriesKeys = useMemo(() => areas.map((a) => a.dataKey), [areas]);
  const clickableKeys = useMemo(
    () => new Set(areas.filter((a) => a.isClickable).map((a) => a.dataKey)),
    [areas],
  );
  const { selectedKey, selectedRef, toggle } = useSelectionState(controlledKey, onSelectionChange);
  const xCategoryKey = xDataKey ?? xAxis.dataKey ?? Object.keys(data[0] ?? {})[0] ?? "name";

  const interactionRef = useRef({
    plottedTops: {} as Record<string, number[]>,
    seriesKeyByIndex: [] as (string | undefined)[],
    revealIndex: null as number | null,
    revealValues: {} as Record<string, unknown[]>,
    dataLength: 0,
    seriesKeys,
    clickableKeys,
    enableHoverHighlight,
    enableHoverReveal,
  });
  const interaction = interactionRef.current;
  useLayoutEffect(() => {
    interaction.dataLength = data.length;
    interaction.seriesKeys = seriesKeys;
    interaction.clickableKeys = clickableKeys;
    interaction.enableHoverHighlight = enableHoverHighlight;
    interaction.enableHoverReveal = enableHoverReveal;
  }, [
    interaction,
    data.length,
    seriesKeys,
    clickableKeys,
    enableHoverHighlight,
    enableHoverReveal,
  ]);

  const hoverKeyRef = useRef<string | null>(null);
  const toggleWithClear = useCallback(
    (key: string) => {
      if (selectedRef.current !== key && hoverKeyRef.current) {
        hoverKeyRef.current = null;
      }
      toggle(key);
    },
    [selectedRef, toggle],
  );

  const buildOption = useCallback(
    (resolved: ResolvedColors, rendererSize: { width: number; height: number }) => {
      const categories = data.map((row) => String(row[xCategoryKey]));
      const hasSelection = selectedKey !== null;
      const curve =
        curveType === "step"
          ? { smooth: false, step: "middle" as const }
          : { smooth: curveType === "monotone", step: false as const };

      const tops: Record<string, number[]> = {};
      const revealSink: Record<string, unknown[]> = {};
      const series: LineSeriesOption[] = areas.flatMap((area) => {
        const key = area.dataKey;
        const slots = resolved.series[key] ?? [GRAY];
        const values = data.map((row) => Number(row[key]) || 0);
        tops[key] = values;
        const isSelected = selectedKey === key;
        const showUnselected = hasSelection && !isSelected && area.isClickable;
        const opacity =
          selectedKey === null || isSelected
            ? { fill: 0.8, stroke: 1, dot: 1 }
            : { fill: 0.1, stroke: 0.3, dot: 0.3 };
        const paint = seriesPaint(slots);
        const multi = slots.length > 1;
        const activeDot = dotStyle(area.activeDotVariant, paint, resolved.tokens.background);
        const toPoints = (vals: (number | null)[]) =>
          !multi
            ? vals
            : vals.map((value, i) => {
                if (value === null) return null;
                const pointColor = sampleGradient(slots, vals.length > 1 ? i / (vals.length - 1) : 0);
                const style = dotItemStyle(area.activeDotVariant, pointColor, resolved.tokens.background);
                return {
                  value,
                  itemStyle: { ...style, opacity: opacity.dot },
                  emphasis: { itemStyle: { ...style, opacity: 1 } },
                };
              });

        const revealActive = enableHoverReveal && interaction.revealIndex !== null;
        if (enableHoverReveal) revealSink[key] = toPoints(values);
        const mainValues = revealActive ? sliceToNull(values, interaction.revealIndex!) : values;
        const z = isSelected ? 3 : hasSelection ? 1 : 2;
        const mainSeries: LineSeriesOption = {
          id: key,
          name: typeof config[key]?.label === "string" ? config[key]?.label : key,
          type: "line",
          data: toPoints(mainValues),
          smooth: curve.smooth,
          step: curve.step,
          cursor: area.isClickable ? "pointer" : "default",
          triggerEvent: area.isClickable,
          showSymbol: false,
          symbol: "circle",
          symbolSize: activeDot.size,
          z,
          lineStyle: { color: paint, width: area.strokeWidth, opacity: opacity.stroke, type: "solid" },
          itemStyle: multi
            ? { opacity: opacity.dot }
            : { ...activeDot.itemStyle, opacity: opacity.dot },
          areaStyle: {
            color: fillPaint(area.variant, showUnselected, slots, rendererSize),
            opacity: opacity.fill,
          },
          emphasis: {
            focus: enableHoverHighlight && !enableHoverReveal && !hasSelection ? "series" : "none",
            scale: 1,
            ...(multi ? {} : { itemStyle: { ...activeDot.itemStyle, opacity: 1 } }),
          },
          blur: { lineStyle: { opacity: 0.3 }, areaStyle: { opacity: 0.1 }, itemStyle: { opacity: 0.3 } },
        };

        if (!enableHoverReveal) return [mainSeries];
        const revealBase: LineSeriesOption = {
          id: `${REVEAL_PREFIX}${key}`,
          type: "line",
          data: revealActive ? sliceFrom(values, interaction.revealIndex!) : values,
          smooth: curve.smooth,
          step: curve.step,
          connectNulls: false,
          silent: true,
          showSymbol: false,
          symbol: "circle",
          z: z - 1,
          lineStyle: {
            color: resolved.tokens.mutedForeground,
            width: area.strokeWidth,
            type: "solid",
            opacity: revealActive ? 0.3 : 0,
          },
          emphasis: { disabled: true },
          blur: { lineStyle: { opacity: revealActive ? 0.3 : 0 } },
          tooltip: { show: false },
        };
        return [revealBase, mainSeries];
      });

      interaction.plottedTops = tops;
      if (enableHoverReveal) interaction.revealValues = revealSink;
      interaction.seriesKeyByIndex = series.map((s) => {
        const id = String(s.id ?? "");
        return id && !id.startsWith("__") ? id : undefined;
      });

      const { grid } = buildCartesianLayout(legend, xAxis, brush);
      const axes = buildCartesianAxes({
        categories,
        boundaryGap: false,
        showGrid,
        xAxis,
        yAxis,
        tokens: resolved.tokens,
      });
      return {
        grid,
        xAxis: axes.xAxis,
        yAxis: axes.yAxis,
        tooltip: buildCartesianTooltip({
          config,
          tooltip,
          tokens: resolved.tokens,
          selectedKey,
          getHoveredKey: () => hoverKeyRef.current,
        }),
        series,
      };
    },
    [data, xCategoryKey, selectedKey, curveType, areas, config, enableHoverHighlight, enableHoverReveal, interaction, legend, xAxis, yAxis, brush, showGrid, tooltip],
  );

  const onChartInit = useCallback(
    (chart: EChartsInstance) => {
      hoverKeyRef.current = null;
      interaction.revealIndex = null;

      chart.on("click", (params) => {
        const p = params as { seriesId?: string; seriesIndex?: number; event?: { offsetX?: number; offsetY?: number } };
        let id =
          p.seriesId ??
          (typeof p.seriesIndex === "number" ? interaction.seriesKeyByIndex[p.seriesIndex] : undefined);
        if (typeof p.event?.offsetX === "number" && typeof p.event?.offsetY === "number") {
          const hit = resolveAreaAtPixel(chart, interaction.plottedTops, interaction.seriesKeys, p.event.offsetX, p.event.offsetY);
          if (hit) id = hit;
        }
        if (typeof id === "string" && interaction.clickableKeys.has(id)) toggleWithClear(id);
      });

      const applyHoverKey = (key: string | null) => {
        if (hoverKeyRef.current === key) return;
        const prev = hoverKeyRef.current;
        hoverKeyRef.current = key;
        if (prev) chart.dispatchAction({ type: "downplay", seriesId: prev });
        if (key) chart.dispatchAction({ type: "highlight", seriesId: key });
      };

      const pushReveal = (idx: number | null) => {
        const on = idx !== null;
        chart.setOption(
          {
            series: interaction.seriesKeys.flatMap((key) => [
              { id: key, data: on ? sliceToNull(interaction.revealValues[key] ?? [], idx) : (interaction.revealValues[key] ?? []) },
              {
                id: `${REVEAL_PREFIX}${key}`,
                data: on ? sliceFrom(interaction.revealValues[key] ?? [], idx) : (interaction.revealValues[key] ?? []),
                lineStyle: { opacity: on ? 0.3 : 0 },
              },
            ]),
          },
          { silent: true },
        );
        for (const key of interaction.seriesKeys) {
          chart.dispatchAction(on ? { type: "highlight", seriesId: key, dataIndex: idx } : { type: "downplay", seriesId: key });
        }
      };
      const clearReveal = () => {
        if (interaction.revealIndex === null) return;
        interaction.revealIndex = null;
        pushReveal(null);
      };

      const zr = chart.getZr();
      const onMove = (event: { offsetX?: number; offsetY?: number }) => {
        if (interaction.enableHoverReveal) {
          const x = event.offsetX ?? -1;
          const y = event.offsetY ?? -1;
          if (!interaction.dataLength || !chart.containPixel({ gridIndex: 0 }, [x, y])) {
            clearReveal();
            return;
          }
          const idx = Math.max(
            0,
            Math.min(interaction.dataLength - 1, Math.round(chart.convertFromPixel({ gridIndex: 0 }, [x, y])[0])),
          );
          if (idx !== interaction.revealIndex) {
            interaction.revealIndex = idx;
            pushReveal(idx);
          }
          return;
        }
        if (!interaction.enableHoverHighlight || selectedRef.current !== null) return;
        applyHoverKey(
          resolveAreaAtPixel(chart, interaction.plottedTops, interaction.seriesKeys, event.offsetX ?? -1, event.offsetY ?? -1),
        );
      };
      const onOut = () => {
        if (interaction.enableHoverReveal) clearReveal();
        else if (interaction.enableHoverHighlight) applyHoverKey(null);
      };
      zr.on("mousemove", onMove);
      zr.on("globalout", onOut);

      chart.on("mouseover", (params) => {
        if (!interaction.enableHoverHighlight || interaction.enableHoverReveal || selectedRef.current !== null) return;
        const p = params as { seriesIndex?: number; componentType?: string };
        if (p.componentType !== "series" || typeof p.seriesIndex !== "number") return;
        const key = interaction.seriesKeyByIndex[p.seriesIndex];
        if (!key || key === hoverKeyRef.current) return;
        chart.dispatchAction({ type: "downplay", seriesIndex: p.seriesIndex });
        if (hoverKeyRef.current) chart.dispatchAction({ type: "highlight", seriesId: hoverKeyRef.current });
      });

      return () => {
        zr.off("mousemove", onMove);
        zr.off("globalout", onOut);
      };
    },
    [interaction, selectedRef, toggleWithClear],
  );

  const host = useCartesianEChart({
    config,
    seriesKeys,
    chartOptions,
    revealDuration: 1000,
    buildOption,
    onChartInit,
  });

  return (
    <CartesianChartShell
      chartId={host.chartId}
      css={host.css}
      className={className}
      containerRef={host.containerRef}
      mountRef={host.mountRef}
      seriesKeys={seriesKeys}
      config={config}
      selectedKey={selectedKey}
      hoveredKey={null}
      onToggle={toggleWithClear}
    />
  );
}

EChartsAreaChart.Area = Area;
EChartsAreaChart.ActiveDot = ActiveDot;
EChartsAreaChart.XAxis = XAxis;
EChartsAreaChart.YAxis = YAxis;
EChartsAreaChart.Grid = Grid;
EChartsAreaChart.Tooltip = Tooltip;
