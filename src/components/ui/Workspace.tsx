"use client";

import {
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { animate, m, useMotionValue, useReducedMotion } from "motion/react";
import { SPRING_NAV_GLIDE, SWITCH_KNOB_TRANSITION } from "@/lib/motion";

export function Button({
  variant = "secondary",
  size = "default",
  className = "",
  type = "button",
  title,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "menu";
  size?: "default" | "small" | "icon";
}) {
  return (
    <button
      {...props}
      type={type}
      title={title}
      aria-label={props["aria-label"] ?? (size === "icon" ? title : undefined)}
      className={`ui-button ui-button--${variant} ui-button--${size} ${className}`}
    />
  );
}

export function PageHeader({
  title,
  description,
  badge,
  children,
}: {
  title: string;
  description?: string;
  badge?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="workspace-header">
      <div className="workspace-heading">
        <div className="workspace-heading-row">
          <h1>{title}</h1>
          {badge}
        </div>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="workspace-actions">{children}</div>}
    </header>
  );
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  label,
  className = "",
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly {
    value: T;
    label: ReactNode;
    title?: string;
    ariaLabel?: string;
    className?: string;
  }[];
  label: string;
  className?: string;
}) {
  const reducedMotion = useReducedMotion();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const buttonRefs = useRef<Map<T, HTMLButtonElement>>(new Map());
  const hasMeasuredRef = useRef(false);
  const activeValueRef = useRef<T>(value);

  const pillX = useMotionValue(0);
  const pillY = useMotionValue(0);
  const pillW = useMotionValue(0);
  const pillH = useMotionValue(0);
  const pillOpacity = useMotionValue(0);

  useLayoutEffect(() => {
    activeValueRef.current = value;
    const btn = buttonRefs.current.get(value);
    if (!btn) return;

    const left = btn.offsetLeft;
    const top = btn.offsetTop;
    const width = btn.offsetWidth;
    const height = btn.offsetHeight;

    if (!hasMeasuredRef.current || reducedMotion) {
      pillX.set(left);
      pillY.set(top);
      pillW.set(width);
      pillH.set(height);
      pillOpacity.set(1);
      hasMeasuredRef.current = true;
      return;
    }

    const controls = [
      animate(pillX, left, SPRING_NAV_GLIDE),
      animate(pillY, top, SPRING_NAV_GLIDE),
      animate(pillW, width, SPRING_NAV_GLIDE),
      animate(pillH, height, SPRING_NAV_GLIDE),
    ];
    pillOpacity.set(1);

    return () => {
      for (const control of controls) control.stop();
    };
  }, [value, options, reducedMotion, pillX, pillY, pillW, pillH, pillOpacity]);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") return;
    const syncToActive = () => {
      const btn = buttonRefs.current.get(activeValueRef.current);
      if (!btn) return;
      pillX.set(btn.offsetLeft);
      pillY.set(btn.offsetTop);
      pillW.set(btn.offsetWidth);
      pillH.set(btn.offsetHeight);
      pillOpacity.set(1);
      hasMeasuredRef.current = true;
    };
    const observer = new ResizeObserver(syncToActive);
    observer.observe(track);
    return () => observer.disconnect();
  }, [pillX, pillY, pillW, pillH, pillOpacity]);

  return (
    <div
      ref={trackRef}
      className={`ui-segmented overflow-hidden ${className}`.trim()}
      role="group"
      aria-label={label}
    >
      <m.span
        aria-hidden="true"
        className="ui-segmented-pill"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: "auto",
          bottom: "auto",
          zIndex: 0,
          x: pillX,
          y: pillY,
          width: pillW,
          height: pillH,
          opacity: pillOpacity,
        }}
      />
      {options.map((option) => {
        const isActive = value === option.value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              if (el) {
                buttonRefs.current.set(option.value, el);
              } else {
                buttonRefs.current.delete(option.value);
              }
            }}
            type="button"
            title={option.title}
            aria-label={option.ariaLabel}
            aria-pressed={isActive}
            data-has-pill="true"
            className={option.className}
            onClick={() => onChange(option.value)}
          >
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  const reducedMotion = useReducedMotion();
  const [hasToggled, setHasToggled] = useState(false);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="ui-switch"
      onClick={() => {
        setHasToggled(true);
        onChange(!checked);
      }}
    >
      <m.span
        initial={false}
        animate={
          reducedMotion
            ? { x: checked ? 16 : 0, scaleX: 1 }
            : hasToggled
              ? { x: checked ? 16 : 0, scaleX: [1, 1.12, 1] }
              : { x: checked ? 16 : 0, scaleX: 1 }
        }
        whileTap={reducedMotion ? undefined : { scaleX: 1.12 }}
        transition={reducedMotion ? { duration: 0 } : SWITCH_KNOB_TRANSITION}
      />
    </button>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  children,
  compact = false,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`ui-empty ${compact ? "ui-empty--compact" : ""}`}>
      {icon && <div className="ui-empty-icon">{icon}</div>}
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}

export function ExportOptionCard({
  title,
  description,
  icon,
  tone = "neutral",
  disabled = false,
  onClick,
}: {
  title: string;
  description: string;
  icon: ReactNode;
  tone?: "accent" | "neutral";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="w-full flex items-center gap-3.5 p-3.5 rounded-[16px] bg-[var(--ui-surface-pure)] border border-[var(--ui-border)] hover:border-border-accent transition-all text-left cursor-pointer disabled:opacity-60"
    >
      <span
        className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 ${
          tone === "accent"
            ? "bg-accent/12 text-accent"
            : "bg-surface-neutral-100 text-content-neutral-800"
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium text-content-neutral-950">
          {title}
        </div>
        <div className="text-[12px] text-content-neutral-500">{description}</div>
      </div>
    </button>
  );
}
