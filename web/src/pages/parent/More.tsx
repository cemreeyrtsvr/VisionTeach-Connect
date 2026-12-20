// Parent "Diğer" menu: sub pages, replay the intro, sign out.
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { CalendarDays, Camera, CircleHelp, LogOut, SlidersHorizontal, Smile } from 'lucide-react';
import { api } from '@/api/client';
import type { Ok } from '@/api/types';
import { useSession } from '@/auth/session';
import { Button, Card, FormError, List, ListItem, PageHeader } from '@/components';
import { PATHS } from '@/routes/paths';
import { disablePush } from './settings/push';

export default function ParentMore() {
  const { refresh, logout } = useSession();
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const intro = useMutation({
    mutationFn: () => api<Ok>('/parent/profile', { method: 'PUT', body: { intro_done: false } }),
    onSuccess: async () => { await refresh(); navigate(PATHS.setupIntro); },
  });
  const signOut = async () => {
    setLeaving(true);
    await disablePush(); // another parent on this device must not inherit the subscription
    await logout();
  };
  return (
    <>
      <PageHeader title="Diğer" />
      <List label="Diğer sayfalar">
        <ListItem to={PATHS.parentCalendar} icon={<CalendarDays />} title="Takvim" sub="Toplantı, gezi ve teslim günleri" />
        <ListItem to={PATHS.parentChild} icon={<Smile />} title="Çocuğum" sub="Gelişim, okuma ölçümleri, çocuk modu ve QR ile cihaz bağlama" />
        <ListItem to={PATHS.parentDocument} icon={<Camera />} title="Belge oku" sub="Fotoğraftaki yazıyı okuma" />
        <ListItem to={PATHS.parentSettings} icon={<SlidersHorizontal />} title="Ayarlar" sub="Mod, ses, görünüm, bildirimler, PIN ve parmak izi" />
      </List>
      <Card title="Yardım ve oturum">
        <FormError message={intro.error?.message} />
        <div className="actions">
          <Button variant="secondary" icon={<CircleHelp aria-hidden="true" />} loading={intro.isPending} onClick={() => intro.mutate()}>Tanıtımı tekrar dinle</Button>
          <Button variant="danger" icon={<LogOut aria-hidden="true" />} loading={leaving} onClick={() => void signOut()}>Çıkış yap</Button>
        </div>
      </Card>
    </>
  );
}
