import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MicButton } from './MicButton';
import { VoiceProvider } from '@/a11y/VoiceProvider';
import { toDigits, toSpelled } from '@/lib/spell';
import { speechPrefs, stopSpeaking } from '@/a11y/speech';
import { stubSpeech, unstubSpeech } from '@/test/speech';

class FakeRec {
  static last: FakeRec;
  static count = 0;
  lang = ''; interimResults = false; maxAlternatives = 1;
  onresult: ((e: unknown) => void) | null = null; onerror: ((e: { error: string }) => void) | null = null; onend: (() => void) | null = null;
  started = false;
  constructor() { FakeRec.last = this; FakeRec.count++; }
  start() { this.started = true; } stop() { this.onend?.(); } abort() {}
  fail(error: string) { this.onerror?.({ error }); this.onend?.(); }
  say(t: string) { this.onresult?.({ results: [[{ transcript: t }]] }); this.onend?.(); }
}

describe('spell conversion', () => {
  it('digits', () => {
    expect(toDigits('bir iki üç dört')).toBe('1234');
    expect(toDigits('Sıfır beş 5')).toBe('055');
  });
  it('spell: letters + digit words → ASCII code (no Turkish İ)', () => {
    expect(toSpelled('ali bir iki üç')).toBe('ALI123');
    expect(toSpelled('Zey dört beş altı')).toBe('ZEY456');
    expect(toSpelled('ç ş ğ ı')).toBe('CSGI');
  });
});

describe('MicButton', () => {
  afterEach(() => { delete (window as { SpeechRecognition?: unknown }).SpeechRecognition; stopSpeaking(); unstubSpeech(); speechPrefs.tts = false; });

  it('renders nothing without speech recognition', () => {
    const { container } = render(<VoiceProvider><MicButton onText={() => {}} /></VoiceProvider>);
    expect(container.querySelector('button')).toBeNull();
  });

  it('spell mode turns speech into an invite code', async () => {
    (window as { SpeechRecognition?: unknown }).SpeechRecognition = FakeRec;
    const onText = vi.fn();
    render(<VoiceProvider><MicButton mode="spell" label="Kodu söyle" onText={onText} /></VoiceProvider>);
    const b = screen.getByRole('button', { name: 'Kodu söyle' });
    await userEvent.click(b);
    expect(b).toHaveAttribute('aria-pressed', 'true');
    expect(FakeRec.last.lang).toBe('tr-TR');
    act(() => FakeRec.last.say('ali bir iki üç'));
    expect(onText).toHaveBeenCalledWith('ALI123');
    expect(b).toHaveAttribute('aria-pressed', 'false');
  });

  it('digits mode, secret: not read back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    (window as { SpeechRecognition?: unknown }).SpeechRecognition = FakeRec;
    const onText = vi.fn();
    render(<VoiceProvider><MicButton mode="digits" secret label="PIN söyle" onText={onText} /></VoiceProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'PIN söyle' }));
    act(() => FakeRec.last.say('bir iki üç dört'));
    act(() => { vi.advanceTimersByTime(100); });
    expect(onText).toHaveBeenCalledWith('1234');
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Alındı.');
    expect(document.body.textContent).not.toContain('1234');
    vi.useRealTimers();
  });

  it('app voice on: says the prompt first, opens the mic only after it, silencing the voice', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    (window as { SpeechRecognition?: unknown }).SpeechRecognition = FakeRec;
    const s = stubSpeech();
    speechPrefs.tts = true;
    render(<VoiceProvider><MicButton label="Konuşarak yaz" onText={vi.fn()} /></VoiceProvider>);
    const b = screen.getByRole('button', { name: 'Konuşarak yaz' });
    const made = FakeRec.count;
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(b);
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(s.current?.text).toBe('Dinliyorum, konuşun.');
    expect(b).toHaveAttribute('aria-pressed', 'true');
    s.cancel.mockClear();
    expect(FakeRec.count).toBe(made); // no recognizer while the prompt is still being said
    act(() => s.end());
    expect(FakeRec.count).toBe(made + 1);
    expect(FakeRec.last.started).toBe(true);
    expect(s.cancel).toHaveBeenCalled(); // stopSpeaking() right before start()
    act(() => FakeRec.last.say('merhaba'));
    vi.useRealTimers();
  });

  it.each([
    ['not-allowed', 'Mikrofon izni verilmedi.'],
    ['audio-capture', 'Mikrofon bulunamadı.'],
    ['no-speech', 'Ses duyulmadı, tekrar deneyin.'],
    ['network', 'Konuşma tanıma için internet gerekiyor.'],
  ])('error %s is announced in Turkish', async (code, text) => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    (window as { SpeechRecognition?: unknown }).SpeechRecognition = FakeRec;
    render(<VoiceProvider><MicButton onText={vi.fn()} /></VoiceProvider>);
    const b = screen.getByRole('button', { name: 'Konuşarak yaz' });
    await userEvent.click(b);
    act(() => FakeRec.last.fail(code));
    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.getByTestId('live-polite')).toHaveTextContent(text);
    expect(b).toHaveAttribute('aria-pressed', 'false');
    vi.useRealTimers();
  });

  it('result is read back; second press stops and says so', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    (window as { SpeechRecognition?: unknown }).SpeechRecognition = FakeRec;
    render(<VoiceProvider><MicButton onText={vi.fn()} /></VoiceProvider>);
    const b = screen.getByRole('button', { name: 'Konuşarak yaz' });
    await userEvent.click(b);
    act(() => FakeRec.last.say('yarın geliyorum'));
    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Yazıldı: yarın geliyorum');
    await userEvent.click(b);
    expect(b).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(b);
    expect(b).toHaveAttribute('aria-pressed', 'false');
    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Dinleme durduruldu.');
    vi.useRealTimers();
  });
});
