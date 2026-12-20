// The app voice (Ayarlar: "Uygulama kendi sesiyle de okusun") for a parent without a screen reader:
// errors and page changes are said too, and speech never plays over a voice message.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { FormError } from '@/components/FormError';
import { ErrorNotice } from '@/components/AsyncView';
import { speak, speechPrefs, stopSpeaking } from './speech';
import { stubSpeech, unstubSpeech } from '@/test/speech';
import { mockApi, renderApp } from '@/test/utils';
import { AppRoutes } from '@/routes/AppRoutes';
import { parentMe } from '@/pages/parent/fixtures';

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); speechPrefs.tts = false; });
afterEach(() => { stopSpeaking(); vi.useRealTimers(); unstubSpeech(); speechPrefs.tts = false; });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('app voice', () => {
  it('says form and load errors only when it is on', async () => {
    const s = stubSpeech();
    const { rerender } = render(<FormError message="PIN yanlış" />);
    await wait(50);
    expect(s.spoken).toHaveLength(0); // screen reader users get role=alert only
    speechPrefs.tts = true;
    rerender(<FormError message="Bağlantı kurulamadı." />);
    await wait(50);
    expect(s.spoken.map(u => u.text)).toContain('Bağlantı kurulamadı.');
    render(<ErrorNotice error={new Error('Sunucu hatası')} />);
    act(() => s.end());
    await wait(50);
    expect(s.spoken.map(u => u.text)).toContain('Sunucu hatası');
  });

  it('says the new page title after navigation', async () => {
    const s = stubSpeech();
    mockApi({ 'GET /api/me': parentMe('voice', { tts: true }), 'GET /api/parent/calendar': [] });
    localStorage.setItem('tok', 't');
    renderApp(<AppRoutes />, { route: '/parent/more/calendar' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Takvim' })).toBeInTheDocument();
    await wait(300);
    expect(s.spoken.map(u => u.text)).toContain('Takvim');
  });

  it('pauses a playing voice message when it starts to speak', () => {
    stubSpeech();
    const audio = document.createElement('audio');
    const pause = vi.spyOn(audio, 'pause').mockImplementation(() => {});
    document.body.append(audio);
    speak('Dinle', { force: true });
    expect(pause).toHaveBeenCalled();
    audio.remove();
  });
});
