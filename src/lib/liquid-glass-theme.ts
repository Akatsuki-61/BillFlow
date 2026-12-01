"use client";

import { useEffect, useState } from "react";
import type { GlassOptics } from "@/components/liquid-glass";
import type { AccentPreference, ResolvedTheme } from "@/lib/theme";

export const ACCENT_HEX_MAP: Record<
  AccentPreference,
  { light: string; dark: string }
> = {
  purple: { light: "#7c3aed", dark: "#8b5cf6" },
  blue: { light: "#2563eb", dark: "#3b82f6" },
  emerald: { light: "#059669", dark: "#10b981" },
  rose: { light: "#e11d48", dark: "#f43f5e" },
  amber: { light: "#d97706", dark: "#f59e0b" },
  indigo: { light: "#4f46e5", dark: "#6366f1" },
};

export const GLASS_PANE_OPTICS: GlassOptics = {
  borderColor: "#000000",
  borderAlpha: 0.08,
  borderWidth: 0.3,
  frostMix: 0.89,
  frostEdge: 1.15,
  bendDepth: 0.7,
  bendCurve: 12,
  dark: {
    tintColor: "#000000",
    borderColor: "#ffffff",
    borderAlpha: 0.79,
  },
};

function readDomGlassState(): { color: string; theme: ResolvedTheme } {
  if (typeof document === "undefined") {
    return { color: ACCENT_HEX_MAP.purple.light, theme: "light" };
  }
  const root = document.documentElement;
  const theme: ResolvedTheme =
    root.dataset.theme === "dark" ? "dark" : "light";
  const rawAccent = root.dataset.accent as AccentPreference | undefined;
  const accent: AccentPreference =
    rawAccent && rawAccent in ACCENT_HEX_MAP ? rawAccent : "purple";
  return {
    color: ACCENT_HEX_MAP[accent][theme],
    theme,
  };
}

/**
 * Resolves the active profile's CSS accent and light/dark theme into exact hex
 * colors required by Liquid Glass Three.js controls (`Switch`, `Checkbox`, `RangeSlider`).
 */
export function useGlassAccent(): { color: string; theme: ResolvedTheme } {
  const [state, setState] = useState<{ color: string; theme: ResolvedTheme }>(
    readDomGlassState,
  );

  useEffect(() => {
    setState(readDomGlassState());
    const observer = new MutationObserver(() => {
      setState(readDomGlassState());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent"],
    });
    return () => observer.disconnect();
  }, []);

  return state;
}
