// Builds the AgriSync PrimeReact themes into public/themes (gitignored); runs before dev/build.
//
// Lara's theme.css is compiled: colors are hard-coded hex/rgba values repeated throughout (not just
// CSS variables), so overriding --primary-color alone would leave buttons, focus rings, checkboxes
// etc. unchanged. Instead we take Lara Green and remap its color tokens to the AgriSync design palette
// (images/ mockups): Tailwind blue primary on zinc neutrals.
//   light: white surfaces, zinc-950 text, blue-500 #2b7fff primary
//   dark:  zinc-950 #09090b surfaces, zinc-50 text, blue-600 #155dfc primary
// layout.tsx links the light or dark file with media="(prefers-color-scheme: …)".
// Semantic colors (success/info/warn/danger) and Prime's named palettes (--green-*, …) are untouched.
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
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** --primary-50…900 the way Lara derives them from the 500 color: tints toward white, shades toward black. */
const SCALE = {
  50: [0.95, "#ffffff"], 100: [0.76, "#ffffff"], 200: [0.57, "#ffffff"], 300: [0.38, "#ffffff"], 400: [0.19, "#ffffff"],
  500: [0, "#ffffff"], 600: [0.15, "#000000"], 700: [0.3, "#000000"], 800: [0.45, "#000000"], 900: [0.6, "#000000"],
};
const scaleColor = (base, step) => (SCALE[step] ? mix(base, SCALE[step][1], SCALE[step][0]) : null);

/**
 * primary: the new --primary-500; the rest of the --primary-N scale is derived from it.
 * exact:   literal string → replacement (hex colors, or full rgba() values).
 * rgb:     "r, g, b" triplet → new triplet with the alpha kept (`rgba(16, 185, 129, 0.24)`).
 * All replacements run in one pass, so a new value is never re-matched by another rule.
 */
const THEMES = {
  "agrisync-light": {
    from: "lara-light-green",
    primary: "#2b7fff",
    exact: {
      // Primary (Lara emerald → Tailwind blue)
      "#10b981": "#2b7fff", // primary
      "#059669": "#155dfc", // primary hover
      "#047857": "#1447e6", // highlight text / primary active
      "#a7f3d0": "#bedbff", // focus ring
      "#f0fdfa": "#eff6ff", // highlight background
      "#71f3c8": "#8ec5ff", // button focus ring
      "#80eed5": "#8ec5ff", // org chart highlight toggler
      "#99f1dd": "#bedbff", // tree drop point
      // Neutrals (Tailwind gray → zinc)
      "#4b5563": "#09090b", // text
      "#6b7280": "#71717a", // secondary text
      "#374151": "#27272a",
      "#1f2937": "#18181b",
      "#111827": "#09090b",
      "#d1d5db": "#e4e4e7", // input borders
      "#e5e7eb": "#ebebed", // card / table / divider borders (design)
      "#f3f4f6": "#f4f4f5", // muted fills
      "#f9fafb": "#ffffff", // surface-ground: page is white in the design
      "#dfe7ef": "#ebebed", // surface-border (design)
      "#9ca3af": "#a1a1aa", // hover/indicator grays
    },
    rgb: { "16, 185, 129": "43, 127, 255" },
  },
  "agrisync-dark": {
    from: "lara-dark-green",
    primary: "#155dfc",
    exact: {
      // Primary
      "#34d399": "#155dfc", // primary
      "#6ee7b7": "#2b7fff", // primary hover
      "#a7f3d0": "#51a2ff", // primary active
      "#10b981": "#2b7fff", // misc primary accents
      "#030712": "#ffffff", // text on primary (white, as in the design)
      // Surfaces (Tailwind slate → zinc); cards sit on the page color with a border, as in the design
      "#111827": "#09090b", // ground / section / surface-0
      "#1f2937": "#09090b", // card / overlay
      "#374151": "#27272a",
      "#424b57": "#27272a", // input / checkbox borders (zinc-800, as in the design)
      "#1c2127": "#09090b", // page color used in focus-ring offsets
      "#1c2532": "#18181b", // striped rows
      "#4b5563": "#52525b",
      "#6b7280": "#71717a",
      "#9ca3af": "#a1a1aa",
      // Text and borders (Lara uses white alphas)
      "rgba(255, 255, 255, 0.87)": "#fafafa", // text
      "rgba(255, 255, 255, 0.6)": "#a1a1aa", // secondary text
      "rgba(255, 255, 255, 0.1)": "#27272a", // surface-border
    },
    rgb: {
      "52, 211, 153": "21, 93, 252", // translucent primary: highlight bg, focus ring
      "16, 185, 129": "43, 127, 255",
      "24, 111, 80": "20, 71, 230",
      "37, 173, 124": "43, 127, 255",
    },
  },
};

function build(name, { from, primary, exact, rgb }) {
  const src = readFileSync(join(laraDir, from, "theme.css"), "utf8");

  // Recompute the --primary-N scale from the new primary.
  if (!/--primary-500:/.test(src)) throw new Error(`copy-themes: ${from} has no --primary-500`);
  let css = src.replace(/(--primary-(\d+):\s*)#[0-9a-f]{6}/gi, (match, prefix, step) => {
    const color = scaleColor(primary, step);
    return color ? prefix + color : match;
  });

  // One combined pass over exact strings and rgb triplets.
  const rules = [
    ...Object.entries(exact).map(([from, to]) => ({ key: from, re: escapeRe(from), to: () => to })),
    ...Object.entries(rgb).map(([from, to]) => ({
      key: `rgb(${from})`,
      re: `rgba?\\(\\s*${from.replace(/,\s*/g, ",\\s*")}\\s*(?:,\\s*[\\d.]+\\s*)?\\)`,
      to: (m) => {
        const alpha = m.match(/,\s*([\d.]+)\s*\)$/);
        return m.split(",").length === 4 && alpha ? `rgba(${to}, ${alpha[1]})` : `rgb(${to})`;
      },
    })),
  ];
  const hits = new Map(rules.map((r) => [r.key, 0]));
  const combined = new RegExp(rules.map((r) => `(${r.re})`).join("|"), "gi");
  css = css.replace(combined, (match, ...groups) => {
    const i = groups.findIndex((g, idx) => idx < rules.length && g !== undefined);
    hits.set(rules[i].key, hits.get(rules[i].key) + 1);
    return rules[i].to(match);
  });

  const missing = [...hits].filter(([, n]) => n === 0).map(([k]) => k);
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
