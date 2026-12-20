import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi } from '@/test/utils';
import { parentMe, post, renderParent } from './testing';

const polite = () => screen.getByTestId('live-polite');
afterEach(() => vi.unstubAllGlobals());

/** Adds a plain-text answer for the Braille endpoint on top of mockApi's JSON fetch. */
function stubBraille(headers: Record<string, string> = {}) {
  const base = globalThis.fetch;
  const braille = vi.fn(async (_url: string, _init?: RequestInit) => new Response('⠠⠍⠁⠞⠑⠍⠁⠞⠊⠅', { headers }));
  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => (String(input).includes('/braille') ? braille(String(input), init) : base(input, init)));
  return braille;
}

describe('Ödevler', () => {
  it('lists posts, filters them and links to the check page', async () => {
    mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/posts': [post(), post({ id: 2, kind: 'announcement', title: 'Gezi duyurusu', body: 'Cuma günü müzeye gidiyoruz.', qn: 0 }), post({ id: 3, title: 'Türkçe', done: 1 })],
    });
    renderParent('/parent/homework');
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { level: 2, name: 'Matematik: Kesirler' })).toBeInTheDocument();
    expect(screen.getByText('3 kayıt gösteriliyor.')).toBeInTheDocument();
    expect(screen.getAllByText('Teslim edilmedi')).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Ödevi kontrol et' })[0]).toHaveAttribute('href', '/parent/homework/1');

    await user.selectOptions(screen.getByLabelText('Göster'), 'announcement');
    expect(screen.getByText('1 kayıt gösteriliyor.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Türkçe' })).toBeNull();
    await user.selectOptions(screen.getByLabelText('Göster'), 'open');
    expect(screen.getByRole('heading', { name: 'Matematik: Kesirler' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Gezi duyurusu' })).toBeNull();
  });

  it('paging: "Daha fazla göster" asks for older posts and announces the count', async () => {
    const page1 = Array.from({ length: 20 }, (_, i) => post({ id: 100 - i, title: 'Ödev ' + (100 - i) }));
    const calls = mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/posts': (_b: unknown, url: URL) => (url.searchParams.get('before') ? [post({ id: 80, title: 'Eski ödev' })] : page1),
    });
    renderParent('/parent/homework');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Daha fazla göster' }));
    expect(await screen.findByRole('heading', { name: 'Eski ödev' })).toBeInTheDocument();
    expect(calls.some(c => c.url.searchParams.get('before') === '81')).toBe(true);
    await waitFor(() => expect(polite()).toHaveTextContent('1 kayıt daha yüklendi.'));
    expect(screen.queryByRole('button', { name: 'Daha fazla göster' })).toBeNull();
  });

  it('shows an error with "Tekrar dene" when the list cannot load', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/posts': [500, { error: 'Sunucuda bir sorun oldu.' }] });
    renderParent('/parent/homework');
    expect(await screen.findByRole('alert')).toHaveTextContent('Sunucuda bir sorun oldu.');
    expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeInTheDocument();
  });

  it('Braille menu: TXT is shown on the page and focused, with the auth header', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/posts': [post()] });
    const braille = stubBraille();
    renderParent('/parent/homework');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Braille’e gönder: Matematik: Kesirler' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Braille ekranda oku' }));
    const pre = await screen.findByLabelText('Braille metni');
    expect(pre).toHaveTextContent('⠠⠍⠁⠞⠑⠍⠁⠞⠊⠅');
    expect(pre).toHaveAttribute('lang', 'und');
    await waitFor(() => expect(pre).toHaveFocus());
    const [url, init] = braille.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/parent/posts/1/braille?format=txt');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer t');
    expect((init.headers as Record<string, string>)['x-student']).toBe('1');
  });

  it('Braille menu: BRF is saved and announced; a server error is shown', async () => {
    mockApi({ 'GET /api/me': parentMe(), 'GET /api/parent/posts': [post()] });
    stubBraille({ 'content-disposition': 'attachment; filename="matematik-kesirler.brf"' });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderParent('/parent/homework');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Braille’e gönder/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Braille yazıcı için indir (BRF)' }));
    await waitFor(() => expect(polite()).toHaveTextContent('Dosya hazır: matematik-kesirler.brf'));
    expect(click).toHaveBeenCalled();

    const base = globalThis.fetch;
    vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => (String(input).includes('/braille')
      ? Promise.resolve(new Response(JSON.stringify({ error: 'Biçim brf, txt ya da html olmalı' }), { status: 400 }))
      : base(input, init)));
    await user.click(screen.getByRole('button', { name: /^Braille’e gönder/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Braille ekranda oku' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Biçim brf, txt ya da html olmalı');
  });

  it('a homework without a key offers the photo form (PhotoInput) and builds it', async () => {
    const calls = mockApi({
      'GET /api/me': parentMe(),
      'GET /api/parent/posts': [post({ qn: 0 })],
      'POST /api/parent/posts/1/photo': { ok: true, count: 3 },
    });
    renderParent('/parent/homework');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Fotoğrafla soruları hazırla' }));
    expect(screen.getByRole('button', { name: 'Fotoğrafla soruları hazırla' })).toHaveAttribute('aria-expanded', 'true');
    await user.upload(await screen.findByLabelText(/Ödevin fotoğrafı ya da PDF/), new File(['x'], 'odev.pdf', { type: 'application/pdf' }));
    await user.click(screen.getByRole('button', { name: 'Soruları hazırla' }));
    await waitFor(() => expect(polite()).toHaveTextContent('3 soru hazır.'));
    expect(calls.some(c => c.method === 'POST' && c.url.pathname === '/api/parent/posts/1/photo')).toBe(true);
  });

  it('easy mode: shows the simple text, offers Sadeleştir when missing; "Bunu okuyamadım" notifies the teacher', async () => {
    const calls = mockApi({
      'GET /api/me': parentMe('easy'),
      'GET /api/parent/posts': [post({ simple: 'Kesirleri çöz.' }), post({ id: 2, title: 'Fen', body: 'Fen metni' })],
      'POST /api/parent/posts/2/simplify': { simple: 'Sade' },
      'POST /api/parent/posts/2/unreadable': { ok: true },
    });
    renderParent('/parent/homework');
    const user = userEvent.setup();
    expect(await screen.findByText('Kesirleri çöz.')).toBeInTheDocument();
    expect(screen.queryByText(/Sayfa 12/)).toBeNull();
    const buttons = screen.getAllByRole('button', { name: 'Sadeleştir' });
    expect(buttons).toHaveLength(1);
    await user.click(buttons[0]!);
    await waitFor(() => expect(calls.some(c => c.url.pathname === '/api/parent/posts/2/simplify')).toBe(true));
    const fen = screen.getByRole('article', { name: 'Fen' });
    await user.click(within(fen).getByRole('button', { name: 'Bunu okuyamadım' }));
    await waitFor(() => expect(polite()).toHaveTextContent('Öğretmeninize iletildi.'));
  });
});
