// One conversation with a student's parent: read (marks as seen), listen to voice messages, reply by text or voice.
import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { Message, MessageBody, Ok, TeacherStudent } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { usePaged } from '@/hooks/usePaged';
import { AsyncView, AudioPlayer, AudioRecorder, BackLink, Button, Card, EmptyState, FormError, LoadMore, MicButton, PageHeader, Pill, TextArea } from '@/components';
import { fmtTime, uploadUrl } from '@/lib/format';
import { PATHS } from '@/routes/paths';
import { NeedClass, useHasClass } from './NeedClass';
import { KIND_BADGE } from './Threads';
import s from './Thread.module.css';

export default function TeacherThread() {
  const { studentId = '' } = useParams();
  const hasClass = useHasClass();
  const students = useQuery({ queryKey: qk.teacher.students, enabled: hasClass, queryFn: ({ signal }) => api<TeacherStudent[]>('/teacher/students', { signal }) });
  const name = students.data?.find(x => String(x.id) === studentId)?.name;
  return (
    <div className="narrow">
      <BackLink to={PATHS.teacherThreads}>Mesajlar</BackLink>
      <PageHeader title={name ? name + ' velisi' : 'Veli mesajları'} />
      {hasClass ? <Chat studentId={studentId} /> : <NeedClass />}
    </div>
  );
}

function Chat({ studentId }: { studentId: string }) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const p = usePaged<Message>({ key: qk.teacher.messages(studentId), path: '/teacher/messages/' + studentId, limit: 30, reverse: true });
  const [body, setBody] = useState('');
  const [audio, setAudio] = useState<string | null>(null);
  const [err, setErr] = useState('');
  // Opening the thread marks parent messages as seen on the server: refresh the counters.
  const loaded = p.query.isSuccess;
  useEffect(() => {
    if (loaded) void Promise.all([qc.invalidateQueries({ queryKey: qk.teacher.threads }), qc.invalidateQueries({ queryKey: qk.teacher.summary })]);
  }, [loaded, qc]);
  const send = useMutation({
    mutationFn: () => api<Ok>('/teacher/messages/' + studentId, { body: { body: body.trim() || undefined, audio: audio ?? undefined } satisfies MessageBody }),
    onSuccess: async () => {
      setBody(''); setAudio(null);
      await Promise.all([qc.invalidateQueries({ queryKey: qk.teacher.messages(studentId) }), qc.invalidateQueries({ queryKey: qk.teacher.threads }), qc.invalidateQueries({ queryKey: qk.teacher.summary })]);
      announce('Mesaj gönderildi.');
      document.getElementById('reply-body')?.focus();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim() && !audio) { setErr('Mesaj yazın ya da ses kaydedin.'); document.getElementById('reply-body')?.focus(); return; }
    setErr('');
    send.mutate();
  };
  return (
    <>
      <AsyncView query={p.query}>
        {() => (
          <>
            <LoadMore paged={p} label="Önceki mesajları göster" />
            {p.items.length ? (
              <ol className={s.log} aria-label="Mesajlar">
                {p.items.map(m => {
                  const mine = m.from_role === 'teacher', badge = KIND_BADGE[m.kind];
                  return (
                    <li key={m.id} ref={p.focusRef(m.id)} className={`${s.msg} ${mine ? s.mine : s.theirs}`}>
                      <div className={s.who}>
                        <strong>{mine ? 'Siz' : 'Veli'}</strong><span>{fmtTime(m.created)}</span>
                        {badge && <Pill tone="info">{badge.label}</Pill>}
                        {mine && m.seen && <Pill tone="ok">Okundu</Pill>}
                      </div>
                      {m.body && <p className={s.body}>{m.body}</p>}
                      {m.audio && <AudioPlayer src={uploadUrl(m.audio)} label={`Sesli mesajı dinle (${mine ? 'siz' : 'veli'}, ${fmtTime(m.created)})`} />}
                    </li>
                  );
                })}
              </ol>
            ) : <EmptyState>Henüz mesaj yok. İlk mesajı siz yazın.</EmptyState>}
          </>
        )}
      </AsyncView>
      <Card title="Cevap yaz">
        <form onSubmit={submit} noValidate>
          <TextArea id="reply-body" label="Mesajınız" name="body" rows={3} value={body} error={err} onChange={e => setBody(e.currentTarget.value)}
            hint="Okunamayan bir belge için metnini buraya yazın ya da sesli okuyun."
            addon={<MicButton targetId="reply-body" onText={t => setBody(b => (b ? b + ' ' : '') + t)} />} />
          <div className="field"><AudioRecorder value={audio} onChange={setAudio} /></div>
          <FormError message={send.error?.message} />
          <Button type="submit" size="lg" block icon={<Send aria-hidden="true" />} loading={send.isPending}>Cevabı gönder</Button>
        </form>
      </Card>
    </>
  );
}
