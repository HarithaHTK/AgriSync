"use client";

import { useEffect, useState } from "react";
import { DARK_QUERY, THEME_STORAGE_KEY, type Theme } from "./theme-script";

/**
 * Light/dark theme. `data-theme` on <html> is the single source of truth: globals.css keys its dark
 * styles off it, and the generated PrimeReact theme files are swapped via the <link> `media`.
 * The theme follows the OS until the user picks one; that choice is remembered in this browser.
 * THEME_BOOTSTRAP (theme-script.ts, inlined in the root layout's <head>) applies it before first paint.
 */

export type { Theme };

function storedTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY);
    return t === "light" || t === "dark" ? t : null;
  } catch {
    return null;
  }
}

const osTheme = (): Theme => (matchMedia(DARK_QUERY).matches ? "dark" : "light");

export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const light = document.getElementById("theme-light") as HTMLLinkElement | null;
  const dark = document.getElementById("theme-dark") as HTMLLinkElement | null;
  if (light) light.media = theme === "light" ? "all" : "not all";
  if (dark) dark.media = theme === "dark" ? "all" : "not all";
}

/** Current theme plus a setter that remembers the user's choice. Keeps following the OS until then. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  const [theme, setThemeState] = useState<Theme>("light");

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    setThemeState(current === "dark" ? "dark" : "light");

    const media = matchMedia(DARK_QUERY);
    const onOsChange = () => {
      if (storedTheme()) return; // the user's choice wins
      const next = osTheme();
      applyTheme(next);
      setThemeState(next);
    };
    media.addEventListener("change", onOsChange);
    return () => media.removeEventListener("change", onOsChange);
  }, []);

  function setTheme(next: Theme) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {}
    applyTheme(next);
    setThemeState(next);
  }

  return [theme, setTheme];
}
