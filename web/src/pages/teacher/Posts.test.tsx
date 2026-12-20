import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { signIn, teacherMe } from './testing';

const brief = (id: number, over = {}) => ({ id, kind: 'homework', title: 'Kesirler ' + id, due: '2026-12-24', created: 1, qn: 3, done: 2, ...over });
const detail = (over = {}) => ({ id: 9, class_id: 1, kind: 'homework', title: 'Yeni ödev', body: '1) 2+2', file: null, due: null, hint_only: 0, key: [], simple: null, created: 1, log: [], submissions: [], ...over });

describe('teacher posts page', () => {
  it('lists posts with LoadMore (before=<last id>)', async () => {
    signIn();
    const first = Array.from({ length: 20 }, (_, i) => brief(50 - i));
    const calls = mockApi({
      'GET /api/me': teacherMe(),
      'GET /api/teacher/posts': (_b: unknown, u: URL) => (u.searchParams.get('before') ? [brief(30, { kind: 'announcement', title: 'Veli toplantısı' })] : first),
    });
    renderApp(<AppRoutes />, { route: '/teacher/posts' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Paylaş' })).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: /Kesirler 50/ });
    expect(link).toHaveAttribute('href', '/teacher/posts/50');
    expect(link).toHaveTextContent('3 soru · 2 teslim');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Daha fazla göster' }));
    expect((await screen.findByRole('link', { name: /Veli toplantısı/ })).closest('li')).toHaveFocus();
    expect(calls.at(-1)!.url.searchParams.get('before')).toBe('31');
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('1 kayıt daha yüklendi.'));
  });

  it('validates, focuses the first problem, then posts and opens the detail page with the AI warning', async () => {
    signIn();
    const calls = mockApi({
      'GET /api/me': teacherMe(),
      'GET /api/teacher/posts': [],
      'POST /api/teacher/posts': { id: 9, warning: 'Paylaşıldı ama cevap anahtarı oluşturulamadı: Yapay zekâ ayarlı değil' },
      'GET /api/teacher/posts/9': detail(),
    });
    renderApp(<AppRoutes />, { route: '/teacher/posts' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Paylaş' }));
    expect(await screen.findByLabelText(/Başlık/)).toHaveFocus();
    expect(screen.getByRole('alert')).toBeInTheDocument(); // 2 errors → summary
    expect(screen.getAllByText('Metin yazın ya da fotoğraf ekleyin.')).toHaveLength(2); // summary link + field error

    await user.type(screen.getByLabelText(/Başlık/), 'Yeni ödev');
    await user.type(screen.getByLabelText('Metin'), '1) 2+2');
    await user.click(screen.getByRole('checkbox', { name: /Yalnızca ipucu modu/ }));
    await user.click(screen.getByRole('button', { name: 'Paylaş' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Yeni ödev' })).toBeInTheDocument();
    expect(calls.find(c => c.method === 'POST')!.body).toEqual({ kind: 'homework', title: 'Yeni ödev', body: '1) 2+2', hint_only: true });
    expect(await screen.findByRole('status')).toHaveTextContent('cevap anahtarı oluşturulamadı');
  });

  it('an event needs a date; a server error stays in the form', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/posts': [], 'POST /api/teacher/posts': [400, { error: 'Başlık gerekli' }] });
    renderApp(<AppRoutes />, { route: '/teacher/posts' });
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Tür'), 'event');
    expect(screen.queryByRole('checkbox', { name: /ipucu/ })).toBeNull();
    await user.type(screen.getByLabelText(/Başlık/), 'Müze gezisi');
    await user.click(screen.getByRole('button', { name: 'Paylaş' }));
    expect(await screen.findByText(/Etkinlik için bir tarih seçin/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Etkinlik tarihi/)).toHaveFocus();
    await user.type(screen.getByLabelText(/Etkinlik tarihi/), '2026-12-30');
    await user.click(screen.getByRole('button', { name: 'Paylaş' }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Başlık gerekli')).toBeInTheDocument();
  });

  it('without a class it points to the class page', async () => {
    signIn();
    mockApi({ 'GET /api/me': teacherMe(false) });
    renderApp(<AppRoutes />, { route: '/teacher/posts' });
    expect(await screen.findByRole('link', { name: 'Sınıfı oluştur' })).toHaveAttribute('href', '/teacher/class');
    expect(screen.queryByRole('button', { name: 'Paylaş' })).toBeNull();
  });
});
