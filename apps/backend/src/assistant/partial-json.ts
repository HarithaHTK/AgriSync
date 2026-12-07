/**
 * Parses JSON that is still being written (a streamed Gemini reply), so a brief can be shown while it's generated.
 * An open string is closed where it stops, open objects and arrays are closed, and a half-written key, number or
 * literal is left out. Returns null when nothing usable has arrived yet.
 */
export function parsePartialJson(text: string): unknown {
  const t = text.trim();
  if (!t) return null;
  try {
    return JSON.parse(t);
  } catch {}

  const stack: string[] = [];
  const closers = () => [...stack].reverse().join("");
  /** Places where the text can be cut and closed: after an opening or closing bracket, or before a comma. */
  const cuts: { at: number; closers: string }[] = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{" || c === "[") {
      stack.push(c === "{" ? "}" : "]");
      cuts.push({ at: i + 1, closers: closers() });
    } else if (c === "}" || c === "]") {
      stack.pop();
      cuts.push({ at: i + 1, closers: closers() });
    } else if (c === ",") cuts.push({ at: i, closers: closers() });
  }

  const attempts: string[] = [];
  if (inString) {
    // Drop a half-written escape (\ or \u12) before closing the string.
    let head = t.replace(/\\u[0-9a-fA-F]{0,3}$/, "");
    if (escaped && head === t) head = t.slice(0, -1);
    attempts.push(`${head}"${closers()}`);
  } else {
    attempts.push(t + closers());
  }
  for (let i = cuts.length - 1; i >= 0; i--) attempts.push(t.slice(0, cuts[i].at) + cuts[i].closers);

  for (const attempt of attempts) {
    try {
      return JSON.parse(attempt);
    } catch {}
  }
  return null;
}
