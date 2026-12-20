// Student homework: the class's homework posts, "Bitirdim" (optional photo) marks one done and earns a star.
// The API never sends the answer key or book questions to students (server/index.js, student/posts); nothing here reads them.
import { useEffect, useId, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CircleCheck, Paperclip } from 'lucide-react';
import { api, ApiError } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { Ok, StudentDoneBody, StudentPost } from '@/api/types';
import { AsyncView, Button, EmptyState, FormError, LoadMore, Meta, PageHeader, PhotoInput, Pill } from '@/components';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { useMe } from '@/auth/session';
import { usePaged } from '@/hooks/usePaged';
import { fmtDate, isImageFile, uploadUrl } from '@/lib/format';
import css from './Student.module.css';

function HomeworkCard({ post, cardRef }: { post: StudentPost; cardRef: (el: HTMLElement | null) => void }) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const hid = useId();
  const [photo, setPhoto] = useState<string | null>(null);
  const [justDone, setJustDone] = useState(false);
  const doneRef = useRef<HTMLParagraphElement>(null);

  const m = useMutation({
    mutationFn: () => api<Ok>(`/student/posts/${post.id}/done`, { body: (photo ? { file: photo } : {}) satisfies StudentDoneBody }),
    onSuccess: async () => {
      announce('Harika! Bir yıldız kazandın.');
      setJustDone(true);
      await Promise.all([qc.invalidateQueries({ queryKey: qk.student.posts }), qc.invalidateQueries({ queryKey: qk.student.stars })]);
    },
    // Already handed in (another device): show the real state instead of an error.
    onError: e => { if (e instanceof ApiError && e.status === 409) void qc.invalidateQueries({ queryKey: qk.student.posts }); },
  });

  const done = !!post.done;
  useEffect(() => { if (done && justDone) doneRef.current?.focus(); }, [done, justDone]);

  return (
    <article className={`card ${css.hw} ${done ? 'success' : ''}`} ref={cardRef} aria-labelledby={hid}>
      <div className="card-head">
        <span className="card-icon" aria-hidden="true">{done ? <CircleCheck /> : <BookOpen />}</span>
        <div>
          <h2 id={hid}>{post.title}</h2>
          <Meta>
            {post.due && <Pill>Teslim: {fmtDate(post.due)}</Pill>}
            {done && <Pill tone="ok">Teslim ettin</Pill>}
          </Meta>
        </div>
      </div>
      <p className="pre">{post.body}</p>
      {post.file && (isImageFile(post.file)
        ? <img className="photo-preview" src={uploadUrl(post.file)} alt="Ödev kâğıdı" />
        : <p><a href={uploadUrl(post.file)} target="_blank" rel="noreferrer"><Paperclip aria-hidden="true" /> Ödev kâğıdını aç</a></p>)}
      {done ? (
        <p className={css.done} tabIndex={-1} ref={doneRef}><span aria-hidden="true">⭐ </span>Aferin! Ödevi teslim ettin.</p>
      ) : (
        <form noValidate onSubmit={e => { e.preventDefault(); m.mutate(); }}>
          <PhotoInput label="Ödevinin fotoğrafı" hint="İsteğe bağlı." accept="image/*" capture="environment" onChange={setPhoto} />
          <FormError message={m.error?.message} />
          <Button type="submit" size="lg" block loading={m.isPending} icon={<span aria-hidden="true">✅</span>}>Bitirdim!</Button>
        </form>
      )}
    </article>
  );
}

export default function StudentHomework() {
  const me = useMe('student');
  const p = usePaged<StudentPost>({ key: qk.student.posts, path: '/student/posts', limit: 10 });
  return (
    <>
      <PageHeader title="Ödevlerim" lead={`Merhaba ${me.student.name}! Ödevini bitirince “Bitirdim” de, yıldız kazan.`} />
      <AsyncView query={p.query}>
        {() => p.items.length ? (
          <>
            <div className="grid">{p.items.map(x => <HomeworkCard key={x.id} post={x} cardRef={p.focusRef(x.id)} />)}</div>
            <LoadMore paged={p} />
          </>
        ) : <EmptyState icon={<span aria-hidden="true">🎉</span>}>Ödevin yok!</EmptyState>}
      </AsyncView>
    </>
  );
}
