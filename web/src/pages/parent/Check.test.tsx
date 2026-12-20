import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockApi } from '@/test/utils';
import { parentMe, renderParent } from './testing';

type Q = { q: string; given: string | null; correct: 0 | 1 | null };
const SECRET = 'yedi elma';

function setup(mode: 'voice' | 'easy', { hint = false, status = 200 }: { hint?: boolean; status?: number } = {}) {
  let questions: Q[] = [{ q: 'Üç artı dört kaç eder?', given: null, correct: null }, { q: 'Başkent neresidir?', given: null, correct: null }];
  const calls = mockApi({
    'GET /api/me': parentMe(mode),
    'GET /api/parent/posts/7/check': () => ({ id: 7, title: 'Matematik', hint_only: hint, questions }),
    'GET /api/parent/today': {},
    'POST /api/parent/posts/7/check/0': (b: unknown) => {
      questions = questions.map((x, i) => (i === 0 ? { ...x, given: (b as { given: string }).given, correct: status === 409 ? null : 1 } : x));
      if (status === 409) return [409, { error: 'Bu soru zaten açıldı' }];
      return hint ? { correct: false, hint: 'Önce toplama yapın.' } : { correct: true, answer: SECRET };
    },
    'POST /api/parent/posts/7/unreadable': { ok: true },
  });
  return calls;
}
const whisperEl = () => screen.getByTestId('live-whisper');
/** Elements (outside the whisper region) whose own text contains the string. */
const onScreen = (s: string) => [...document.body.querySelectorAll('*')].filter(el => !el.closest('[data-testid="live-whisper"]') && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent?.includes(s)));

describe('Ödevi kontrol et', () => {
  it('voice mode: the answer is whispered and never shown on screen', async () => {
    const calls = setup('voice');
    renderParent('/parent/homework/7');
    const user = userEvent.setup();
    expect(await screen.findByRole('heading', { level: 2, name: 'Soru 1 / 2' })).toBeInTheDocument();
    expect(screen.getByText(/önce kulaklığınızı takın/)).toBeInTheDocument();
    expect(screen.getByText(/yalnızca size söylenir/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Çocuğun cevabı'), 'altı');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));

    const next = await screen.findByRole('heading', { level: 2, name: 'Soru 2 / 2' });
    await waitFor(() => expect(next).toHaveFocus());
    await waitFor(() => expect(whisperEl()).toHaveTextContent('Doğru! Doğru cevap: ' + SECRET), { timeout: 3000 });
    expect(onScreen(SECRET)).toHaveLength(0);
    expect(screen.getByText(/Soru 1 sonucu yalnızca size söylendi/)).toBeInTheDocument();
    expect(calls.find(c => c.url.pathname.endsWith('/check/0'))?.body).toEqual({ given: 'altı' });
    // The checked list shows the child's answer and a text label, never the key.
    expect(screen.getByText('Çocuğun cevabı: altı')).toBeInTheDocument();
    expect(screen.getByText('Doğru')).toBeInTheDocument();

    // "Tekrar dinle" repeats the whisper.
    await user.click(screen.getByRole('button', { name: 'Tekrar dinle' }));
    await waitFor(() => expect(whisperEl()).toHaveTextContent(SECRET));
  });

  it('easy mode: the answer is also on the screen', async () => {
    setup('easy');
    renderParent('/parent/homework/7');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Çocuğun cevabı'), 'altı');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));
    expect(await screen.findByText('Doğru! Doğru cevap: ' + SECRET)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ödevi sadeleştir' })).toBeInTheDocument();
  });

  it('hint-only homework: only the hint, no answer', async () => {
    setup('easy', { hint: true });
    renderParent('/parent/homework/7');
    const user = userEvent.setup();
    expect(await screen.findByText(/yalnızca doğru olup olmadığı ve bir ipucu gösterilir/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Çocuğun cevabı'), 'altı');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));
    expect(await screen.findByText('Doğru değil. İpucu: Önce toplama yapın.')).toBeInTheDocument();
  });

  it('an empty answer is refused on the client and focuses the field', async () => {
    const calls = setup('voice');
    renderParent('/parent/homework/7');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Kaydet ve kontrol et' }));
    const field = screen.getByLabelText('Çocuğun cevabı');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveFocus();
    expect(calls.some(c => c.method === 'POST')).toBe(false);
  });

  it('409: tells the parent the question was already opened and moves on, without any answer', async () => {
    setup('voice', { status: 409 });
    renderParent('/parent/homework/7');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Çocuğun cevabı'), 'altı');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));
    expect(await screen.findByText(/Bu soru zaten açılmıştı/)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: 'Soru 2 / 2' })).toBeInTheDocument();
    expect(whisperEl()).toBeEmptyDOMElement();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('"Bunu okuyamadım" sends the unreadable message', async () => {
    const calls = setup('voice');
    renderParent('/parent/homework/7');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Bunu okuyamadım' }));
    await waitFor(() => expect(within(screen.getByTestId('live-polite')).getByText(/Öğretmeninize iletildi/)).toBeInTheDocument());
    expect(calls.some(c => c.method === 'POST' && c.url.pathname === '/api/parent/posts/7/unreadable')).toBe(true);
  });

  it('without a key: photo form builds it, empty submit shows an error', async () => {
    let ready = false;
    const calls = mockApi({
      'GET /api/me': parentMe('voice'),
      'GET /api/parent/posts/7/check': () => ({ id: 7, title: 'Fen', hint_only: false, questions: ready ? [{ q: 'Su kaç derecede kaynar?', given: null, correct: null }] : [] }),
      'GET /api/parent/posts': [],
      'POST /api/parent/posts/7/photo': () => { ready = true; return { ok: true, count: 1 }; },
    });
    renderParent('/parent/homework/7');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Soruları hazırla' }));
    expect(await screen.findByText('Ödevin fotoğrafını ya da PDF’ini seçin.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Ödevin fotoğrafı ya da PDF/)).toHaveFocus();

    await user.upload(screen.getByLabelText(/Ödevin fotoğrafı ya da PDF/), new File(['x'], 'odev.pdf', { type: 'application/pdf' }));
    await user.click(screen.getByRole('button', { name: 'Soruları hazırla' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Soru 1 / 1' })).toBeInTheDocument();
    expect(calls.find(c => c.url.pathname.endsWith('/photo'))?.body).toMatchObject({ file: expect.stringMatching(/^data:application\/pdf/) });
  });
});
