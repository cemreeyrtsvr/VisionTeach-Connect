// "Birlikte öğren": the teacher-approved weekly activities (the server returns none until approved) plus the reading and Braille games.
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CircleCheck, Grip, Layers } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { Activity, Ok, ParentWeek } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { AsyncView, Button, Card, EmptyState, FormError, List, ListItem, Meta, MicButton, PageHeader, Pill, ReadAloud, TextInput } from '@/components';
import { PATHS } from '@/routes/paths';

type Week = NonNullable<ParentWeek>;

export default function ParentTogether() {
  const week = useQuery({ queryKey: qk.parent.week, queryFn: ({ signal }) => api<ParentWeek>('/parent/week', { signal }) });
  return (
    <>
      <PageHeader title="Birlikte öğren" lead="Bu haftanın etkinlikleri ve oyunları." />
      <List label="Oyunlar">
        <ListItem to={PATHS.parentReading} icon={<BookOpen />} title="Birlikte okuma" sub="Sayfanın fotoğrafını çekin, çocuğunuz okusun, sorular size fısıldansın." />
        <ListItem to={PATHS.parentBraille} icon={<Grip />} title="Gizli şifre" sub="Braille'i oyunla öğretin." />
      </List>
      <h2>Bu haftanın etkinlikleri</h2>
      <AsyncView query={week}>
        {w => w
          ? (
            <>
              <p className="muted">{w.subject} · {w.topic}</p>
              <div className="grid">{w.acts.map((a, i) => <ActivityCard key={i} week={w} index={i} act={a} />)}</div>
            </>
          )
          : <EmptyState icon={<Layers />}>Öğretmen bu haftanın etkinliklerini henüz onaylamadı.</EmptyState>}
      </AsyncView>
    </>
  );
}

function ActivityCard({ week, index, act }: { week: Week; index: number; act: Activity }) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const done = week.done.find(d => d.ai === index);
  const [note, setNote] = useState(done?.note ?? '');
  const id = 'act-note-' + index;
  const m = useMutation({
    mutationFn: () => api<Ok>(`/parent/week/${week.id}/done/${index}`, { body: { note: note.trim() } }),
    onSuccess: async () => {
      // The server gives a star only for the first time an activity is marked done.
      announce(done ? 'Not güncellendi.' : 'Etkinlik kaydedildi. Bir yıldız kazanıldı.');
      await Promise.all([qk.parent.week, qk.parent.today, qk.parent.stars].map(queryKey => qc.invalidateQueries({ queryKey })));
    },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };
  return (
    <Card as="article" level={3} tone={done ? 'success' : 'plain'} title={act.title} icon={done ? <CircleCheck /> : <Layers />}>
      <Meta>
        {done && <Pill tone="ok">Yapıldı</Pill>}
        <Pill>Malzeme: {act.materials || 'yok'}</Pill>
      </Meta>
      <ReadAloud text={act.steps} buttonLabel="Adımları dinle" />
      <form onSubmit={submit} noValidate>
        <TextInput id={id} label="Nasıl geçti?" hint="İsteğe bağlı. Örnek: “kesirlerde zorlandı”. Öğretmen görür." autoComplete="off" value={note}
          onChange={e => setNote(e.currentTarget.value)} addon={<MicButton label="Sesli not" targetId={id} onText={setNote} />} />
        <FormError message={m.error?.message} />
        <Button type="submit" loading={m.isPending}>{done ? 'Notu güncelle' : 'Yapıldı olarak işaretle'}</Button>
      </form>
    </Card>
  );
}
