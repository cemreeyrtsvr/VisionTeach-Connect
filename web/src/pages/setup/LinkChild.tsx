// Setup step 1 (and "Başka çocuk ekle" from Settings): link a child with the teacher's invite code.
import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from '@/api/client';
import type { LinkResponse } from '@/api/types';
import { useMe, useSession } from '@/auth/session';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { PageHeader } from '@/components/PageHeader';
import { BackLink } from '@/components/BackLink';
import { TextInput } from '@/components/Field';
import { Button } from '@/components/Button';
import { FormError, type FieldErrorLink } from '@/components/FormError';
import { MicButton } from '@/components/MicButton';
import { PATHS } from '@/routes/paths';
import { useSetupStep } from './useSetupStep';

export default function LinkChild() {
  const me = useMe('parent');
  const { refresh } = useSession();
  const announce = useAnnounce();
  const navigate = useNavigate();
  const { inFlow, eyebrow } = useSetupStep(PATHS.setupChild);
  const [name, setName] = useState(me.parent.name ?? '');
  const [invite, setInvite] = useState('');
  const [errs, setErrs] = useState<FieldErrorLink[]>([]);
  const m = useMutation({
    mutationFn: () => api<LinkResponse>('/parent/link', { body: { invite: invite.trim(), name: name.trim() } }),
    onSuccess: async r => { announce(r.child + ' eklendi.'); await refresh(); navigate(PATHS.home, { replace: true }); },
  });
  const err = (id: string) => errs.find(e => e.id === id)?.message;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const list = [
      { id: 'lc-name', message: name.trim() ? '' : 'Adınızı yazın.' },
      { id: 'lc-invite', message: invite.trim() ? '' : 'Davet kodunu yazın.' },
    ].filter(x => x.message);
    setErrs(list);
    if (list[0]) document.getElementById(list[0].id)?.focus(); else m.mutate();
  };
  return (
    <div className="auth">
      {!inFlow && <BackLink to={PATHS.parentSettings}>Ayarlar</BackLink>}
      <PageHeader title="Çocuğunuzu ekleyin" lead="Öğretmeninizin verdiği davet kodunu girin." eyebrow={eyebrow} />
      <form className="card" onSubmit={submit} noValidate>
        <TextInput id="lc-name" label="Adınız soyadınız" name="name" autoComplete="name" required value={name} error={err('lc-name')}
          onChange={e => setName(e.currentTarget.value)} />
        <TextInput id="lc-invite" label="Davet kodu" hint="Örnek: ALI123. Harf harf söyleyebilirsiniz." name="invite" autoComplete="off"
          autoCapitalize="characters" spellCheck={false} required value={invite} error={err('lc-invite')}
          onChange={e => setInvite(e.currentTarget.value.toUpperCase())}
          addon={<MicButton mode="spell" label="Kodu söyle" targetId="lc-invite" onText={setInvite} />} />
        <FormError message={m.error?.message} />
        <Button type="submit" size="lg" block loading={m.isPending}>Ekle</Button>
      </form>
    </div>
  );
}
