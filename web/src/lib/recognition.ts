// Browser speech recognition (Chrome/Android, Safari). Free, needs network on most devices.
// Use createRecognition(): its start() first silences the app voice, or the mic would transcribe our own speech.
import { stopSpeaking } from '@/a11y/speech';

type Alt = { transcript: string };
type RecEvent = { results: ArrayLike<ArrayLike<Alt> & { isFinal?: boolean }>; resultIndex?: number };
type RecError = { error: string };
export type Recognition = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous?: boolean;
  onresult: ((e: RecEvent) => void) | null; onerror: ((e: RecError) => void) | null; onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};
type Ctor = new () => Recognition;

export const getRecognition = (): Ctor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** A tr-TR recognizer whose start() stops the app voice first. null where the browser has none. */
export function createRecognition(): Recognition | null {
  const C = getRecognition();
  if (!C) return null;
  const r = new C();
  r.lang = 'tr-TR';
  r.interimResults = false;
  r.maxAlternatives = 1;
  const start = r.start.bind(r);
  r.start = () => { stopSpeaking(); start(); };
  return r;
}

/** Turkish message for a SpeechRecognition error code; '' for 'aborted' (we stopped it ourselves). */
export const recognitionError = (code: string) =>
  code === 'aborted' ? ''
    : code === 'not-allowed' || code === 'service-not-allowed' ? 'Mikrofon izni verilmedi. Tarayıcı ayarlarından bu siteye mikrofon izni verin.'
      : code === 'no-speech' ? 'Ses duyulmadı, tekrar deneyin.'
        : code === 'audio-capture' ? 'Mikrofon bulunamadı. Mikrofonun bağlı ve açık olduğunu kontrol edin.'
          : code === 'network' ? 'Konuşma tanıma için internet gerekiyor. Bağlantınızı kontrol edin.'
            : code === 'language-not-supported' ? 'Bu cihaz Türkçe konuşma tanımayı desteklemiyor.'
              : 'Ses anlaşılamadı, tekrar deneyin.';
