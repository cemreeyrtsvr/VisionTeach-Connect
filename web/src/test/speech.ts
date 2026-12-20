// Test double for window.speechSynthesis. Drive it by hand: synth.end(), synth.boundary(i), synth.fail('x').
import { vi } from 'vitest';

type Ev = { charIndex?: number; name?: string; error?: string };
export class FakeUtterance {
  lang = ''; rate = 1; volume = 1; voice: SpeechSynthesisVoice | null = null;
  onstart: ((e: Ev) => void) | null = null; onend: ((e: Ev) => void) | null = null; onerror: ((e: Ev) => void) | null = null; onboundary: ((e: Ev) => void) | null = null;
  constructor(public text: string) {}
}
export const voice = (name: string, lang: string, o: Partial<SpeechSynthesisVoice> = {}) =>
  ({ name, lang, localService: false, default: false, voiceURI: name, ...o }) as SpeechSynthesisVoice;

export function stubSpeech({ voices = [voice('Yelda', 'tr-TR', { localService: true })], firesOnCancel = true } = {}) {
  const listeners: (() => void)[] = [];
  const synth = {
    voices,
    queue: [] as FakeUtterance[],
    spoken: [] as FakeUtterance[],
    get speaking() { return synth.queue.length > 0; },
    pending: false,
    speak: vi.fn((u: FakeUtterance) => { synth.queue.push(u); synth.spoken.push(u); }),
    cancel: vi.fn(() => {
      const q = synth.queue.splice(0);
      // Chrome reports 'interrupted' for the cancelled utterance; Safari may fire nothing at all.
      if (firesOnCancel) q.forEach(u => u.onerror?.({ error: 'interrupted' }));
    }),
    getVoices: () => synth.voices,
    addEventListener: (_: string, f: () => void) => { listeners.push(f); },
    setVoices(v: SpeechSynthesisVoice[]) { synth.voices = v; listeners.forEach(f => f()); },
    get current() { return synth.queue[0]; },
    end() { const u = synth.queue.shift(); u?.onend?.({}); },
    boundary(charIndex: number, name = 'word') { synth.queue[0]?.onboundary?.({ charIndex, name }); },
    fail(error: string) { const u = synth.queue.shift(); u?.onerror?.({ error }); },
    /** The engine forgets the utterance without any event (lost onend). */
    drop() { synth.queue.shift(); },
  };
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return synth;
}
export const unstubSpeech = () => { Reflect.deleteProperty(window, 'speechSynthesis'); vi.unstubAllGlobals(); };
