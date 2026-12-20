// Parent login: phone → SMS code. In demo mode (no SMS provider, SMS_DEMO=1) the server returns the code
// and it is shown on screen (spelled out for screen readers).
import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { SmsResponse, TokenResponse } from '@/api/types';
import { useSession } from '@/auth/session';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { PageHeader } from '@/components/PageHeader';
import { BackLink } from '@/components/BackLink';
import { TextInput } from '@/components/Field';
import { Button } from '@/components/Button';
import { FormError } from '@/components/FormError';
import { Callout } from '@/components/Callout';
import { MicButton } from '@/components/MicButton';
import { PATHS } from '@/routes/paths';

const phoneDigits = (p: string) => p.replace(/\D/g, '').slice(-10);
export const phoneError = (p: string) => (/^5\d{9}$/.test(phoneDigits(p)) ? null : 'Telefon numarası 5 ile başlayan 10 hane olmalı.');
const spaced = (s: string) => s.split('').join(' ');

export default function ParentLogin() {
  const [sent, setSent] = useState<{ phone: string; demo?: string } | null>(null);
  const [back, setBack] = useState(false);
  return (
    <div className="auth">
      <BackLink to={PATHS.home}>Geri</BackLink>
      {sent ? <CodeStep sent={sent} onBack={() => { setBack(true); setSent(null); }} /> : <PhoneStep onSent={setSent} back={back} />}
    </div>
  );
}

function PhoneStep({ onSent, back }: { onSent: (s: { phone: string; demo?: string }) => void; back: boolean }) {
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({ mutationFn: (p: string) => api<SmsResponse>('/parent/sms', { body: { phone: p } }) });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err = phoneError(phone);
    setError(err);
    if (err) { document.getElementById('phone')?.focus(); return; }
    m.mutate(phone, { onSuccess: r => onSent({ phone: phoneDigits(phone), demo: r.demoCode }) });
  };
  return (
    <>
      <PageHeader focusOnMount={back} title="Veli girişi" lead="Şifre yok. Telefonunuza gelen kodla girersiniz." />
      <form className="card" onSubmit={submit} noValidate>
        <TextInput id="phone" label="Cep telefonu" hint="5 ile başlayan 10 hane." name="phone" type="tel" inputMode="tel" autoComplete="tel-national"
          placeholder="5xx xxx xx xx" required value={phone} error={error} onChange={e => setPhone(e.currentTarget.value)} />
        <FormError message={m.error?.message} />
        <Button type="submit" size="lg" block loading={m.isPending}>Kod gönder</Button>
      </form>
      <p className="muted small center">Deneme velisi: 555 111 22 33 · PIN 1234</p>
    </>
  );
}

function CodeStep({ sent, onBack }: { sent: { phone: string; demo?: string }; onBack: () => void }) {
  const { login } = useSession();
  const announce = useAnnounce();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => api<TokenResponse>('/parent/verify', { body: { phone: sent.phone, code } }),
    onSuccess: r => { announce('Giriş yapıldı.'); return login(r.token); },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err = /^\d{6}$/.test(code) ? null : 'Kod 6 rakam olmalı.';
    setError(err);
    if (err) document.getElementById('sms-code')?.focus(); else m.mutate();
  };
  return (
    <>
      <PageHeader focusOnMount title="Doğrulama kodu" lead={`${sent.phone} numarasına gelen 6 haneli kodu girin.`} />
      {sent.demo ? (
        <Callout tone="warn" role="status">
          <p>Deneme sürümü: SMS gönderilmedi. Kodunuz:</p>
          <p className="code-box" aria-label={spaced(sent.demo)}>{sent.demo}</p>
        </Callout>
      ) : (
        <Callout tone="info" role="status"><p>Kod SMS ile gönderildi.</p></Callout>
      )}
      <form className="card" onSubmit={submit} noValidate>
        <TextInput id="sms-code" label="Kod" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required
          value={code} error={error} onChange={e => setCode(e.currentTarget.value.replace(/\D/g, '').slice(0, 6))}
          addon={<MicButton mode="digits" label="Kodu söyle" targetId="sms-code" onText={t => setCode(t.slice(0, 6))} />} />
        <FormError message={m.error?.message} />
        <Button type="submit" size="lg" block loading={m.isPending}>Giriş yap</Button>
      </form>
      <Button variant="link" onClick={onBack}>Numarayı değiştir</Button>
    </>
  );
}
