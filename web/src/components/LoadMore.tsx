// "Daha fazla göster" for a usePaged list. Renders nothing when there is nothing more.
import { Button } from './Button';
import type { Paged } from '@/hooks/usePaged';

export function LoadMore<T extends { id: number }>({ paged, label = 'Daha fazla göster' }: { paged: Paged<T>; label?: string }) {
  if (!paged.hasMore) return null;
  return (
    <div className="load-more">
      <Button variant="ghost" loading={paged.isLoadingMore} onClick={() => void paged.loadMore()}>{label}</Button>
    </div>
  );
}
