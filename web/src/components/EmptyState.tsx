import type { ReactNode } from 'react';

/** <EmptyState icon={<Book />}>Henüz bir şey paylaşılmadı.</EmptyState> */
export function EmptyState({ icon, children, action }: { icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <span className="empty-icon" aria-hidden="true">{icon}</span>}
      <p>{children}</p>
      {action}
    </div>
  );
}
