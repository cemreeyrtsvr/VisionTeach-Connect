// Homework and announcements of the selected child (GET /parent/posts, paged, newest first; events live in Takvim).
// Every card: listen, check together, Braille, photo-based answer key, simplify (easy mode), "Bunu okuyamadım".
import { lazy, Suspense, useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, BookOpen, CalendarDays, CircleCheck, CircleHelp, Clock, Headphones, Sparkles, Camera } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { ParentPost, SimplifyResponse } from '@/api/types';
import { AsyncView, Button, ButtonLink, Card, EmptyState, FormError, LoadMore, Loading, Meta, PageHeader, Pill, ReadAloud, Select } from '@/components';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { useSession } from '@/auth/session';
import { usePaged } from '@/hooks/usePaged';
import { fmtDate, isImageFile, KIND_LABEL, uploadUrl } from '@/lib/format';
import { PATHS, to } from '@/routes/paths';
import { BrailleMenu } from './BrailleMenu';
import { useUnreadable } from './parentActions';
import css from './Homework.module.css';

const KeyPhotoForm = lazy(() => import('./KeyPhotoForm'));

const FILTERS = [
  { value: 'all', label: 'Hepsi' },
  { value: 'homework', label: 'Ödevler' },
  { value: 'announcement', label: 'Duyurular' },
  { value: 'open', label: 'Teslim edilmeyen ödevler' },
];
const matches = (p: ParentPost, f: string) =>
  f === 'all' || (f === 'open' ? p.kind === 'homework' && !p.done : p.kind === f);

export default function ParentHomework() {
  const p = usePaged<ParentPost>({ key: qk.parent.posts, path: '/parent/posts', limit: 20 });
  const [filter, setFilter] = useState('all');
  const shown = p.items.filter(x => matches(x, filter));
  return (
    <>
      <PageHeader title="Ödevler ve duyurular" lead="Dinleyin, çocuğunuzla kontrol edin, gerekirse öğretmene sorun. Toplantı ve geziler Takvim’de." />
      <AsyncView query={p.query}>
        {() => (
          <>
            {p.items.length > 0 && (
              <>
                <Select label="Göster" value={filter} options={FILTERS} onChange={e => setFilter(e.target.value)} />
                <p className="small muted" role="status">{shown.length} kayıt gösteriliyor.</p>
              </>
            )}
            {!p.items.length
              ? <EmptyState icon={<BookOpen />}>Henüz bir şey paylaşılmadı.</EmptyState>
              : !shown.length
                ? <EmptyState icon={<BookOpen />}>{p.hasMore ? 'Yüklenen kayıtlar arasında bu türden yok. Daha fazla göstermeyi deneyin.' : 'Bu türden kayıt yok.'}</EmptyState>
                : <div className={css.cards}>{shown.map(x => <PostCard key={x.id} post={x} focusRef={p.focusRef(x.id)} />)}</div>}
            <LoadMore paged={p} />
          </>
        )}
      </AsyncView>
    </>
  );
}

function PostCard({ post: x, focusRef }: { post: ParentPost; focusRef: (el: HTMLElement | null) => void }) {
  const { isEasy } = useSession();
  const announce = useAnnounce();
  const qc = useQueryClient();
  const [keyOpen, setKeyOpen] = useState(false);
  const keyId = useId();
  const unreadable = useUnreadable();
  const simplify = useMutation({
    mutationFn: () => api<SimplifyResponse>(`/parent/posts/${x.id}/simplify`, { body: {} }),
    onSuccess: () => { announce('Sade anlatım hazır.'); return qc.invalidateQueries({ queryKey: qk.parent.posts }); },
  });
  const text = isEasy && x.simple ? x.simple : x.body;
  const homework = x.kind === 'homework';
  return (
    <Card as="article" title={<span ref={focusRef}>{x.title}</span>} icon={homework ? <BookOpen /> : <Bell />}>
      <Meta>
        {homework && (x.done
          ? <Pill tone="ok"><CircleCheck aria-hidden="true" />Teslim edildi</Pill>
          : <Pill tone="warn"><Clock aria-hidden="true" />Teslim edilmedi</Pill>)}
        <Pill tone="info">{KIND_LABEL[x.kind]}</Pill>
        {x.due && <Pill><CalendarDays aria-hidden="true" />Teslim: {fmtDate(x.due)}</Pill>}
        {x.qn > 0 && <Pill>{x.answered} / {x.qn} soru kontrol edildi</Pill>}
        {isEasy && x.simple && <Pill tone="info">Sade anlatım</Pill>}
      </Meta>
      {text && <ReadAloud text={text} className="pre" />}
      {x.file && (
        <div className={css.file}>
          {isImageFile(x.file) && <img src={uploadUrl(x.file)} alt={`Ödev eki fotoğrafı: ${x.title}`} loading="lazy" />}
          <a className="btn ghost" href={uploadUrl(x.file)} target="_blank" rel="noreferrer">Eki aç<span className="sr-only"> ({x.title}, yeni sekmede açılır)</span></a>
        </div>
      )}
      <div className="actions">
        {homework && <ButtonLink to={to(PATHS.parentCheck, { id: x.id })} icon={<Headphones aria-hidden="true" />}>Ödevi kontrol et</ButtonLink>}
        {homework && x.qn === 0 && (
          <Button variant="secondary" icon={<Camera aria-hidden="true" />} aria-expanded={keyOpen} aria-controls={keyId} onClick={() => setKeyOpen(o => !o)}>
            Fotoğrafla soruları hazırla
          </Button>
        )}
        <BrailleMenu postId={x.id} title={x.title} />
        {isEasy && !x.simple && x.body && (
          <Button variant="secondary" icon={<Sparkles aria-hidden="true" />} loading={simplify.isPending}
            onClick={() => { announce('Yapay zekâ sadeleştiriyor, birkaç saniye sürebilir…'); simplify.mutate(); }}>Sadeleştir</Button>
        )}
        <Button variant="ghost" icon={<CircleHelp aria-hidden="true" />} loading={unreadable.isPending} onClick={() => unreadable.mutate(x.id)}>Bunu okuyamadım</Button>
      </div>
      <FormError message={simplify.error?.message} />
      {keyOpen && (
        <div id={keyId} className={css.key}>
          <Suspense fallback={<Loading />}><KeyPhotoForm postId={x.id} /></Suspense>
        </div>
      )}
    </Card>
  );
}
