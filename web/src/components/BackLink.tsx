import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';

/** "← Ödevler" link above the PageHeader of a sub page. */
export function BackLink({ to, children }: { to: string; children: string }) {
  return <Link className="back" to={to}><ArrowLeft aria-hidden="true" />{children}</Link>;
}
