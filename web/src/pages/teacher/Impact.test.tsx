import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { signIn, teacherMe } from './testing';

const month = (d = new Date()) => d.toLocaleDateString('sv').slice(0, 7);
const impact = (cur: string) => ({
  families: 4, current: cur,
  months: [{ month: '2026-10', active: 2, four: 1, acts: 6 }, { month: cur, active: 3, four: 2, acts: 12 }],
  byMode: [{ mode: 'voice', families: 3, active: 2, acts: 9 }, { mode: 'easy', families: 1, active: 1, acts: 3 }],
});

describe('teacher impact page', () => {
  it('shows the share of families, a table alternative to the bars, and the parent-mode split', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/impact': impact(month()) });
    renderApp(<AppRoutes />, { route: '/teacher/impact' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Etki' })).toBeInTheDocument();
    expect(await screen.findByText('%50')).toBeInTheDocument();
    expect(screen.getByText('Bu ay en az 4 etkinlik yapan aile: 2/4 (%50).')).toBeInTheDocument();
    const table = within(screen.getByRole('region', { name: 'Aylara göre etkinlik' }));
    expect(table.getAllByRole('row')).toHaveLength(3);
    expect(table.getByRole('rowheader', { name: /Ekim 2026/ })).toBeInTheDocument();
    expect(screen.getByText('2/3')).toBeInTheDocument();
    expect(screen.getByText(/Sesli mod: etkinlik yapan aile/)).toBeInTheDocument();
    expect(document.querySelectorAll('.meter[aria-hidden="true"]').length).toBeGreaterThan(0);
  });

  it('copes with no families and no data', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/impact': { families: 0, months: [], byMode: [{ mode: 'voice', families: 0, active: 0, acts: 0 }, { mode: 'easy', families: 0, active: 0, acts: 0 }], current: month() } });
    renderApp(<AppRoutes />, { route: '/teacher/impact' });
    expect(await screen.findByText(/Henüz bağlı aile yok/)).toBeInTheDocument();
    expect(screen.getByText(/Henüz etkinlik kaydı yok/)).toBeInTheDocument();
    expect(screen.getByText('%0')).toBeInTheDocument();
  });

  it('shows the server error with a retry', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/impact': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    renderApp(<AppRoutes />, { route: '/teacher/impact' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
  });
});
