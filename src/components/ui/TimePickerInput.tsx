"use client";

import React, { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Clock } from "@/components/icons";
import {
  GlassPopover,
  GlassPopoverContent,
  GlassPopoverTrigger,
} from "@/components/liquid-glass/glass-popover";

interface TimeChangeEvent {
  target: { value: string };
  currentTarget: { value: string };
}

export interface TimePickerInputProps {
  id?: string;
  value: string;
  onChange: (event: TimeChangeEvent) => void;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
  placeholder?: string;
}

interface ParsedTime {
  hour12: number; // 1..12
  minute: number; // 0..59
  period: "AM" | "PM";
}

const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => i);

function parseTime24(value: string): ParsedTime | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hour24 = Number(match[1]);
  const minute = Number(match[2]);
  if (
    Number.isNaN(hour24) ||
    Number.isNaN(minute) ||
    hour24 < 0 ||
    hour24 > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  const period: "AM" | "PM" = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return { hour12, minute, period };
}

function formatTime24(hour12: number, minute: number, period: "AM" | "PM"): string {
  const hour24 =
    period === "AM"
      ? hour12 === 12
        ? 0
        : hour12
      : hour12 === 12
        ? 12
        : hour12 + 12;
  return `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function formatDisplay12(parsed: ParsedTime | null, placeholder = "--:-- --"): string {
  if (!parsed) return placeholder;
  return `${String(parsed.hour12).padStart(2, "0")}:${String(parsed.minute).padStart(2, "0")} ${parsed.period}`;
}

function centerItemInContainer(container: HTMLElement | null, item: HTMLElement | null) {
  if (!container || !item) return;
  const targetTop = item.offsetTop - container.clientHeight / 2 + item.clientHeight / 2;
  container.scrollTop = Math.max(0, targetTop);
}

export function TimePickerInput({
  id,
  value,
  onChange,
  disabled = false,
  required = false,
  className = "",
  "aria-label": ariaLabel,
  title,
  placeholder = "--:-- --",
}: TimePickerInputProps) {
  const popoverId = useId();
  const hourListRef = useRef<HTMLDivElement | null>(null);
  const minuteListRef = useRef<HTMLDivElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);

  const parsed = useMemo(() => parseTime24(value), [value]);
  const activeHour = parsed?.hour12 ?? 9;
  const activeMinute = parsed?.minute ?? 0;
  const activePeriod: "AM" | "PM" = parsed?.period ?? "AM";

  const emitChange = useCallback(
    (nextValue: string) => {
      onChange({
        target: { value: nextValue },
        currentTarget: { value: nextValue },
      });
    },
    [onChange],
  );

  useLayoutEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => {
      const hourBtn = hourListRef.current?.querySelector<HTMLElement>(
        `[data-hour="${activeHour}"]`,
      );
      const minBtn = minuteListRef.current?.querySelector<HTMLElement>(
        `[data-minute="${activeMinute}"]`,
      );
      centerItemInContainer(hourListRef.current, hourBtn ?? null);
      centerItemInContainer(minuteListRef.current, minBtn ?? null);
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  return (
    <GlassPopover
      open={isOpen}
      onOpenChange={(next) => {
        if (!disabled) setIsOpen(next);
      }}
      modal={false}
    >
      <GlassPopoverTrigger
        id={id}
        aria-controls={isOpen ? popoverId : undefined}
        aria-label={ariaLabel}
        title={title}
        disabled={disabled}
        className={`!h-10 !rounded-[12px] !px-3.5 !text-[13px] !font-normal !justify-between w-full text-left ${
          disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"
        } ${className}`}
      >
        <span className="inline-flex items-center justify-between gap-2 w-full min-w-0">
          <span
            className={`tabular-nums truncate ${
              parsed ? "" : "opacity-55"
            }`}
          >
            {formatDisplay12(parsed, placeholder)}
          </span>
          <Clock className="w-3.5 h-3.5 opacity-60 shrink-0 pointer-events-none" />
        </span>
      </GlassPopoverTrigger>

      <GlassPopoverContent
        id={popoverId}
        over="edge"
        side="bottom"
        align="start"
        aria-label={ariaLabel ? `${ariaLabel} selector` : "Time selector"}
        className="z-[200] !w-[244px] rounded-[22px] !p-2.5 select-none"
      >
        <div className="grid grid-cols-[1fr_1fr_auto] divide-x divide-current/10 rounded-xl overflow-hidden">
          {/* Hours (01 - 12) */}
          <div className="flex flex-col">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider opacity-60 text-center border-b border-current/10">
              Hr
            </div>
            <div
              ref={hourListRef}
              className="h-44 overflow-y-auto custom-scrollbar p-1 space-y-0.5"
            >
              {HOURS_12.map((h) => {
                const isSelected = parsed?.hour12 === h;
                return (
                  <button
                    key={h}
                    type="button"
                    data-glass-pick=""
                    data-hour={h}
                    onClick={() => emitChange(formatTime24(h, activeMinute, activePeriod))}
                    className={`w-full h-8 rounded-lg text-xs tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-accent-solid text-white font-semibold"
                        : "hover:bg-current/10"
                    }`}
                  >
                    {String(h).padStart(2, "0")}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Minutes (00 - 59) */}
          <div className="flex flex-col">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider opacity-60 text-center border-b border-current/10">
              Min
            </div>
            <div
              ref={minuteListRef}
              className="h-44 overflow-y-auto custom-scrollbar p-1 space-y-0.5"
            >
              {MINUTES_60.map((m) => {
                const isSelected = parsed?.minute === m;
                return (
                  <button
                    key={m}
                    type="button"
                    data-glass-pick=""
                    data-minute={m}
                    onClick={() => emitChange(formatTime24(activeHour, m, activePeriod))}
                    className={`w-full h-8 rounded-lg text-xs tabular-nums flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-accent-solid text-white font-semibold"
                        : "hover:bg-current/10"
                    }`}
                  >
                    {String(m).padStart(2, "0")}
                  </button>
                );
              })}
            </div>
          </div>

          {/* AM / PM */}
          <div className="flex flex-col w-14">
            <div className="px-1.5 py-1 text-[10px] font-bold uppercase tracking-wider opacity-60 text-center border-b border-current/10">
              AM/PM
            </div>
            <div className="flex flex-col gap-1 p-1.5">
              {(["AM", "PM"] as const).map((period) => {
                const isSelected = activePeriod === period && parsed !== null;
                return (
                  <button
                    key={period}
                    type="button"
                    data-glass-pick=""
                    onClick={() => emitChange(formatTime24(activeHour, activeMinute, period))}
                    className={`w-full h-9 rounded-lg text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-accent-solid text-white"
                        : "hover:bg-current/10"
                    }`}
                  >
                    {period}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-current/10">
          {!required && parsed ? (
            <button
              type="button"
              data-glass-pick=""
              onClick={() => {
                emitChange("");
                setIsOpen(false);
              }}
              className="text-[11px] font-medium opacity-70 hover:opacity-100 cursor-pointer px-1.5 py-0.5 rounded"
            >
              Clear
            </button>
          ) : (
            <span className="text-[11px] font-medium opacity-70 tabular-nums">
              {formatDisplay12(parsed ?? { hour12: activeHour, minute: activeMinute, period: activePeriod })}
            </span>
          )}
          <button
            type="button"
            data-glass-pick=""
            onClick={() => {
              if (!parsed) {
                emitChange(formatTime24(activeHour, activeMinute, activePeriod));
              }
              setIsOpen(false);
            }}
            className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-accent-solid text-white hover:opacity-90 cursor-pointer"
          >
            Done
          </button>
        </div>
      </GlassPopoverContent>
    </GlassPopover>
  );
}
