// Two live regions + a visual toast, shared by the whole app.
// - announce (polite): status messages ("Kaydedildi."). Also shows a toast; uses the app voice when tts is on.
// - whisper (assertive): private info for the parent's ear only (answers, hidden questions). Never shown on
//   screen, never in a toast; goes to the app voice when tts is on, otherwise to the screen reader.
//
// Announcements and whispers queue behind each other in the app voice (neither cuts the other); "Dinle",
// the mic and the camera interrupt.
// One voice at a time (no double reading): when the app voice is on and speaks the text, the text is NOT also
// written to the live region, so a parent who runs a screen reader with the app voice on hears it once.
// When the app voice is off, unsupported, has no Turkish voice or fails, the live region is used instead.
// Whispers leave the DOM after WHISPER_CLEAR_MS so a child browsing the page with a screen reader cannot find them.
// Whispers always use the app voice (even with tts off in Settings): the page promises "Cevap sesli söylenecek", and a
// parent without a screen reader would otherwise hear nothing. When the voice cannot play (no speech, no Turkish
// voice, engine error or stuck), a small card says so and lets the parent reveal the text with a tap.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { speak, unlockSpeech } from './speech';
import { Toast } from '@/components/Toast';
import { Callout } from '@/components/Callout';
import { Button } from '@/components/Button';

/** Show before any control that whispers (e.g. in a Callout tone="whisper"): the app voice uses the speaker. */
export const HEADPHONES_HINT = 'Cevap sesli söylenecek. Çocuğunuz duymasın diye önce kulaklığınızı takın.';
const WHISPER_CLEAR_MS = 10000;

type AnnounceOpts = {
  toast?: boolean;
  speak?: boolean;
  /** Runs once the app voice has finished saying it (or right away when it is not spoken), e.g. start the mic. */
  then?: () => void;
};
type Voice = {
  announce: (text: string, opts?: AnnounceOpts) => void;
  whisper: (text: string) => void;
  repeatWhisper: () => boolean;
};
const Ctx = createContext<Voice | null>(null);

export function VoiceProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  const [failed, setFailed] = useState<{ text: string; shown: boolean } | null>(null);
  const last = useRef('');
  const timers = useRef<{ toast?: number; polite?: number; whisper?: number; clear?: number }>({});

  useEffect(() => unlockSpeech(), []);
  useEffect(() => () => Object.values(timers.current).forEach(t => clearTimeout(t)), []);

  // Clearing first and setting after a tick makes screen readers re-read identical text.
  const push = useCallback((set: (s: string) => void, key: 'polite' | 'whisper', text: string) => {
    set('');
    clearTimeout(timers.current[key]);
    timers.current[key] = window.setTimeout(() => set(text), 60);
  }, []);

  const writeWhisper = useCallback((text: string) => {
    push(setAssertive, 'whisper', text);
    clearTimeout(timers.current.clear);
    timers.current.clear = window.setTimeout(() => setAssertive(''), WHISPER_CLEAR_MS);
  }, [push]);

  const announce = useCallback<Voice['announce']>((text, opts = {}) => {
    if (opts.toast !== false) {
      setToast(t => ({ text, n: (t?.n ?? 0) + 1 }));
      clearTimeout(timers.current.toast);
      timers.current.toast = window.setTimeout(() => setToast(null), 3800);
    }
    const spoken = opts.speak !== false && speak(text, {
      queue: true,
      onEnd: why => { if (why === 'error') push(setPolite, 'polite', text); opts.then?.(); },
    });
    if (!spoken) { push(setPolite, 'polite', text); opts.then?.(); }
  }, [push]);

  const whisperFailed = useCallback((text: string) => {
    writeWhisper(text);
    setFailed({ text, shown: false });
  }, [writeWhisper]);

  const whisper = useCallback((text: string) => {
    last.current = text;
    setFailed(null);
    const h = speak(text, { force: true, queue: true, onEnd: why => { if (why === 'error') whisperFailed(text); } });
    if (!h) whisperFailed(text);
  }, [whisperFailed]);

  const repeatWhisper = useCallback(() => {
    if (!last.current) return false;
    whisper(last.current);
    return true;
  }, [whisper]);

  const value = useMemo(() => ({ announce, whisper, repeatWhisper }), [announce, whisper, repeatWhisper]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="live-polite">{polite}</div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true" data-testid="live-whisper">{assertive}</div>
      <Toast key={toast?.n} text={toast?.text ?? null} />
      {failed && (
        <div className="whisper-fallback" data-testid="whisper-fallback">
          <Callout tone="whisper">
            <p>Ses çalınamadı. Cevabı yalnızca siz görün; çocuğunuz ekrana bakmasın.</p>
            {failed.shown && <p className="answer">{failed.text}</p>}
            <Button variant="link" onClick={() => setFailed(f => f && { ...f, shown: !f.shown })}>{failed.shown ? 'Gizle' : 'Göster'}</Button>{' '}
            <Button variant="link" onClick={() => setFailed(null)}>Kapat</Button>
          </Callout>
        </div>
      )}
    </Ctx.Provider>
  );
}

const useVoice = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('VoiceProvider eksik');
  return v;
};
/** announce('Kaydedildi.') — app voice when on, otherwise the polite live region; plus a visual toast. */
export const useAnnounce = () => useVoice().announce;
/** const { whisper, repeat } = useWhisper(); whisper('Doğru cevap: 2') — parent's ear only. Show HEADPHONES_HINT first. */
export const useWhisper = () => { const v = useVoice(); return { whisper: v.whisper, repeat: v.repeatWhisper }; };
