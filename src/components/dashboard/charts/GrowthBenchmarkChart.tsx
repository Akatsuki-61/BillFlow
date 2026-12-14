"use client";

import { useMemo } from "react";
import {
  EChartsAreaChart,
  type ChartConfig,
} from "@/components/evilcharts/charts/echarts-area-chart";
import { useTasks } from "@/lib/data/DataProvider";
import { buildGrowthBenchmarkData } from "@/lib/widgets/chartData";
import { ChartEmptyNotice } from "./ChartEmptyNotice";

const config = {
  completed: {
    label: "Completed tasks",
    colors: { light: ["#2563eb"], dark: ["#60a5fa"] },
  },
} satisfies ChartConfig;

export function GrowthBenchmarkChart() {
  const { tasks } = useTasks();
  const data = useMemo(() => buildGrowthBenchmarkData(tasks), [tasks]);
  const hasAny = data.some((d) => d.completed > 0);

  return (
    <div className="flex h-full w-full min-h-[260px] flex-col">
      <p className="summary-caption !mt-0 mb-2">
        Completed deliverables per week across the last 8 weeks.
      </p>
      {!hasAny && (
        <ChartEmptyNotice message="No completed tasks in the last 8 weeks. Move tasks to Done to see weekly output." />
      )}
      <EChartsAreaChart
        data={data}
        config={config}
        xDataKey="date"
        className="mt-2 min-h-[205px] w-full flex-1"
        curveType="linear"
      >
        <EChartsAreaChart.Grid />
        <EChartsAreaChart.XAxis dataKey="date" />
        <EChartsAreaChart.YAxis />
        <EChartsAreaChart.Tooltip />
        <EChartsAreaChart.Area
          dataKey="completed"
          variant="lines"
          strokeVariant="solid"
        />
      </EChartsAreaChart>
    </div>
  );
}
