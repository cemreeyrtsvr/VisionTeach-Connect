// "Birlikte okuma": photo of a book page → AI text, picture description and questions → the child reads the page aloud
// (measured, docs/api/reading.md) → the questions are checked with the same whisper principle as the homework check.
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Eye, Sparkles } from 'lucide-react';
import { api } from '@/api/client';
import type { ReadingStart } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { BackLink, Button, Card, FormError, PageHeader, PhotoInput, ReadAloud } from '@/components';
import { PATHS } from '@/routes/paths';
import { Measure } from './reading/Measure';
import { Questions } from './reading/Questions';

type Step = 'photo' | 'measure' | 'questions';

export default function ParentReading() {
  const [reading, setReading] = useState<ReadingStart | null>(null);
  const [step, setStep] = useState<Step>('photo');
  const restart = () => { setReading(null); setStep('photo'); };
  return (
    <div className="narrow">
      <BackLink to={PATHS.parentTogether}>Birlikte öğren</BackLink>
      <PageHeader title="Birlikte okuma"
        lead="Sayfanın fotoğrafını çekin. Çocuğunuz sayfayı okur, resmi size anlatılır, sorular size fısıldanır. Sorular çocuğa gösterilmez." />
      {step === 'photo' && <PhotoStep onReady={r => { setReading(r); setStep('measure'); }} />}
      {reading && step !== 'photo' && (
        <>
          {reading.description && <Card title="Sayfadaki resim" icon={<Eye />}><ReadAloud text={reading.description} /></Card>}
          {step === 'measure'
            ? <Measure readingId={reading.id} text={reading.text} onNext={() => setStep('questions')} />
            : <Questions reading={reading} onRestart={restart} />}
        </>
      )}
    </div>
  );
}

function PhotoStep({ onReady }: { onReady: (r: ReadingStart) => void }) {
  const announce = useAnnounce();
  const [file, setFile] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => api<ReadingStart>('/parent/reading', { body: { file } }),
    onSuccess: r => { announce('Sayfa hazır.'); onReady(r); },
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) { setError('Önce kitap sayfasının fotoğrafını ekleyin.'); document.querySelector<HTMLInputElement>('input[name=file]')?.focus(); return; }
    setError(null);
    announce('Yapay zekâ inceliyor, birkaç saniye sürebilir…', { toast: false });
    m.mutate();
  };
  return (
    <form className="card" onSubmit={submit} noValidate>
      <PhotoInput label="Kitap sayfasının fotoğrafı" accept="image/*" capture="environment" required error={error} name="file"
        onChange={url => { setFile(url); setError(null); }} />
      <FormError message={m.error?.message} />
      <Button type="submit" size="lg" block loading={m.isPending} icon={<Sparkles aria-hidden="true" />}>Sayfayı hazırla</Button>
    </form>
  );
}
