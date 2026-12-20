// "Çocuğunuz sayfayı okusun" timing + optional speech transcript (docs/api/reading.md).
// Speech recognition (tr-TR, continuous, final results only) when the device has it; otherwise, or when the microphone is
// refused, it is only a timer and no transcript is sent. Chrome ends continuous recognition after a pause, so it is restarted
// while the child is still reading.
import { useCallback, useEffect, useRef, useState } from 'react';
import { stopSpeaking } from '@/a11y/speech';
import { getRecognition, type Recognition } from '@/lib/recognition';

type Rec = Recognition & { continuous: boolean };
type Result = ArrayLike<{ transcript: string }> & { isFinal?: boolean };
const FATAL = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'];

export type Recorded = { durationMs: number; transcript: string };

export function useRecorder() {
  const [running, setRunning] = useState(false);
  const [speech, setSpeech] = useState(() => !!getRecognition());
  const live = useRef(false);
  const speechOk = useRef(!!getRecognition());
  const t0 = useRef(0);
  const rec = useRef<Rec | null>(null);
  const done = useRef<string[]>([]);    // finished recognition sessions
  const current = useRef<string[]>([]); // final results of the active session

  const flush = () => { done.current.push(...current.current.filter(Boolean)); current.current = []; };
  const noSpeech = () => { speechOk.current = false; setSpeech(false); };

  const launch = useCallback(function relaunch() {
    const Ctor = getRecognition();
    if (!Ctor || !speechOk.current) return;
    const r = new Ctor() as Rec;
    r.lang = 'tr-TR';
    r.continuous = true;
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = e => {
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i] as Result | undefined;
        if (res?.isFinal && res[0]) current.current[i] = res[0].transcript.trim();
      }
    };
    r.onerror = e => { if (FATAL.includes(e.error)) noSpeech(); };
    r.onend = () => {
      flush();
      if (!live.current || !speechOk.current) return;
      try { relaunch(); } catch { noSpeech(); }
    };
    rec.current = r;
    try { r.start(); } catch { noSpeech(); }
  }, []);

  const start = useCallback(() => {
    done.current = [];
    current.current = [];
    t0.current = performance.now();
    live.current = true;
    setRunning(true);
    stopSpeaking(); // the microphone must not hear the app's own voice
    launch();
  }, [launch]);

  /** Ends the recording; waits briefly for the last final results. */
  const stop = useCallback(async (): Promise<Recorded> => {
    const durationMs = performance.now() - t0.current;
    live.current = false;
    setRunning(false);
    const r = rec.current;
    rec.current = null;
    if (r) {
      await new Promise<void>(res => {
        r.onend = () => res();
        setTimeout(res, 1500);
        try { r.stop(); } catch { res(); }
      });
      flush();
    }
    return { durationMs, transcript: done.current.join(' ').trim() };
  }, []);

  useEffect(() => () => { live.current = false; rec.current?.abort(); }, []);

  return { running, speech, start, stop };
}
