import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { qk } from '@/api/queryKeys';
import { mockApi, renderApp } from '@/test/utils';
import { signIn, teacherMe } from './testing';

const msg = (id: number, over = {}) => ({ id, student_id: 1, from_role: 'parent', kind: 'msg', body: 'Mesaj ' + id, audio: null, created: 1766000000000 + id, seen: null, ...over });
const students = [{ id: 1, name: 'Ali', avatar: '🦁', invite: 'ALI123', note: '', parent: 'Demo Veli', mode: 'voice', phone: null }];

describe('teacher thread page', () => {
  it('shows the conversation (voice message playable), refreshes counters, and sends a reply', async () => {
    signIn();
    const list = [msg(1, { kind: 'meeting', body: 'Görüşmek istiyorum' }), msg(2, { body: '', audio: 'v.webm' }), msg(3, { from_role: 'teacher', body: 'Pazartesi uygun mu?', seen: 5 })];
    const calls = mockApi({
      'GET /api/me': teacherMe(), 'GET /api/teacher/students': students,
      'GET /api/teacher/messages/1': () => list,
      'GET /api/teacher/threads': [], 'GET /api/teacher/summary': {},
      'POST /api/teacher/messages/1': (b: unknown) => { list.push(msg(4, { from_role: 'teacher', body: (b as { body: string }).body })); return { ok: true }; },
    });
    const { client } = renderApp(<AppRoutes />, { route: '/teacher/messages/1' });
    client.setQueryData(qk.teacher.threads, []); // as if the list had been opened before
    expect(await screen.findByRole('heading', { level: 1, name: 'Ali velisi' })).toBeInTheDocument();
    const items = await screen.findAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Görüşme isteği');
    expect(items[1]!.querySelector('audio')).toHaveAttribute('src', '/uploads/v.webm');
    expect(within(items[1]!).getByRole('button', { name: /^Sesli mesajı dinle \(veli,/ })).toBeInTheDocument();
    expect(items[2]).toHaveTextContent('Okundu');
    await waitFor(() => expect(client.getQueryState(qk.teacher.threads)?.isInvalidated).toBe(true)); // server marked them seen

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Cevabı gönder' }));
    expect(await screen.findByText('Mesaj yazın ya da ses kaydedin.')).toBeInTheDocument();
    expect(screen.getByLabelText('Mesajınız')).toHaveFocus();

    await user.type(screen.getByLabelText('Mesajınız'), 'Salı olur.');
    await user.click(screen.getByRole('button', { name: 'Cevabı gönder' }));
    expect(await screen.findByText('Salı olur.', { selector: 'p' })).toBeInTheDocument();
    expect(calls.find(c => c.method === 'POST')!.body).toEqual({ body: 'Salı olur.' });
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Mesaj gönderildi.'));
    expect(screen.getByLabelText('Mesajınız')).toHaveValue('');
    expect(screen.getByLabelText('Mesajınız')).toHaveFocus();
  });

  it('loads older messages above the list and keeps a failed send visible', async () => {
    signIn();
    const newest = Array.from({ length: 30 }, (_, i) => msg(100 + i));
    const calls = mockApi({
      'GET /api/me': teacherMe(), 'GET /api/teacher/students': students,
      'GET /api/teacher/messages/1': (_b: unknown, u: URL) => (u.searchParams.get('before') ? [msg(99, { body: 'Eski mesaj' })] : newest),
      'GET /api/teacher/threads': [], 'GET /api/teacher/summary': {},
      'POST /api/teacher/messages/1': [400, { error: 'Mesaj boş' }],
    });
    renderApp(<AppRoutes />, { route: '/teacher/messages/1' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Önceki mesajları göster' }));
    expect(await screen.findByText('Eski mesaj')).toBeInTheDocument();
    expect(calls.find(c => c.url.searchParams.get('before'))!.url.searchParams.get('before')).toBe('100');
    await user.type(screen.getByLabelText('Mesajınız'), 'x');
    await user.click(screen.getByRole('button', { name: 'Cevabı gönder' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Mesaj boş');
    expect(screen.getByLabelText('Mesajınız')).toHaveValue('x');
  });
});
