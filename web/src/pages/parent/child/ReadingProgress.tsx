// "Okuma gelişimi" on the Çocuğum page. Server texts (reasons, message, notice) are shown verbatim and never reworded:
// this is not a diagnosis, and the section must stay calm (no role="alert", no red).
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { Lightbulb } from 'lucide-react';
import { api } from '@/api/client';
import { qkParentX } from '@/api/queryKeys';
import type { ReadingProgress } from '@/api/types';
import { AsyncView, ButtonLink, Card, EmptyState } from '@/components';
import { PATHS } from '@/routes/paths';
import { ProgressChart } from './ProgressChart';

export function ReadingProgressSection() {
  const q = useQuery({ queryKey: qkParentX.readingProgress, queryFn: ({ signal }) => api<ReadingProgress>('/parent/reading-progress', { signal }) });
  return (
    <section aria-labelledby="rp-title">
      <h2 id="rp-title">Okuma gelişimi</h2>
      <AsyncView query={q}>
        {p => (
          <>
            {p.status === 'insufficient' && (
              <p>
                Okuma gelişimi için birkaç okuma daha gerekiyor ({p.needed} kaldı).{' '}
                <Link to={PATHS.parentReading}>Birlikte okumaya git</Link>
              </p>
            )}
            {p.status === 'attention' && (
              <Card tone="info" level={3} icon={<Lightbulb />} title="Dikkat edilecek işaretler">
                {p.reasons.length > 0 && <ul>{p.reasons.map((r, i) => <li key={i}>{r.text}</li>)}</ul>}
                {p.message && <p>{p.message}</p>}
                <div className="actions"><ButtonLink to={PATHS.parentMessages}>Öğretmene yaz</ButtonLink></div>
              </Card>
            )}
            {p.weeks.some(w => w.readings > 0)
              ? <ProgressChart weeks={p.weeks} />
              : <EmptyState>Henüz okuma ölçümü yok. Birlikte okuma sırasında “Çocuğunuz sayfayı okusun” adımı hızı ölçer.</EmptyState>}
            <p className="muted small">{p.notice}</p>
          </>
        )}
      </AsyncView>
    </section>
  );
}
