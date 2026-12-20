// /join/:token — the child's own device opens the parent's QR link. The token is checked first, stored,
// and removed from the address bar (replace) so it does not stay in history.
import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { api, ApiError, errorText } from '@/api/client';
import type { Me } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/PageHeader';
import { Loading } from '@/components/AsyncView';
import { Callout } from '@/components/Callout';
import { ButtonLink } from '@/components/Button';
import { PATHS } from '@/routes/paths';

export default function Join() {
  const { token = '' } = useParams();
  const { login } = useSession();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    api<Me>('/me', { token })
      .then(me => (me.role === 'student' ? login(token) : setError('Bu bağlantı öğrenci girişi için değil.')))
      .catch(e => setError(e instanceof ApiError && e.status === 401 ? 'Bu bağlantı geçersiz ya da süresi dolmuş. Velinizden yeni QR kod isteyin.' : errorText(e)));
  }, [token, login]);
  return (
    <div className="auth">
      <PageHeader title="Öğrenci girişi" />
      {error ? (
        <>
          <Callout tone="danger" role="alert"><p>{error}</p></Callout>
          <ButtonLink to={PATHS.home}>Ana sayfaya dön</ButtonLink>
        </>
      ) : <Loading label="Giriş yapılıyor…" />}
    </div>
  );
}
