// Route guards. RequireRole: logged in with this role, and (parents) setup finished — otherwise redirect.
import { Navigate, Outlet, useLocation } from 'react-router';
import { useSession } from '@/auth/session';
import type { Role } from '@/api/types';
import { Loading } from '@/components/AsyncView';
import { SessionError } from '@/pages/SessionError';
import { PATHS, ROLE_HOME } from './paths';

export function RequireRole({ role }: { role: Role }) {
  const s = useSession();
  const { pathname } = useLocation();
  if (s.status === 'anonymous') return <Navigate to={PATHS.home} replace />;
  if (s.status === 'loading') return <Loading />;
  if (s.status === 'error' || !s.role) return <SessionError />;
  if (s.role !== role) return <Navigate to={ROLE_HOME[s.role]} replace />;
  if (s.gate && pathname !== s.gate) return <Navigate to={s.gate} replace />;
  return <Outlet />;
}

/** Login pages: a logged-in user goes home instead. */
export function AnonymousOnly() {
  const { status } = useSession();
  if (status === 'loading') return <Loading />;
  if (status !== 'anonymous' && status !== 'error') return <Navigate to={PATHS.home} replace />;
  return <Outlet />;
}
