"use client";

export function ChartEmptyNotice({
  message,
  className = "mb-2",
}: {
  message: string;
  className?: string;
}) {
  return (
    <div
      className={`${className} px-3 py-1.5 rounded-lg bg-surface-neutral-50 border border-line-neutral-100 text-[11px] text-content-neutral-500 text-center`}
    >
      {message}
    </div>
  );
}
