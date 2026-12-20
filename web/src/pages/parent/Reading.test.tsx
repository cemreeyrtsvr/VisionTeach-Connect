import { afterEach, describe, expect, it, vi } from 'vitest';
import { configure, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { mockApi, renderApp } from '@/test/utils';
import { parentMe } from './fixtures';

configure({ asyncUtilTimeout: 4000 }); // the whole app is lazy-loaded per test; slow CI machines need more than 1 s

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const START = { id: 7, description: 'Bir tilki ormanda yürüyor.', text: 'Dede bana bal verdi. Ben de ona çiçek verdim.', questions: ['Dede ne verdi?', 'Ben ne verdim?', 'Kim yürüyor?'] };
const METRICS = { id: 1, readingId: 7, source: 'timer', fallback: false, words: 9, read: 9, notReached: 0, correct: null, substituted: null, skipped: null, inserted: null, accuracy: null, wpm: 24, confusions: {} };
const photo = () => new File(['x'], 'sayfa.gif', { type: 'image/gif' });

function routes(over: Record<string, unknown> = {}, mode: 'voice' | 'easy' = 'voice') {
  return {
    'GET /api/me': parentMe(mode),
    'POST /api/parent/reading': START,
    'POST /api/parent/reading/7/metrics': METRICS,
    'POST /api/parent/reading/7/check/0': { correct: true, answer: 'Bal' },
    'POST /api/parent/reading/7/check/1': { correct: false, answer: 'Çiçek' },
    'POST /api/parent/reading/7/check/2': { correct: null, answer: 'Tilki' },
    ...over,
  };
}
async function toMeasure(user: ReturnType<typeof userEvent.setup>) {
  localStorage.setItem('tok', 't');
  renderApp(<AppRoutes />, { route: '/parent/together/reading' });
  await user.upload(await screen.findByLabelText(/Kitap sayfasının fotoğrafı/), photo());
  await user.click(screen.getByRole('button', { name: 'Sayfayı hazırla' }));
  return screen.findByRole('heading', { level: 2, name: 'Çocuğunuz sayfayı okusun' });
}
function clock() { let t = 1000; vi.spyOn(performance, 'now').mockImplementation(() => t); return (ms: number) => { t += ms; }; }

describe('Birlikte okuma', { timeout: 30000 }, () => {
  it('voice mode: measure with the timer, then whisper every result and never show an answer', async () => {
    const calls = mockApi(routes());
    const tick = clock();
    const user = userEvent.setup();
    const h = await toMeasure(user);
    await waitFor(() => expect(h).toHaveFocus());
    expect(screen.getByText('Bu cihazda sesli tanıma yok; yalnızca süre ölçülecek.')).toBeInTheDocument();
    expect(screen.getByText(START.text)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Başla' }));
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(/Süre ölçülüyor/);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Bitti' })).toHaveFocus());
    tick(5000);
    await user.click(screen.getByRole('button', { name: 'Bitti' }));
    expect(await within(screen.getByTestId('live-whisper')).findByText('Dakikada 24 kelime.')).toBeInTheDocument();
    expect(calls.find(c => c.url.pathname.endsWith('/metrics'))?.body).toEqual({ durationMs: 5000 }); // timer only: no transcript
    expect(within(screen.getByRole('main')).queryByText(/Dakikada 24/)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Sorulara geç' }));
    const q1 = await screen.findByRole('heading', { level: 2, name: 'Soru 1 / 3' });
    await waitFor(() => expect(q1).toHaveFocus());
    expect(within(screen.getByRole('main')).queryByText('Dede ne verdi?')).toBeNull(); // the question exists only as a whisper
    expect(screen.getByText(/önce kulaklığınızı takın/)).toBeInTheDocument(); // HEADPHONES_HINT before the whispering button
    await user.click(screen.getByRole('button', { name: 'Soruyu bana söyle' }));
    expect(await within(screen.getByTestId('live-whisper')).findByText('Dede ne verdi?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));
    expect(await screen.findByText('Önce çocuğun cevabını yazın ya da kaydedin.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Çocuğun cevabı/)).toHaveFocus();
    expect(calls.some(c => c.url.pathname.includes('/check/'))).toBe(false);

    await user.type(screen.getByLabelText(/Çocuğun cevabı/), 'Bal');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));
    expect(await within(screen.getByTestId('live-whisper')).findByText('Doğru! Doğru cevap: Bal', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(calls.find(c => c.url.pathname.endsWith('/check/0'))?.body).toEqual({ given: 'Bal' });
    expect(within(screen.getByRole('main')).queryByText(/Doğru cevap/)).toBeNull();
    expect(within(screen.getByRole('main')).getByRole('button', { name: 'Tekrar dinle' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'Soru 2 / 3' })).toHaveFocus());

    for (const a of ['Çiçek', 'Tilki']) {
      await user.type(screen.getByLabelText(/Çocuğun cevabı/), a);
      await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));
    }
    const done = await screen.findByRole('heading', { level: 2, name: '3 soru bitti, bir yıldız kazanıldı!' });
    await waitFor(() => expect(done).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Yeni sayfa' }));
    expect(await screen.findByRole('button', { name: 'Sayfayı hazırla' })).toBeInTheDocument();
  });

  it('easy mode shows the question, the right answer and the speed on screen', async () => {
    mockApi(routes({}, 'easy'));
    const tick = clock();
    const user = userEvent.setup();
    await toMeasure(user);
    await user.click(screen.getByRole('button', { name: 'Başla' }));
    tick(4000);
    await user.click(screen.getByRole('button', { name: 'Bitti' }));
    expect(await within(screen.getByRole('main')).findByText('Dakikada 24 kelime.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sorulara geç' }));
    expect(await screen.findByText('Dede ne verdi?')).not.toHaveClass('sr-only');
    await user.type(screen.getByLabelText(/Çocuğun cevabı/), 'Bal');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));
    expect(await within(screen.getByRole('main')).findByText('Doğru! Doğru cevap: Bal')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Soru 1 sonucu' })).toBeInTheDocument();
  });

  it('sends the speech transcript when the device can recognise speech', async () => {
    class FakeRec {
      lang = ''; continuous = false; interimResults = false; maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null; onerror: unknown = null; onend: (() => void) | null = null;
      start() { /* listening */ }
      abort() { /* nothing */ }
      stop() { this.onresult?.({ results: [Object.assign([{ transcript: 'dede bana bal verdi' }], { isFinal: true })] }); this.onend?.(); }
    }
    vi.stubGlobal('webkitSpeechRecognition', FakeRec);
    const calls = mockApi(routes());
    const tick = clock();
    const user = userEvent.setup();
    await toMeasure(user);
    expect(screen.queryByText(/yalnızca süre ölçülecek/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Başla' }));
    expect(screen.getByRole('status', { name: '' })).toHaveTextContent(/Dinleniyor/);
    tick(8000);
    await user.click(screen.getByRole('button', { name: 'Bitti' }));
    await waitFor(() => expect(calls.find(c => c.url.pathname.endsWith('/metrics'))?.body).toEqual({ durationMs: 8000, transcript: 'dede bana bal verdi' }));
  });

  it('refuses a too short reading without calling the server', async () => {
    const calls = mockApi(routes());
    const tick = clock();
    const user = userEvent.setup();
    await toMeasure(user);
    await user.click(screen.getByRole('button', { name: 'Başla' }));
    tick(1200);
    await user.click(screen.getByRole('button', { name: 'Bitti' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Okuma çok kısa sürdü');
    expect(calls.some(c => c.url.pathname.endsWith('/metrics'))).toBe(false);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Başla' })).toHaveFocus());
  });

  it('a failed measurement does not block the questions', async () => {
    mockApi(routes({ 'POST /api/parent/reading/7/metrics': [400, { error: 'Süre çok kısa görünüyor. Sayfayı tam okuyun.' }] }));
    const tick = clock();
    const user = userEvent.setup();
    await toMeasure(user);
    await user.click(screen.getByRole('button', { name: 'Başla' }));
    tick(3500);
    await user.click(screen.getByRole('button', { name: 'Bitti' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Süre çok kısa görünüyor');
    await user.click(screen.getByRole('button', { name: 'Ölçmeden sorulara geç' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Soru 1 / 3' })).toBeInTheDocument();
  });

  it('asks for a photo first and shows server errors', async () => {
    mockApi(routes({ 'POST /api/parent/reading': [400, { error: 'Fotoğraftan yazı okunamadı. Daha net çekin.' }] }));
    localStorage.setItem('tok', 't');
    renderApp(<AppRoutes />, { route: '/parent/together/reading' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Sayfayı hazırla' }));
    expect(await screen.findByText('Önce kitap sayfasının fotoğrafını ekleyin.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Kitap sayfasının fotoğrafı/)).toHaveFocus();
    await user.upload(screen.getByLabelText(/Kitap sayfasının fotoğrafı/), photo());
    await user.click(screen.getByRole('button', { name: 'Sayfayı hazırla' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Fotoğraftan yazı okunamadı');
  });

  it('lets the parent move on when a question was already opened (409)', async () => {
    mockApi(routes({ 'POST /api/parent/reading/7/check/0': [409, { error: 'Bu soru zaten açıldı' }] }));
    const user = userEvent.setup();
    await toMeasure(user);
    await user.click(screen.getByRole('button', { name: 'Ölçmeden sorulara geç' }));
    await user.type(await screen.findByLabelText(/Çocuğun cevabı/), 'Bal');
    await user.click(screen.getByRole('button', { name: 'Kaydet ve kontrol et' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bu soru zaten açıldı');
    await user.click(screen.getByRole('button', { name: 'Sonraki soruya geç' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Soru 2 / 3' })).toBeInTheDocument();
  });
});
