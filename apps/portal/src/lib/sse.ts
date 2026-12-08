import { apiErrors } from "./api";

/** One Server-Sent Event: its name and its JSON data. */
export interface StreamEvent {
  event: string;
  data: unknown;
}

export type StreamResult = { ok: true } | { ok: false; errors: string[] };

/**
 * Calls a backend streaming endpoint (text/event-stream, through the /api rewrite) and hands each event to `onEvent`
 * as it arrives. A non-2xx answer (checks fail before the stream opens) is returned as errors, like apiRequest; an
 * `error` event from the stream is returned the same way. Keep-alive comments are skipped. Aborting `signal` stops
 * reading and returns ok: false with no errors.
 */
export async function streamRequest(
  method: "GET" | "POST",
  path: string,
  body: unknown,
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<StreamResult> {
  try {
    const res = await fetch(path, {
      method,
      headers: { Accept: "text/event-stream", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    if (!res.ok || !res.body) return { ok: false, errors: apiErrors(res.status, await res.json().catch(() => null)) };

    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value.replace(/\r\n/g, "\n");
      let end: number;
      while ((end = buffer.indexOf("\n\n")) >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const e = parseBlock(block);
        if (!e) continue;
        if (e.event === "error") return { ok: false, errors: [(e.data as { message?: string })?.message ?? "Something went wrong."] };
        onEvent(e);
      }
    }
    return { ok: true };
  } catch {
    if (signal?.aborted) return { ok: false, errors: [] };
    return { ok: false, errors: ["Can't reach the server. Please try again."] };
  }
}

function parseBlock(block: string): StreamEvent | null {
  let event = "message";
  const data: string[] = [];
  for (const line of block.split("\n")) {
    if (!line || line.startsWith(":")) continue;
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
  }
  if (!data.length) return null;
  try {
    return { event, data: JSON.parse(data.join("\n")) };
  } catch {
    return null;
  }
}
