// Setup step 3 (and "PIN kodunu değiştir" from Settings): the PIN that unlocks child mode.
import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from '@/api/client';
import type { Ok } from '@/api/types';
import { useSession } from '@/auth/session';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { PageHeader } from '@/components/PageHeader';
import { BackLink } from '@/components/BackLink';
import { PinInput } from '@/components/PinInput';
import { Button } from '@/components/Button';
import { FormError } from '@/components/FormError';
import { PATHS } from '@/routes/paths';
import { useSetupStep } from './useSetupStep';

export default function SetPin() {
  const { refresh } = useSession();
  const announce = useAnnounce();
  const navigate = useNavigate();
  const { inFlow, eyebrow } = useSetupStep(PATHS.setupPin);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [errs, setErrs] = useState<{ pin?: string; pin2?: string }>({});
  const m = useMutation({
    mutationFn: () => api<Ok>('/parent/profile', { method: 'PUT', body: { pin } }),
    onSuccess: async () => { announce('PIN kaydedildi.'); await refresh(); navigate(inFlow ? PATHS.home : PATHS.parentSettings, { replace: true }); },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = {
      pin: /^\d{4,6}$/.test(pin) ? undefined : 'PIN 4 ile 6 rakam olmalı.',
      pin2: pin === pin2 ? undefined : 'İki PIN aynı değil.',
    };
    setErrs(next);
    if (next.pin || next.pin2) document.querySelector<HTMLInputElement>(next.pin ? 'input[name=pin]' : 'input[name=pin2]')?.focus();
    else m.mutate();
  };
  return (
    <div className="auth">
      {!inFlow && <BackLink to={PATHS.parentSettings}>Ayarlar</BackLink>}
      <PageHeader title="Veli PIN kodu" lead="Çocuk modundan çıkarken sorulur. Böylece çocuğunuz cevapları göremez." eyebrow={eyebrow} />
      <form className="card" onSubmit={submit} noValidate>
        <PinInput label="PIN kodu" hint="4–6 rakam." autoComplete="new-password" value={pin} onChange={setPin} error={errs.pin} />
        <PinInput label="PIN kodu (tekrar)" name="pin2" autoComplete="new-password" value={pin2} onChange={setPin2} error={errs.pin2} />
        <FormError message={m.error?.message} />
        <Button type="submit" size="lg" block loading={m.isPending}>Kaydet</Button>
      </form>
    </div>
  );
}
