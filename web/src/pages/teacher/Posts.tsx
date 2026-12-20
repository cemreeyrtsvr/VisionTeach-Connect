// Share homework / announcement / calendar event. Homework gets an AI answer key (the teacher reviews it on the detail page).
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BookOpen, CalendarDays, Megaphone, PenLine, Send } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { NewPostBody, NewPostResponse, PostKind, TeacherPostBrief } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { usePaged } from '@/hooks/usePaged';
import { AsyncView, Button, Card, Checkbox, EmptyState, FormError, List, ListItem, LoadMore, PageHeader, PhotoInput, Pill, Select, TextArea, TextInput } from '@/components';
import type { FieldErrorLink } from '@/components/FormError';
import { KIND_LABEL, fmtDate } from '@/lib/format';
import { PATHS, to } from '@/routes/paths';
import { NeedClass, useHasClass } from './NeedClass';
import r from './Row.module.css';

const KIND_ICON = { homework: <BookOpen />, announcement: <Megaphone />, event: <CalendarDays /> } as const;
const KIND_OPTIONS = [
  { value: 'homework', label: 'Ödev' },
  { value: 'announcement', label: 'Duyuru' },
  { value: 'event', label: 'Etkinlik (toplantı, gezi)' },
];

export default function TeacherPosts() {
  const hasClass = useHasClass();
  return (
    <>
      <PageHeader title="Paylaş" lead="Ödev, duyuru ya da etkinlik paylaşın. Ödevde soru ve cevap anahtarı yapay zekâ ile çıkarılır; siz düzeltebilirsiniz. Anahtar öğrenciye gitmez." />
      {hasClass ? <div className="split"><NewPost /><PostList /></div> : <NeedClass />}
    </>
  );
}

function NewPost() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const announce = useAnnounce();
  const [kind, setKind] = useState<PostKind>('homework');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [due, setDue] = useState('');
  const [file, setFile] = useState<string | null>(null);
  const [hintOnly, setHintOnly] = useState(false);
  const [errs, setErrs] = useState<FieldErrorLink[]>([]);
  const m = useMutation({
    mutationFn: () => {
      const b: NewPostBody = { kind, title: title.trim(), body: body.trim() || undefined, due: due || undefined, file: file ?? undefined };
      if (kind === 'homework') b.hint_only = hintOnly;
      return api<NewPostResponse>('/teacher/posts', { body: b });
    },
    onSuccess: async r => {
      await qc.invalidateQueries({ queryKey: qk.teacher.posts });
      await qc.invalidateQueries({ queryKey: qk.teacher.summary });
      announce('Paylaşıldı.');
      navigate(to(PATHS.teacherPost, { id: r.id }), { state: { warning: r.warning ?? null } });
    },
  });
  const err = (id: string) => errs.find(e => e.id === id)?.message;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const list = [
      { id: 'np-title', message: title.trim() ? '' : 'Başlık yazın.' },
      { id: 'np-due', message: kind === 'event' && !due ? 'Etkinlik için bir tarih seçin. Takvimde bu tarihte görünür.' : '' },
      { id: 'np-body', message: kind !== 'event' && !body.trim() && !file ? 'Metin yazın ya da fotoğraf ekleyin.' : '' },
    ].filter(x => x.message);
    setErrs(list);
    if (list[0]) { document.getElementById(list[0].id)?.focus(); return; }
    if (kind === 'homework' && (body.trim() || file)) announce('Yapay zekâ inceliyor, birkaç saniye sürebilir…');
    m.mutate();
  };
  return (
    <Card title="Yeni paylaşım" icon={<PenLine />}>
      <form onSubmit={submit} noValidate>
        <FormError fields={errs.length > 1 ? errs : undefined} />
        <Select id="np-kind" label="Tür" name="kind" value={kind} options={KIND_OPTIONS}
          onChange={e => { setKind(e.currentTarget.value as PostKind); setErrs([]); }} />
        <TextInput id="np-title" label="Başlık" name="title" autoComplete="off" required value={title} error={err('np-title')}
          onChange={e => setTitle(e.currentTarget.value)} />
        <TextInput id="np-due" label={kind === 'homework' ? 'Teslim tarihi' : kind === 'event' ? 'Etkinlik tarihi' : 'Tarih'} type="date" name="due"
          required={kind === 'event'} hint={kind === 'event' ? 'Takvimde bu tarihte görünür.' : 'İsteğe bağlı.'} value={due} error={err('np-due')}
          onChange={e => setDue(e.currentTarget.value)} />
        <TextArea id="np-body" label="Metin" name="body" rows={5} value={body} error={err('np-body')}
          hint={kind === 'homework' ? 'Sorular ya da açıklama. Fotoğraf eklerseniz boş kalabilir.' : kind === 'event' ? 'İsteğe bağlı.' : 'Fotoğraf eklerseniz boş kalabilir.'}
          onChange={e => setBody(e.currentTarget.value)} />
        <PhotoInput label="Fotoğraf ya da PDF" hint="İsteğe bağlı." name="file" onChange={setFile} />
        {kind === 'homework' && (
          <div className="field">
            <Checkbox name="hint_only" isSelected={hintOnly} onChange={setHintOnly} label="Yalnızca ipucu modu"
              description="Veli doğru cevabı değil, “doğru mu” bilgisini ve ipucunu duyar." />
          </div>
        )}
        <FormError message={m.error?.message} />
        <Button type="submit" size="lg" block icon={<Send aria-hidden="true" />} loading={m.isPending}>Paylaş</Button>
      </form>
    </Card>
  );
}

function PostList() {
  const p = usePaged<TeacherPostBrief>({ key: qk.teacher.posts, path: '/teacher/posts', limit: 20 });
  return (
    <section aria-labelledby="posts-h">
      <h2 id="posts-h">Paylaşılanlar</h2>
      <AsyncView query={p.query}>
        {() => p.items.length ? (
          <>
            <List>
              {p.items.map(x => (
                <ListItem key={x.id} ref={p.focusRef(x.id)} to={to(PATHS.teacherPost, { id: x.id })} icon={KIND_ICON[x.kind]} title={x.title}
                  sub={<>
                    {[KIND_LABEL[x.kind], x.due && (x.kind === 'event' ? fmtDate(x.due) : 'Teslim ' + fmtDate(x.due))].filter(Boolean).join(' · ')}
                    {x.kind === 'homework' && <span className={r.pills}><Pill tone={x.done ? 'ok' : 'neutral'}>{x.qn} soru · {x.done} teslim</Pill></span>}
                  </>} />
              ))}
            </List>
            <LoadMore paged={p} />
          </>
        ) : <EmptyState icon={<PenLine />}>Henüz paylaşım yok. İlkini yukarıdan oluşturun.</EmptyState>}
      </AsyncView>
    </section>
  );
}
