// After every route change the page's h1 gets focus and document.title follows it (WCAG 2.4.2, 2.4.3).
// PageHeader calls usePageTitle; RouteFocusProvider marks a pending focus whenever the path changes.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useLocation } from 'react-router';
import { speak } from './speech';

export const APP_NAME = 'VisionTeach Connect';
type FocusGate = { take: () => boolean };
const Ctx = createContext<FocusGate>({ take: () => false });

export function RouteFocusProvider({ children }: { children: ReactNode }) {
  const pendingRef = useRef(true);
  const firstRef = useRef(true);
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    if (firstRef.current) { firstRef.current = false; return; }
    pendingRef.current = true;
    // Fallback: a page that never renders a PageHeader still moves focus to main.
    const t = window.setTimeout(() => {
      if (!pendingRef.current) return;
      pendingRef.current = false;
      document.getElementById('main')?.focus();
    }, 2500);
    return () => clearTimeout(t);
  }, [pathname]);
  const gate = useMemo<FocusGate>(() => ({ take: () => { const p = pendingRef.current; pendingRef.current = false; return p; } }), []);
  return <Ctx.Provider value={gate}>{children}</Ctx.Provider>;
}

/** Sets document.title and focuses the heading once after navigation. */
export function usePageTitle(title: string, ref: RefObject<HTMLElement | null>) {
  const gate = useContext(Ctx);
  useEffect(() => {
    document.title = title && title !== APP_NAME ? `${title} – ${APP_NAME}` : APP_NAME;
    // The app voice (tts on) says the new page too; a screen reader reads the focused h1 itself.
    if (ref.current && gate.take()) { ref.current.focus(); speak(title, { queue: true }); }
  }, [title, gate, ref]);
}
