// Inline notice. tone: warn (default, e.g. "Kulaklığı takın"), info, success, danger.
// role is NOT set by default; pass role="status" for a message that appears after an action.
import type { ReactNode } from 'react';
import { CircleAlert, CircleCheck, Headphones, Info } from 'lucide-react';

export type CalloutProps = { tone?: 'warn' | 'info' | 'success' | 'danger' | 'whisper'; icon?: ReactNode; role?: 'status' | 'alert'; children: ReactNode };
const ICON = { warn: CircleAlert, info: Info, success: CircleCheck, danger: CircleAlert, whisper: Headphones };

export function Callout({ tone = 'warn', icon, role, children }: CalloutProps) {
  const I = ICON[tone];
  return (
    <div className={'callout ' + tone} role={role}>
      <span className="callout-icon" aria-hidden="true">{icon ?? <I />}</span>
      <div className="callout-body">{children}</div>
    </div>
  );
}
