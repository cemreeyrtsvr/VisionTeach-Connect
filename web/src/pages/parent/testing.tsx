// Shared fixtures for the parent page tests.
import type { ReactElement } from 'react';
import { AppRoutes } from '@/routes/AppRoutes';
import { renderApp } from '@/test/utils';

export const parentMe = (mode: 'voice' | 'easy' = 'voice', settings: Record<string, unknown> = {}) => ({
  role: 'parent',
  children: [{ id: 1, name: 'Ali', avatar: '🦁', class: '3-A' }],
  parent: { name: 'Veli', phone: '5551112233', mode, has_pin: true, intro_done: true, settings },
});

/** Logs in (token in localStorage) and renders the app at the route. */
export function renderParent(route: string): ReturnType<typeof renderApp> {
  localStorage.setItem('tok', 't');
  return renderApp(<AppRoutes /> as ReactElement, { route });
}

export const post = (over: Record<string, unknown> = {}) => ({
  id: 1, kind: 'homework', title: 'Matematik: Kesirler', body: 'Sayfa 12, 1 ile 3 arası.', simple: null, file: null,
  due: '2099-01-02', hint_only: 0, created: Date.now(), qn: 2, answered: 0, done: null, ...over,
});
