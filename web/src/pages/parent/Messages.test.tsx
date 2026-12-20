import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi } from '@/test/utils';
import { parentMe, renderParent } from './testing';

const msg = (id: number, over: Record<string, unknown> = {}) => ({
  id, student_id: 1, from_role: 'teacher', kind: 'msg', body: 'Merhaba ' + id, audio: null, created: Date.now(), seen: null, ...over,
});
const posts = (calls: { method: string; url: URL }[]) => calls.filter(c => c.method === 'POST' && c.url.pathname === '/api/parent/messages');

describe('Mesajlar', () => {
  it('shows the thread oldest to newest with who and kind in text', async () => {
    mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/today': {},
      'GET /api/parent/messages': [msg(1), msg(2, { from_role: 'parent', kind: 'meeting', body: 'Görüşelim', seen: 5 }), msg(3, { from_role: 'parent', kind: 'unreadable', body: 'Okuyamadım' })],
    });
    renderParent('/parent/messages');
    const list = await screen.findByRole('list', { name: 'Mesajlar, eskiden yeniye' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('ÖğretmenMerhaba 1');
    expect(items[1]).toHaveTextContent('Siz · Görüşme talebiGörüşelim');
    expect(items[1]).toHaveTextContent('Görüldü');
    expect(items[2]).toHaveTextContent('Siz · Okunamayan belge');
  });

  it('never sends before the confirmation; the parent hears the message, then confirms', async () => {
    const calls = mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/today': {},
      'GET /api/parent/messages': [msg(1)],
      'POST /api/parent/messages': { ok: true },
    });
    renderParent('/parent/messages');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Mesajınız'), 'Yarın gelemeyeceğiz.');
    await user.click(screen.getByRole('button', { name: 'Devam et' }));

    const confirm = await screen.findByRole('heading', { level: 2, name: 'Bu mesaj gönderilsin mi?' });
    expect(confirm).toHaveFocus();
    expect(posts(calls)).toHaveLength(0);
    expect(screen.getByText('Yarın gelemeyeceğiz.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mesajı dinle' })).toBeInTheDocument();
    // Voice mode: the message is read to the parent without any press.
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Mesajınız: Yarın gelemeyeceğiz.'), { timeout: 3000 });
    expect(posts(calls)).toHaveLength(0);

    // "Düzenle" keeps the draft.
    await user.click(screen.getByRole('button', { name: 'Düzenle' }));
    expect(screen.getByLabelText('Mesajınız')).toHaveValue('Yarın gelemeyeceğiz.');
    await waitFor(() => expect(screen.getByLabelText('Mesajınız')).toHaveFocus());
    expect(posts(calls)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    await user.click(await screen.findByRole('button', { name: 'Mesajı gönder' }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    expect(posts(calls)[0]).toMatchObject({ body: { body: 'Yarın gelemeyeceğiz.', kind: 'msg' } });
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Mesaj gönderildi.'));
    expect(await screen.findByRole('heading', { level: 2, name: 'Yeni mesaj' })).toBeInTheDocument();
    expect(screen.getByLabelText('Mesajınız')).toHaveValue('');
  });

  it('empty message: error, focus on the field, nothing staged', async () => {
    const calls = mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/today': {}, 'GET /api/parent/messages': [] });
    renderParent('/parent/messages');
    const user = userEvent.setup();
    expect(await screen.findByText('Henüz mesaj yok. İlk mesajı siz yazın.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    const field = screen.getByLabelText('Mesajınız');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Mesaj yazın ya da ses kaydedin.')).toBeInTheDocument();
    expect(field).toHaveFocus();
    expect(screen.queryByRole('heading', { name: 'Bu mesaj gönderilsin mi?' })).toBeNull();
    expect(posts(calls)).toHaveLength(0);
  });

  it('quick reply + meeting request; a server error keeps the confirmation open', async () => {
    let fail = true;
    const calls = mockApi({
      'GET /api/me': parentMe('easy'),
      'GET /api/parent/today': {},
      'GET /api/parent/messages': [],
      'POST /api/parent/messages': () => (fail ? [500, { error: 'Sunucuda bir sorun oldu.' }] : { ok: true }),
    });
    renderParent('/parent/messages');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Tamam, evde bakacağız.' }));
    expect(screen.getByLabelText('Mesajınız')).toHaveValue('Tamam, evde bakacağız.');
    await user.click(screen.getByRole('checkbox', { name: /Görüşme talebi/ }));
    await user.click(screen.getByRole('button', { name: 'Devam et' }));
    expect(await screen.findByText('Görüşme talebi', { selector: '.pill' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
    expect(screen.getByRole('heading', { name: 'Bu mesaj gönderilsin mi?' })).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole('button', { name: 'Mesajı gönder' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Bu mesaj gönderilsin mi?' })).toBeNull());
    expect(posts(calls).at(-1)).toMatchObject({ body: { body: 'Tamam, evde bakacağız.', kind: 'meeting' } });
  });

  it('older messages: LoadMore sits above the list and focuses the newest older message', async () => {
    const newest = Array.from({ length: 30 }, (_, i) => msg(31 + i));
    const calls = mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/today': {},
      'GET /api/parent/messages': (_b: unknown, url: URL) => (url.searchParams.get('before') ? [msg(29), msg(30)] : newest),
    });
    renderParent('/parent/messages');
    const user = userEvent.setup();
    const more = await screen.findByRole('button', { name: 'Önceki mesajları göster' });
    const list = screen.getByRole('list', { name: 'Mesajlar, eskiden yeniye' });
    expect(more.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await user.click(more);
    await waitFor(() => expect(screen.getByText('Merhaba 30').closest('li')).toHaveFocus());
    expect(calls.some(c => c.url.searchParams.get('before') === '31')).toBe(true);
    expect(within(screen.getByRole('list', { name: 'Mesajlar, eskiden yeniye' })).getAllByRole('listitem')).toHaveLength(32);
  });
});
