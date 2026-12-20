import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { AudioPlayer, AudioRecorder, MAX_RECORD_SECONDS, baseAudioMime, micError, pickAudioMime } from './AudioRecorder';
import { VoiceProvider } from '@/a11y/VoiceProvider';

class FakeRecorder {
  static supported: string[] = [];
  static last: FakeRecorder;
  static isTypeSupported = (t: string) => FakeRecorder.supported.includes(t);
  state: 'inactive' | 'recording' = 'inactive';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(_s: MediaStream, public opts: { mimeType?: string } = {}) { this.mimeType = opts.mimeType ?? ''; FakeRecorder.last = this; }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['voice'], { type: this.mimeType }) });
    this.onstop?.();
  }
}

const track = { stop: vi.fn() };
function stubMic(fail?: string) {
  const getUserMedia = vi.fn(async () => {
    if (fail) throw new DOMException('x', fail);
    return { getTracks: () => [track] } as unknown as MediaStream;
  });
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  return getUserMedia;
}

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); FakeRecorder.supported = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']; track.stop.mockClear(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); Reflect.deleteProperty(navigator, 'mediaDevices'); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe('format', () => {
  it('prefers AAC/MP4 (plays on iPhone and Android), falls back to WebM/Opus', () => {
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    expect(pickAudioMime()).toBe('audio/mp4;codecs=mp4a.40.2');
    FakeRecorder.supported = ['audio/webm;codecs=opus', 'audio/webm']; // older Chrome / Firefox
    expect(pickAudioMime()).toBe('audio/webm;codecs=opus');
    FakeRecorder.supported = ['audio/mp4']; // Safari
    expect(pickAudioMime()).toBe('audio/mp4');
    FakeRecorder.supported = [];
    expect(pickAudioMime()).toBe('');
  });
  it('maps recorder types to what the server stores', () => {
    expect(baseAudioMime('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseAudioMime('audio/mp4; codecs="mp4a.40.2"')).toBe('audio/mp4');
    expect(baseAudioMime('audio/x-m4a')).toBe('audio/mp4');
    expect(baseAudioMime('audio/aac')).toBe('audio/mp4');
    expect(baseAudioMime('audio/ogg;codecs=opus')).toBe('audio/ogg');
  });
  it('mic errors are Turkish and say what to do', () => {
    expect(micError(new DOMException('x', 'NotAllowedError'))).toMatch(/^Mikrofon izni verilmedi\./);
    expect(micError(new DOMException('x', 'NotFoundError'))).toMatch(/^Mikrofon bulunamadı\./);
    expect(micError(new DOMException('x', 'NotReadableError'))).toMatch(/başka bir uygulamada/);
  });
});

function Host() {
  const [v, setV] = useState<string | null>(null);
  return <VoiceProvider><AudioRecorder value={v} onChange={setV} /><output data-testid="val">{v ?? ''}</output></VoiceProvider>;
}

describe('AudioRecorder', () => {
  it('records, stops on the second press and hands back a data URL the server accepts', async () => {
    stubMic();
    render(<Host />);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const b = screen.getByRole('button', { name: 'Ses kaydı' });
    await user.click(b);
    await wait(50);
    expect(b).toHaveAttribute('aria-pressed', 'true');
    expect(FakeRecorder.last.opts.mimeType).toBe('audio/mp4;codecs=mp4a.40.2');
    await wait(30_000);
    expect(screen.getByTestId('live-polite')).toHaveTextContent('30 saniye.');
    await user.click(b);
    await wait(100);
    expect(b).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('val').textContent).toMatch(/^data:audio\/mp4;base64,/);
    expect(track.stop).toHaveBeenCalled();
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Ses kaydı eklendi, 30 saniye.');
    expect(screen.getByRole('button', { name: 'Kaydınızı dinleyin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kaydı sil' })).toBeInTheDocument();
  });

  it('stops by itself at the time limit', async () => {
    stubMic();
    render(<Host />);
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: 'Ses kaydı' }));
    await wait((MAX_RECORD_SECONDS - 10) * 1000 + 50);
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Son 10 saniye.');
    await wait(10_100);
    expect(FakeRecorder.last.state).toBe('inactive');
    expect(screen.getByTestId('live-polite')).toHaveTextContent('En fazla 3 dakika kaydedilebilir. Kayıt durdu ve eklendi.');
    expect(screen.getByTestId('val').textContent).toMatch(/^data:audio\//);
  });

  it('permission denied: says so, nothing recorded', async () => {
    stubMic('NotAllowedError');
    render(<Host />);
    const b = screen.getByRole('button', { name: 'Ses kaydı' });
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(b);
    await wait(100);
    expect(screen.getByTestId('live-polite')).toHaveTextContent('Mikrofon izni verilmedi.');
    expect(b).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('val').textContent).toBe('');
  });

  it('hidden where recording is impossible', () => {
    const { container } = render(<VoiceProvider><AudioRecorder value={null} onChange={vi.fn()} /></VoiceProvider>);
    expect(container.querySelector('button')).toBeNull();
  });
});

describe('AudioPlayer', () => {
  it('one button: Dinle ⇄ Durdur, and a download link when the device cannot play it', async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) { this.dispatchEvent(new Event('play')); });
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockReturnValue(true);
    render(<VoiceProvider><AudioPlayer src="/uploads/a.m4a" /></VoiceProvider>);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.click(screen.getByRole('button', { name: 'Sesli mesajı dinle' }));
    expect(play).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Durdur' })).toHaveFocus();

    play.mockRejectedValueOnce(new DOMException('x', 'NotSupportedError'));
    document.querySelector('audio')?.dispatchEvent(new Event('pause'));
    await user.click(await screen.findByRole('button', { name: 'Sesli mesajı dinle' }));
    expect(await screen.findByRole('link', { name: 'Ses kaydını indir' })).toHaveAttribute('href', '/uploads/a.m4a');
  });
});
