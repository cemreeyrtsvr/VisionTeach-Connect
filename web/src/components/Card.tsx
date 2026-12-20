// Card: a section of a page. tone: info (blue), success, alert (red, for overdue homework), plain.
// Pass a title to get a heading (h2 by default) with an optional icon; the card is then labelled by it.
import { useId, type ElementType, type ReactNode } from 'react';

export type CardProps = {
  title?: ReactNode;
  icon?: ReactNode;
  tone?: 'plain' | 'info' | 'success' | 'alert';
  /** Heading level of the title; keep the outline h1 → h2 → h3. */
  level?: 2 | 3;
  as?: ElementType;
  className?: string;
  children?: ReactNode;
  id?: string;
};

export function Card({ title, icon, tone = 'plain', level = 2, as: Tag = 'section', className, children, id }: CardProps) {
  const hid = useId();
  const H = level === 3 ? 'h3' : 'h2';
  return (
    <Tag id={id} className={['card', tone !== 'plain' && tone, className].filter(Boolean).join(' ')} aria-labelledby={title ? hid : undefined}>
      {title && (
        <div className="card-head">
          {icon && <span className="card-icon" aria-hidden="true">{icon}</span>}
          <H id={hid}>{title}</H>
        </div>
      )}
      {children}
    </Tag>
  );
}
