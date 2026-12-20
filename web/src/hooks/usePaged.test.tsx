import { describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { usePaged } from './usePaged';
import { VoiceProvider } from '@/a11y/VoiceProvider';
import { mockApi, testClient } from '@/test/utils';

const wrap = () => {
  const client = testClient();
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}><VoiceProvider>{children}</VoiceProvider></QueryClientProvider>;
};
// ids 10..1, newest first; before=<id> returns older ones
const DB = Array.from({ length: 10 }, (_, i) => ({ id: 10 - i }));
const page = (u: URL) => {
  const before = Number(u.searchParams.get('before')) || Infinity, limit = Number(u.searchParams.get('limit'));
  return DB.filter(x => x.id < before).slice(0, limit);
};

describe('usePaged', () => {
  it('loads pages with before/limit and stops at the end', async () => {
    const calls = mockApi({ 'GET /api/list': (_b: unknown, u: URL) => page(u) });
    const { result } = renderHook(() => usePaged<{ id: number }>({ key: ['t1'], path: '/list', limit: 4 }), { wrapper: wrap() });
    await waitFor(() => expect(result.current.items).toHaveLength(4));
    expect(calls[0]!.url.search).toBe('?limit=4');
    expect(result.current.hasMore).toBe(true);
    await act(() => result.current.loadMore());
    expect(calls[1]!.url.searchParams.get('before')).toBe('7');
    await waitFor(() => expect(result.current.items.map(x => x.id)).toEqual([10, 9, 8, 7, 6, 5, 4, 3]));
    await act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.items).toHaveLength(10));
    expect(result.current.hasMore).toBe(false);
  });

  it('focuses the first newly loaded item', async () => {
    mockApi({ 'GET /api/list': (_b: unknown, u: URL) => page(u) });
    const { result } = renderHook(() => usePaged<{ id: number }>({ key: ['t2'], path: '/list', limit: 5 }), { wrapper: wrap() });
    await waitFor(() => expect(result.current.items).toHaveLength(5));
    await act(() => result.current.loadMore());
    const el = document.createElement('li');
    document.body.append(el);
    result.current.focusRef(4)(el); // not the target
    expect(el).not.toHaveFocus();
    result.current.focusRef(5)(el);
    expect(el).toHaveFocus();
    expect(el).toHaveAttribute('tabindex', '-1');
  });

  it('reverse (chat): pages come oldest→newest, older pages are prepended', async () => {
    const chat = (u: URL) => page(u).reverse();
    const calls = mockApi({ 'GET /api/chat': (_b: unknown, u: URL) => chat(u) });
    const { result } = renderHook(() => usePaged<{ id: number }>({ key: ['t3'], path: '/chat', limit: 3, reverse: true }), { wrapper: wrap() });
    await waitFor(() => expect(result.current.items).toHaveLength(3));
    expect(result.current.items.map(x => x.id)).toEqual([8, 9, 10]);
    await act(() => result.current.loadMore());
    expect(calls[1]!.url.searchParams.get('before')).toBe('8');
    await waitFor(() => expect(result.current.items.map(x => x.id)).toEqual([5, 6, 7, 8, 9, 10]));
  });
});
