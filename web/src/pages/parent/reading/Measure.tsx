// Step 2: the child reads the page aloud while the parent measures it. The result (words per minute) is for the parent only:
// voice mode whispers it, easy-reading mode shows it. A failed measurement never blocks the questions.
import { useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Mic, Square } from 'lucide-react';
import { api } from '@/api/client';
import type { ReadingMetrics, ReadingMetricsBody } from '@/api/types';
import { useSession } from '@/auth/session';
import { useWhisper } from '@/a11y/VoiceProvider';
import { Button, Callout, Card, FormError, ReadAloud } from '@/components';
import { useRecorder } from './useRecorder';

const MIN_MS = 3000; // the server refuses shorter readings

export function Measure({ readingId, text, onNext }: { readingId: number; text: string; onNext: () => void }) {
  const { isEasy } = useSession();
  const { whisper, repeat } = useWhisper();
  const rec = useRecorder();
  const [result, setResult] = useState<ReadingMetrics | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [status, setStatus] = useState('Hazır.');
  const title = useRef<HTMLHeadingElement>(null);
  const start = useRef<HTMLButtonElement>(null);
  const stop = useRef<HTMLButtonElement>(null);
  useEffect(() => title.current?.focus(), []);
  useEffect(() => { if (rec.running) stop.current?.focus(); }, [rec.running]);

  const send = useMutation({
    mutationFn: (b: ReadingMetricsBody) => api<ReadingMetrics>(`/parent/reading/${readingId}/metrics`, { body: b }),
    onSuccess: r => {
      setResult(r);
      setStatus('Ölçüm kaydedildi.');
      const said = `Dakikada ${Math.round(r.wpm)} kelime.` + (r.fallback ? ' Ses yeterince anlaşılmadığı için yalnızca süre kullanıldı.' : '');
      if (!isEasy) window.setTimeout(() => whisper(said), 400);
    },
    onError: () => setStatus('Ölçüm kaydedilemedi.'),
  });

  const begin = () => {
    setResult(null); setProblem(null); send.reset();
    rec.start();
    setStatus(rec.speech ? 'Dinleniyor… Çocuğunuz okuyabilir.' : 'Süre ölçülüyor… Çocuğunuz okuyabilir.');
  };
  const end = async () => {
    const r = await rec.stop();
    setStatus('Kayıt bitti.');
    if (r.durationMs < MIN_MS) {
      setProblem('Okuma çok kısa sürdü. Sayfayı baştan okuyup yeniden başlayın.');
      start.current?.focus();
      return;
    }
    send.mutate({ durationMs: Math.round(r.durationMs), ...(r.transcript ? { transcript: r.transcript } : {}) });
  };

  return (
    <>
      <section className="card" aria-labelledby="measure-title">
        <h2 id="measure-title" ref={title} tabIndex={-1}>Çocuğunuz sayfayı okusun</h2>
        {!isEasy && <Callout tone="warn">Kulaklığınızı takın. Sonuçlar ve sorular yalnızca size söylenecek.</Callout>}
        <p>Çocuğunuz aşağıdaki sayfayı sesli okusun. “Başla”ya basın, okuma bitince “Bitti”ye basın.</p>
        {!rec.speech && <Callout tone="info">Bu cihazda sesli tanıma yok; yalnızca süre ölçülecek.</Callout>}
        <div className="actions">
          <Button ref={start} size="lg" icon={<Mic aria-hidden="true" />} disabled={rec.running} onClick={begin}>Başla</Button>
          <Button ref={stop} size="lg" variant="secondary" icon={<Square aria-hidden="true" />} disabled={!rec.running} onClick={() => void end()}>Bitti</Button>
        </div>
        <p role="status" className="muted">{status}</p>
        {problem && <div className="err" role="alert">{problem}</div>}
        <FormError message={send.error?.message} />
        {result && (isEasy
          ? <Callout tone="success">Dakikada {Math.round(result.wpm)} kelime.{result.fallback && ' Ses yeterince anlaşılmadığı için yalnızca süre kullanıldı.'}</Callout>
          : <Callout tone="whisper">Ölçüm sonucu yalnızca size söylendi. <Button variant="link" onClick={() => repeat()}>Tekrar dinle</Button></Callout>)}
        <div className="actions">
          <Button variant={result ? 'primary' : 'link'} loading={send.isPending} onClick={onNext}>{result ? 'Sorulara geç' : 'Ölçmeden sorulara geç'}</Button>
        </div>
      </section>
      <Card title="Sayfanın metni"><ReadAloud text={text} className="pre" buttonLabel="Metni dinle" /></Card>
    </>
  );
}
