// Voice messages. AudioRecorder: MediaRecorder → data URL (sent in JSON, server/index.js parseFile).
// The label stays "Ses kaydı"; aria-pressed tells whether recording is on (press again to stop).
// AudioPlayer: one "Dinle / Durdur" button for a recording (own or received), usable by keyboard and screen reader.
//
// Format: AAC in MP4 first, because it plays everywhere (an Android parent's message on the teacher's iPhone);
// then WebM/Opus (Chrome/Firefox without AAC encoder), then whatever the browser has.
import { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Trash2 } from 'lucide-react';
import { Button } from './Button';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { stopSpeaking } from '@/a11y/speech';
import { toDataUrl } from '@/lib/files';

export const MAX_RECORD_SECONDS = 180;
export const MAX_AUDIO_BYTES = 8e6; // ≈ 11 MB as base64, under the server's 25 MB JSON limit
const TELL_EVERY = 30; // seconds between spoken "N saniye" updates
const MIME_ORDER = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
/** Server-accepted base types (server/index.js EXT). */
const ACCEPTED = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'];

/** The first recording format this browser supports, '' to let the browser choose. */
export function pickAudioMime(): string {
  const ok = (t: string) => { try { return MediaRecorder.isTypeSupported?.(t) ?? false; } catch { return false; } };
  return MIME_ORDER.find(ok) ?? '';
}
/** Base MIME the server stores (codecs dropped; Safari's audio/x-m4a etc. mapped to audio/mp4). */
export function baseAudioMime(t: string): string {
  const b = (t.split(';')[0] ?? '').trim().toLowerCase();
  if (ACCEPTED.includes(b)) return b;
  if (/m4a|aac|mp4/.test(b)) return 'audio/mp4';
  if (/mpeg|mp3/.test(b)) return 'audio/mpeg';
  return 'audio/webm';
}
/** Turkish text for a getUserMedia / MediaRecorder failure. */
export function micError(e: unknown): string {
  const n = (e as { name?: string })?.name;
  return n === 'NotAllowedError' || n === 'SecurityError' ? 'Mikrofon izni verilmedi. Tarayıcı ayarlarından bu siteye mikrofon izni verin.'
    : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'Mikrofon bulunamadı. Mikrofonun bağlı olduğunu kontrol edin.'
      : n === 'NotReadableError' || n === 'AbortError' ? 'Mikrofon şu an başka bir uygulamada kullanılıyor. Onu kapatıp tekrar deneyin.'
        : 'Kayıt başlatılamadı, tekrar deneyin.';
}
const secondsText = (s: number) => (s < 60 ? `${s} saniye` : `${Math.floor(s / 60)} dakika${s % 60 ? ` ${s % 60} saniye` : ''}`);
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export type AudioRecorderProps = {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  label?: string;
};

export function AudioRecorder({ value, onChange, label = 'Ses kaydı' }: AudioRecorderProps) {
  const announce = useAnnounce();
  const [state, setState] = useState<'idle' | 'starting' | 'recording'>('idle');
  const [secs, setSecs] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const alive = useRef(true);
  const tick = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearInterval(tick.current);
      const r = rec.current;
      if (r && r.state !== 'inactive') r.stop(); // onstop releases the mic; nothing is saved after unmount
    };
  }, []);
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;

  const begin = async () => {
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { setState('idle'); announce(micError(e)); return; }
    if (!alive.current) { stream.getTracks().forEach(t => t.stop()); return; }
    stopSpeaking(); // the app voice must not end up in the recording
    const mime = pickAudioMime();
    let r: MediaRecorder;
    try { r = new MediaRecorder(stream, { ...(mime && { mimeType: mime }), audioBitsPerSecond: 64000 }); }
    catch (e) { stream.getTracks().forEach(t => t.stop()); setState('idle'); announce(micError(e)); return; }
    const chunks: Blob[] = [];
    let size = 0, tooBig = false, tooLong = false, n = 0;
    r.ondataavailable = e => {
      if (!e.data?.size) return;
      chunks.push(e.data); size += e.data.size;
      if (size > MAX_AUDIO_BYTES && r.state === 'recording') { tooBig = true; r.stop(); }
    };
    r.onstop = async () => {
      clearInterval(tick.current);
      stream.getTracks().forEach(t => t.stop());
      rec.current = null;
      if (!alive.current) return;
      setState('idle');
      const type = baseAudioMime(r.mimeType || mime || chunks[0]?.type || 'audio/webm');
      const blob = new Blob(chunks, { type });
      if (!blob.size) { announce('Kayıt boş kaldı. Mikrofonu kontrol edip tekrar deneyin.'); return; }
      if (blob.size > MAX_AUDIO_BYTES) { announce('Kayıt çok büyük, gönderilemez. Daha kısa bir kayıt yapın.'); return; }
      try { onChange(await toDataUrl(blob)); }
      catch { announce('Kayıt kaydedilemedi, tekrar deneyin.'); return; }
      announce(tooLong ? `En fazla ${secondsText(MAX_RECORD_SECONDS)} kaydedilebilir. Kayıt durdu ve eklendi.`
        : tooBig ? 'Kayıt sınıra ulaştı, durdu ve eklendi.'
          : `Ses kaydı eklendi, ${secondsText(Math.max(1, n))}.`);
    };
    r.onerror = () => { if (r.state !== 'inactive') r.stop(); };
    rec.current = r;
    r.start(1000);
    setSecs(0);
    setState('recording');
    tick.current = window.setInterval(() => {
      n += 1;
      setSecs(n);
      // Live region only (no app voice), or the voice would be in the recording.
      if (n >= MAX_RECORD_SECONDS) { tooLong = true; if (r.state === 'recording') r.stop(); }
      else if (n === MAX_RECORD_SECONDS - 10) announce('Son 10 saniye.', { speak: false, toast: false });
      else if (n % TELL_EVERY === 0) announce(secondsText(n) + '.', { speak: false, toast: false });
    }, 1000);
  };

  const toggle = () => {
    if (state === 'starting') return;
    if (rec.current?.state === 'recording') { rec.current.stop(); return; }
    setState('starting');
    // Say it first, then open the mic: the prompt must not be recorded.
    announce(`Kayıt başlıyor. En fazla ${secondsText(MAX_RECORD_SECONDS)}. Bitirmek için aynı düğmeye yeniden basın.`, { toast: false, then: () => { void begin(); } });
  };

  return (
    <div className="recorder">
      <Button variant="secondary" icon={<Mic aria-hidden="true" />} aria-pressed={state !== 'idle'} onClick={toggle}>{label}</Button>
      <span className="small muted" aria-hidden="true">
        {state === 'recording' ? `Kayıt sürüyor ${clock(secs)} / ${clock(MAX_RECORD_SECONDS)}. Bitirmek için yeniden basın.`
          : state === 'starting' ? 'Kayıt başlıyor…' : value ? 'Ses kaydı eklendi.' : ''}
      </span>
      {value && state === 'idle' && (
        <>
          <AudioPlayer src={value} label="Kaydınızı dinleyin" />
          <Button variant="ghost" icon={<Trash2 aria-hidden="true" />} onClick={() => { onChange(null); announce('Ses kaydı silindi.'); }}>Kaydı sil</Button>
        </>
      )}
    </div>
  );
}

let playingNow: HTMLAudioElement | null = null; // one recording at a time

export type AudioPlayerProps = { src: string; label?: string };
/**
 * A voice message: one button that switches between "Dinle" and "Durdur" (name changes, focus stays) and the
 * length. Pauses other recordings and the app voice. If this device cannot play the format, says so and offers
 * a download link. <AudioPlayer src={uploadUrl(m.audio)} label="Sesli mesajı dinle" />
 */
export function AudioPlayer({ src, label = 'Sesli mesajı dinle' }: AudioPlayerProps) {
  const announce = useAnnounce();
  const el = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [dur, setDur] = useState<number | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => () => { const a = el.current; if (a) { a.pause(); if (playingNow === a) playingNow = null; } }, []);

  const toggle = async () => {
    const a = el.current;
    if (!a) return;
    if (!a.paused) { a.pause(); return; }
    if (playingNow && playingNow !== a) playingNow.pause();
    stopSpeaking();
    playingNow = a;
    try { await a.play(); }
    catch { setBroken(true); announce('Bu ses kaydı bu cihazda çalınamadı. İndirip başka bir uygulamayla açabilirsiniz.'); }
  };

  return (
    <span className="player">
      {/* Spoken messages have no transcript to caption; the button below is the control. */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={el} src={src} preload="metadata" hidden
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); if (playingNow === el.current) playingNow = null; }}
        onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setDur(Math.round(d)); }}
        onError={() => setBroken(true)} />
      {broken
        ? <a href={src} download>Ses kaydını indir</a>
        : (
          <Button variant="secondary" icon={playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />} onClick={() => void toggle()}>
            {playing ? 'Durdur' : label}{dur ? ` (${clock(dur)})` : ''}
          </Button>
        )}
    </span>
  );
}
