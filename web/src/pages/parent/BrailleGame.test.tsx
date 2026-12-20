import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { parentMe, studentMe } from './fixtures';

afterEach(() => vi.restoreAllMocks());

/** Math.random() = 0 picks the first word, "ev": e = dots 1 5, v = dots 1 2 3 6. */
const play = async (user: ReturnType<typeof userEvent.setup>, dots: number[]) => {
  for (const n of dots) await user.click(screen.getByRole('button', { name: n + '. nokta' }));
  await user.click(screen.getByRole('button', { name: 'Harfi dene' }));
};
const stars = (totals: number[]) => { let i = 0; return () => ({ total: totals[Math.min(i++, totals.length - 1)], streak: 1, badges: [] }); };

describe('Braille game (parent)', () => {
  it('whispers the dots, rejects a wrong letter, solves the word and earns a star', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.setItem('tok', 't');
    const calls = mockApi({ 'GET /api/me': parentMe(), 'GET /api/student/stars': stars([4, 5]), 'POST /api/star': { ok: true } });
    renderApp(<AppRoutes />, { route: '/parent/together/braille' });
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { level: 1, name: 'Gizli şifre' })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Birlikte öğren' })).toBeInTheDocument();

    // voice mode: the hint is whispered, never written on screen
    expect(await within(screen.getByTestId('live-whisper')).findByText('1. harf: nokta 1, nokta 5.', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(screen.getByText(/Kulaklığınızı takın/)).toBeInTheDocument();
    expect(screen.queryByText(/İpucu\s*·/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Tekrar dinle' })).toBeInTheDocument();

    await play(user, [1]);
    expect(await within(screen.getByTestId('live-polite')).findByText('Olmadı, tekrar dene.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1. nokta' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Temizle' }));
    expect(screen.getByRole('button', { name: '1. nokta' })).toHaveAttribute('aria-pressed', 'false');

    await play(user, [1, 5]);
    expect(await within(screen.getByTestId('live-polite')).findByText('Doğru! Sıradaki harf: 2.')).toBeInTheDocument();
    await play(user, [1, 2, 3, 6]);

    const done = await screen.findByRole('heading', { level: 2, name: 'Şifre çözüldü!' });
    await vi.waitFor(() => expect(done).toHaveFocus());
    expect(await within(screen.getByRole('main')).findByText('Bir yıldız kazanıldı.')).toBeInTheDocument();
    expect(calls.filter(c => c.url.pathname === '/api/star')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Yeni kelime' })).toBeInTheDocument();
  });

  it('works from the 6-key keyboard', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': parentMe() });
    renderApp(<AppRoutes />, { route: '/parent/together/braille' });
    const user = userEvent.setup();
    await screen.findByRole('heading', { level: 1, name: 'Gizli şifre' });
    await user.keyboard('fs');
    expect(screen.getByRole('button', { name: '1. nokta' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '3. nokta' })).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: '3. nokta' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('says so when the daily star limit is reached', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/student/stars': stars([9]), 'POST /api/star': { ok: true } });
    renderApp(<AppRoutes />, { route: '/parent/together/braille' });
    const user = userEvent.setup();
    await screen.findByRole('heading', { level: 1, name: 'Gizli şifre' });
    await play(user, [1, 5]);
    await play(user, [1, 2, 3, 6]);
    expect(await within(screen.getByRole('main')).findByText('Bugünkü Braille yıldızı sınırına ulaşıldı (günde 5).')).toBeInTheDocument();
  });

  it('shows a server error when the star cannot be saved', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/student/stars': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    renderApp(<AppRoutes />, { route: '/parent/together/braille' });
    const user = userEvent.setup();
    await screen.findByRole('heading', { level: 1, name: 'Gizli şifre' });
    await play(user, [1, 5]);
    await play(user, [1, 2, 3, 6]);
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
  });
});

describe('Braille game (student route)', () => {
  it('shows the hint on screen and links back to the games', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': studentMe });
    renderApp(<AppRoutes />, { route: '/student/games/braille' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Gizli şifre' })).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Oyunlarım' })).toHaveAttribute('href', '/student/games');
    expect(screen.getByText(/1\. harf: nokta 1, nokta 5\./)).toBeInTheDocument();
  });
});
