// Copies the PrimeReact Lara Green themes into public/themes so layout.tsx can load the light
// or dark one with a <link media="(prefers-color-scheme: …)">: no JS, follows the OS setting.
// Runs before dev/build; the output is gitignored.
import { cpSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const THEMES = ["lara-light-green", "lara-dark-green"];

const require = createRequire(import.meta.url);
const themesDir = join(dirname(require.resolve("primereact/package.json")), "resources", "themes");
const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "themes");

rmSync(outDir, { recursive: true, force: true });
for (const theme of THEMES) {
  cpSync(join(themesDir, theme), join(outDir, theme), { recursive: true });
}
