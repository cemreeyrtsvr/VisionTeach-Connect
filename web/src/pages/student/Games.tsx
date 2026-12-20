// Student games: the Braille game and this week's activities (only titles, never answers).
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, Dices, Grip } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { StudentGames } from '@/api/types';
import { AsyncView, EmptyState, List, ListItem, PageHeader, Pill } from '@/components';
import { PATHS } from '@/routes/paths';

export default function StudentGamesPage() {
  const q = useQuery({ queryKey: qk.student.games, queryFn: ({ signal }) => api<StudentGames>('/student/games', { signal }) });
  return (
    <>
      <PageHeader title="Oyunlarım" lead="Velinle birlikte oyna." />
      <List label="Her zaman oynayabileceğin oyun">
        <ListItem to={PATHS.studentBraille} icon={<Grip />} title="Gizli şifre" sub="Velin noktaları söyler, sen dokunursun." />
      </List>
      <h2>Bu haftanın oyunları</h2>
      <AsyncView query={q}>
        {g => g && g.acts.length ? (
          <>
            {g.topic && <p className="muted">Konu: {g.topic}</p>}
            <List label="Haftalık oyunlar">
              {g.acts.map((a, i) => {
                const played = g.done.includes(i);
                return <ListItem key={i} icon={played ? <CircleCheck /> : <Dices />} title={a} end={played ? <Pill tone="ok">Oynandı</Pill> : undefined} />;
              })}
            </List>
          </>
        ) : <EmptyState icon={<Dices />}>Bu hafta oyun yok.</EmptyState>}
      </AsyncView>
    </>
  );
}
