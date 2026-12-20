// List rows. Wrap them in <List>. Give `to` for a link row (whole row clickable), otherwise a plain row.
import { forwardRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';

export function List({ children, label }: { children: ReactNode; label?: string }) {
  return <ul className="list" aria-label={label}>{children}</ul>;
}

export type ListItemProps = {
  title: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  /** Right side: pills, buttons. */
  end?: ReactNode;
  to?: string;
};

/** <ListItem to={…} icon={<Book />} title="Kesirler" sub="Ödev · Teslim yarın" end={<Pill>Yeni</Pill>} /> */
export const ListItem = forwardRef<HTMLLIElement, ListItemProps>(function ListItem({ title, sub, icon, end, to }, ref) {
  const inner = (
    <>
      {icon && <span className="card-icon" aria-hidden="true">{icon}</span>}
      <span className="grow"><span className="title">{title}</span>{sub && <span className="sub">{sub}</span>}</span>
      {end}
      {to && <ChevronRight className="chev" aria-hidden="true" />}
    </>
  );
  return <li ref={ref}>{to ? <Link className="list-item" to={to}>{inner}</Link> : <div className="list-item">{inner}</div>}</li>;
});
