// Leave child mode: parent PIN, or fingerprint / face / screen lock (WebAuthn, docs/api/webauthn.md).
// 5 wrong tries lock the session for 5 minutes (server, 429); we show the server's message and pause the buttons.
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Fingerprint, LockOpen } from 'lucide-react';
import { api, ApiError } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { ExitBody, TokenResponse, UnlockStatus, UnlockVerifyBody } from '@/api/types';
import { Button, Card, FormError, PageHeader, PinInput } from '@/components';
import { useSession } from '@/auth/session';
import { getCredential, isSupported } from '@shared/webauthn-client.js';

const LOCK_MS = 5 * 60e3;

export default function StudentExit() {
  const { login } = useSession();
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const bioBtn = useRef<HTMLButtonElement>(null);
  const focusPin = () => form.current?.querySelector<HTMLInputElement>('input[name="pin"]')?.focus();

  useEffect(() => {
    if (!locked) return;
    const t = window.setTimeout(() => setLocked(false), LOCK_MS);
    return () => clearTimeout(t);
  }, [locked]);

  // Fingerprint / face only when this device can verify the user AND the parent registered it. Any failure → PIN only.
  const bio = useQuery({
    queryKey: [...qk.student.all, 'unlock'],
    retry: false,
    queryFn: async ({ signal }) => (await isSupported()) ? api<UnlockStatus>('/webauthn/unlock/status', { signal }) : { available: false },
  });

  const onFail = (e: Error) => { if (e instanceof ApiError && e.status === 429) setLocked(true); };

  const byPin = useMutation({
    mutationFn: (body: ExitBody) => api<TokenResponse>('/student/exit', { body }),
    onSuccess: ({ token }) => login(token),
    onError: e => { onFail(e); setPin(''); focusPin(); },
  });

  const byBio = useMutation({
    mutationFn: async () => {
      const options = await api<unknown>('/webauthn/unlock/options', { body: {} });
      const response = await getCredential(options); // throws {cancelled:true} when the user backs out: never reaches the server
      return api<TokenResponse>('/webauthn/unlock/verify', { body: { response } satisfies UnlockVerifyBody });
    },
    onSuccess: ({ token }) => login(token),
    onError: e => {
      if ((e as { cancelled?: boolean }).cancelled) { byBio.reset(); bioBtn.current?.focus(); return; }
      onFail(e);
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,6}$/.test(pin)) { setPinError('PIN 4 ile 6 rakam arasında olmalı.'); focusPin(); return; }
    setPinError(null);
    byPin.mutate({ pin });
  };

  const serverError = byPin.error?.message ?? (byBio.error && !(byBio.error as { cancelled?: boolean }).cancelled ? byBio.error.message : null);

  return (
    <div className="auth">
      <PageHeader title="Veli moduna dön" lead="Bu bölüm veliler içindir." />
      <Card>
        <form ref={form} noValidate onSubmit={submit}>
          {bio.data?.available && (
            <>
              <Button ref={bioBtn} size="lg" block variant="secondary" icon={<Fingerprint aria-hidden="true" />}
                loading={byBio.isPending} disabled={locked} onClick={() => { setPinError(null); byPin.reset(); byBio.mutate(); }}>
                Parmak izi ya da yüz ile aç
              </Button>
              <p className="or">ya da PIN girin</p>
            </>
          )}
          <PinInput label="Veli PIN kodu" value={pin} onChange={v => { setPin(v); setPinError(null); }} error={pinError} />
          <FormError message={serverError} />
          <Button type="submit" size="lg" block loading={byPin.isPending} disabled={locked} icon={<LockOpen aria-hidden="true" />}>Veli modunu aç</Button>
        </form>
      </Card>
    </div>
  );
}
