// One post: body, answer key editor (structured rows), re-generate, delete, and what families / students did.
import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, ListChecks, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { KeyItem, Ok, TeacherPost, UpdatePostBody, UpdatePostResponse } from '@/api/types';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { AsyncView, BackLink, Button, Callout, Card, ConfirmDialog, EmptyState, FormError, List, ListItem, PageHeader, Pill, ReadAloud, Switch, Table, TextArea } from '@/components';
import type { FieldErrorLink } from '@/components/FormError';
import { KIND_LABEL, fmtDate, fmtTime, isImageFile, uploadUrl } from '@/lib/format';
import { PATHS } from '@/routes/paths';
import { NeedClass, useHasClass } from './NeedClass';
import s from './PostDetail.module.css';
import r from './Row.module.css';

export default function TeacherPostDetail() {
  const { id = '' } = useParams();
  const hasClass = useHasClass();
  const q = useQuery({ queryKey: qk.teacher.post(id), enabled: hasClass, queryFn: ({ signal }) => api<TeacherPost>('/teacher/posts/' + id, { signal }) });
  return (
    <>
      <BackLink to={PATHS.teacherPosts}>Paylaşılanlar</BackLink>
      <PageHeader title={q.data?.title ?? 'Paylaşım'} eyebrow={q.data && KIND_LABEL[q.data.kind] + (q.data.due ? ' · ' + fmtDate(q.data.due) : '')} />
      {hasClass ? <AsyncView query={q}>{p => <Detail p={p} />}</AsyncView> : <NeedClass />}
    </>
  );
}

const clean = (rows: KeyItem[]) => rows.map(r => ({ q: r.q.trim(), a: r.a.trim(), hint: r.hint.trim() })).filter(r => r.q || r.a || r.hint);

function Detail({ p }: { p: TeacherPost }) {
  const warning = (useLocation().state as { warning?: string | null } | null)?.warning;
  const [del, setDel] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const announce = useAnnounce();
  const remove = useMutation({
    mutationFn: () => api<Ok>('/teacher/posts/' + p.id, { method: 'DELETE' }),
    onSuccess: async () => {
      qc.removeQueries({ queryKey: qk.teacher.post(p.id) });
      await Promise.all([qc.invalidateQueries({ queryKey: qk.teacher.posts }), qc.invalidateQueries({ queryKey: qk.teacher.summary })]);
      announce('Paylaşım silindi.');
      navigate(PATHS.teacherPosts);
    },
  });
  return (
    <>
      {warning && <Callout tone="warn" role="status"><p>{warning}</p></Callout>}
      <Card title="İçerik" icon={<FileText />}>
        {p.body ? <ReadAloud text={p.body} className="pre" /> : <p className="muted">Metin yok.</p>}
        {p.file && (isImageFile(p.file)
          ? <p><img className={s.attach} src={uploadUrl(p.file)} alt={p.title + ' eki'} /></p>
          : <p><a href={uploadUrl(p.file)} target="_blank" rel="noopener noreferrer"><ExternalLink aria-hidden="true" /> Eki aç (yeni sekmede)</a></p>)}
        {p.simple && <><h3>Sadeleştirilmiş metin</h3><p className="pre">{p.simple}</p><p className="hint">Bir veli “sadeleştir” dediğinde oluşur.</p></>}
      </Card>
      {p.kind === 'homework' && (
        <>
          <KeyEditor key={JSON.stringify([p.key, p.hint_only])} p={p} />
          <Checks p={p} />
        </>
      )}
      <div className={s.danger}>
        <Button variant="danger" icon={<Trash2 aria-hidden="true" />} onClick={() => setDel(true)}>Paylaşımı sil</Button>
      </div>
      <ConfirmDialog isOpen={del} onOpenChange={setDel} tone="danger" title="Paylaşım silinsin mi?" confirmLabel="Sil" error={remove.error?.message}
        loading={remove.isPending} onConfirm={() => remove.mutateAsync().then(() => undefined)}>
        <p>“{p.title}” ve ona ait teslimler ile kontrol kayıtları silinir. Bu geri alınamaz.</p>
      </ConfirmDialog>
    </>
  );
}

function KeyEditor({ p }: { p: TeacherPost }) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const [rows, setRows] = useState<KeyItem[]>(p.key.length ? p.key : [{ q: '', a: '', hint: '' }]);
  const [hintOnly, setHintOnly] = useState(!!p.hint_only);
  const [errs, setErrs] = useState<FieldErrorLink[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [regen, setRegen] = useState(false);
  const done = async (msg: string) => {
    await Promise.all([qc.invalidateQueries({ queryKey: qk.teacher.post(p.id) }), qc.invalidateQueries({ queryKey: qk.teacher.posts }), qc.invalidateQueries({ queryKey: qk.teacher.summary })]);
    announce(msg);
  };
  const save = useMutation({
    mutationFn: (body: UpdatePostBody) => api<UpdatePostResponse>('/teacher/posts/' + p.id, { method: 'PUT', body }),
    onSuccess: r => done(r.reset ? 'Kaydedildi. Ailelerin kontrolleri sıfırlandı.' : 'Kaydedildi.'),
  });
  const regenerate = useMutation({
    mutationFn: () => { announce('Yapay zekâ inceliyor, birkaç saniye sürebilir…'); return api<Ok>('/teacher/posts/' + p.id + '/key', { body: {} }); },
    onSuccess: () => done('Anahtar yeniden oluşturuldu. Ailelerin kontrolleri sıfırlandı.'),
  });

  const keyChanged = JSON.stringify(clean(rows)) !== JSON.stringify(clean(p.key));
  const hintChanged = hintOnly !== !!p.hint_only;
  const err = (id: string) => errs.find(e => e.id === id)?.message;

  const doSave = () => {
    const body: UpdatePostBody = {};
    if (keyChanged) body.key = clean(rows);
    if (hintChanged) body.hint_only = hintOnly;
    return save.mutateAsync(body);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const list: FieldErrorLink[] = [];
    rows.forEach((r, i) => {
      const filled = r.q.trim() || r.a.trim() || r.hint.trim();
      if (filled && !r.q.trim()) list.push({ id: `k${i}-q`, message: `Soru ${i + 1}: soruyu yazın.` });
      if (filled && !r.a.trim()) list.push({ id: `k${i}-a`, message: `Soru ${i + 1}: cevabı yazın.` });
    });
    setErrs(list);
    if (list[0]) { document.getElementById(list[0].id)?.focus(); return; }
    if (!keyChanged && !hintChanged) { announce('Değişiklik yok.'); return; }
    if (keyChanged && p.log.length) setConfirm(true);
    else void doSave().catch(() => undefined);
  };
  const set = (i: number, k: keyof KeyItem, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const canRegen = !!(p.body.trim() || p.file);

  return (
    <Card title="Cevap anahtarı" icon={<ListChecks />}>
      <p className="muted">Anahtar öğrenciye gitmez. Veli yalnızca kontrol ederken, soru soru açar.</p>
      <form onSubmit={submit} noValidate>
        <FormError fields={errs.length > 1 ? errs : undefined} />
        {rows.map((r, i) => (
          <fieldset key={i} className={s.row}>
            <legend>Soru {i + 1}</legend>
            <TextArea id={`k${i}-q`} label="Soru" rows={2} value={r.q} error={err(`k${i}-q`)} onChange={e => set(i, 'q', e.currentTarget.value)} />
            <TextArea id={`k${i}-a`} label="Cevap" rows={2} value={r.a} error={err(`k${i}-a`)} onChange={e => set(i, 'a', e.currentTarget.value)} />
            <TextArea id={`k${i}-h`} label="İpucu" hint="İsteğe bağlı. Cevabı söylemeden yönlendirsin." rows={2} value={r.hint} onChange={e => set(i, 'hint', e.currentTarget.value)} />
            <div className={s.rowActions}>
              <Button variant="ghost" icon={<Trash2 aria-hidden="true" />} aria-label={`Soruyu çıkar: Soru ${i + 1}`}
                onClick={() => { setRows(rows.filter((_, j) => j !== i)); announce(`Soru ${i + 1} çıkarıldı.`); }}>Çıkar</Button>
            </div>
          </fieldset>
        ))}
        <Button variant="secondary" icon={<Plus aria-hidden="true" />}
          onClick={() => { setRows([...rows, { q: '', a: '', hint: '' }]); setTimeout(() => document.getElementById(`k${rows.length}-q`)?.focus(), 0); }}>Soru ekle</Button>
        <div className="field" style={{ marginTop: '1rem' }}>
          <Switch isSelected={hintOnly} onChange={setHintOnly} label="Yalnızca ipucu modu" description="Veli doğru cevabı duymaz; “doğru mu” bilgisini ve ipucunu duyar." />
        </div>
        <p className="hint">Anahtar değişirse ailelerin evde kontrol kayıtları sıfırlanır.</p>
        <FormError message={save.error?.message ?? regenerate.error?.message} />
        <div className="actions">
          <Button type="submit" icon={<Save aria-hidden="true" />} loading={save.isPending}>Kaydet</Button>
          <Button variant="secondary" icon={<Sparkles aria-hidden="true" />} onClick={() => setRegen(true)}>Yeniden oluştur</Button>
        </div>
        {!canRegen && <p className="hint">Ödevde metin ya da dosya yok; anahtarı elle yazın.</p>}
      </form>
      <ConfirmDialog isOpen={confirm} onOpenChange={setConfirm} title="Anahtar değişsin mi?" confirmLabel="Kaydet ve sıfırla" loading={save.isPending}
        error={save.error?.message} onConfirm={() => doSave().then(() => undefined)}>
        <p>Anahtar değişirse ailelerin bu ödevdeki kontrolleri sıfırlanır. Aileler soruları yeniden açar.</p>
      </ConfirmDialog>
      <ConfirmDialog isOpen={regen} onOpenChange={setRegen} tone="danger" title="Anahtar yeniden oluşturulsun mu?" confirmLabel="Yeniden oluştur" loading={regenerate.isPending}
        error={regenerate.error?.message} onConfirm={() => regenerate.mutateAsync().then(() => undefined)}>
        <p>Şimdiki anahtar yapay zekânın yeni anahtarıyla değişir ve ailelerin kontrolleri sıfırlanır. Elle yaptığınız düzeltmeler gider.</p>
      </ConfirmDialog>
    </Card>
  );
}

function Checks({ p }: { p: TeacherPost }) {
  return (
    <>
      <section aria-labelledby="log-h">
        <h2 id="log-h">Evde kontrol</h2>
        <p className="muted">Ailelerin açtığı sorular ve çocukların cevapları.</p>
        {p.log.length ? (
          <Table label="Kontrol kayıtları">
            <thead><tr><th scope="col">Öğrenci</th><th scope="col">Soru</th><th scope="col">Çocuğun cevabı</th><th scope="col">Sonuç</th><th scope="col">Açıldı</th></tr></thead>
            <tbody>
              {p.log.map(l => (
                <tr key={l.name + l.qi}>
                  <th scope="row">{l.name}</th>
                  <td>{l.qi + 1}</td>
                  <td>{l.given}</td>
                  <td>{l.correct === 1 ? <Pill tone="ok">Doğru</Pill> : l.correct === 0 ? <Pill tone="bad">Yanlış</Pill> : <Pill>Belirsiz</Pill>}</td>
                  <td>{fmtTime(l.revealed)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState>Henüz kontrol eden aile yok.</EmptyState>}
      </section>
      <section aria-labelledby="sub-h">
        <h2 id="sub-h">Teslimler</h2>
        {p.submissions.length ? (
          <List>
            {p.submissions.map(x => (
              <ListItem key={x.name + x.done} title={x.name}
                sub={<>{fmtTime(x.done)}<span className={r.pills}>{x.file
                  ? <a className="btn ghost" href={uploadUrl(x.file)} target="_blank" rel="noopener noreferrer">Fotoğrafı aç<span className="sr-only"> ({x.name}, yeni sekmede)</span></a>
                  : <Pill tone="ok">Teslim edildi</Pill>}</span></>} />
            ))}
          </List>
        ) : <EmptyState>Henüz teslim yok.</EmptyState>}
      </section>
    </>
  );
}
