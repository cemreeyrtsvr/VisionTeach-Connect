// Setup step 4 (and "Tanıtımı tekrar dinle" in Diğer): the ~3 minute voice intro in 8 steps.
// "Tanıtımı dinle" reads every step one after another (Duraklat / Devam et on the same button, focus stays on it);
// Önceki / Sonraki move one step (keep reading if it was playing), "Tanıtımı atla" ends it. Easy-reading mode
// highlights the word being spoken. Without the app voice (or a Turkish voice) each step's text gets focus
// and the screen reader reads it.
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, Pause, Play } from 'lucide-react';
import { api } from '@/api/client';
import type { Ok } from '@/api/types';
import { useSession } from '@/auth/session';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { speechPrefs } from '@/a11y/speech';
import { useReadAloud } from '@/a11y/useReadAloud';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/Button';
import { Meter } from '@/components/Stat';
import { TextInput } from '@/components/Field';
import { MicButton } from '@/components/MicButton';
import { FormError } from '@/components/FormError';
import { getRecognition } from '@/lib/recognition';
import { PATHS } from '@/routes/paths';
import { INTRO } from './introText';

export default function Intro() {
  const { refresh, isEasy } = useSession();
  const announce = useAnnounce();
  const navigate = useNavigate();
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(false); // reading all steps one after another
  const [paused, setPaused] = useState(false);
  const [tryText, setTryText] = useState('');
  const textRef = useRef<HTMLParagraphElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const shown = useRef(0);
  const last = i === INTRO.length - 1;
  const text = INTRO[i] ?? '';
  const r = useReadAloud(text, { highlight: isEasy });
  const next = () => { if (last) setAuto(false); else setI(i + 1); };

  useEffect(() => {
    // Step 1 is read after the h1 gets focus. Later steps move focus to the new text, unless the intro is playing
    // (focus stays on Duraklat; moving it would make a screen reader read over the app voice).
    if (shown.current !== i && !auto) textRef.current?.focus();
    else if (shown.current !== i && document.activeElement === document.body) toggleRef.current?.focus(); // "Sonraki" vanished on the last step
    shown.current = i;
    if (auto || speechPrefs.tts) r.play(auto ? next : undefined); // playAll already checked that the voice works
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per step; r.play/next change with the step
  }, [i]);

  const playAll = () => {
    setPaused(false);
    if (r.play(next)) setAuto(true);
  };
  const pause = () => {
    setAuto(false);
    setPaused(true);
    r.stop();
    announce('Tanıtım duraklatıldı.', { toast: false, speak: false });
  };
  const go = (to: number) => { setPaused(false); setI(to); };

  const done = useMutation({
    mutationFn: () => api<Ok>('/parent/profile', { method: 'PUT', body: { intro_done: true } }),
    onSuccess: async () => { r.stop(); await refresh(); navigate(PATHS.parentToday, { replace: true }); },
  });
  const playing = auto && r.playing;

  return (
    <div className="narrow">
      <PageHeader title="Sesli tanıtım" eyebrow={`Adım ${i + 1} / ${INTRO.length}`} />
      <Meter value={i + 1} max={INTRO.length} />
      <section className="card intro" aria-label={`Tanıtım adımı ${i + 1} / ${INTRO.length}`}>
        <p className="intro-text" ref={textRef} tabIndex={-1}>{r.content}</p>
        {i === 2 && (getRecognition()
          ? <TextInput id="intro-try" label="Deneme" name="try" autoComplete="off" value={tryText} onChange={e => setTryText(e.currentTarget.value)}
              addon={<MicButton targetId="intro-try" onText={setTryText} />} />
          : <p className="muted">Bu tarayıcı konuşarak yazmayı desteklemiyor; klavyeyle yazabilirsiniz.</p>)}
        <div className="actions">
          {/* One button whose name changes keeps focus in place. */}
          <Button ref={toggleRef} variant="secondary" icon={playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />} onClick={playing ? pause : playAll}>
            {playing ? 'Duraklat' : paused ? 'Devam et' : 'Tanıtımı dinle'}
          </Button>
          {i > 0 && <Button variant="ghost" icon={<ArrowLeft aria-hidden="true" />} onClick={() => go(i - 1)}>Önceki</Button>}
          {!last && <Button onClick={() => go(i + 1)}>Sonraki <ArrowRight aria-hidden="true" /></Button>}
          <span className="spacer" />
          <Button variant={last ? 'primary' : 'ghost'} loading={done.isPending} onClick={() => done.mutate()}>{last ? 'Tanıtımı bitir' : 'Tanıtımı atla'}</Button>
        </div>
        <FormError message={done.error?.message} />
      </section>
    </div>
  );
}
