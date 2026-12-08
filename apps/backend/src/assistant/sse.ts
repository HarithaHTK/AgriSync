import { HttpException, Logger } from "@nestjs/common";
import type { Request, Response } from "express";

/** Comments sent while nothing else is, so proxies and idle-socket timeouts don't cut a slow answer off. */
const HEARTBEAT_MS = 15_000;

/** Where a streaming answer writes its events. Writes after the client has gone are ignored. */
export interface SseSink {
  send(event: string, data: unknown): void;
  /** Aborted when the client disconnects. */
  readonly signal: AbortSignal;
}

const logger = new Logger("AssistantStream");

/**
 * Answers a request with Server-Sent Events (text/event-stream) written by `run`. Call it only after every check
 * that should give a normal HTTP error (auth, validation, 403, 503): once the stream opens, the status is 200 and a
 * failure is sent as an `error` event with a `message`. The stream ends when `run` finishes.
 */
export async function streamSse(req: Request, res: Response, run: (sink: SseSink) => Promise<void>): Promise<void> {
  const abort = new AbortController();
  let open = true;
  const finish = () => {
    if (!open) return;
    open = false;
    clearInterval(heartbeat);
  };
  // The response closing before we end it means the client went away.
  res.on("close", () => {
    if (open) abort.abort();
    finish();
  });

  res.status(200);
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  // no-transform: compression middleware (Next's included) must not buffer the stream.
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  const write = (chunk: string) => {
    if (open && !res.writableEnded) res.write(chunk);
  };
  const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);
  heartbeat.unref();
  const sink: SseSink = {
    send: (event, data) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
    signal: abort.signal,
  };

  try {
    await run(sink);
  } catch (e) {
    if (!abort.signal.aborted) {
      const message = e instanceof HttpException ? e.message : "The AI assistant couldn't answer right now. Try again in a moment.";
      if (!(e instanceof HttpException)) logger.error("Stream failed", e instanceof Error ? e.stack : String(e));
      sink.send("error", { message });
    }
  } finally {
    finish();
    if (!res.writableEnded) res.end();
  }
}
