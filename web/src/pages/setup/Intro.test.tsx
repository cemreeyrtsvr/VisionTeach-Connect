import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppRoutes } from '@/routes/AppRoutes';
import { speechPrefs, stopSpeaking } from '@/a11y/speech';
import { mockApi, renderApp } from '@/test/utils';
import { stubSpeech, unstubSpeech } from '@/test/speech';
import { parentMe } from '@/pages/parent/fixtures';
import { INTRO } from './introText';

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); speechPrefs.tts = false; });
afterEach(() => { stopSpeaking(); vi.useRealTimers(); unstubSpeech(); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const me = () => parentMe('voice', {}, { parent: { name: 'A', phone: '5', mode: 'voice', has_pin: true, intro_done: false, settings: {} } });
const open = () => { localStorage.setItem('tok', 't'); renderApp(<AppRoutes />, { route: '/parent/setup/intro' }); };

describe('Sesli tanıtım', () => {
  it('reads every step in a row; pause, resume and skip work from the keyboard', async () => {
    const s = stubSpeech();
    const calls = mockApi({ 'GET /api/me': me(), 'PUT /api/parent/profile': { ok: true } });
    open();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    expect(await screen.findByText('Adım 1 / 8')).toBeInTheDocument();

    const play = screen.getByRole('button', { name: 'Tanıtımı dinle' });
    play.focus();
    await user.keyboard('{Enter}');
    await wait(300);
    expect(INTRO[0]).toContain(s.current!.text.trim());
    expect(screen.getByRole('button', { name: 'Duraklat' })).toHaveFocus(); // same button, focus stays

    // Step 1 read to the end → step 2 starts by itself, focus does not jump.
    for (let k = 0; k < 20 && screen.queryByText('Adım 1 / 8'); k++) { act(() => s.end()); await wait(20); }
    expect(screen.getByText('Adım 2 / 8')).toBeInTheDocument();
    await wait(300);
    expect(INTRO[1]).toContain(s.current!.text.trim());
    expect(screen.getByRole('button', { name: 'Duraklat' })).toHaveFocus();

    await user.keyboard(' '); // Duraklat
    expect(s.current).toBeUndefined();
    expect(screen.getByRole('button', { name: 'Devam et' })).toHaveFocus();
    await waitFor(() => expect(screen.getByTestId('live-polite')).toHaveTextContent('Tanıtım duraklatıldı.'));

    await user.keyboard('{Enter}'); // Devam et: the current step again
    await wait(300);
    expect(INTRO[1]).toContain(s.current!.text.trim());
    expect(screen.getByText('Adım 2 / 8')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Sonraki/ })); // skip a step while playing
    await wait(300);
    expect(screen.getByText('Adım 3 / 8')).toBeInTheDocument();
    expect(INTRO[2]).toContain(s.current!.text.trim());

    await user.click(screen.getByRole('button', { name: 'Tanıtımı atla' }));
    await waitFor(() => expect(calls.find(c => c.method === 'PUT')?.body).toEqual({ intro_done: true }));
    await wait(50);
    expect(s.current).toBeUndefined(); // leaving the intro stops the voice
  });

  it('without the app voice, Sonraki moves focus to the step text for the screen reader', async () => {
    mockApi({ 'GET /api/me': me() });
    open();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(await screen.findByRole('button', { name: /^Sonraki/ }));
    expect(screen.getByText(INTRO[1]!)).toHaveFocus();
    // Last step: the finish button ends the intro.
    for (let k = 2; k < INTRO.length; k++) await user.click(screen.getByRole('button', { name: /^Sonraki/ }));
    expect(screen.getByRole('button', { name: 'Tanıtımı bitir' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sonraki/ })).toBeNull();
  });
});
