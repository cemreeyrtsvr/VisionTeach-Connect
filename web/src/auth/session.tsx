// Session context: who is logged in (/api/me), the parent's selected child and setup gate, login/logout.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api, ApiError, setUnauthorizedHandler } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { ChildSummary, Me, ParentSettings, Role } from '@/api/types';
import { store } from './store';
import { speechPrefs } from '@/a11y/speech';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { PATHS, gatePath } from '@/routes/paths';

export const DEFAULT_SETTINGS: ParentSettings = { tts: false, rate: 1, font: 'atkinson', size: 'l', bg: 'cream' };

type Session = {
  /** 'loading' while /me is in flight; 'error' = network problem (token kept, retry offered). */
  status: 'anonymous' | 'loading' | 'ready' | 'error';
  me: Me | null;
  role: Role | null;
  /** Parent: selected child (always one of me.children), else null. */
  child: ChildSummary | null;
  setChild: (id: number) => void;
  /** Parent setup step still to do, e.g. '/parent/setup/pin'; null when setup is complete. */
  gate: string | null;
  settings: ParentSettings;
  /** Parent chose easy-reading mode (sighted, dyslexia). Answers may be shown on screen. */
  isEasy: boolean;
  /** Store a new token (login, child mode, QR) and go to that role's home. */
  login: (token: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Refetch /me after profile changes (mode, pin, intro, settings, new child). */
  refresh: () => Promise<void>;
};
const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const announce = useAnnounce();
  const [token, setToken] = useState(store.token);
  const [childId, setChildId] = useState(store.child);

  const meQ = useQuery({
    queryKey: qk.me,
    queryFn: ({ signal }) => api<Me>('/me', { signal }),
    enabled: !!token,
    staleTime: Infinity,
    retry: (n, e) => !(e instanceof ApiError && e.status === 401) && n < 2,
  });

  const drop = useCallback((to = PATHS.home) => {
    store.token = '';
    setToken('');
    qc.clear();
    navigate(to, { replace: true });
  }, [qc, navigate]);

  // Invalid/expired token on /me: treat as logged out and forget it (guards redirect to the landing page).
  const expired = meQ.error instanceof ApiError && meQ.error.status === 401;
  useEffect(() => { if (expired) store.token = ''; }, [expired]);

  useEffect(() => {
    setUnauthorizedHandler(() => { announce('Oturumunuz kapandı, lütfen yeniden giriş yapın.'); drop(); });
    return () => setUnauthorizedHandler(null);
  }, [announce, drop]);

  const me = token && !expired ? meQ.data ?? null : null;
  const kids = me?.role === 'parent' ? me.children : [];
  const child = kids.find(c => String(c.id) === childId) ?? kids[0] ?? null;
  useEffect(() => { if (child && String(child.id) !== store.child) store.child = String(child.id); }, [child]);

  const settings = useMemo<ParentSettings>(() => ({ ...DEFAULT_SETTINGS, ...(me && me.role !== 'teacher' ? me.parent.settings : {}) }), [me]);
  const isEasy = me?.role === 'parent' && me.parent.mode === 'easy';

  // Apply settings: app voice prefs, and easy-reading theme via <body data-*> (styles/tokens.css).
  useEffect(() => {
    speechPrefs.tts = !!settings.tts;
    speechPrefs.rate = Number(settings.rate) || 1;
    const b = document.body.dataset;
    for (const k of ['mode', 'font', 'size', 'bg'] as const) delete b[k];
    if (isEasy) Object.assign(b, { mode: 'easy', font: settings.font, size: settings.size, bg: settings.bg });
  }, [settings, isEasy]);

  const setChild = useCallback((id: number) => {
    store.child = String(id);
    setChildId(String(id));
    // Parent data belongs to the previous child: cancel and drop everything but /me.
    const other = { predicate: (q: { queryKey: readonly unknown[] }) => q.queryKey[0] !== 'me' };
    void qc.cancelQueries(other);
    qc.removeQueries(other);
  }, [qc]);

  const login = useCallback(async (t: string) => {
    store.token = t;
    qc.clear();
    setToken(t);
    await qc.fetchQuery({ queryKey: qk.me, queryFn: () => api<Me>('/me') }).catch(() => undefined);
    navigate(PATHS.home, { replace: true });
  }, [qc, navigate]);

  const logout = useCallback(async () => {
    await api('/logout', { body: {} }).catch(() => undefined);
    drop();
  }, [drop]);

  const refresh = useCallback(async () => { await qc.invalidateQueries({ queryKey: qk.me }); }, [qc]);

  const value: Session = {
    status: !token || expired ? 'anonymous' : me ? 'ready' : meQ.isError ? 'error' : 'loading',
    me, role: me?.role ?? null, child, setChild,
    gate: me?.role === 'parent' ? gatePath(me) : null,
    settings, isEasy, login, logout, refresh,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('SessionProvider eksik');
  return s;
}
/** Typed access for pages that only render for one role (inside RequireRole). */
export function useMe<R extends Role>(role: R): Extract<Me, { role: R }> {
  const { me } = useSession();
  if (me?.role !== role) throw new Error('Bu sayfa ' + role + ' içindir');
  return me as Extract<Me, { role: R }>;
}
