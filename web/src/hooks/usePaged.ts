// Paged lists on top of useInfiniteQuery. Server contract: GET path?limit=N[&before=<id>], newest first.
// - reverse: chat threads. Each page comes oldest→newest; older pages are prepended.
// - After "Daha fazla göster", focus goes to the first newly loaded item (closest to where the reader was)
//   and the count is announced. Attach focusRef(item.id) as the ref of each item's focusable wrapper.
import { useCallback, useRef } from 'react';
import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query';
import { api } from '@/api/client';
import { useAnnounce } from '@/a11y/VoiceProvider';

export type PagedOptions = { key: QueryKey; path: string; limit?: number; reverse?: boolean; enabled?: boolean };

export function usePaged<T extends { id: number }>({ key, path, limit = 20, reverse = false, enabled = true }: PagedOptions) {
  const announce = useAnnounce();
  const focusId = useRef<number | null>(null);
  const q = useInfiniteQuery({
    queryKey: key,
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => {
      const sep = path.includes('?') ? '&' : '?';
      return api<T[]>(`${path}${sep}limit=${limit}${pageParam ? '&before=' + pageParam : ''}`, { signal });
    },
    getNextPageParam: last => (last.length === limit ? (reverse ? last[0] : last[last.length - 1])?.id : undefined),
  });

  const pages = q.data?.pages ?? [];
  const items: T[] = reverse ? [...pages].reverse().flat() : pages.flat();

  const loadMore = useCallback(async () => {
    const r = await q.fetchNextPage();
    const page = r.data?.pages[r.data.pages.length - 1] ?? [];
    focusId.current = (reverse ? page[page.length - 1] : page[0])?.id ?? null;
    announce(page.length ? `${page.length} kayıt daha yüklendi.` : 'Başka kayıt yok.');
  }, [q, reverse, announce]);

  /** ref callback: focuses the element once if it is the first newly loaded item. */
  const focusRef = useCallback((id: number) => (el: HTMLElement | null) => {
    if (el && focusId.current === id) {
      focusId.current = null;
      if (!el.hasAttribute('tabindex') && !el.matches('a,button,input,select,textarea')) el.setAttribute('tabindex', '-1');
      el.focus();
    }
  }, []);

  return {
    items,
    query: q,
    isLoading: q.isPending,
    error: q.error,
    hasMore: !!q.hasNextPage,
    isLoadingMore: q.isFetchingNextPage,
    loadMore,
    focusRef,
    refetch: q.refetch,
  };
}
export type Paged<T extends { id: number }> = ReturnType<typeof usePaged<T>>;
