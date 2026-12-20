// Weekly reading speed: a decorative SVG line chart (aria-hidden) plus the same numbers in a real table.
// Colour never carries meaning: the child's line is solid with round markers, the class median dashed with square markers.
import { Table } from '@/components';
import type { ReadingWeek } from '@/api/types';

const W = 320, H = 150, L = 34, R = 8, T = 10, B = 24;
const day = (s: string) => new Date(s + 'T12:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
const short = (s: string) => new Date(s + 'T12:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'numeric' });
const num = (n: number | null) => (n == null ? '—' : String(n).replace('.', ','));

/** Path through the non-null points; a gap (null) starts a new sub-path. */
const path = (pts: (number | null)[], x: (i: number) => number, y: (v: number) => number) => {
  let d = '', pen = false;
  pts.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
  return d;
};

export function ProgressChart({ weeks }: { weeks: ReadingWeek[] }) {
  const hasClass = weeks.some(w => w.classMedian != null);
  const max = Math.max(10, ...weeks.flatMap(w => [w.wpm ?? 0, w.classMedian ?? 0]));
  const top = Math.ceil(max / 10) * 10;
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, weeks.length - 1);
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const own = weeks.map(w => w.wpm), cls = weeks.map(w => w.classMedian);
  const first = weeks[0], last = weeks[weeks.length - 1];
  return (
    <>
      <div aria-hidden="true" style={{ marginBottom: '1rem' }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: '34rem', display: 'block' }} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {[0, top / 2, top].map(v => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth="1" />
              <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--text-2)">{v}</text>
            </g>
          ))}
          {first && <text x={L} y={H - 6} fontSize="11" fill="var(--text-2)">{short(first.start)}</text>}
          {last && <text x={W - R} y={H - 6} textAnchor="end" fontSize="11" fill="var(--text-2)">{short(last.start)}</text>}
          {hasClass && <path d={path(cls, x, y)} stroke="var(--text-2)" strokeWidth="2.5" strokeDasharray="6 4" />}
          {hasClass && cls.map((v, i) => v == null ? null : <rect key={i} x={x(i) - 3.5} y={y(v) - 3.5} width="7" height="7" fill="var(--surface)" stroke="var(--text-2)" strokeWidth="2" />)}
          <path d={path(own, x, y)} stroke="var(--primary)" strokeWidth="3" />
          {own.map((v, i) => v == null ? null : <circle key={i} cx={x(i)} cy={y(v)} r="4.5" fill="var(--primary)" />)}
        </svg>
        <p className="small muted" style={{ margin: '.25rem 0 0' }}>
          <span>● ─ Çocuğunuz</span>{hasClass && <span> &nbsp; □ ┄ Sınıfın ortancası</span>} &nbsp; (dakikada kelime)
        </p>
      </div>
      <Table label="Haftalık okuma hızı">
        <caption>Haftalık okuma hızı (dakikada kelime)</caption>
        <thead>
          <tr>
            <th scope="col">Hafta</th>
            <th scope="col">Okuma sayısı</th>
            <th scope="col">Ortalama hız</th>
            {hasClass && <th scope="col">Sınıfın ortancası</th>}
          </tr>
        </thead>
        <tbody>
          {weeks.map(w => (
            <tr key={w.start}>
              <th scope="row">{day(w.start)} haftası</th>
              <td>{w.readings}</td>
              <td>{num(w.wpm)}</td>
              {hasClass && <td>{num(w.classMedian)}</td>}
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
