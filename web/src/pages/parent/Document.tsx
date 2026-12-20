// Belgeyi okut: a photo/PDF the parent cannot read becomes text (AI), optionally simplified. Read aloud with ReadAloud.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { api } from '@/api/client';
import type { ReadDocBody, ReadDocResponse } from '@/api/types';
import { BackLink, Button, Callout, Card, Checkbox, FormError, PageHeader, PhotoInput, ReadAloud } from '@/components';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { useSession } from '@/auth/session';
import { PATHS } from '@/routes/paths';

export default function ParentDocument() {
  const { isEasy } = useSession();
  const announce = useAnnounce();
  const box = useRef<HTMLDivElement>(null);
  const result = useRef<HTMLHeadingElement>(null);
  const [file, setFile] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [simplify, setSimplify] = useState(isEasy);
  const read = useMutation({
    mutationFn: (body: ReadDocBody) => api<ReadDocResponse>('/parent/read', { body }),
    onSuccess: () => announce('Belge okundu.'),
  });
  useEffect(() => { if (read.isSuccess) result.current?.focus(); }, [read.isSuccess]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!file) {
      setFieldError('Belgenin fotoğrafını ya da PDF’ini seçin.');
      box.current?.querySelector('input')?.focus();
      return;
    }
    setFieldError(null);
    announce('Yapay zekâ okuyor, birkaç saniye sürebilir…');
    read.mutate({ file, simplify });
  };
  const d = read.data;
  return (
    <div className="narrow">
      <BackLink to={PATHS.parentMore}>Diğer</BackLink>
      <PageHeader title="Belgeyi okut" lead="Okuyamadığınız bir form, not ya da PDF’in fotoğrafını çekin. Yazı metne dökülür ve size okunur." />
      <Card as="div">
        <form noValidate onSubmit={submit}>
          <div ref={box}>
            <PhotoInput label="Belge" required error={fieldError} onChange={f => { setFile(f); setFieldError(null); }} />
          </div>
          <Checkbox isSelected={simplify} onChange={setSimplify} label="Sade hâlini de ver" description="Kısa cümlelerle, önemli bilgi başta." />
          <FormError message={read.error?.message} />
          <Button type="submit" size="lg" block loading={read.isPending} icon={<Sparkles aria-hidden="true" />}>Belgeyi oku</Button>
        </form>
      </Card>
      {d && (
        <Card>
          <h2 ref={result} tabIndex={-1}>Belgedeki yazı</h2>
          {d.text.trim()
            ? <ReadAloud text={d.text} className="pre" />
            : <Callout tone="warn">Belgede okunabilir yazı bulunamadı. Daha net ve aydınlık bir fotoğraf deneyin.</Callout>}
          {d.simple && (
            <>
              <h3>Sade hâli</h3>
              <ReadAloud text={d.simple} className="pre" />
            </>
          )}
        </Card>
      )}
    </div>
  );
}
