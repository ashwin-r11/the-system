/** Same-origin fetch wrapper: session cookie, the X-System CSRF header, JSON in and out. */

export class ApiError extends Error {
  constructor(public status: number, public body: Record<string, unknown>) {
    super(String(body.detail ?? body.error ?? `HTTP ${status}`));
  }
}

type AuthListener = () => void;
let onAuthLost: AuthListener = () => undefined;
export function setAuthLostHandler(fn: AuthListener): void {
  onAuthLost = fn;
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { 'X-System': '1', ...(init.headers as Record<string, string> | undefined) };
  let body = init.body;
  if (init.json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(init.json);
  }
  const res = await fetch(path, { ...init, body, headers, credentials: 'same-origin' });
  const text = await res.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/')) onAuthLost();
    throw new ApiError(res.status, (data as Record<string, unknown>) ?? {});
  }
  return data as T;
}

/** Idempotency keys without crypto.randomUUID (not available over plain HTTP on the LAN). */
export function idemKey(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}
