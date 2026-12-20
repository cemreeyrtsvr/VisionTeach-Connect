// Step 3: the questions. Same principle as the homework check: the child's answer first, the right answer only for the parent.
// Voice mode: the question and the result are whispered (the child may be looking at the screen) and the answer is never
// kept in state. Easy-reading mode: both are shown on screen.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Headphones, Plus } from 'lucide-react';
import { api, ApiError } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { ReadingCheckResult, ReadingStart } from '@/api/types';
import { useSession } from '@/auth/session';
import { HEADPHONES_HINT, useWhisper } from '@/a11y/VoiceProvider';
import { Button, Callout, Card, FormError, Meter, MicButton, TextInput } from '@/components';

const resultText = (r: ReadingCheckResult) =>
  (r.correct === true ? 'Doğru! ' : r.correct === false ? 'Doğru değil. ' : '') + 'Doğru cevap: ' + r.answer;

export function Questions({ reading, onRestart }: { reading: ReadingStart; onRestart: () => void }) {
  const { isEasy } = useSession();
  const { whisper, repeat } = useWhisper();
  const qc = useQueryClient();
  const n = reading.questions.length;
  const [i, setI] = useState(0);
  const [given, setGiven] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<string | null>(null); // easy mode only
  const heading = useRef<HTMLHeadingElement>(null);
  const finished = i >= n;
  useEffect(() => heading.current?.focus(), [i]);

  const check = useMutation({
    mutationFn: (at: number) => api<ReadingCheckResult>(`/parent/reading/${reading.id}/check/${at}`, { body: { given: given.trim() } }),
    onSuccess: async (r, at) => {
      const text = resultText(r);
      if (isEasy) setShown(text); else window.setTimeout(() => whisper(text), 500); // after the next heading has been read
      setGiven('');
      setI(at + 1);
      if (at + 1 >= n) await Promise.all([qk.parent.stars, qk.parent.today].map(queryKey => qc.invalidateQueries({ queryKey })));
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!given.trim()) {
      setError('Önce çocuğun cevabını yazın ya da kaydedin.');
      document.getElementById('rq-given')?.focus();
      return;
    }
    setError(null);
    check.mutate(i);
  };

  const result = isEasy
    ? shown && <Card tone="info" title={`Soru ${i} sonucu`} level={3}><p className="answer">{shown}</p></Card>
    : i > 0 && <Callout tone="whisper">Sonuç yalnızca size söylendi. <Button variant="link" onClick={() => repeat()}>Tekrar dinle</Button></Callout>;

  if (finished) {
    return (
      <>
        {result}
        <section className="card success" aria-labelledby="rq-done">
          <h2 id="rq-done" ref={heading} tabIndex={-1}>{n} soru bitti, bir yıldız kazanıldı!</h2>
          <Button icon={<Plus aria-hidden="true" />} onClick={onRestart}>Yeni sayfa</Button>
        </section>
      </>
    );
  }
  const q = reading.questions[i] ?? '';
  return (
    <>
      {result}
      <section className="card" aria-labelledby="rq-title">
        <p className="muted" style={{ margin: '0 0 .35rem' }}>Soru {i + 1} / {n} · {i} kontrol edildi</p>
        <Meter value={i} max={n} />
        <h2 id="rq-title" ref={heading} tabIndex={-1} className="sr-only">Soru {i + 1} / {n}</h2>
        {!isEasy && <Callout tone="warn">{HEADPHONES_HINT} Soru da yalnızca size söylenir.</Callout>}
        {isEasy
          ? <p className="question" id="rq">{q}</p>
          : <p className="muted">Soru çocuğa gösterilmez. Düğmeye basın, kulaklığınızdan dinleyin.</p>}
        <div className="actions tight">
          <Button variant="secondary" icon={<Headphones aria-hidden="true" />} onClick={() => whisper(q)}>Soruyu bana söyle</Button>
        </div>
        <form onSubmit={submit} noValidate>
          <TextInput id="rq-given" label="Çocuğun cevabı" hint="Çocuğunuz söylesin; siz yazın ya da mikrofonla kaydedin." autoComplete="off" value={given} error={error}
            onChange={e => setGiven(e.currentTarget.value)} addon={<MicButton label="Cevabı dinle" targetId="rq-given" onText={setGiven} />} />
          <FormError message={check.error?.message} />
          <div className="actions">
            <Button type="submit" loading={check.isPending}>Kaydet ve kontrol et</Button>
            {check.error instanceof ApiError && check.error.status === 409 && (
              <Button variant="ghost" onClick={() => { check.reset(); setGiven(''); setI(i + 1); }}>Sonraki soruya geç</Button>
            )}
          </div>
        </form>
      </section>
    </>
  );
}

