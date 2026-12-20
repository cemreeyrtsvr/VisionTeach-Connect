// "Kulaklıktaki fısıltı": the parent goes question by question. The child's answer is stored first (typed or by
// microphone), then the server opens the question ONCE and returns the correct answer (or only a hint).
// Voice mode: the answer goes to the parent's ear only (useWhisper) and never to the screen or any cache.
// Easy-reading mode: it is also shown on screen. A second request for the same question gives 409.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleCheck, CircleHelp, Sparkles, Volume2 } from 'lucide-react';
import { api, ApiError } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { CheckResult, CheckState, SimplifyResponse } from '@/api/types';
import { AsyncView, BackLink, Button, ButtonLink, Callout, Card, FormError, List, ListItem, Meter, MicButton, PageHeader, Pill, ReadAloud, TextInput } from '@/components';
import { HEADPHONES_HINT, useAnnounce, useWhisper } from '@/a11y/VoiceProvider';
import { useSession } from '@/auth/session';
import { speechPrefs } from '@/a11y/speech';
import { PATHS } from '@/routes/paths';
import KeyPhotoForm from './KeyPhotoForm';
import { useUnreadable } from './parentActions';
import css from './Check.module.css';

/** What the parent hears (and, in easy mode, sees) after a question is opened. */
export const resultText = (r: CheckResult) => {
  if (r.answer !== undefined) {
    const verdict = r.correct === true ? 'Doğru! ' : r.correct === false ? 'Doğru değil. ' : 'Kontrol edilemedi. ';
    return `${verdict}Doğru cevap: ${r.answer}`;
  }
  return r.correct ? 'Doğru!' : `${r.correct === false ? 'Doğru değil.' : 'Kontrol edilemedi.'} İpucu: ${r.hint || 'yok'}`;
};

type Last = { i: number; text: string | null };
const HAS_TEXT = /[\p{L}\p{N}]/u; // same rule as the server: an answer needs a letter or digit

export default function ParentCheck() {
  const { id: raw } = useParams();
  const id = Number(raw);
  const { isEasy } = useSession();
  const announce = useAnnounce();
  const { whisper, repeat } = useWhisper();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: qk.parent.check(id), queryFn: ({ signal }) => api<CheckState>(`/parent/posts/${id}/check`, { signal }) });

  const [given, setGiven] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [last, setLast] = useState<Last | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [simple, setSimple] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const head = useRef<HTMLHeadingElement>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // After a question was opened, focus moves to the next question (or the "done" heading).
  useEffect(() => { if (step > 0) head.current?.focus(); }, [step]);

  const refresh = () => Promise.all([
    qc.invalidateQueries({ queryKey: qk.parent.check(id) }),
    qc.invalidateQueries({ queryKey: qk.parent.posts }),
    qc.invalidateQueries({ queryKey: qk.parent.today }),
  ]);

  const open = useMutation({
    gcTime: 0, // the result must not linger in the mutation cache
    mutationFn: async ({ i, answer }: { i: number; answer: string }) => {
      const r = await api<CheckResult>(`/parent/posts/${id}/check/${i}`, { body: { given: answer } });
      const text = resultText(r);
      // The question is now opened (locked) on the server: schedule the whisper before anything else can fail.
      // A moment after the focus move, so the screen reader does not cut the whisper off.
      // Easy mode shows the answer on screen; there it is only spoken when the app voice is on.
      if (!isEasy || speechPrefs.tts) timer.current = window.setTimeout(() => whisper(text), 600);
      await refresh().catch(() => undefined); // a failed refetch must not hide the answer or skip the next step
      return { i, text: isEasy ? text : null };
    },
    onSuccess: r => { setLast(r); setNotice(null); setGiven(''); setStep(s => s + 1); },
    onError: async e => {
      if (!(e instanceof ApiError && e.status === 409)) return;
      setLast(null);
      setNotice('Bu soru zaten açılmıştı, cevabı bir daha gösterilemez. Sıradaki soruya geçtik.');
      setGiven('');
      await refresh();
      setStep(s => s + 1);
    },
  });
  const simplify = useMutation({
    mutationFn: () => api<SimplifyResponse>(`/parent/posts/${id}/simplify`, { body: {} }),
    onSuccess: r => { setSimple(r.simple); announce('Sade anlatım hazır.'); },
  });
  const unreadable = useUnreadable();

  const submit = (e: FormEvent, i: number) => {
    e.preventDefault();
    if (!HAS_TEXT.test(given)) {
      setFieldError('Önce çocuğun cevabını yazın ya da söyleyerek kaydedin.');
      document.getElementById('given')?.focus();
      return;
    }
    setFieldError(null);
    announce(isEasy ? 'Cevap kaydedildi. Yapay zekâ kontrol ediyor, birkaç saniye sürebilir…' : 'Cevap kaydedildi. Kulaklığınızı takın; sonuç yalnızca size söylenecek. Yapay zekâ kontrol ediyor, birkaç saniye sürebilir…');
    open.mutate({ i, answer: given.trim() });
  };
  const again = () => { if (!repeat()) announce('Dinlenecek bir sonuç yok.'); };

  return (
    <div className={css.wrap}>
      <BackLink to={PATHS.parentHomework}>Ödevler</BackLink>
      <PageHeader title={q.data?.title ?? 'Ödevi kontrol et'} eyebrow="Ödevi kontrol et" />
      <AsyncView query={q}>
        {d => {
          if (!d.questions.length) {
            return (
              <Card title="Cevap anahtarı yok" icon={<Sparkles />} tone="info">
                <p>Bu ödevin cevap anahtarı henüz yok. Ödevin fotoğrafını çekin; sorular ve cevaplar hazırlansın.</p>
                <KeyPhotoForm postId={id} />
              </Card>
            );
          }
          const i = d.questions.findIndex(x => x.given === null);
          const cur = d.questions[i];
          const checked = d.questions.filter(x => x.given !== null);
          return (
            <>
              <Callout tone="warn" icon={<Volume2 />}>
                {isEasy
                  ? <>Soruyu çocuğunuza sorun, cevabını kaydedin. {d.hint_only ? 'Bu ödevde yalnızca doğru olup olmadığı ve bir ipucu gösterilir.' : 'Doğru cevap ondan sonra ekranda görünür.'} Her soru bir kez açılır.</>
                  : <>{HEADPHONES_HINT} Soruyu çocuğunuza sorun, cevabını kaydedin. {d.hint_only ? 'Bu ödevde size yalnızca doğru olup olmadığı ve bir ipucu söylenir.' : 'Doğru cevap ondan sonra yalnızca size söylenir.'} Her soru bir kez açılır.</>}
              </Callout>
              {notice && <Callout tone="info" role="status">{notice}</Callout>}
              {last && (isEasy
                ? (
                  <Card tone="info" title={`Soru ${last.i + 1} sonucu`} level={2}>
                    <p className="answer">{last.text}</p>
                    <Button variant="link" onClick={again}>Tekrar dinle</Button>
                  </Card>
                )
                : (
                  <Callout tone="whisper">
                    Soru {last.i + 1} sonucu yalnızca size söylendi. <Button variant="link" onClick={again}>Tekrar dinle</Button>
                  </Callout>
                ))}

              {cur ? (
                <Card>
                  <h2 ref={head} tabIndex={-1} className={css.step}>Soru {i + 1} / {d.questions.length}</h2>
                  <p className="small muted">{checked.length} soru kontrol edildi.</p>
                  <Meter value={checked.length} max={d.questions.length} />
                  <ReadAloud text={cur.q} className="question" buttonLabel="Soruyu oku" />
                  <form noValidate onSubmit={e => submit(e, i)}>
                    <TextInput id="given" label="Çocuğun cevabı" value={given} autoComplete="off" error={fieldError}
                      hint="Çocuğunuz söylesin; siz yazın ya da mikrofonla kaydedin."
                      onChange={e => { setGiven(e.target.value); setFieldError(null); }}
                      addon={<MicButton label="Cevabı söyleyerek yaz" targetId="given" onText={setGiven} />} />
                    <FormError message={open.error instanceof ApiError && open.error.status === 409 ? null : open.error?.message} />
                    <Button type="submit" size="lg" block loading={open.isPending}>Kaydet ve kontrol et</Button>
                  </form>
                </Card>
              ) : (
                <Card tone="success">
                  <div className="card-head">
                    <span className="card-icon" aria-hidden="true"><CircleCheck /></span>
                    <h2 ref={head} tabIndex={-1}>Bütün sorular kontrol edildi</h2>
                  </div>
                  <p>Ödevin tüm soruları tamamlandı.</p>
                  <ButtonLink to={PATHS.parentHomework}>Ödevlere dön</ButtonLink>
                </Card>
              )}

              <div className="actions">
                {isEasy && !simple && (
                  <Button variant="secondary" icon={<Sparkles aria-hidden="true" />} loading={simplify.isPending}
                    onClick={() => { announce('Yapay zekâ sadeleştiriyor, birkaç saniye sürebilir…'); simplify.mutate(); }}>Ödevi sadeleştir</Button>
                )}
                <Button variant="ghost" icon={<CircleHelp aria-hidden="true" />} loading={unreadable.isPending} onClick={() => unreadable.mutate(id)}>Bunu okuyamadım</Button>
              </div>
              <FormError message={simplify.error?.message} />
              {simple && <Card title="Sade anlatım" level={2}><ReadAloud text={simple} className="pre" /></Card>}

              {checked.length > 0 && (
                <>
                  <h2>Kontrol edilenler</h2>
                  <List>
                    {checked.map(x => (
                      <ListItem key={x.q} title={x.q} sub={`Çocuğun cevabı: ${x.given}`}
                        end={x.correct === 1 ? <Pill tone="ok">Doğru</Pill> : x.correct === 0 ? <Pill tone="bad">Yanlış</Pill> : <Pill>Bilinmiyor</Pill>} />
                    ))}
                  </List>
                </>
              )}
            </>
          );
        }}
      </AsyncView>
    </div>
  );
}
