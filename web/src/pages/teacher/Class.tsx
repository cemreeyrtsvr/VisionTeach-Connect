// Teacher home: create the class, add students, hand out invite codes, see which parents have joined.
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Plus, Save, Share2, Users } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { ClassBody, Ok, StudentBody, StudentNoteBody, TeacherStudent } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { useMe, useSession } from '@/auth/session';
import { PATHS } from '@/routes/paths';
import { AsyncView, Button, Card, EmptyState, FormError, PageHeader, Pill, Meta, StatGrid, Stat, TextInput } from '@/components';
import s from './Class.module.css';

export default function TeacherClass() {
  const me = useMe('teacher');
  return me.class ? <ClassView name={me.class.name} /> : <CreateClass />;
}

function CreateClass() {
  const { refresh } = useSession();
  const announce = useAnnounce();
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const m = useMutation({
    mutationFn: () => api<Ok>('/teacher/class', { body: { name: name.trim() } satisfies ClassBody }),
    onSuccess: async () => { await refresh(); announce('Sınıf oluşturuldu. Şimdi öğrenci ekleyebilirsiniz.'); },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setErr('Sınıf adını yazın. Örnek: 3-A'); document.getElementById('class-name')?.focus(); return; }
    setErr('');
    m.mutate();
  };
  return (
    <div className="auth">
      <PageHeader title="Sınıfınızı oluşturun" lead="Önce sınıfınızı açın, sonra öğrencileri ekleyin." />
      <form className="card" onSubmit={submit} noValidate>
        <TextInput id="class-name" label="Sınıf adı" hint="Örnek: 3-A" name="name" autoComplete="off" required value={name} error={err}
          onChange={e => setName(e.currentTarget.value)} />
        <FormError message={m.error?.message} />
        <Button type="submit" size="lg" block loading={m.isPending}>Sınıfı oluştur</Button>
      </form>
    </div>
  );
}

const MODE_LABEL = { easy: 'Kolay okuma', voice: 'Sesli mod' } as const;

function ClassView({ name }: { name: string }) {
  const q = useQuery({ queryKey: qk.teacher.students, queryFn: ({ signal }) => api<TeacherStudent[]>('/teacher/students', { signal }) });
  return (
    <>
      <PageHeader title={'Sınıfım · ' + name} lead="Davet kodunu velisine iletin. Veli uygulamada kodu yazıp çocuğunu ekler." />
      <AsyncView query={q}>
        {list => {
          const joined = list.filter(x => x.parent).length;
          return (
            <>
              <StatGrid>
                <Stat value={list.length} label="Öğrenci" />
                <Stat value={`${joined}/${list.length}`} label="Katılan veli" meter={{ value: joined, max: list.length }} />
                <Stat value={list.filter(x => x.mode === 'voice').length} label="Sesli mod" />
                <Stat value={list.filter(x => x.mode === 'easy').length} label="Kolay okuma" />
              </StatGrid>
              <AddStudent />
              {list.length
                ? <ul className={s.students} aria-label="Öğrenciler">{list.map(x => <li key={x.id} className={s.student}><StudentCard st={x} /></li>)}</ul>
                : <EmptyState icon={<Users />}>Henüz öğrenci yok. Yukarıdan ilk öğrenciyi ekleyin.</EmptyState>}
            </>
          );
        }}
      </AsyncView>
    </>
  );
}

function AddStudent() {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const m = useMutation({
    mutationFn: (n: string) => api<Ok>('/teacher/students', { body: { name: n } satisfies StudentBody }),
    onSuccess: async (_r, n) => {
      setName('');
      await qc.invalidateQueries({ queryKey: qk.teacher.students });
      announce(n + ' eklendi.');
      document.getElementById('student-name')?.focus();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setErr('Öğrencinin adını yazın.'); document.getElementById('student-name')?.focus(); return; }
    setErr('');
    m.mutate(name.trim());
  };
  return (
    <Card title="Öğrenci ekle">
      <form onSubmit={submit} noValidate>
        <div className={s.add}>
          <TextInput id="student-name" label="Ad soyad" name="name" autoComplete="off" required value={name} error={err}
            onChange={e => setName(e.currentTarget.value)} />
          <Button type="submit" icon={<Plus aria-hidden="true" />} loading={m.isPending}>Öğrenciyi ekle</Button>
        </div>
        <FormError message={m.error?.message} />
      </form>
    </Card>
  );
}

function StudentCard({ st }: { st: TeacherStudent }) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const [note, setNote] = useState(st.note);
  const m = useMutation({
    mutationFn: () => api<Ok>('/teacher/students/' + st.id, { method: 'PUT', body: { note } satisfies StudentNoteBody }),
    onSuccess: async () => { await qc.invalidateQueries({ queryKey: qk.teacher.students }); announce(st.name + ' için not kaydedildi.'); },
  });
  const copy = async () => {
    try { await navigator.clipboard.writeText(st.invite); announce('Davet kodu kopyalandı.'); }
    catch { announce('Kopyalanamadı. Kodu elle yazın: ' + st.invite.split('').join(' ')); }
  };
  const share = async () => {
    const url = window.location.origin + PATHS.parentLogin;
    const text = `Merhaba! ${st.name} için VisionTeach Connect davet kodu: ${st.invite}\nUygulamaya girip bu kodu yazarak çocuğunuzu ekleyebilirsiniz: ${url}`;
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'VisionTeach Connect davet kodu', text }); announce('Davet kodu paylaşıldı.'); return; }
      catch (e) { if (e instanceof DOMException && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); announce('Paylaşım bu cihazda desteklenmiyor. Davet mesajı kopyalandı, istediğiniz yere yapıştırabilirsiniz.'); }
    catch { announce('Paylaşılamadı. Kodu elle iletin: ' + st.invite.split('').join(' ')); }
  };
  return (
    <Card as="div" level={3}>
      <div className={s.name}>
        <span className={s.avatar} aria-hidden="true">{st.avatar}</span>
        <h3>{st.name}</h3>
      </div>
      <Meta>
        {st.parent ? <Pill tone="ok">Veli katıldı: {st.parent}</Pill> : <Pill tone="warn">Veli katılmadı</Pill>}
        {st.parent && <Pill tone="info">{st.mode ? MODE_LABEL[st.mode] : 'Mod seçmedi'}</Pill>}
      </Meta>
      <div className={s.invite}>
        <span>Davet kodu:</span>
        <code className={s.code} aria-label={'Davet kodu ' + st.invite.split('').join(' ')}>{st.invite}</code>
        <Button variant="ghost" icon={<Copy aria-hidden="true" />} onClick={() => void copy()} aria-label={`${st.name} davet kodunu kopyala`}>Kopyala</Button>
        <Button variant="ghost" icon={<Share2 aria-hidden="true" />} onClick={() => void share()} aria-label={`${st.name} davet kodunu paylaş`}>Paylaş</Button>
      </div>
      <form noValidate onSubmit={e => { e.preventDefault(); m.mutate(); }}>
        <div className={s.noteRow}>
          <TextInput label={st.name + ' için veliye not'} hint="Veli bu notu görür." name="note" autoComplete="off" value={note} onChange={e => setNote(e.currentTarget.value)} />
          <Button type="submit" variant="secondary" icon={<Save aria-hidden="true" />} loading={m.isPending} aria-label={`${st.name} notunu kaydet`}>Kaydet</Button>
        </div>
        <FormError message={m.error?.message} />
      </form>
    </Card>
  );
}
