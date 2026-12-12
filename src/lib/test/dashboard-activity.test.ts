import { it, expect } from "vitest";
import { buildDotMatrixBuckets } from "@/components/dashboard/DashboardMetricsContext";

const now = new Date(2026, 11, 12);
it("shows no dots and no peak when the visible range has no activity", () => {
  for (const input of [[], ["2025-12-01", "2026-12-13", null, "invalid"]]) {
    const result = buildDotMatrixBuckets(input, now);
    expect(result.peakLabel).toBe("");
    expect(result.buckets.every(bucket => bucket.dots === 0 && !bucket.isPeak)).toBe(true);
  }
});

it("highlights ties and labels the latest real peak", () => {
  const result = buildDotMatrixBuckets(["2026-09-01", "2026-12-11"], now);
  expect(result.buckets.filter(bucket => bucket.isPeak)).toHaveLength(2);
  expect(result.peakLabel).toBe(result.buckets.at(-1)?.label);
  const single = buildDotMatrixBuckets(["2026-10-20"], now);
  expect(single.buckets.filter(bucket => bucket.dots > 0)).toHaveLength(1);
  expect(single.peakLabel).toBe("Oct");
});
