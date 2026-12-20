import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';

const me = { role: 'student', student: { id: 1, name: 'Ali', avatar: '🦁' }, parent: { mode: 'voice', settings: {} } };
const post = (id: number, over = {}) => ({ id, title: `Ödev ${id}`, body: 'Sayfa 12', file: null, due: '2026-12-21', done: null, ...over });

describe('student homework', () => {
  it('lists homework, marks one done, announces the star and moves focus', async () => {
    localStorage.setItem('tok', 't');
    let doneIds: number[] = [];
    const calls = mockApi({
      'GET /api/me': me,
      'GET /api/student/posts': () => [post(2, { done: doneIds.includes(2) ? 1 : null }), post(1, { done: 5 })],
      'POST /api/student/posts/2/done': () => { doneIds = [2]; return { ok: true }; },
      'GET /api/student/stars': { total: 1, streak: 1, badges: [] },
    });
    renderApp(<AppRoutes />, { route: '/student/homework' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Ödevlerim' })).toBeInTheDocument();
    expect(screen.getByText(/Merhaba Ali!/)).toBeInTheDocument();
    const second = await screen.findByRole('article', { name: 'Ödev 2' });
    const first = screen.getByRole('article', { name: 'Ödev 1' });
    expect(within(first).getByText('Teslim ettin')).toBeInTheDocument();
    expect(within(first).queryByRole('button', { name: /Bitirdim/ })).toBeNull();

    await userEvent.setup().click(within(second).getByRole('button', { name: /Bitirdim/ }));
    await waitFor(() => expect(within(second).getByText('Aferin! Ödevi teslim ettin.')).toHaveFocus());
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Harika! Bir yıldız kazandın.'));
    expect(calls.find(c => c.method === 'POST')?.body).toEqual({});
  });

  it('shows the server error and keeps the button', async () => {
    localStorage.setItem('tok', 't');
    mockApi({
      'GET /api/me': me,
      'GET /api/student/posts': [post(1)],
      'POST /api/student/posts/1/done': [500, { error: 'Sunucuda bir sorun oldu.' }],
    });
    renderApp(<AppRoutes />, { route: '/student/homework' });
    await userEvent.setup().click(await screen.findByRole('button', { name: /Bitirdim/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
    expect(screen.getByRole('button', { name: /Bitirdim/ })).toBeInTheDocument();
  });

  it('never renders or requests an answer key or book questions', async () => {
    localStorage.setItem('tok', 't');
    // Even if a faulty server sent them, the page only reads title/body/file/due/done.
    const calls = mockApi({ 'GET /api/me': me, 'GET /api/student/posts': [{ ...post(1), key: 'GİZLİ-CEVAP', questions: ['GİZLİ-SORU'] }] });
    const { container } = renderApp(<AppRoutes />, { route: '/student/homework' });
    await screen.findByRole('article', { name: 'Ödev 1' });
    expect(container.textContent).not.toMatch(/GİZLİ/);
    expect(calls.map(c => c.url.pathname).filter(p => /check|answer|key|reading/.test(p))).toEqual([]);
  });

  it('shows an empty state and loads more pages', async () => {
    localStorage.setItem('tok', 't');
    const full = Array.from({ length: 10 }, (_, i) => post(20 - i));
    const calls = mockApi({
      'GET /api/me': me,
      'GET /api/student/posts': (_b: unknown, url: URL) => (url.searchParams.get('before') ? [post(10)] : full),
    });
    renderApp(<AppRoutes />, { route: '/student/homework' });
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByRole('article', { name: 'Ödev 10' })).toHaveFocus();
    expect(calls.some(c => c.url.searchParams.get('before') === '11')).toBe(true);
  });

  it('empty list', async () => {
    localStorage.setItem('tok', 't');
    mockApi({ 'GET /api/me': me, 'GET /api/student/posts': [] });
    renderApp(<AppRoutes />, { route: '/student/homework' });
    expect(await screen.findByText('Ödevin yok!')).toBeInTheDocument();
  });
});
