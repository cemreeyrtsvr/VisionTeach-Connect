// /api/me could not be reached (offline, server down). The token is kept; the user can retry or log out.
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { qk } from '@/api/queryKeys';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/Button';
import { Callout } from '@/components/Callout';
import { MSG } from '@/api/client';

export function SessionError() {
  const qc = useQueryClient();
  const { logout } = useSession();
  return (
    <div className="narrow">
      <PageHeader title="Bağlanılamadı" />
      <Callout tone="danger"><p>{MSG.network}</p></Callout>
      <div className="actions">
        <Button icon={<RefreshCw aria-hidden="true" />} onClick={() => void qc.refetchQueries({ queryKey: qk.me })}>Tekrar dene</Button>
        <Button variant="ghost" onClick={() => void logout()}>Çıkış yap</Button>
      </div>
    </div>
  );
}
