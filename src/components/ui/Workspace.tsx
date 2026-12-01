"use client";

import {
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { GlassButton, GlassTabs } from "@/components/liquid-glass";
import { Switch as LiquidSwitch } from "@/components/liquid-glass/controls/Switch";
import { useGlassAccent } from "@/lib/liquid-glass-theme";

export function Button({
  variant = "secondary",
  size = "default",
  glass = false,
  pull,
  className = "",
  type = "button",
  title,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "menu";
  size?: "default" | "small" | "icon";
  glass?: boolean | "clear" | "tinted";
  pull?: boolean;
}) {
  if (glass) {
    const material =
      glass === true ? (variant === "primary" ? "tinted" : "clear") : glass;
    const glassSize = size === "small" ? "sm" : "md";
    const colorClass =
      material === "tinted" && variant === "primary"
        ? "bg-accent-solid text-white"
        : material === "tinted" && variant === "danger"
          ? "bg-rose-600 text-white"
          : "";
    return (
      <GlassButton
        {...(props as Record<string, unknown>)}
        type={type}
        title={title}
        material={material}
        size={glassSize}
        pull={pull ?? variant === "primary"}
        aria-label={props["aria-label"] ?? (size === "icon" ? title : undefined)}
        className={`${size === "icon" ? "!px-0 w-9" : ""} ${colorClass} ${className}`}
      >
        {children}
      </GlassButton>
    );
  }
  return (
    <button
      {...props}
      type={type}
      title={title}
      aria-label={props["aria-label"] ?? (size === "icon" ? title : undefined)}
      className={`ui-button ui-button--${variant} ui-button--${size} ${className}`}
    >
      {children}
    </button>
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
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: ReactNode }[];
  label: string;
}) {
  return (
    <GlassTabs<T>
      aria-label={label}
      value={value}
      onValueChange={onChange}
      options={options.map((option) => ({
        value: option.value,
        label: option.label,
      }))}
      highlightClassName="bg-[var(--ui-surface-pure)] shadow-[var(--ui-keycap-shadow)]"
    />
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  name,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  name?: string;
}) {
  const { color, theme } = useGlassAccent();

  return (
    <label
      className={`inline-flex items-center ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
      data-glass-control=""
    >
      <span className="sr-only">{label}</span>
      <LiquidSwitch
        checked={checked}
        onChange={onChange}
        label=""
        size="sm"
        disabled={disabled}
        name={name}
        color={color}
        theme={theme}
      />
    </label>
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
