import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { parentMe } from './fixtures';

const acts = [{ title: 'Pizza kesirleri', steps: 'Pizzayı sekize bölün.', materials: 'kâğıt' }, { title: 'Ölçme oyunu', steps: 'Cetvelle ölçün.', materials: '' }];
const week = (done: { ai: number; note: string }[] = []) => ({ id: 4, class_id: 1, subject: 'Matematik', topic: 'Kesirler', acts, approved: 1, created: 1, done });
const open = () => { localStorage.setItem('tok', 't'); renderApp(<AppRoutes />, { route: '/parent/together' }); };

describe('Birlikte öğren', () => {
  it('links to reading and Braille, and says nothing is approved yet', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/week': null });
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Birlikte öğren' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^Birlikte okuma/ })).toHaveAttribute('href', '/parent/together/reading');
    expect(screen.getByRole('link', { name: /^Gizli şifre/ })).toHaveAttribute('href', '/parent/together/braille');
    expect(await screen.findByText('Öğretmen bu haftanın etkinliklerini henüz onaylamadı.')).toBeInTheDocument();
  });

  it('marks an activity done with a note and announces the star only the first time', async () => {
    let done: { ai: number; note: string }[] = [];
    const calls = mockApi({
      'GET /api/me': parentMe(), 'GET /api/parent/week': () => week(done),
      'POST /api/parent/week/4/done/0': (b: unknown) => { done = [{ ai: 0, note: (b as { note: string }).note }]; return { ok: true }; },
    });
    open();
    const user = userEvent.setup();
    const card = await screen.findByRole('article', { name: 'Pizza kesirleri' });
    expect(within(card).getByText('Malzeme: kâğıt')).toBeInTheDocument();
    expect(within(screen.getByRole('article', { name: 'Ölçme oyunu' })).getByText('Malzeme: yok')).toBeInTheDocument();
    await user.type(within(card).getByLabelText('Nasıl geçti?'), ' kesirlerde zorlandı ');
    await user.click(within(card).getByRole('button', { name: 'Yapıldı olarak işaretle' }));
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Etkinlik kaydedildi. Bir yıldız kazanıldı.'));
    expect(calls.find(c => c.method === 'POST')?.body).toEqual({ note: 'kesirlerde zorlandı' });

    const again = await within(await screen.findByRole('article', { name: 'Pizza kesirleri' })).findByRole('button', { name: 'Notu güncelle' });
    expect(within(screen.getByRole('article', { name: 'Pizza kesirleri' })).getByText('Yapıldı')).toBeInTheDocument();
    await user.click(again);
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Not güncellendi.'));
  });

  it('shows the server error on the card', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/week': week(), 'POST /api/parent/week/4/done/1': [404, { error: 'Etkinlik yok' }] });
    open();
    const card = await screen.findByRole('article', { name: 'Ölçme oyunu' });
    await userEvent.setup().click(within(card).getByRole('button', { name: 'Yapıldı olarak işaretle' }));
    expect(await within(card).findByRole('alert')).toHaveTextContent('Etkinlik yok');
  });

  it('shows a retry when the week cannot be loaded', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/week': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    open();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
  });
});
