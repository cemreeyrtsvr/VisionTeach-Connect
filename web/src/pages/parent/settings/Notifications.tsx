// Push notifications on this device (docs/api/push.md) and one-off reminders (create, list, delete).
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, BellRing, Trash2 } from 'lucide-react';
import { api, errorText } from '@/api/client';
import { qkParentX } from '@/api/queryKeys';
import type { Ok, PushTestResponse, Reminder, ReminderBody } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { AsyncView, Button, Callout, Card, ConfirmDialog, EmptyState, FormError, List, ListItem, Pill, Select, TextInput } from '@/components';
import { fmtTime } from '@/lib/format';
import { disablePush, enablePush, getPushState } from './push';

const SOON = [['15', '15 dakika sonra'], ['30', '30 dakika sonra'], ['60', '1 saat sonra'], ['180', '3 saat sonra'], ['1440', 'Yarın bu saat'], ['custom', 'Belirli bir gün ve saat']];

export function Notifications() {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const state = useQuery({ queryKey: qkParentX.pushState, queryFn: getPushState });
  const refresh = () => qc.invalidateQueries({ queryKey: qkParentX.pushState });
  const turnOn = useMutation({ mutationFn: enablePush, onSuccess: async () => { await refresh(); announce('Bildirimler açıldı.'); }, onSettled: () => refresh() });
  const turnOff = useMutation({ mutationFn: disablePush, onSuccess: async () => { await refresh(); announce('Bildirimler kapatıldı.'); } });
  const test = useMutation({
    mutationFn: () => api<PushTestResponse>('/push/test', { body: {} }),
    onSuccess: () => announce('Deneme bildirimi gönderildi.'),
  });

  return (
    <Card title="Bildirimler" icon={<Bell />}>
      <AsyncView query={state}>
        {s => !s.supported ? (
          <Callout tone="info">Bu tarayıcı bildirimleri desteklemiyor. Uyarıları Bugün sayfasında görürsünüz.</Callout>
        ) : (
          <>
            <p>
              Yeni ödev, öğretmen mesajı ve eksik ödev uyarıları bu cihaza bildirim olarak gelir.{' '}
              <Pill tone={s.subscribed ? 'ok' : 'neutral'}>{s.subscribed ? 'Bu cihazda açık' : 'Bu cihazda kapalı'}</Pill>
            </p>
            <p className="muted small">Eksik ödev uyarısı, teslim günü akşamı (varsayılan saat 17:00'den sonra) bir kez gelir.</p>
            {s.permission === 'denied' && <Callout tone="warn">Bildirim izni kapalı. Tarayıcı ayarlarından bu site için bildirimlere izin verin.</Callout>}
            <FormError message={turnOn.error?.message ?? turnOff.error?.message ?? test.error?.message} />
            <div className="actions">
              {s.subscribed ? (
                <>
                  <Button variant="secondary" icon={<BellRing aria-hidden="true" />} loading={test.isPending} onClick={() => test.mutate()}>Deneme bildirimi gönder</Button>
                  <Button variant="ghost" icon={<BellOff aria-hidden="true" />} loading={turnOff.isPending} onClick={() => turnOff.mutate()}>Bildirimleri kapat</Button>
                </>
              ) : (
                <Button icon={<Bell aria-hidden="true" />} loading={turnOn.isPending} onClick={() => turnOn.mutate()}>Bildirimleri aç</Button>
              )}
            </div>
            {s.subscribed && <Reminders />}
          </>
        )}
      </AsyncView>
    </Card>
  );
}

function Reminders() {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const list = useQuery({ queryKey: qkParentX.reminders, queryFn: ({ signal }) => api<Reminder[]>('/reminders', { signal }) });
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState('60');
  const [at, setAt] = useState('');
  const [errs, setErrs] = useState<{ title?: string; at?: string }>({});
  const [del, setDel] = useState<Reminder | null>(null);
  const reload = () => qc.invalidateQueries({ queryKey: qkParentX.reminders });

  const add = useMutation({
    mutationFn: (b: ReminderBody) => api<{ id: number; at: number }>('/reminders', { body: b }),
    onSuccess: async r => { setTitle(''); setAt(''); await reload(); announce('Hatırlatma eklendi: ' + fmtTime(r.at) + '.'); },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api<Ok>('/reminders/' + id, { method: 'DELETE' }),
    onSuccess: async () => { await reload(); announce('Hatırlatma silindi.'); },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = {
      title: title.trim() ? undefined : 'Hatırlatma için kısa bir başlık yazın.',
      at: when !== 'custom' ? undefined : !at ? 'Gün ve saat seçin.' : new Date(at).getTime() <= Date.now() ? 'Gelecekte bir zaman seçin.' : undefined,
    };
    setErrs(next);
    if (next.title) document.getElementById('rem-title')?.focus();
    else if (next.at) document.getElementById('rem-at')?.focus();
    else add.mutate(when === 'custom' ? { title: title.trim(), at: new Date(at).toISOString() } : { title: title.trim(), minutes: Number(when) });
  };

  return (
    <>
      <h3>Hatırlatmalar</h3>
      <form onSubmit={submit} noValidate>
        <TextInput id="rem-title" label="Ne hatırlatılsın?" hint="Örnek: Kesir ödevine birlikte bakmak." autoComplete="off" required value={title} error={errs.title}
          onChange={e => setTitle(e.currentTarget.value)} />
        <Select label="Ne zaman?" name="when" value={when} onChange={e => setWhen(e.currentTarget.value)} options={SOON.map(([value, label]) => ({ value: value!, label: label! }))} />
        {when === 'custom' && <TextInput id="rem-at" type="datetime-local" label="Gün ve saat" required value={at} error={errs.at} onChange={e => setAt(e.currentTarget.value)} />}
        <FormError message={add.error?.message} />
        <Button type="submit" variant="secondary" loading={add.isPending}>Hatırlatma ekle</Button>
      </form>
      <AsyncView query={list}>
        {items => items.length
          ? (
            <List label="Bekleyen hatırlatmalar">
              {items.map(r => (
                <ListItem key={r.id} title={r.title} sub={fmtTime(r.at)}
                  end={<Button variant="ghost" icon={<Trash2 aria-hidden="true" />} aria-label={r.title + ' hatırlatmasını sil'} onClick={() => setDel(r)}>Sil</Button>} />
              ))}
            </List>
          )
          : <EmptyState>Bekleyen hatırlatma yok.</EmptyState>}
      </AsyncView>
      <ConfirmDialog isOpen={!!del} onOpenChange={o => { if (!o) setDel(null); }} tone="danger" title="Hatırlatma silinsin mi?" confirmLabel="Sil"
        loading={remove.isPending} error={remove.error ? errorText(remove.error) : null}
        onConfirm={() => (del ? remove.mutateAsync(del.id).then(() => undefined) : undefined)}>
        <p>{del?.title}</p>
      </ConfirmDialog>
    </>
  );
}
