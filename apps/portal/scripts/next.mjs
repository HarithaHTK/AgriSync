// Runs the Next.js CLI on PORTAL_PORT from the repo-root .env.
// (`next` only reads its port from --port or PORT, and doesn't see the root .env.)
// Usage: node scripts/next.mjs <dev|start> [...args]
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

try {
  process.loadEnvFile("../../.env");
} catch {}

const port = process.env.PORTAL_PORT ?? "3000";
const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");

const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2), "--port", port], {
  stdio: "inherit",
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => child.kill(signal));
}
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
