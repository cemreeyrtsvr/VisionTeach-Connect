// Mesajlar: chat with the teacher. A message is NEVER sent straight away: "Devam et" opens a confirmation where
// the message is read aloud to the parent, and only "Mesajı gönder" posts it. The draft survives "Düzenle".
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MessageCircle, Send } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { Message, MessageBody, Ok } from '@/api/types';
import { AsyncView, AudioPlayer, AudioRecorder, Button, Card, Checkbox, EmptyState, FormError, LoadMore, MicButton, PageHeader, Pill, ReadAloud, TextArea } from '@/components';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { useSession } from '@/auth/session';
import { usePaged } from '@/hooks/usePaged';
import { fmtTime, uploadUrl } from '@/lib/format';
import css from './Messages.module.css';

const QUICK = ['Teşekkür ederim.', 'Tamam, evde bakacağız.', 'Bugün okula gelemiyoruz.'];
const MEETING_TEXT = 'Öğretmenden görüşme istiyorum.';
const KIND: Record<Message['kind'], string> = { msg: '', meeting: ' · Görüşme talebi', unreadable: ' · Okunamayan belge' };
type Draft = { body: string; audio: string | null; meeting: boolean };

export default function ParentMessages() {
  const { isEasy } = useSession();
  const announce = useAnnounce();
  const qc = useQueryClient();
  const p = usePaged<Message>({ key: qk.parent.messages, path: '/parent/messages', limit: 30, reverse: true });

  const [draft, setDraft] = useState<Draft>({ body: '', audio: null, meeting: false });
  const [confirming, setConfirming] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const composeHead = useRef<HTMLHeadingElement>(null);
  const confirmHead = useRef<HTMLHeadingElement>(null);
  const timer = useRef<number>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  // Opening the thread marks the teacher's messages as seen: the unread count on Bugün changes.
  const loaded = p.query.isSuccess;
  useEffect(() => { if (loaded) void qc.invalidateQueries({ queryKey: qk.parent.today }); }, [loaded, qc]);

  const text = draft.body.trim() || (draft.audio ? '' : draft.meeting ? MEETING_TEXT : '');
  const spoken = `Mesajınız: ${text || 'sesli mesaj'}.${draft.meeting ? ' Görüşme talebi olarak gidecek.' : ''} Göndermek için Mesajı gönder düğmesine basın.`;
  useEffect(() => {
    if (!confirming) return;
    confirmHead.current?.focus();
    // Voice mode reads the message at once (after the focus announcement); easy mode has the "Dinle" button.
    // Not a secret, so announce (polite, no toast: the text is already on screen), never whisper.
    if (!isEasy) timer.current = window.setTimeout(() => announce(spoken, { toast: false }), 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once when the step opens, not on every keystroke
  }, [confirming]);

  const send = useMutation({
    mutationFn: () => api<Ok>('/parent/messages', {
      body: { body: text, kind: draft.meeting ? 'meeting' : 'msg', ...(draft.audio ? { audio: draft.audio } : {}) } satisfies MessageBody,
    }),
    onSuccess: async () => {
      setDraft({ body: '', audio: null, meeting: false });
      setConfirming(false);
      await Promise.all([qc.invalidateQueries({ queryKey: qk.parent.messages }), qc.invalidateQueries({ queryKey: qk.parent.today })]);
      announce('Mesaj gönderildi.');
      setTimeout(() => composeHead.current?.focus(), 0);
    },
  });

  const stage = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.body.trim() && !draft.audio && !draft.meeting) {
      setFieldError('Mesaj yazın ya da ses kaydedin.');
      document.getElementById('msg-body')?.focus();
      return;
    }
    setFieldError(null);
    send.reset();
    setConfirming(true);
  };
  const edit = () => { setConfirming(false); setTimeout(() => document.getElementById('msg-body')?.focus(), 0); };
  const set = (patch: Partial<Draft>) => { setDraft(d => ({ ...d, ...patch })); setFieldError(null); };

  return (
    <div className={css.wrap}>
      <PageHeader title="Mesajlar" lead="Öğretmeninizle konuşmanız." />
      <p><a href="#yeni-mesaj" onClick={e => { e.preventDefault(); composeHead.current?.focus(); }}>Yeni mesaj yaz</a></p>
      <AsyncView query={p.query}>
        {() => !p.items.length
          ? <EmptyState icon={<MessageCircle />}>Henüz mesaj yok. İlk mesajı siz yazın.</EmptyState>
          : (
            <>
              <LoadMore paged={p} label="Önceki mesajları göster" />
              <ol className={css.chat} aria-label="Mesajlar, eskiden yeniye">
                {p.items.map(m => {
                  const mine = m.from_role === 'parent';
                  return (
                    <li key={m.id} ref={p.focusRef(m.id)} className={css.bubble + ' ' + (mine ? css.me : css.them)}>
                      <span className={css.who}>{mine ? 'Siz' : 'Öğretmen'}{KIND[m.kind]}</span>
                      {m.body && <span className={css.body}>{m.body}</span>}
                      {m.audio && <AudioPlayer src={uploadUrl(m.audio)} label="Sesli mesajı dinle" />}
                      <span className={css.when}>{fmtTime(m.created)}{mine && m.seen ? ' · Görüldü' : ''}</span>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
      </AsyncView>

      <div id="yeni-mesaj" />
      {confirming ? (
        <Card tone="info">
          <h2 ref={confirmHead} tabIndex={-1}>Bu mesaj gönderilsin mi?</h2>
          {text ? <ReadAloud text={text} className="pre" buttonLabel="Mesajı dinle" /> : <p>Yalnızca sesli mesaj.</p>}
          {draft.audio && <AudioPlayer src={draft.audio} label="Kaydınızı dinleyin" />}
          {draft.meeting && <p><Pill tone="info">Görüşme talebi</Pill></p>}
          <FormError message={send.error?.message} />
          <div className="actions">
            <Button size="lg" icon={<Send aria-hidden="true" />} loading={send.isPending} onClick={() => send.mutate()}>Mesajı gönder</Button>
            <Button size="lg" variant="ghost" onClick={edit}>Düzenle</Button>
          </div>
        </Card>
      ) : (
        <Card>
          <h2 ref={composeHead} tabIndex={-1}>Yeni mesaj</h2>
          <form noValidate onSubmit={stage}>
            <TextArea id="msg-body" label="Mesajınız" value={draft.body} error={fieldError}
              onChange={e => set({ body: e.target.value })}
              addon={<MicButton label="Konuşarak yaz" targetId="msg-body" onText={t => set({ body: draft.body ? draft.body + ' ' + t : t })} />} />
            <fieldset className={css.quick}>
              <legend className="small muted">Hızlı cevap</legend>
              {QUICK.map(t => (
                <Button key={t} variant="ghost" onClick={() => { set({ body: t }); announce('Seçildi: ' + t); document.getElementById('msg-body')?.focus(); }}>{t}</Button>
              ))}
            </fieldset>
            <AudioRecorder value={draft.audio} onChange={a => set({ audio: a })} />
            <Checkbox isSelected={draft.meeting} onChange={m => set({ meeting: m })} label="Görüşme talebi" description={MEETING_TEXT} />
            <Button type="submit" size="lg" block icon={<Send aria-hidden="true" />}>Devam et</Button>
            <p className="small muted">Göndermeden önce mesajınız size okunur.</p>
          </form>
        </Card>
      )}
    </div>
  );
}
