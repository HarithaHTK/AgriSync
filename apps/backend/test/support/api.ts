/**
 * A tiny cookie-aware client for the live AgriSync API, used by the end-to-end scenarios in test/scenarios.
 * Each `Session` is one signed-in demo user. Point it at another backend with BACKEND_URL.
 */
export const BASE = (process.env.BACKEND_URL ?? "http://localhost:3001").replace(/\/$/, "") + "/api";
export const PASSWORD = process.env.DEMO_PASSWORD ?? "Demo@12345";

export interface ApiResult<T = any> {
  status: number;
  ok: boolean;
  body: T;
}

export class ApiError extends Error {
  readonly result: ApiResult;
  constructor(method: string, path: string, result: ApiResult) {
    super(`${method} ${path} → ${result.status}: ${JSON.stringify(result.body)}`);
    this.result = result;
  }
}

export class Session {
  private cookie = "";
  readonly email: string;
  constructor(email: string) {
    this.email = email;
  }

  /** Sends a request and returns status + body, whatever the status. */
  async raw<T = any>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
    const res = await fetch(BASE + path, {
      method,
      headers: { "content-type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    const text = await res.text();
    let parsed: any = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      /* not JSON */
    }
    return { status: res.status, ok: res.ok, body: parsed };
  }

  /** Sends a request and throws unless it succeeded. */
  async call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    const r = await this.raw<T>(method, path, body);
    if (!r.ok) throw new ApiError(method, path, r);
    return r.body;
  }

  get = <T = any>(path: string) => this.call<T>("GET", path);
  post = <T = any>(path: string, body?: unknown) => this.call<T>("POST", path, body ?? {});
  patch = <T = any>(path: string, body?: unknown) => this.call<T>("PATCH", path, body ?? {});
  del = <T = any>(path: string) => this.call<T>("DELETE", path);

  async login(): Promise<this> {
    await this.call("POST", "/auth/login", { email: this.email, password: PASSWORD });
    return this;
  }
}

/** Signs in a demo user, e.g. `as("buyer", 1)` → buyer+1@demo.com. */
export const as = (role: "buyer" | "seller" | "supplier", n: number) => new Session(`${role}+${n}@demo.com`).login();

/** A day relative to today, as YYYY-MM-DD. */
export function day(offset = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

/** A product name unique to this run, so scenarios never collide with earlier runs' data. */
export const uniq = (name: string) => `${name} ${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;

/** Creates a product in the user's own list and returns it. */
export const product = (s: Session, name: string, unit = "kg") => s.post("/products", { name, unit });

/**
 * Runs SQL against the dev database. Only used to simulate time passing (e.g. an offer's end date or a lot's
 * best-before moving into the past), which the API rightly won't let a user do.
 */
export async function sql(text: string, params: unknown[] = []): Promise<any[]> {
  const { default: pg } = await import("pg");
  const e = process.env;
  const client = new pg.Client({
    connectionString:
      e.DATABASE_URL ??
      `postgresql://${e.POSTGRES_USER ?? "agrisync"}:${e.POSTGRES_PASSWORD ?? "agrisync"}@${e.POSTGRES_HOST ?? "localhost"}:${e.POSTGRES_PORT ?? 5432}/${e.POSTGRES_DB ?? "agrisync"}`,
  });
  await client.connect();
  try {
    return (await client.query(text, params)).rows;
  } finally {
    await client.end();
  }
}

/** Fires the same requests at once and returns their results (for race-condition scenarios). */
export const race = <T>(...calls: (() => Promise<T>)[]) => Promise.all(calls.map((c) => c()));

/** An email unique to this run, for traders who aren't on AgriSync (placeholders). */
export const uniqEmail = (prefix = "trader") => `${prefix}-${Date.now().toString(36)}${Math.floor(Math.random() * 1e6)}@test.com`;
