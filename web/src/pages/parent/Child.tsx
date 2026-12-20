// "Çocuğum": child info, progress at a glance, reading development, teacher's note, child mode and devices.
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { School } from 'lucide-react';
import { api, errorText } from '@/api/client';
import { qk, qkParentX } from '@/api/queryKeys';
import type { Ok, ParentPost, ParentToday, ParentWeek, Stars } from '@/api/types';
import { useSession } from '@/auth/session';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { BackLink, Button, Card, ErrorNotice, FormError, Loading, Meta, PageHeader, Pill, ReadAloud, Select, Stat, StatGrid } from '@/components';
import { PATHS } from '@/routes/paths';
import { Devices } from './child/Devices';
import { ReadingProgressSection } from './child/ReadingProgress';

const AVATARS = ['🦊', '🦁', '🐱', '🐶', '🐼', '🐸', '🦄', '🐢'];

export default function ParentChild() {
  const { child } = useSession();
  if (!child) return null; // RequireRole guarantees a parent with a child; this only narrows the type
  return (
    <>
      <BackLink to={PATHS.parentMore}>Diğer</BackLink>
      <PageHeader title={child.name} eyebrow="Çocuğum" lead={child.class} media={<span className="avatar" aria-hidden="true">{child.avatar}</span>} />
      <Progress />
      <ReadingProgressSection />
      <ChildInfo />
      <Devices childName={child.name} />
    </>
  );
}

function Progress() {
  const posts = useQuery({ queryKey: qkParentX.childPosts, queryFn: ({ signal }) => api<ParentPost[]>('/parent/posts?limit=50', { signal }) });
  const week = useQuery({ queryKey: qk.parent.week, queryFn: ({ signal }) => api<ParentWeek>('/parent/week', { signal }) });
  const stars = useQuery({ queryKey: qk.parent.stars, queryFn: ({ signal }) => api<Stars>('/student/stars', { signal }) });
  const today = useQuery({ queryKey: qk.parent.today, queryFn: ({ signal }) => api<ParentToday>('/parent/today', { signal }) });
  const failed = [posts, week, stars, today].find(q => q.isError);
  if (failed) return <ErrorNotice error={failed.error} onRetry={() => void failed.refetch()} />;
  if (!posts.data || week.data === undefined || !stars.data || !today.data) return <Loading />;
  const hw = posts.data.filter(p => p.kind === 'homework');
  const done = hw.filter(p => p.done).length;
  const w = week.data;
  const note = today.data.child.note;
  return (
    <>
      <StatGrid>
        <Stat value={done + '/' + hw.length} label="Teslim edilen ödev" meter={{ value: done, max: hw.length }} />
        <Stat value={w ? w.done.length + '/' + w.acts.length : 'Yok'} label="Bu haftaki etkinlik" />
        <Stat value={stars.data.total} label="Yıldız" />
        <Stat value={stars.data.streak} label="Gün seri" />
      </StatGrid>
      <h2>Rozetler</h2>
      {stars.data.badges.length ? <Meta>{stars.data.badges.map(b => <Pill key={b} tone="info">{b}</Pill>)}</Meta> : <p className="muted">Henüz rozet yok.</p>}
      {note && <Card title="Öğretmen notu" icon={<School />}><ReadAloud text={note} /></Card>}
    </>
  );
}

function ChildInfo() {
  const { child, refresh } = useSession();
  const qc = useQueryClient();
  const announce = useAnnounce();
  const [avatar, setAvatar] = useState(child?.avatar ?? AVATARS[0]!);
  const m = useMutation({
    mutationFn: () => api<Ok>('/parent/child', { method: 'PUT', body: { avatar } }),
    onSuccess: async () => { await refresh(); await qc.invalidateQueries({ queryKey: qk.parent.today }); announce('Profil resmi kaydedildi.'); },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); m.mutate(); };
  return (
    <Card title="Çocuk bilgisi">
      <form onSubmit={submit} noValidate>
        <Select label="Profil resmi" name="avatar" value={avatar} onChange={e => setAvatar(e.currentTarget.value)} options={AVATARS.map(a => ({ value: a, label: a }))} />
        <FormError message={m.error ? errorText(m.error) : null} />
        <div className="actions">
          <Button type="submit" variant="secondary" loading={m.isPending}>Kaydet</Button>
        </div>
      </form>
    </Card>
  );
}
