import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { VoiceProvider, useAnnounce, useWhisper } from './VoiceProvider';
import { useReadAloud } from './useReadAloud';
import { speechPrefs, stopSpeaking } from './speech';
import { stubSpeech, unstubSpeech, voice } from '@/test/speech';

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); speechPrefs.tts = false; });
afterEach(() => { stopSpeaking(); vi.useRealTimers(); unstubSpeech(); speechPrefs.tts = false; });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function Say({ text, secret = false }: { text: string; secret?: boolean }) {
  const announce = useAnnounce();
  const { whisper } = useWhisper();
  return <button type="button" onClick={() => (secret ? whisper(text) : announce(text))}>Söyle</button>;
}

describe('announce / whisper: one voice at a time', () => {
  it('app voice off: live region + toast', async () => {
    const s = stubSpeech();
    render(<VoiceProvider><Say text="Kaydedildi." /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button'));
    await wait(100);
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Kaydedildi.');
    expect(s.spoken.filter(u => u.text === 'Kaydedildi.')).toHaveLength(0);
  });

  it('app voice on: spoken, not also written to the live region (no double reading)', async () => {
    const s = stubSpeech();
    speechPrefs.tts = true;
    render(<VoiceProvider><Say text="Kaydedildi." /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button'));
    await wait(300);
    expect(s.spoken.some(u => u.text === 'Kaydedildi.')).toBe(true);
    expect(screen.getByTestId('live-polite')).toHaveTextContent('');
  });

  it('a whisper right after an announcement waits for it instead of cutting it', async () => {
    const s = stubSpeech();
    speechPrefs.tts = true;
    function Both() {
      const announce = useAnnounce();
      const { whisper } = useWhisper();
      return <button type="button" onClick={() => { announce('Kulaklığınızı takın.'); whisper('Doğru cevap: 12'); }}>İkisi</button>;
    }
    render(<VoiceProvider><Both /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button'));
    await wait(300);
    expect(s.current?.text).toBe('Kulaklığınızı takın.');
    act(() => s.end());
    expect(s.current?.text).toBe('Doğru cevap: 12');
    expect(screen.getByTestId('live-whisper')).toHaveTextContent('');
  });

  it('app voice fails: falls back to the live region', async () => {
    const s = stubSpeech();
    speechPrefs.tts = true;
    render(<VoiceProvider><Say text="Kaydedildi." /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button'));
    await wait(300);
    act(() => s.fail('synthesis-failed'));
    await wait(100);
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Kaydedildi.');
  });

  it('whisper uses the app voice even when it is off in Settings (the page promises it is said aloud)', async () => {
    const s = stubSpeech();
    render(<VoiceProvider><Say secret text="Doğru cevap: 12" /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button'));
    await wait(300);
    expect(s.current?.text).toBe('Doğru cevap: 12');
    expect(screen.getByTestId('live-whisper')).toHaveTextContent('');
    expect(screen.queryByTestId('whisper-fallback')).toBeNull();
  });

  it('whisper cannot be played (no Turkish voice): a card offers to show it, hidden until tapped', async () => {
    stubSpeech({ voices: [voice('Samantha', 'en-US')] });
    render(<VoiceProvider><Say secret text="Doğru cevap: 12" /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Söyle' }));
    await wait(100);
    const card = screen.getByTestId('whisper-fallback');
    expect(card).toHaveTextContent('Ses çalınamadı');
    expect(card).not.toHaveTextContent('12');
    await userEvent.click(screen.getByRole('button', { name: 'Göster' }));
    expect(card).toHaveTextContent('Doğru cevap: 12');
    await userEvent.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(screen.queryByTestId('whisper-fallback')).toBeNull();
  });

  it('whisper never shows on screen or in a toast, and leaves the DOM after a while', async () => {
    render(<VoiceProvider><Say secret text="Doğru cevap: 12" /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button'));
    await wait(100);
    expect(screen.getByTestId('live-whisper')).toHaveTextContent('Doğru cevap: 12');
    expect(document.querySelector('.toast')).toHaveTextContent('');
    await wait(10500);
    expect(document.body.textContent).not.toContain('12');
  });
});

function Reader({ text }: { text: string }) {
  const r = useReadAloud(text, { highlight: true });
  return (
    <div>
      <p>{r.content}</p>
      <button type="button" onClick={r.toggle}>{r.playing ? 'Durdur' : 'Dinle'} {text}</button>
    </div>
  );
}
function Two() {
  const [show, setShow] = useState(true);
  return <>{show && <Reader text="Birinci metin." />}<Reader text="İkinci metin." /><button type="button" onClick={() => setShow(false)}>Kapat</button></>;
}

describe('useReadAloud', () => {
  it('Dinle/Durdur, only one plays, highlight follows the word, unmount stops it', async () => {
    const s = stubSpeech();
    render(<VoiceProvider><Two /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Dinle Birinci metin.' }));
    expect(screen.getByRole('button', { name: 'Durdur Birinci metin.' })).toBeInTheDocument();
    await wait(200); // the first click also unlocked speech (iOS), so this one starts after the cancel gap
    expect(s.current?.text).toBe('Birinci metin.');
    act(() => s.boundary(8));
    expect(document.querySelector('.hl')).toHaveTextContent('metin.');

    await userEvent.click(screen.getByRole('button', { name: 'Dinle İkinci metin.' }));
    expect(screen.getByRole('button', { name: 'Dinle Birinci metin.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Durdur İkinci metin.' })).toBeInTheDocument();
    await wait(200);
    expect(s.current?.text).toBe('İkinci metin.');

    // Closing the first reader must not stop the second one's speech.
    await userEvent.click(screen.getByRole('button', { name: 'Kapat' }));
    expect(s.current?.text).toBe('İkinci metin.');
    await userEvent.click(screen.getByRole('button', { name: 'Durdur İkinci metin.' }));
    expect(screen.getByRole('button', { name: 'Dinle İkinci metin.' })).toBeInTheDocument();
    expect(s.queue).toHaveLength(0);
  });

  it('no speech in the browser: the text goes to the live region', async () => {
    render(<VoiceProvider><Reader text="Merhaba." /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'Dinle Merhaba.' }));
    await wait(100);
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Merhaba.');
  });
});
