// Leave child mode with fingerprint / face / screen lock instead of the PIN (docs/api/webauthn.md). The PIN always keeps working.
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Fingerprint, Trash2 } from 'lucide-react';
import { api, errorText } from '@/api/client';
import { qkParentX } from '@/api/queryKeys';
import type { Ok, WebauthnCred } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { AsyncView, Button, Callout, Card, ConfirmDialog, EmptyState, FormError, List, ListItem, TextInput } from '@/components';
import { fmtTime } from '@/lib/format';
import { createCredential, isSupported } from '@shared/webauthn-client.js';

export function Biometric() {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const supported = useQuery({ queryKey: [...qkParentX.credentials, 'support'], queryFn: isSupported, staleTime: Infinity });
  const creds = useQuery({ queryKey: qkParentX.credentials, queryFn: ({ signal }) => api<WebauthnCred[]>('/webauthn/credentials', { signal }) });
  const [label, setLabel] = useState('');
  const [del, setDel] = useState<WebauthnCred | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const reload = () => qc.invalidateQueries({ queryKey: qkParentX.credentials });

  const register = useMutation({
    mutationFn: async () => {
      const options = await api<unknown>('/webauthn/register/options', { body: {} });
      try {
        const response = await createCredential(options);
        await api('/webauthn/register/verify', { body: { response, label: label.trim().slice(0, 60) } });
        return true;
      } catch (e) {
        if ((e as { cancelled?: boolean }).cancelled) return false; // the parent closed the prompt: no error
        throw e;
      }
    },
    onSuccess: async ok => {
      if (ok) { setLabel(''); await reload(); announce('Cihaz tanıtıldı.'); }
      btn.current?.focus();
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api<Ok>('/webauthn/credentials/' + id, { method: 'DELETE' }),
    onSuccess: async () => { await reload(); announce('Cihaz kaldırıldı.'); },
  });
  const submit = (e: FormEvent) => { e.preventDefault(); register.mutate(); };

  return (
    <Card title="Parmak izi ya da yüz ile aç" icon={<Fingerprint />}>
      <p>Çocuk modundan PIN yerine parmak iziniz ya da yüzünüzle dönebilirsiniz. PIN her zaman yedek olarak kalır.</p>
      {supported.data === false && <Callout tone="info">Bu cihaz parmak izi ya da yüz tanımayı desteklemiyor. PIN kullanın.</Callout>}
      {supported.data === true && (
        <form onSubmit={submit} noValidate>
          <TextInput label="Cihaz adı" hint="Örnek: Ayşe'nin telefonu. Bu adımı çocuğun kullandığı cihazda yapın." autoComplete="off" maxLength={60} value={label} onChange={e => setLabel(e.currentTarget.value)} />
          <FormError message={register.error?.message} />
          <Button ref={btn} type="submit" variant="secondary" icon={<Fingerprint aria-hidden="true" />} loading={register.isPending}>Bu cihazı tanıt</Button>
        </form>
      )}
      <AsyncView query={creds}>
        {items => items.length
          ? (
            <List label="Tanıtılan cihazlar">
              {items.map(c => (
                <ListItem key={c.id} title={c.label} sub={'Eklendi: ' + fmtTime(c.created)}
                  end={<Button variant="ghost" icon={<Trash2 aria-hidden="true" />} aria-label={c.label + ' cihazını kaldır'} onClick={() => setDel(c)}>Kaldır</Button>} />
              ))}
            </List>
          )
          : <EmptyState>Henüz tanıtılan cihaz yok.</EmptyState>}
      </AsyncView>
      <ConfirmDialog isOpen={!!del} onOpenChange={o => { if (!o) setDel(null); }} tone="danger" title="Bu cihaz kaldırılsın mı?" confirmLabel="Kaldır"
        loading={remove.isPending} error={remove.error ? errorText(remove.error) : null}
        onConfirm={() => (del ? remove.mutateAsync(del.id).then(() => undefined) : undefined)}>
        <p>{del?.label}. PIN ile açmaya devam edebilirsiniz.</p>
      </ConfirmDialog>
    </Card>
  );
}
