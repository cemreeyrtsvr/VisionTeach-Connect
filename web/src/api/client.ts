// The only way the app talks to the server. Adds Bearer token and X-Student, turns every failure into an
// ApiError with a short Turkish message, and reports 401s so the session can log out.
import { store } from '@/auth/store';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const MSG = {
  network: 'Bağlantı kurulamadı. İnternetinizi kontrol edin.',
  generic: 'Bir hata oldu, tekrar deneyin.',
  server: 'Sunucuda bir sorun oldu. Biraz sonra tekrar deneyin.',
  expired: 'Oturumunuz kapandı, lütfen yeniden giriş yapın.',
};

let onUnauthorized: (() => void) | null = null;
/** Set by SessionProvider: called on a 401 for a request that carried a token. */
export const setUnauthorizedHandler = (fn: (() => void) | null) => { onUnauthorized = fn; };

export type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Use this token instead of the stored one (e.g. checking a QR join link). Skips the 401 handler. */
  token?: string;
};

/** api<T>('/parent/today') → GET; api('/parent/sms', { body }) → POST. Paths are relative to /api. */
export async function api<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const token = opts.token ?? store.token;
  const headers: Record<string, string> = { accept: 'application/json' };
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = 'Bearer ' + token;
  if (store.child) headers['x-student'] = store.child;
  let res: Response;
  try {
    res = await fetch('/api' + path, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, MSG.network);
  }
  const data: unknown = await res.json().catch(() => null);
  if (res.ok) return data as T;
  if (res.status === 401 && token && opts.token === undefined && path !== '/me') onUnauthorized?.();
  const msg = (data as { error?: unknown } | null)?.error;
  throw new ApiError(res.status, typeof msg === 'string' && msg ? msg : res.status === 401 ? MSG.expired : res.status >= 500 ? MSG.server : MSG.generic);
}

/** Turns any thrown value into a message for FormError / Callout. */
export const errorText = (e: unknown) => (e instanceof Error && e.message ? e.message : MSG.generic);
