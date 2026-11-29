// Builds the AgriSync PrimeReact themes into public/themes (gitignored); runs before dev/build.
//
// Lara's theme.css is compiled: brand colors are hard-coded hex/rgba values repeated throughout
// (not just CSS variables), so overriding --primary-color alone would leave buttons, focus rings,
// checkboxes etc. emerald. Instead we take Lara Green and remap its brand tokens to the logo palette:
//   light: leaf-green primary          dark: lime-leaf primary on forest-green surfaces
// layout.tsx links the light or dark file with media="(prefers-color-scheme: …)".
// Semantic colors (success/info/warn/danger) and Prime's --green-*/--teal-* palettes are untouched.
//
// If a primereact upgrade changes Lara's palette, a mapped token goes missing and this throws,
// rather than silently producing a half-recolored theme.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const laraDir = join(dirname(require.resolve("primereact/package.json")), "resources", "themes");
const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "themes");

// ---- color helpers ----
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const mix = (hex, target, amount) => toHex(toRgb(hex).map((v, i) => v + (toRgb(target)[i] - v) * amount));

/** --primary-50…900 the way Lara derives them from the 500 color: tints toward white, shades toward black. */
const SCALE = {
  50: [0.95, "#ffffff"], 100: [0.76, "#ffffff"], 200: [0.57, "#ffffff"], 300: [0.38, "#ffffff"], 400: [0.19, "#ffffff"],
  500: [0, "#ffffff"], 600: [0.15, "#000000"], 700: [0.3, "#000000"], 800: [0.45, "#000000"], 900: [0.6, "#000000"],
};
const scaleColor = (base, step) => (SCALE[step] ? mix(base, SCALE[step][1], SCALE[step][0]) : null);

/**
 * hex: exact replacements. rgb: "r, g, b" triplet → new triplet, alpha kept (`rgba(16, 185, 129, 0.24)`).
 * primary: the new --primary-500; the rest of the --primary-N scale is derived from it.
 */
const THEMES = {
  "agrisync-light": {
    from: "lara-light-green",
    primary: "#3a7d15",
    hex: {
      "#10b981": "#3a7d15", // primary (white text 4.9:1)
      "#059669": "#326c12", // primary hover
      "#047857": "#2d6412", // highlight text / primary active
      "#a7f3d0": "#c6e6a3", // focus ring
      "#f0fdfa": "#eef7e4", // highlight background
      "#71f3c8": "#b4dd8a", // button focus ring
      "#80eed5": "#a9d77b", // org chart highlight toggler
      "#99f1dd": "#bde39a", // tree drop point
      "#f9fafb": "#f6f8f3", // surface-ground: faint green-gray
    },
    rgb: { "16, 185, 129": "58, 125, 21" },
  },
  "agrisync-dark": {
    from: "lara-dark-green",
    primary: "#8fd14f",
    hex: {
      "#34d399": "#8fd14f", // primary (dark text 9.7:1)
      "#6ee7b7": "#a4dc6c", // primary hover
      "#a7f3d0": "#bce78f", // primary active
      "#10b981": "#6fb52f", // misc primary accents
      "#030712": "#0c1a11", // text on primary
      // Forest-green surfaces (Lara dark uses Tailwind slate).
      "#111827": "#0c1a11", // ground / section / surface-0
      "#1f2937": "#13261a", // card / overlay / surface-50
      "#374151": "#1f3828",
      "#424b57": "#2a4433",
      "#4b5563": "#36513f",
      "#6b7280": "#5b7563",
      "#9ca3af": "#93a89a",
    },
    rgb: {
      "52, 211, 153": "143, 209, 79", // translucent primary: highlight bg, focus ring
      "16, 185, 129": "111, 181, 47",
      "24, 111, 80": "45, 100, 18",
      "37, 173, 124": "100, 170, 45",
    },
  },
};

function build(name, { from, primary, hex, rgb }) {
  const src = readFileSync(join(laraDir, from, "theme.css"), "utf8");
  const missing = [];
  let css = src;

  // Recompute the --primary-N scale from the new primary.
  if (!/--primary-500:/.test(src)) missing.push("--primary-500");
  css = css.replace(/(--primary-(\d+):\s*)#[0-9a-f]{6}/gi, (match, prefix, step) => {
    const color = scaleColor(primary, step);
    return color ? prefix + color : match;
  });

  for (const [oldHex, newHex] of Object.entries(hex)) {
    const re = new RegExp(oldHex, "gi");
    if (!re.test(css)) missing.push(oldHex);
    css = css.replace(re, newHex);
  }
  for (const [oldRgb, newRgb] of Object.entries(rgb)) {
    const re = new RegExp(`rgba?\\(\\s*${oldRgb.replace(/,\s*/g, ",\\s*")}\\s*(,\\s*[\\d.]+\\s*)?\\)`, "gi");
    if (!re.test(css)) missing.push(`rgb(${oldRgb})`);
    css = css.replace(re, (_, alpha) => (alpha ? `rgba(${newRgb}${alpha})` : `rgb(${newRgb})`));
  }

  if (missing.length) {
    throw new Error(`copy-themes: ${from} no longer contains ${missing.join(", ")}; update the map in scripts/copy-themes.mjs`);
  }

  const dest = join(outDir, name);
  mkdirSync(dest, { recursive: true });
  writeFileSync(join(dest, "theme.css"), `/* Generated by scripts/copy-themes.mjs from primereact ${from}. Do not edit. */\n${css}`);
  cpSync(join(laraDir, from, "fonts"), join(dest, "fonts"), { recursive: true });
}

rmSync(outDir, { recursive: true, force: true });
for (const [name, theme] of Object.entries(THEMES)) build(name, theme);
