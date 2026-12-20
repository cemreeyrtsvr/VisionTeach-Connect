// The page's single h1. Focused after navigation and sets document.title (a11y/RouteFocus).
// Render it immediately (before data loads) so focus and title land at once.
import { useEffect, useRef, type ReactNode } from 'react';
import { usePageTitle } from '@/a11y/RouteFocus';

export type PageHeaderProps = {
  title: string;
  lead?: ReactNode;
  /** Small label above the title, e.g. "Adım 2 / 4" or "Ödevi kontrol et". */
  eyebrow?: ReactNode;
  /** Shown before the title block (avatar). */
  media?: ReactNode;
  /** Right side actions on wide screens. */
  actions?: ReactNode;
  /** Focus the heading when it mounts even without a route change (steps inside one route, e.g. SMS code). */
  focusOnMount?: boolean;
};

export function PageHeader({ title, lead, eyebrow, media, actions, focusOnMount }: PageHeaderProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  usePageTitle(title, ref);
  useEffect(() => { if (focusOnMount) ref.current?.focus(); }, [focusOnMount]);
  return (
    <header className={'page-head' + (media ? ' with-media' : '')}>
      {media}
      <div className="page-head-text">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 ref={ref} tabIndex={-1}>{title}</h1>
        {lead && <p className="lead">{lead}</p>}
      </div>
      {actions && <div className="page-head-actions">{actions}</div>}
    </header>
  );
}
