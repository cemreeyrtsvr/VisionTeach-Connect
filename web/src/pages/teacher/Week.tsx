// Weekly topic: the AI suggests 3 home activities, the teacher edits and APPROVES. Nothing reaches parents before approval.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { Activity, NewWeekBody, Ok, TeacherWeek, UpdateWeekBody } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { AsyncView, Button, Callout, Card, ConfirmDialog, FormError, PageHeader, Pill, TextArea, TextInput } from '@/components';
import type { FieldErrorLink } from '@/components/FormError';
import { NeedClass, useHasClass } from './NeedClass';
import s from './Week.module.css';

export default function TeacherWeekPage() {
  const hasClass = useHasClass();
  const q = useQuery({ queryKey: qk.teacher.week, enabled: hasClass, queryFn: ({ signal }) => api<TeacherWeek>('/teacher/week', { signal }) });
  const [focusId, setFocusId] = useState<number | null>(null);
  return (
    <>
      <PageHeader title="Haftanın konusu" lead="Görme ve uzun okuma gerektirmeyen ev etkinlikleri önerilir. Siz onaylamadan velilere gitmez." />
      {hasClass ? (
        <AsyncView query={q}>
          {w => (
            <>
              <Suggest week={w} onNew={setFocusId} />
              {w && <Editor key={w.id} week={w} focus={focusId === w.id} />}
            </>
          )}
        </AsyncView>
      ) : <NeedClass />}
    </>
  );
}

function Suggest({ week, onNew }: { week: TeacherWeek; onNew: (id: number) => void }) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const [subject, setSubject] = useState(week?.subject ?? '');
  const [topic, setTopic] = useState('');
  const [errs, setErrs] = useState<FieldErrorLink[]>([]);
  const m = useMutation({
    mutationFn: () => api<Ok>('/teacher/week', { body: { subject: subject.trim(), topic: topic.trim() } satisfies NewWeekBody }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: qk.teacher.week });
      const w = qc.getQueryData<TeacherWeek>(qk.teacher.week);
      if (w) onNew(w.id);
      setTopic('');
      announce('Öneriler hazır. İnceleyip onaylayın.');
    },
  });
  const err = (id: string) => errs.find(e => e.id === id)?.message;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const list = [
      { id: 'wk-subject', message: subject.trim() ? '' : 'Dersi yazın. Örnek: Matematik' },
      { id: 'wk-topic', message: topic.trim() ? '' : 'Konuyu yazın. Örnek: Kesirler' },
    ].filter(x => x.message);
    setErrs(list);
    if (list[0]) { document.getElementById(list[0].id)?.focus(); return; }
    announce('Yapay zekâ inceliyor, birkaç saniye sürebilir…');
    m.mutate();
  };
  return (
    <Card title="Etkinlik önerisi al" icon={<Sparkles />}>
      <form onSubmit={submit} noValidate>
        <FormError fields={errs.length > 1 ? errs : undefined} />
        <div className={s.form2}>
          <TextInput id="wk-subject" label="Ders" name="subject" autoComplete="off" required value={subject} error={err('wk-subject')} onChange={e => setSubject(e.currentTarget.value)} />
          <TextInput id="wk-topic" label="Konu" name="topic" autoComplete="off" required value={topic} error={err('wk-topic')} onChange={e => setTopic(e.currentTarget.value)} />
        </div>
        <p className="hint">Geçen haftanın veli notları (ör. “kesirlerde zorlandı”) dikkate alınır. Yeni öneri, siz onaylayana kadar velilere gitmez.</p>
        <FormError message={m.error?.message} />
        <Button type="submit" icon={<Sparkles aria-hidden="true" />} loading={m.isPending}>Etkinlik öner</Button>
      </form>
    </Card>
  );
}

const BLANK: Activity = { title: '', steps: '', materials: '' };

function Editor({ week, focus }: { week: NonNullable<TeacherWeek>; focus: boolean }) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const head = useRef<HTMLHeadingElement>(null);
  const [acts, setActs] = useState<Activity[]>(week.acts);
  const [errs, setErrs] = useState<FieldErrorLink[]>([]);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { if (focus) head.current?.focus(); }, [focus]);
  const approved = !!week.approved;
  const m = useMutation({
    mutationFn: (approve: boolean) => api<Ok>('/teacher/week/' + week.id, { method: 'PUT', body: { acts: acts.map(a => ({ title: a.title.trim(), steps: a.steps.trim(), materials: a.materials.trim() })), approved: approve } satisfies UpdateWeekBody }),
    onSuccess: async (_r, approve) => {
      await Promise.all([qc.invalidateQueries({ queryKey: qk.teacher.week }), qc.invalidateQueries({ queryKey: qk.teacher.summary })]);
      announce(!approve ? 'Taslak kaydedildi. Velilere gitmedi.' : approved ? 'Güncellendi.' : 'Onaylandı, velilere gönderildi.');
    },
  });
  const err = (id: string) => errs.find(e => e.id === id)?.message;
  const set = (i: number, k: keyof Activity, v: string) => setActs(acts.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  const validate = (needOne: boolean) => {
    const list = acts.flatMap((a, i) => (a.title.trim() ? [] : [{ id: `wa${i}-t`, message: `Etkinlik ${i + 1}: başlık yazın ya da etkinliği çıkarın.` }]));
    if (needOne && !acts.length) list.push({ id: 'wk-add', message: 'En az bir etkinlik olmalı.' });
    setErrs(list);
    if (list[0]) document.getElementById(list[0].id)?.focus();
    return !list[0];
  };
  const mutate = (approve: boolean) => m.mutateAsync(approve).then(() => undefined);
  return (
    <section aria-labelledby="wk-h">
      <div className={s.head}>
        <h2 id="wk-h" ref={head} tabIndex={-1}>{week.subject} · {week.topic}</h2>
        {approved ? <Pill tone="ok">Onaylandı</Pill> : <Pill tone="warn">Onay bekliyor</Pill>}
      </div>
      <p className="muted">{approved ? 'Veliler bu etkinlikleri görüyor. Değişiklik “Güncelle” ile hemen yansır.' : 'Henüz velilere gitmedi. Düzenleyin, sonra onaylayın.'}</p>
      <form noValidate onSubmit={e => {
        e.preventDefault();
        if (!validate(true)) return;
        if (approved) void mutate(true).catch(() => undefined); else setConfirm(true);
      }}>
        <FormError fields={errs.length > 1 ? errs : undefined} />
        <div className={s.acts}>
          {acts.map((a, i) => (
            <fieldset key={i} className={'card ' + s.act}>
              <legend>Etkinlik {i + 1}</legend>
              <TextInput id={`wa${i}-t`} label="Başlık" value={a.title} error={err(`wa${i}-t`)} onChange={e => set(i, 'title', e.currentTarget.value)} />
              <TextArea label="Adımlar" rows={5} value={a.steps} onChange={e => set(i, 'steps', e.currentTarget.value)} />
              <TextInput label="Malzeme" value={a.materials} onChange={e => set(i, 'materials', e.currentTarget.value)} />
              <Button variant="ghost" icon={<Trash2 aria-hidden="true" />} aria-label={`Etkinliği çıkar: Etkinlik ${i + 1}`}
                onClick={() => { setActs(acts.filter((_, j) => j !== i)); setErrs([]); announce(`Etkinlik ${i + 1} çıkarıldı.`); head.current?.focus(); }}>Etkinliği çıkar</Button>
            </fieldset>
          ))}
        </div>
        <Button id="wk-add" variant="secondary" icon={<Plus aria-hidden="true" />}
          onClick={() => { setActs([...acts, BLANK]); setTimeout(() => document.getElementById(`wa${acts.length}-t`)?.focus(), 0); }}>Etkinlik ekle</Button>
        {!acts.length && <Callout tone="info"><p>Etkinlik kalmadı. Ekleyin ya da yukarıdan yeni öneri alın.</p></Callout>}
        <FormError message={m.error?.message} />
        <div className="actions">
          {approved
            ? <Button type="submit" size="lg" icon={<Check aria-hidden="true" />} loading={m.isPending}>Güncelle</Button>
            : (
              <>
                <Button type="submit" size="lg" icon={<Check aria-hidden="true" />} loading={m.isPending}>Onayla ve velilere gönder</Button>
                <Button variant="secondary" icon={<Save aria-hidden="true" />} loading={m.isPending}
                  onClick={() => { if (validate(false)) void mutate(false).catch(() => undefined); }}>Taslağı kaydet</Button>
              </>
            )}
        </div>
      </form>
      <ConfirmDialog isOpen={confirm} onOpenChange={setConfirm} title="Velilere gönderilsin mi?" confirmLabel="Onayla ve gönder" loading={m.isPending}
        error={m.error?.message} onConfirm={() => mutate(true)}>
        <p>Onayladığınızda bu etkinlikler sınıftaki tüm velilerin “Birlikte” sayfasında görünür.</p>
      </ConfirmDialog>
    </section>
  );
}
