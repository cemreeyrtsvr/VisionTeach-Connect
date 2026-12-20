import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { signIn, teacherMe } from './testing';

const week = (approved: 0 | 1, over = {}) => ({
  id: 3, class_id: 1, subject: 'Matematik', topic: 'Kesirler', approved, created: 1,
  acts: [{ title: 'Ekmek kesirleri', steps: 'Ekmeği ikiye bölün.', materials: 'Ekmek' }, { title: 'Bardak oyunu', steps: 'Bardakları sayın.', materials: '4 bardak' }], ...over,
});

describe('teacher week page', () => {
  it('an unapproved week is a draft: saving the draft sends approved:false, approving asks first', async () => {
    signIn();
    const calls = mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/week': week(0), 'PUT /api/teacher/week/3': { ok: true } });
    renderApp(<AppRoutes />, { route: '/teacher/week' });
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { level: 1, name: 'Haftanın konusu' })).toBeInTheDocument();
    expect(await screen.findByText('Onay bekliyor')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Taslağı kaydet' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')!.body).toMatchObject({ approved: false }));
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Taslak kaydedildi. Velilere gitmedi.'));

    await user.click(screen.getByRole('button', { name: 'Onayla ve velilere gönder' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Velilere gönderilsin mi?' });
    expect(calls.filter(c => c.method === 'PUT')).toHaveLength(1);
    await user.click(within(dialog).getByRole('button', { name: 'Onayla ve gönder' }));
    await waitFor(() => expect(calls.filter(c => c.method === 'PUT')).toHaveLength(2));
    expect(calls.filter(c => c.method === 'PUT')[1]!.body).toEqual({ acts: week(0).acts, approved: true });
  });

  it('an approved week only offers "Güncelle" and keeps approved:true; removing an activity works', async () => {
    signIn();
    const calls = mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/week': week(1), 'PUT /api/teacher/week/3': { ok: true } });
    renderApp(<AppRoutes />, { route: '/teacher/week' });
    const user = userEvent.setup();
    expect(await screen.findByText('Onaylandı')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Taslağı kaydet' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Etkinliği çıkar: Etkinlik 2' }));
    await user.click(screen.getByRole('button', { name: 'Güncelle' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')!.body).toEqual({ acts: [week(1).acts[0]], approved: true }));
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Güncellendi.'));
  });

  it('an activity without a title blocks saving and takes focus', async () => {
    signIn();
    const calls = mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/week': week(0) });
    renderApp(<AppRoutes />, { route: '/teacher/week' });
    const user = userEvent.setup();
    const titles = await screen.findAllByLabelText('Başlık');
    await user.clear(titles[1]!);
    await user.click(screen.getByRole('button', { name: 'Onayla ve velilere gönder' }));
    expect(await screen.findByText(/Etkinlik 2: başlık yazın/)).toBeInTheDocument();
    expect(screen.getAllByLabelText('Başlık')[1]).toHaveFocus();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(calls.some(c => c.method === 'PUT')).toBe(false);
  });

  it('asking for suggestions validates, announces the wait and focuses the new draft', async () => {
    signIn();
    let w: unknown = null;
    const calls = mockApi({
      'GET /api/me': teacherMe(), 'GET /api/teacher/week': () => w,
      'POST /api/teacher/week': () => { w = week(0); return { ok: true }; },
    });
    renderApp(<AppRoutes />, { route: '/teacher/week' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Etkinlik öner' }));
    expect(screen.getAllByText(/Dersi yazın|Konuyu yazın/).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/^Ders/)).toHaveFocus();
    await user.type(screen.getByLabelText(/^Ders/), 'Matematik');
    await user.type(screen.getByLabelText(/^Konu/), 'Kesirler');
    await user.click(screen.getByRole('button', { name: 'Etkinlik öner' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Matematik · Kesirler' })).toHaveFocus();
    expect(calls.find(c => c.method === 'POST')!.body).toEqual({ subject: 'Matematik', topic: 'Kesirler' });
  });

  it('shows the server error (AI not configured) next to the button', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/week': null, 'POST /api/teacher/week': [503, { error: 'Yapay zekâ ayarlı değil (ANTHROPIC_API_KEY eksik)' }] });
    renderApp(<AppRoutes />, { route: '/teacher/week' });
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/^Ders/), 'Fen');
    await user.type(screen.getByLabelText(/^Konu/), 'Işık');
    await user.click(screen.getByRole('button', { name: 'Etkinlik öner' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Yapay zekâ ayarlı değil');
  });
});
