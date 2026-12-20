import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { parentMe } from './fixtures';

const open = () => { localStorage.setItem('tok', 't'); renderApp(<AppRoutes />, { route: '/parent/more' }); };

describe('Diğer', () => {
  it('lists the sub pages as links', async () => {
    mockApi({ 'GET /api/me': parentMe() });
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Diğer' })).toBeInTheDocument();
    const want: [string, string][] = [['Takvim', '/parent/more/calendar'], ['Çocuğum', '/parent/more/child'], ['Belge oku', '/parent/more/document'], ['Ayarlar', '/parent/more/settings']];
    for (const [name, href] of want) expect(screen.getByRole('link', { name: new RegExp('^' + name) })).toHaveAttribute('href', href);
  });

  it('replays the intro: clears intro_done and leaves for the setup step', async () => {
    let me: unknown = parentMe();
    const calls = mockApi({ 'GET /api/me': () => me, 'PUT /api/parent/profile': () => { me = parentMe('voice', {}, { parent: { name: 'A', phone: '5', mode: 'voice', has_pin: true, intro_done: false, settings: {} } }); return { ok: true }; } });
    open();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Tanıtımı tekrar dinle' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')?.body).toEqual({ intro_done: false }));
    await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: 'Diğer' })).toBeNull());
  });

  it('shows the server error when the intro cannot be reset', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'PUT /api/parent/profile': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    open();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Tanıtımı tekrar dinle' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
  });

  it('signs out', async () => {
    const calls = mockApi({ 'GET /api/me': parentMe(), 'POST /api/logout': { ok: true } });
    open();
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Çıkış yap' }));
    await waitFor(() => expect(localStorage.getItem('tok')).toBeFalsy());
    expect(calls.some(c => c.url.pathname === '/api/logout')).toBe(true);
  });
});
