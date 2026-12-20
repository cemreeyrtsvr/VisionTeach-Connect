import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { stubSpeech, unstubSpeech, voice } from '@/test/speech';
import { chunkText, hasTurkishVoice, isSpeaking, speak, speechPrefs, stopSpeaking, testVoice, turkishVoice, unlockSpeech, useTurkishVoice } from './speech';

beforeEach(() => { vi.useFakeTimers(); speechPrefs.tts = false; speechPrefs.rate = 1; });
afterEach(() => { stopSpeaking(); vi.useRealTimers(); unstubSpeech(); });

describe('voice choice', () => {
  it('prefers a natural, then on-device Turkish voice over the default English one', () => {
    const s = stubSpeech({ voices: [voice('Google US', 'en-US', { default: true }), voice('Google Türkçe', 'tr-TR'), voice('Microsoft Tolga', 'tr_TR', { localService: true })] });
    expect(turkishVoice()?.name).toBe('Microsoft Tolga');
    speak('Merhaba.', true);
    expect(s.current?.voice?.name).toBe('Microsoft Tolga');
    expect(s.current?.lang).toBe('tr-TR');
    s.setVoices([...s.voices, voice('Microsoft Emel Online (Natural)', 'tr-TR')]);
    expect(turkishVoice()?.name).toBe('Microsoft Emel Online (Natural)');
  });

  it('voices arriving late (voiceschanged): unknown first, then known; the hook re-renders', () => {
    const s = stubSpeech({ voices: [] });
    expect(hasTurkishVoice()).toBeNull();
    expect(speak('Merhaba.', true)).not.toBeNull(); // unknown yet: still try with lang tr-TR
    expect(s.current?.lang).toBe('tr-TR');
    const h = renderHook(() => useTurkishVoice());
    expect(h.result.current.turkish).toBeNull();
    act(() => s.setVoices([voice('Yelda', 'tr-TR', { localService: true })]));
    expect(h.result.current).toEqual({ supported: true, turkish: true, name: 'Yelda' });
  });

  it('no Turkish voice on the device: does not read Turkish with an English voice', () => {
    stubSpeech({ voices: [voice('Samantha', 'en-US', { default: true })] });
    expect(hasTurkishVoice()).toBe(false);
    expect(speak('Merhaba.', true)).toBeNull();
    expect(testVoice()).toBe('no-turkish');
  });

  it('respects the tts setting unless forced, and the rate', () => {
    const s = stubSpeech();
    expect(speak('Merhaba.')).toBeNull();
    speechPrefs.tts = true; speechPrefs.rate = 0.8;
    speak('Merhaba.');
    expect(s.current?.rate).toBe(0.8);
    expect(testVoice(1.5)).toBe('ok');
    vi.advanceTimersByTime(200);
    expect(s.current?.rate).toBe(1.5);
  });
});

describe('chunking (Chrome ~15 s limit)', () => {
  const long = 'Bugün sınıfta kesirleri işledik, çocuklar çok istekliydi. '.repeat(4) + 'Yarın '.repeat(40) + 'bitti!';
  it('splits into short chunks whose offsets point back into the text', () => {
    const cs = chunkText(long);
    expect(cs.length).toBeGreaterThan(4);
    for (const c of cs) {
      expect(c.text.length).toBeLessThanOrEqual(140);
      expect(long.slice(c.start, c.start + c.text.length)).toBe(c.text);
    }
    expect(cs.map(c => c.text).join('')).toBe(long);
  });
  it('keeps times, decimals and "label: value" in one piece', () => {
    expect(chunkText('Toplantı saat 10.30 da. Doğru cevap: 3.5 olmalı!').map(c => c.text)).toEqual(['Toplantı saat 10.30 da.', ' Doğru cevap: 3.5 olmalı!']);
  });

  it('speaks chunks one after another, highlights with the chunk offset, ends once', () => {
    const s = stubSpeech();
    const onWord = vi.fn(), onEnd = vi.fn();
    const text = 'Birinci cümle. İkinci cümle.';
    speak(text, { force: true, onWord, onEnd });
    expect(s.queue).toHaveLength(1);
    expect(s.current?.text).toBe('Birinci cümle.');
    s.end();
    expect(s.current?.text).toBe(' İkinci cümle.');
    s.boundary(1); // "İkinci" inside the second chunk
    expect(onWord).toHaveBeenLastCalledWith(text.indexOf('İkinci'));
    s.boundary(0, 'sentence'); // Safari sentence boundaries are ignored
    expect(onWord).toHaveBeenCalledTimes(1);
    s.end();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledWith('done');
    expect(isSpeaking()).toBe(false);
  });
});

describe('cancel races', () => {
  it('a new speak supersedes the old one: old ends as stopped, new starts after a short gap', () => {
    const s = stubSpeech();
    const a = vi.fn(), b = vi.fn();
    speak('Birinci.', { force: true, onEnd: a });
    speak('İkinci.', { force: true, onEnd: b });
    expect(a).toHaveBeenCalledWith('stopped');
    expect(s.cancel).toHaveBeenCalled();
    expect(s.queue).toHaveLength(0); // not yet: speak() right after cancel() is swallowed by some browsers
    vi.advanceTimersByTime(150);
    expect(s.current?.text).toBe('İkinci.');
    s.end();
    expect(b).toHaveBeenCalledWith('done');
    expect(a).toHaveBeenCalledTimes(1);
  });

  it('Safari: cancel fires no onend, the caller still hears "stopped"', () => {
    stubSpeech({ firesOnCancel: false });
    const end = vi.fn();
    const h = speak('Birinci.', { force: true, onEnd: end });
    h?.stop();
    expect(end).toHaveBeenCalledWith('stopped');
    expect(h?.active).toBe(false);
  });

  it('an old handle cannot stop newer speech', () => {
    const s = stubSpeech();
    const old = speak('Birinci.', true);
    speak('İkinci.', true);
    vi.advanceTimersByTime(150);
    old?.stop();
    expect(s.current?.text).toBe('İkinci.');
  });

  it('watchdog: a chunk the engine dropped silently does not leave playing stuck', () => {
    const s = stubSpeech();
    const end = vi.fn();
    speak('Birinci. İkinci.', { force: true, onEnd: end });
    s.drop();
    vi.advanceTimersByTime(1500);
    expect(s.current?.text).toBe(' İkinci.');
    s.end();
    expect(end).toHaveBeenCalledWith('done');
  });

  it('stuck engine (Chrome: accepted but never starts): retried once, then reported as an error', () => {
    const s = stubSpeech();
    // This browser fires onstart (seen once), so a chunk that never starts counts as stuck.
    speak('Bir.', { force: true });
    (s.current as unknown as { onstart: () => void }).onstart();
    s.end();
    vi.advanceTimersByTime(2000);
    const end = vi.fn();
    speak('Doğru cevap: 12', { force: true, onEnd: end });
    vi.advanceTimersByTime(4500);
    expect(s.spoken.filter(u => u.text === 'Doğru cevap: 12')).toHaveLength(2);
    expect(end).not.toHaveBeenCalled();
    vi.advanceTimersByTime(4500);
    expect(end).toHaveBeenCalledWith('error');
  });

  it('an engine error on the first chunk is reported, so callers can fall back to text', () => {
    const s = stubSpeech();
    const end = vi.fn();
    speak('Merhaba.', { force: true, onEnd: end });
    s.fail('language-unavailable');
    expect(end).toHaveBeenCalledWith('error');
  });
});

describe('queue (announce / whisper)', () => {
  it('queued speech waits for the current one; an interrupting speak drops the queue', () => {
    const s = stubSpeech();
    const a = vi.fn(), b = vi.fn(), c = vi.fn();
    speak('Kulaklığınızı takın.', { force: true, queue: true, onEnd: a });
    const w = speak('Doğru cevap 12.', { force: true, queue: true, onEnd: b });
    expect(s.current?.text).toBe('Kulaklığınızı takın.');
    expect(w?.active).toBe(true);
    s.end();
    expect(a).toHaveBeenCalledWith('done');
    expect(s.current?.text).toBe('Doğru cevap 12.');
    speak('Sonraki.', { force: true, queue: true, onEnd: c });
    speak('Dinle metni.', true); // user pressed "Dinle": everything else goes
    expect(b).toHaveBeenCalledWith('stopped');
    expect(c).toHaveBeenCalledWith('stopped');
    const d = vi.fn();
    speak('Kaydedildi.', { force: true, queue: true, onEnd: d }); // does not wait behind a "Dinle" reading
    vi.advanceTimersByTime(150);
    expect(s.current?.text).toBe('Kaydedildi.');
  });
});

it('iOS unlock: the first click speaks one silent utterance', () => {
  const s = stubSpeech();
  const off = unlockSpeech();
  document.body.click();
  document.body.click();
  expect(s.speak).toHaveBeenCalledTimes(1);
  expect(s.spoken[0]?.volume).toBe(0);
  off();
});
