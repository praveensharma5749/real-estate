export interface FieldError { field: string; message: string; step?: string }

export class ApiError extends Error {
  constructor(public status: number, message: string, public errors: FieldError[] = [], public data: any = null) { super(message); }
  /** Errors keyed by field, for showing under inputs. */
  get byField(): Record<string, string> {
    return Object.fromEntries(this.errors.map((e) => [e.field, e.message]));
  }
}

/** Calls the API on the same origin (/api/v1 is forwarded to the API server). */
export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {}): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    method: opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET"),
    headers: opts.form ? undefined : opts.body !== undefined ? { "content-type": "application/json" } : undefined,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
    credentials: "same-origin",
    signal: opts.signal,
  });
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const errors: FieldError[] = data?.errors ?? [];
    const message = data?.error ?? errors[0]?.message ?? (res.status >= 500 ? "Something went wrong. Please try again." : "Request failed");
    throw new ApiError(res.status, message, errors, data);
  }
  return data as T;
}
const safeJson = (t: string) => { try { return JSON.parse(t); } catch { return null; } };

export const imageUrl = (id: number, thumb = false) => `/api/v1/images/${id}${thumb ? "?size=thumb" : ""}`;
export const documentUrl = (id: number) => `/api/v1/documents/${id}`;
export const videoUrl = (id: number) => `/api/v1/videos/${id}`;
export const posterUrl = (id: number) => `/api/v1/videos/${id}/poster`;
/** ADM-002: the admin sees every listing's media through the admin routes. */
export const adminUrl = { image: (id: number, thumb = false) => `/api/v1/admin/images/${id}${thumb ? "?size=thumb" : ""}`, video: (id: number) => `/api/v1/admin/videos/${id}`,
  poster: (id: number) => `/api/v1/admin/videos/${id}/poster`, document: (id: number) => `/api/v1/admin/documents/${id}` };

/** Only same-site paths, so a ?next= link cannot send people to another website. */
export const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") && !n.includes("\\") ? n : "/dashboard");
