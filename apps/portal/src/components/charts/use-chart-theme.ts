"use client";

import { useEffect, useState } from "react";

/** CSS tokens the charts use. Chart.js draws on a canvas, so `var(--…)` has to be resolved to real colors first. */
const TOKENS = {
  green: "--green-500",
  blue: "--blue-500",
  lightBlue: "--blue-400",
  yellow: "--yellow-500",
  teal: "--teal-500",
  red: "--red-500",
  lightRed: "--red-400",
  indigo: "--indigo-400",
  orange: "--orange-400",
  text: "--text-color",
  muted: "--text-color-secondary",
  grid: "--surface-border",
} as const;

export type ChartPalette = Record<keyof typeof TOKENS, string>;

/** Neutral stand-ins for the server render and the first paint, before the real tokens are read. */
const FALLBACK: ChartPalette = {
  green: "#22c55e", blue: "#3b82f6", lightBlue: "#60a5fa", yellow: "#eab308", teal: "#14b8a6", red: "#ef4444",
  lightRed: "#f87171", indigo: "#818cf8", orange: "#fb923c", text: "#334155", muted: "#64748b", grid: "#e2e8f0",
};

function read(): ChartPalette {
  const style = getComputedStyle(document.documentElement);
  const out = { ...FALLBACK };
  for (const [key, token] of Object.entries(TOKENS) as [keyof ChartPalette, string][]) {
    const value = style.getPropertyValue(token).trim();
    if (value) out[key] = value;
  }
  return out;
}

/**
 * The theme's colors for charts, kept up to date when the light/dark toggle changes `<html data-theme>`, plus the
 * base options every chart shares (legend, ticks and grid in theme colors; height comes from the container).
 */
export function useChartTheme() {
  const [palette, setPalette] = useState<ChartPalette>(FALLBACK);

  useEffect(() => {
    setPalette(read());
    const observer = new MutationObserver(() => setPalette(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class", "style"] });
    return () => observer.disconnect();
  }, []);

  const legend = { position: "bottom" as const, labels: { color: palette.text, usePointStyle: true, boxWidth: 8, padding: 14 } };
  const axis = { ticks: { color: palette.muted }, grid: { color: palette.grid }, border: { color: palette.grid } };

  return { palette, legend, axis, base: { maintainAspectRatio: false, responsive: true } };
}
