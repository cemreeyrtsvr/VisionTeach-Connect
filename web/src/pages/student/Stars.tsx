// Student stars: total, day streak, badges. Emoji are decoration (aria-hidden); the numbers are in the text.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { Stars } from '@/api/types';
import { AsyncView, PageHeader, Pill, Stat, StatGrid } from '@/components';
import css from './Student.module.css';

const withEmoji = (e: string, n: number) => <><span aria-hidden="true">{e} </span>{n}</>;

export default function StudentStars() {
  const q = useQuery({ queryKey: qk.student.stars, queryFn: ({ signal }) => api<Stars>('/student/stars', { signal }) });
  return (
    <>
      <PageHeader title="Yıldızlarım" lead="Ödev teslim et, oyun oyna, yıldız topla." />
      <AsyncView query={q}>
        {s => (
          <>
            <div className={css.stars}>
              <StatGrid>
                <Stat value={withEmoji('⭐', s.total)} label="Yıldız" />
                <Stat value={withEmoji('🔥', s.streak)} label="Gün üst üste" />
              </StatGrid>
            </div>
            <h2>Rozetler</h2>
            {s.badges.length ? (
              <ul className={css.badges} aria-label="Kazandığın rozetler">
                {s.badges.map(b => <li key={b}><Pill tone="info"><span aria-hidden="true">🏅 </span>{b}</Pill></li>)}
              </ul>
            ) : <p className="muted">İlk rozetin için bir ödev teslim et!</p>}
          </>
        )}
      </AsyncView>
    </>
  );
}
