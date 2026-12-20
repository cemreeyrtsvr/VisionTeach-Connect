import { describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';

const me = { role: 'student', student: { id: 1, name: 'Ali', avatar: '🦁' }, parent: { mode: 'voice', settings: {} } };

describe('student games', () => {
  it('links to the Braille game and lists weekly games with their state', async () => {
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': me, 'GET /api/student/games': { topic: 'Kesirler', acts: ['Pizza kes', 'Kesir avı'], done: [1] } });
    renderApp(<AppRoutes />, { route: '/student/games' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Oyunlarım' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Gizli şifre/ })).toHaveAttribute('href', '/student/games/braille');
    const list = await screen.findByRole('list', { name: 'Haftalık oyunlar' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('Oynandı')).toBeInTheDocument();
    expect(screen.getByText('Konu: Kesirler')).toBeInTheDocument();
  });

  it('no game this week', async () => {
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': me, 'GET /api/student/games': null });
    renderApp(<AppRoutes />, { route: '/student/games' });
    expect(await screen.findByText('Bu hafta oyun yok.')).toBeInTheDocument();
  });

  it('shows the server error with a retry', async () => {
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': me, 'GET /api/student/games': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    renderApp(<AppRoutes />, { route: '/student/games' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
  });
});

describe('student stars', () => {
  it('shows total, streak and badges as text', async () => {
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': me, 'GET /api/student/stars': { total: 7, streak: 3, badges: ['İlk yıldız', '3 gün seri'] } });
    renderApp(<AppRoutes />, { route: '/student/stars' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Yıldızlarım' })).toBeInTheDocument();
    expect(await screen.findByText('Yıldız')).toBeInTheDocument();
    expect(screen.getByText('Yıldız').previousElementSibling).toHaveTextContent('7');
    expect(screen.getByText('Gün üst üste').previousElementSibling).toHaveTextContent('3');
    const badges = screen.getByRole('list', { name: 'Kazandığın rozetler' });
    expect(within(badges).getAllByRole('listitem').map(li => li.textContent?.trim())).toEqual(['🏅 İlk yıldız', '🏅 3 gün seri']);
  });

  it('no badges yet', async () => {
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': me, 'GET /api/student/stars': { total: 0, streak: 0, badges: [] } });
    renderApp(<AppRoutes />, { route: '/student/stars' });
    expect(await screen.findByText('İlk rozetin için bir ödev teslim et!')).toBeInTheDocument();
  });
});
