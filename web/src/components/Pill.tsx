import type { ReactNode } from 'react';

/** Short status label: <Pill tone="ok">Teslim edildi</Pill>. Text must make sense without the color. */
export function Pill({ tone = 'neutral', children }: { tone?: 'neutral' | 'info' | 'ok' | 'warn' | 'bad'; children: ReactNode }) {
  return <span className={'pill ' + tone}>{children}</span>;
}
/** Row of pills / meta info under a title. */
export const Meta = ({ children }: { children: ReactNode }) => <div className="meta">{children}</div>;
