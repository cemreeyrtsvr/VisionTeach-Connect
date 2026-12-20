// Child mode, QR for the child's own device, and ending every child device session.
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Copy, LogOut, QrCode, Smile } from 'lucide-react';
import { api } from '@/api/client';
import type { QrResponse, RevokeResponse, TokenResponse } from '@/api/types';
import { useSession } from '@/auth/session';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { Button, Callout, Card, ConfirmDialog, FormError } from '@/components';

export function Devices({ childName }: { childName: string }) {
  const { login } = useSession();
  const announce = useAnnounce();
  const [qr, setQr] = useState<QrResponse | null>(null);
  const [confirm, setConfirm] = useState(false);
  const qrTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (qr) qrTitle.current?.focus(); }, [qr]);

  const mode = useMutation({
    mutationFn: () => api<TokenResponse>('/parent/student-mode', { body: {} }),
    onSuccess: r => login(r.token),
  });
  const qrM = useMutation({ mutationFn: () => api<QrResponse>('/parent/qr', { body: {} }), onSuccess: r => { setQr(r); announce('QR kod hazır.'); } });
  const revoke = useMutation({
    mutationFn: () => api<RevokeResponse>('/parent/revoke-devices', { body: {} }),
    onSuccess: r => { setQr(null); announce(r.count + ' oturum kapatıldı.'); },
  });
  const copy = async (url: string) => {
    try { await navigator.clipboard.writeText(url); announce('Bağlantı kopyalandı.'); } catch { announce('Bağlantı kopyalanamadı. Metni elle kopyalayın.'); }
  };

  return (
    <Card title="Çocuk modu ve cihazlar" icon={<Smile />}>
      <p>Çocuk modunda cevaplar görünmez. Geri dönmek için PIN kodunuz sorulur.</p>
      <FormError message={mode.error?.message} />
      <div className="actions">
        <Button size="lg" icon={<Smile aria-hidden="true" />} loading={mode.isPending} onClick={() => mode.mutate()}>Çocuk moduna geç</Button>
      </div>
      <h3>Çocuğun kendi cihazı</h3>
      <p>{childName} kendi telefonunda ya da tabletinde QR kodu okutarak bağlanır.</p>
      <FormError message={qrM.error?.message} />
      <div className="actions">
        <Button variant="secondary" icon={<QrCode aria-hidden="true" />} loading={qrM.isPending} onClick={() => qrM.mutate()}>QR kod oluştur</Button>
        <Button variant="ghost" icon={<LogOut aria-hidden="true" />} onClick={() => setConfirm(true)}>Tüm cihaz oturumlarını kapat</Button>
      </div>
      {qr && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <h4 ref={qrTitle} tabIndex={-1}>Bağlantı kodu hazır</h4>
          <img src={'data:image/svg+xml;utf8,' + encodeURIComponent(qr.svg)} alt={'Çocuğun cihazı için QR kod. Okutmak yerine bağlantıyı da gönderebilirsiniz: ' + qr.url} width="220" height="220" style={{ background: '#fff', padding: 8, borderRadius: 12 }} />
          <p className="small" style={{ overflowWrap: 'anywhere' }}>{qr.url}</p>
          <Callout tone="warn">Bu kod çocuğun oturumunu açar. Yalnızca çocuğunuzun cihazında kullanın.</Callout>
          <Button variant="secondary" icon={<Copy aria-hidden="true" />} onClick={() => void copy(qr.url)}>Bağlantıyı kopyala</Button>
        </div>
      )}
      <ConfirmDialog isOpen={confirm} onOpenChange={setConfirm} tone="danger" title="Tüm cihaz oturumları kapatılsın mı?" confirmLabel="Oturumları kapat"
        loading={revoke.isPending} error={revoke.error?.message} onConfirm={() => revoke.mutateAsync().then(() => undefined)}>
        <p>Çocuklarınızın cihazlarında açık olan tüm oturumlar kapanır. Cihazları yeniden QR kodla bağlamanız gerekir.</p>
      </ConfirmDialog>
    </Card>
  );
}
