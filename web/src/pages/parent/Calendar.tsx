// Takvim: upcoming meetings, trips and homework deadlines (GET /parent/calendar, oldest first, up to 50), grouped by day.
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CircleHelp, Clock } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { CalendarItem } from '@/api/types';
import { AsyncView, BackLink, Button, EmptyState, PageHeader, Pill } from '@/components';
import { fmtDate, KIND_LABEL, todayStr } from '@/lib/format';
import { PATHS } from '@/routes/paths';
import { useRemind, useUnreadable } from './parentActions';
import css from './Calendar.module.css';

const addDays = (d: string, n: number) => { const t = new Date(d + 'T12:00'); t.setDate(t.getDate() + n); return t.toLocaleDateString('sv'); };
const dayLabel = (d: string) => {
  const today = todayStr();
  return d === today ? `Bugün, ${fmtDate(d)}` : d === addDays(today, 1) ? `Yarın, ${fmtDate(d)}` : fmtDate(d);
};

function groupByDay(list: CalendarItem[]) {
  const map = new Map<string, CalendarItem[]>();
  for (const e of list) map.set(e.due, [...(map.get(e.due) ?? []), e]);
  return [...map.entries()];
}

export default function ParentCalendar() {
  const q = useQuery({ queryKey: qk.parent.calendar, queryFn: ({ signal }) => api<CalendarItem[]>('/parent/calendar', { signal }) });
  const remind = useRemind();
  const unreadable = useUnreadable();
  return (
    <>
      <BackLink to={PATHS.parentMore}>Diğer</BackLink>
      <PageHeader title="Takvim" lead="Toplantılar, geziler ve teslim günleri." />
      <AsyncView query={q}>
        {list => !list.length
          ? <EmptyState icon={<CalendarDays />}>Yaklaşan bir şey yok.</EmptyState>
          : groupByDay(list).map(([day, items]) => {
            const dt = new Date(day + 'T12:00');
            return (
              <section key={day} className={css.day} aria-labelledby={`day-${day}`}>
                <h2 id={`day-${day}`}>{dayLabel(day)}</h2>
                <ul className={css.items}>
                  {items.map(e => (
                    <li key={e.id} className={css.item}>
                      <span className={css.badge} aria-hidden="true"><b>{dt.getDate()}</b><span>{dt.toLocaleDateString('tr-TR', { month: 'short' })}</span></span>
                      <div className={css.text}>
                        <h3>{e.title}</h3>
                        <p className="meta"><Pill tone="info">{KIND_LABEL[e.kind]}{e.kind === 'homework' ? ' teslimi' : ''}</Pill></p>
                        {e.body && <p className="pre">{e.body}</p>}
                        <div className="actions tight">
                          <Button variant="ghost" icon={<Clock aria-hidden="true" />} aria-label={`1 saat sonra hatırlat: ${e.title}`} onClick={() => void remind(e.title)}>1 saat sonra hatırlat</Button>
                          <Button variant="ghost" icon={<CircleHelp aria-hidden="true" />} aria-label={`Bunu okuyamadım: ${e.title}`} loading={unreadable.isPending && unreadable.variables === e.id} onClick={() => unreadable.mutate(e.id)}>Bunu okuyamadım</Button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
      </AsyncView>
    </>
  );
}
