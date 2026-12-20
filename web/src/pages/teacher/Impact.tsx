// Does the app help? Share of families that did 4+ activities this month, a month-by-month table, and by parent mode.
import { useQuery } from '@tanstack/react-query';
import { TrendingUp } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { Impact } from '@/api/types';
import { AsyncView, Card, EmptyState, Meter, PageHeader, Stat, StatGrid, Table } from '@/components';
import { NeedClass, useHasClass } from './NeedClass';
import s from './Impact.module.css';

const monthName = (m: string) => new Date(m + '-15').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
const MODE = { voice: 'Sesli mod', easy: 'Kolay okuma' } as const;

export default function TeacherImpact() {
  const hasClass = useHasClass();
  const q = useQuery({ queryKey: qk.teacher.impact, enabled: hasClass, queryFn: ({ signal }) => api<Impact>('/teacher/impact', { signal }) });
  return (
    <>
      <PageHeader title="Etki" lead="Uygulama ailelerin evde öğrenmesine yardım ediyor mu?" />
      {hasClass ? <AsyncView query={q}>{d => <Body d={d} />}</AsyncView> : <NeedClass />}
    </>
  );
}

function Body({ d }: { d: Impact }) {
  const cur = d.months.find(m => m.month === d.current);
  const pct = d.families ? Math.round((100 * (cur?.four ?? 0)) / d.families) : 0;
  const max = Math.max(1, ...d.months.map(m => m.acts));
  return (
    <>
      <div className="dash side-first">
        <div>
          <Card tone="info" title="Bu ay">
            <p className={s.hero}>%{pct}</p>
            <p>
              {d.families
                ? `Bu ay en az 4 etkinlik yapan aile: ${cur?.four ?? 0}/${d.families} (%${pct}).`
                : 'Henüz bağlı aile yok. Davet kodlarını velilere iletin.'}
            </p>
            <Meter value={cur?.four ?? 0} max={d.families} />
          </Card>
        </div>
        <div>
          <section aria-labelledby="months-h">
            <h2 id="months-h">Aylara göre gelişim</h2>
            {d.months.length ? (
              <Table label="Aylara göre etkinlik">
                <thead><tr><th scope="col">Ay</th><th scope="col">Etkinlik yapan aile</th><th scope="col">4+ etkinlik yapan aile</th><th scope="col">Toplam etkinlik</th></tr></thead>
                <tbody>
                  {d.months.map(m => (
                    <tr key={m.month}>
                      <th scope="row">{monthName(m.month)}</th>
                      <td>{m.active}</td>
                      <td>{m.four}</td>
                      <td>{m.acts}<Meter value={m.acts} max={max} /></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : <EmptyState icon={<TrendingUp />}>Henüz etkinlik kaydı yok. Aileler etkinlik yaptıkça burada görünür.</EmptyState>}
          </section>
        </div>
      </div>

      <section aria-labelledby="mode-h">
        <h2 id="mode-h">Veli moduna göre (bu ay)</h2>
        <StatGrid>
          {d.byMode.map(m => (
            <Stat key={m.mode} value={`${m.active}/${m.families}`} label={`${MODE[m.mode]}: etkinlik yapan aile · toplam ${m.acts} etkinlik`} meter={{ value: m.active, max: m.families }} />
          ))}
        </StatGrid>
      </section>
    </>
  );
}
