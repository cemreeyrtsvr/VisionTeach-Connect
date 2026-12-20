// Homework without an answer key: the parent photographs the homework and the AI builds the key once for the
// whole class (POST /parent/posts/:id/photo). Used by the homework list and the check page.
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { HomeworkPhotoResponse } from '@/api/types';
import { Button, FormError, PhotoInput } from '@/components';
import { useAnnounce } from '@/a11y/VoiceProvider';

export default function KeyPhotoForm({ postId }: { postId: number }) {
  const announce = useAnnounce();
  const qc = useQueryClient();
  const box = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const make = useMutation({
    mutationFn: (dataUrl: string) => api<HomeworkPhotoResponse>(`/parent/posts/${postId}/photo`, { body: { file: dataUrl } }),
    onSuccess: async r => {
      if (r.count === 0) { setFailed('Fotoğraftan soru çıkarılamadı. Sayfayı düz ve aydınlık çekip yeniden deneyin.'); return; }
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.parent.check(postId) }),
        qc.invalidateQueries({ queryKey: qk.parent.posts }),
      ]);
      announce(r.count ? `${r.count} soru hazır.` : 'Sorular hazır.');
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFailed(null);
    if (!file) {
      setFieldError('Ödevin fotoğrafını ya da PDF’ini seçin.');
      box.current?.querySelector('input')?.focus();
      return;
    }
    announce('Yapay zekâ inceliyor, birkaç saniye sürebilir…');
    make.mutate(file);
  };

  return (
    <form noValidate onSubmit={submit}>
      <div ref={box}>
        <PhotoInput label="Ödevin fotoğrafı ya da PDF’i" required error={fieldError}
          hint="Sorular ve cevaplar bundan hazırlanır. Cevaplar yalnızca size söylenir."
          onChange={d => { setFile(d); setFieldError(null); }} />
      </div>
      <FormError message={failed ?? make.error?.message} />
      <Button type="submit" size="lg" block loading={make.isPending} icon={<Sparkles aria-hidden="true" />}>Soruları hazırla</Button>
    </form>
  );
}
