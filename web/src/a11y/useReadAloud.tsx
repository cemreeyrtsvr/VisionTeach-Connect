// "Dinle": reads a text with the app voice. In easy-reading mode each word is highlighted while spoken
// (helps dyslexic readers follow along). Without speech support (or Turkish voice) the text goes to the polite
// live region. Only one text plays at a time: starting another "Dinle" stops this one (its state resets).
// Leaving the page (unmount) stops this hook's speech, not someone else's.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { speak, type SpeechHandle } from './speech';
import { useAnnounce } from './VoiceProvider';

export function useReadAloud(text: string, { highlight = false }: { highlight?: boolean } = {}) {
  const announce = useAnnounce();
  const [at, setAt] = useState<number | null>(null); // char index of the word being spoken
  const [playing, setPlaying] = useState(false);
  const handle = useRef<SpeechHandle | null>(null);

  const words = useMemo(() => {
    const out: { w: string; start: number; word: boolean }[] = [];
    let pos = 0;
    for (const w of text.split(/(\s+)/)) { out.push({ w, start: pos, word: /\S/.test(w) }); pos += w.length; }
    return out;
  }, [text]);

  // Text changed (next intro step) or unmounted: stop our own speech.
  useEffect(() => () => handle.current?.stop(), [text]);

  /** Starts reading; then() runs when it was read to the end (not when stopped). false: no voice, text went to the live region. */
  const play = useCallback((then?: () => void): boolean => {
    const h = speak(text, {
      force: true,
      onWord: highlight ? setAt : undefined,
      onEnd: why => {
        if (handle.current === h) handle.current = null;
        setAt(null); setPlaying(false);
        if (why === 'error') announce(text, { toast: false, speak: false });
        if (why === 'done') then?.();
      },
    });
    if (!h) { announce(text, { toast: false, speak: false }); return false; }
    handle.current = h;
    setPlaying(true);
    return true;
  }, [text, highlight, announce]);

  const stop = useCallback(() => { handle.current?.stop(); handle.current = null; setAt(null); setPlaying(false); }, []);
  const toggle = useCallback(() => { if (handle.current?.active) stop(); else play(); }, [play, stop]);

  let current = -1;
  if (highlight && at !== null) words.forEach((x, i) => { if (x.word && x.start <= at) current = i; });
  const content: ReactNode = highlight && at !== null
    ? words.map((x, i) => (x.word ? <span key={i} className={i === current ? 'hl' : undefined}>{x.w}</span> : x.w))
    : text;

  return { play, stop, toggle, playing, content };
}
