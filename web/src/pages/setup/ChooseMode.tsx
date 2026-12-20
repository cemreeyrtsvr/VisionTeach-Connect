// Setup step 2: voice mode (blind / low vision, screen reader) or easy-reading mode (dyslexia).
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { BookOpen, ChevronRight, Volume2 } from 'lucide-react';
import { api } from '@/api/client';
import type { Ok, ParentMode } from '@/api/types';
import { useSession } from '@/auth/session';
import { PageHeader } from '@/components/PageHeader';
import { FormError } from '@/components/FormError';
import { PATHS } from '@/routes/paths';
import { useSetupStep } from './useSetupStep';

const MODES: { mode: ParentMode; title: string; sub: string; Icon: typeof Volume2 }[] = [
  { mode: 'voice', title: 'Sesli mod', sub: 'Görme engelli veliler için. Ekran okuyucu ve sesle.', Icon: Volume2 },
  { mode: 'easy', title: 'Kolay okuma modu', sub: 'Disleksi için. Rahat yazı tipi, sade metin, renk ayarı.', Icon: BookOpen },
];

export default function ChooseMode() {
  const { refresh } = useSession();
  const navigate = useNavigate();
  const { eyebrow } = useSetupStep(PATHS.setupMode);
  const m = useMutation({
    mutationFn: (mode: ParentMode) => api<Ok>('/parent/profile', { method: 'PUT', body: { mode } }),
    onSuccess: async () => { await refresh(); navigate(PATHS.home, { replace: true }); },
  });
  return (
    <div className="narrow">
      <PageHeader title="Nasıl kullanmak istersiniz?" lead="Sonra Ayarlar’dan değiştirebilirsiniz." eyebrow={eyebrow} />
      <div className="choices one">
        {MODES.map(({ mode, title, sub, Icon }) => (
          <button key={mode} type="button" className="choice" aria-disabled={m.isPending || undefined}
            onClick={() => { if (!m.isPending) m.mutate(mode); }}>
            <span className="card-icon" aria-hidden="true"><Icon /></span>
            <span><strong>{title}</strong><span>{sub}</span></span>
            <ChevronRight className="chev" aria-hidden="true" />
          </button>
        ))}
      </div>
      <FormError message={m.error?.message} />
    </div>
  );
}
