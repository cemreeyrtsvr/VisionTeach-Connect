import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { signIn, teacherMe } from './testing';

const post = (over = {}) => ({
  id: 5, class_id: 1, kind: 'homework', title: 'Matematik: Kesirler', body: '1) 1/2 + 1/2?', file: null, due: '2026-12-24', hint_only: 0, simple: null, created: 1,
  key: [{ q: '1/2 + 1/2?', a: '1', hint: 'İki yarım' }],
  log: [{ name: 'Ali', qi: 0, given: '1', correct: 1, revealed: 1766000000000 }],
  submissions: [{ name: 'Ali', file: null, done: 1766000000000 }], ...over,
});
const open = (routes: Record<string, unknown>) => {
  signIn();
  const calls = mockApi({ 'GET /api/me': teacherMe(), 'GET /api/teacher/posts/5': post(), 'GET /api/teacher/posts': [], ...routes });
  renderApp(<AppRoutes />, { route: '/teacher/posts/5' });
  return calls;
};

describe('teacher post detail', () => {
  it('shows the key rows, checks and submissions', async () => {
    open({});
    expect(await screen.findByRole('heading', { level: 1, name: 'Matematik: Kesirler' })).toBeInTheDocument();
    expect(await screen.findByLabelText('Cevap')).toHaveValue('1');
    const log = screen.getByRole('region', { name: 'Kontrol kayıtları' });
    expect(within(log).getByText('Doğru')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Teslimler' })).toBeInTheDocument();
    expect(screen.getByText('Teslim edildi')).toBeInTheDocument();
  });

  it('warns before a key change that resets family checks, then saves', async () => {
    const calls = open({ 'PUT /api/teacher/posts/5': { ok: true, reset: true } });
    const user = userEvent.setup();
    const a = await screen.findByLabelText('Cevap');
    await user.clear(a);
    await user.type(a, '2/2');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Anahtar değişsin mi?' });
    expect(calls.some(c => c.method === 'PUT')).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Kaydet ve sıfırla' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')!.body).toEqual({ key: [{ q: '1/2 + 1/2?', a: '2/2', hint: 'İki yarım' }] }));
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Kaydedildi. Ailelerin kontrolleri sıfırlandı.'));
  });

  it('focuses the first incomplete row and does not call the server', async () => {
    const calls = open({});
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Soru ekle' }));
    await user.type(await screen.findAllByLabelText('Soru').then(l => l[1]!), 'Yeni soru?');
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    expect(await screen.findByText('Soru 2: cevabı yazın.')).toBeInTheDocument();
    expect(screen.getAllByLabelText('Cevap')[1]).toHaveFocus();
    expect(calls.some(c => c.method === 'PUT')).toBe(false);
  });

  it('saving only hint_only needs no reset dialog', async () => {
    const calls = open({ 'PUT /api/teacher/posts/5': { ok: true, reset: false } });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('switch', { name: /Yalnızca ipucu modu/ }));
    await user.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')!.body).toEqual({ hint_only: true }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('regenerate asks first and shows the server error inside the dialog', async () => {
    open({ 'POST /api/teacher/posts/5/key': [503, { error: 'Yapay zekâ ayarlı değil (ANTHROPIC_API_KEY eksik)' }] });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Yeniden oluştur' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Anahtar yeniden oluşturulsun mu?' });
    await user.click(within(dialog).getByRole('button', { name: 'Yeniden oluştur' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Yapay zekâ ayarlı değil');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('deletes after confirmation and returns to the list', async () => {
    const calls = open({ 'DELETE /api/teacher/posts/5': { ok: true } });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Paylaşımı sil' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Paylaşım silinsin mi?' });
    expect(within(dialog).getByRole('button', { name: 'Vazgeç' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Sil' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Paylaş' })).toBeInTheDocument();
    expect(calls.some(c => c.method === 'DELETE')).toBe(true);
  });

  it('announcements have no answer key', async () => {
    open({ 'GET /api/teacher/posts/5': post({ kind: 'announcement', key: [], log: [], submissions: [] }) });
    expect(await screen.findByRole('heading', { level: 1, name: 'Matematik: Kesirler' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Cevap anahtarı' })).toBeNull();
  });
});
