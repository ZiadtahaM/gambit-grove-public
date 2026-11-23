// Typed fetch layer over the FastAPI backend. Base is the relative "/api" prefix so the
// same code works in dev (Vite proxies /api → :8001) and behind a single origin in prod.
const BASE = "/api";

export class ApiError extends Error {
  status: number;
  body: unknown;

  constructor(status: number, body: unknown) {
    super(`request failed with ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

type JsonBody = unknown;

// Clerk session token getter, registered by <AuthTokenBridge/> once Clerk loads.
let tokenGetter: (() => Promise<string | null>) | null = null;
export function setAuthTokenGetter(fn: (() => Promise<string | null>) | null) {
  tokenGetter = fn;
}

async function authHeaders(): Promise<Record<string, string>> {
  if (!tokenGetter) return {};
  try {
    const t = await tokenGetter();
    return t ? { Authorization: `Bearer ${t}` } : {};
  } catch {
    return {};
  }
}

async function raw(method: string, path: string, init: { body?: BodyInit; json?: boolean } = {}) {
  const headers: Record<string, string> = { ...(await authHeaders()) };
  if (init.json) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, { method, headers, body: init.body });
  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new ApiError(res.status, errBody);
  }
  return res;
}

async function request<T>(method: string, path: string, body?: JsonBody): Promise<T> {
  const res = await raw(method, path, body === undefined ? {} : { body: JSON.stringify(body), json: true });
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const apiGet = <T>(path: string) => request<T>("GET", path);
export const apiPost = <T>(path: string, body?: JsonBody) => request<T>("POST", path, body ?? null);
export const apiPut = <T>(path: string, body?: JsonBody) => request<T>("PUT", path, body ?? null);
export const apiPatch = <T>(path: string, body?: JsonBody) => request<T>("PATCH", path, body ?? null);
export const apiDelete = <T>(path: string) => request<T>("DELETE", path);

/** multipart upload (e.g. voice recordings) */
export async function apiUpload<T>(path: string, form: FormData): Promise<T> {
  const res = await raw("POST", path, { body: form });
  return (await res.json()) as T;
}

/** POST JSON and stream a plain-text response chunk by chunk. */
export async function apiStream(path: string, body: JsonBody, onChunk: (text: string) => void): Promise<string> {
  const res = await raw("POST", path, { body: JSON.stringify(body), json: true });
  const reader = res.body?.getReader();
  if (!reader) return "";
  const dec = new TextDecoder();
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = dec.decode(value, { stream: true });
    full += chunk;
    onChunk(chunk);
  }
  return full;
}

export function errorMessage(err: unknown, fallback = "Something went wrong"): string {
  if (err instanceof ApiError) {
    const b = err.body as { detail?: unknown } | null;
    if (b && typeof b.detail === "string") return b.detail;
    if (err.status === 401) return "Please sign in first";
  }
  return fallback;
}
