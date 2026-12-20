import type { ReactElement, ReactNode } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient } from '@tanstack/react-query';
import { vi } from 'vitest';
import { Providers } from '@/App';

export const testClient = () => new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });

export function renderApp(ui: ReactElement, { route = '/' }: { route?: string } = {}) {
  const client = testClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[route]}><Providers client={client}>{children}</Providers></MemoryRouter>
  );
  return { client, ...render(ui, { wrapper: Wrapper }) };
}

/** Mocks fetch with a route table: { 'GET /api/me': body | (req) => body | [status, body] }. */
export function mockApi(routes: Record<string, unknown | ((body: unknown, url: URL) => unknown)>) {
  const calls: { method: string; url: URL; body: unknown; headers: Record<string, string> }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, url, body, headers: (init?.headers ?? {}) as Record<string, string> });
    const hit = routes[`${method} ${url.pathname}`];
    if (hit === undefined) return new Response(JSON.stringify({ error: 'Bulunamadı' }), { status: 404 });
    const out = typeof hit === 'function' ? (hit as (b: unknown, u: URL) => unknown)(body, url) : hit;
    const [status, data] = Array.isArray(out) && typeof out[0] === 'number' ? out as [number, unknown] : [200, out];
    return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fn);
  return calls;
}
