// Stat tile: one number and what it means. With `to` the tile is a link.
// Meter: decorative bar for a ratio; the numbers must also be in text (the bar is aria-hidden).
import type { ReactNode } from 'react';
import { Link } from 'react-router';

export function Meter({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.round((100 * Math.min(value, max)) / max) : 0;
  return <div className="meter" aria-hidden="true"><span style={{ width: pct + '%' }} /></div>;
}

export type StatProps = { value: ReactNode; label: ReactNode; to?: string; meter?: { value: number; max: number } };
/** <Stat value="3/5" label="Teslim edilen ödev" meter={{ value: 3, max: 5 }} /> */
export function Stat({ value, label, to, meter }: StatProps) {
  const inner = <><span className="v">{value}</span><span className="k">{label}</span>{meter && <Meter {...meter} />}</>;
  return to ? <Link className="stat link" to={to}>{inner}</Link> : <div className="stat">{inner}</div>;
}

/** Responsive row of Stat tiles. */
export const StatGrid = ({ children }: { children: ReactNode }) => <div className="grid-tight">{children}</div>;
