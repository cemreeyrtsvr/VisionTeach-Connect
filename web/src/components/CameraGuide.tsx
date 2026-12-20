// Live camera with spoken / aria-live guidance for blind parents (docs/api/camera.md). Opens as a modal dialog.
// Analysis runs on the device (shared/camera-quality.js); only the captured file leaves through the caller's upload.
// Default export so PhotoInput can load it lazily. Use through <PhotoInput> rather than directly.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { Camera, Check, RotateCcw, X } from 'lucide-react';
import { createGuide, rgbaToGray } from '@shared/camera-quality.js';
import { isSpeaking, speak, stopSpeaking } from '@/a11y/speech';
import { Button } from './Button';
import css from './CameraGuide.module.css';

export type CameraGuideProps = {
  isOpen: boolean;
  onCapture: (file: File) => void;
  /** Closed without a photo (Vazgeç, Esc, or the camera could not open). */
  onCancel: () => void;
  /** Take the photo by itself once the frame is good for a second (default true). */
  autoCapture?: boolean;
  /** Speak guidance with the app voice too (voice-mode parents). Screen readers hear the live region either way. */
  voice?: boolean;
};

const INTRO = 'Sayfayı hazır edin, uygun olunca kendim çekeceğim. Elle çekmek için Çek düğmesine basın.';
const TICK_MS = 220;
// Guidance rules: urgent lines (photo taken, errors) always interrupt. A normal hint never cuts a sentence that is
// still being spoken and waits MIN_GAP_MS after the last one; the same hint is not repeated within REPEAT_MS.
// (shared/camera-quality.js already throttles hints; this guards what reaches the voice and the live region.)
export const MIN_GAP_MS = 1500;
export const REPEAT_MS = 6000;
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* not supported */ } };

type Phase = 'start' | 'live' | 'review' | 'error';

function CameraSession({ onCapture, onCancel, autoCapture = true, voice = false }: Omit<CameraGuideProps, 'isOpen'>) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef(0);
  const sayTimer = useRef(0);
  const [phase, setPhase] = useState<Phase>('start');
  const [attempt, setAttempt] = useState(0);
  const [look, setLook] = useState('Kamera açılıyor…');
  const [said, setSaid] = useState('');
  const [error, setError] = useState('');
  const [shot, setShot] = useState<{ file: File; url: string } | null>(null);

  const last = useRef({ text: '', at: -Infinity });
  // Live region text is replaced only when there is something new to say (not every frame). Clearing first
  // makes screen readers repeat identical sentences ("Biraz sola" again after 8 s).
  const say = useCallback((text: string, vibrate?: number | number[], urgent = false) => {
    const now = performance.now(), l = last.current;
    if (!urgent && (now - l.at < MIN_GAP_MS || (text === l.text && now - l.at < REPEAT_MS) || isSpeaking())) {
      if (vibrate) buzz(vibrate); // the vibration still tells "closer / ready"
      return;
    }
    last.current = { text, at: now };
    setSaid('');
    clearTimeout(sayTimer.current);
    sayTimer.current = window.setTimeout(() => setSaid(text), 60);
    if (vibrate) buzz(vibrate);
    speak(text, voice);
  }, [voice]);

  const stop = useCallback(() => {
    clearInterval(timer.current);
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
  }, []);

  const shoot = useCallback(() => {
    const v = video.current;
    if (!v || !v.videoWidth) { say('Kamera henüz hazır değil. Biraz bekleyin.', undefined, true); return; }
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')?.drawImage(v, 0, 0);
    c.toBlob(b => {
      if (!b) { say('Çekim olmadı. Tekrar deneyin.', undefined, true); return; }
      stop();
      buzz(120);
      setShot({ file: new File([b], `foto-${Date.now()}.jpg`, { type: 'image/jpeg' }), url: URL.createObjectURL(b) });
      setPhase('review');
      say('Fotoğraf çekildi. Kullanmak için Kullan düğmesine basın.', undefined, true);
    }, 'image/jpeg', 0.9);
  }, [say, stop]);

  useEffect(() => {
    let cancelled = false;
    const fail = (msg: string) => { if (!cancelled) { setError(msg); setPhase('error'); } };
    if (!navigator.mediaDevices?.getUserMedia) { fail('Kamera açılamadı. Dosya seçerek devam edebilirsiniz.'); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(async s => {
        if (cancelled) { s.getTracks().forEach(t => t.stop()); return; }
        stream.current = s;
        const v = video.current;
        if (!v) return;
        v.srcObject = s;
        await Promise.resolve(v.play()).catch(() => undefined);
        setPhase('live');
        setLook('Kamera hazır.');
        const guide = createGuide({ autoCapture });
        const cv = document.createElement('canvas');
        const ctx = cv.getContext('2d', { willReadFrequently: true });
        let intro = autoCapture;
        timer.current = window.setInterval(() => {
          if (!ctx || document.hidden || v.readyState < 2) return;
          try {
            const portrait = v.videoHeight > v.videoWidth, w = portrait ? 120 : 160, h = portrait ? 160 : 120;
            cv.width = w; cv.height = h;
            ctx.drawImage(v, 0, 0, w, h);
            const r = guide.update(rgbaToGray(ctx.getImageData(0, 0, w, h).data, w, h), performance.now());
            setLook(r.text);
            if (r.speak && !r.capture) { say(intro ? INTRO + ' ' + r.speak : r.speak, r.ready ? [40, 60, 40] : 60); intro = false; }
            if (r.capture) shoot(); // "Fotoğraf çekildi." follows at once; a "Çekiliyor." here would be cut off
          } catch {
            clearInterval(timer.current);
            setLook('Yönlendirme durdu. Çek düğmesiyle elle çekin.');
            say('Yönlendirme durdu. Çek düğmesiyle elle çekin.', undefined, true);
          }
        }, TICK_MS);
      })
      .catch(() => fail('Kamera açılamadı. Dosya seçerek devam edebilirsiniz.'));
    return () => { cancelled = true; stop(); clearTimeout(sayTimer.current); stopSpeaking(); };
  }, [attempt, autoCapture, say, shoot, stop]);

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  const again = () => { setShot(null); setPhase('start'); setLook('Kamera açılıyor…'); setAttempt(n => n + 1); };

  return (
    <Dialog className={css.dialog} aria-label="Fotoğraf çekin">
      <Heading slot="title" className="sr-only">Fotoğraf çekin</Heading>
      {phase !== 'review' && <video ref={video} className={css.video} playsInline muted autoPlay aria-hidden="true" />}
      {phase === 'review' && shot && <img className={css.video} src={shot.url} alt="Çektiğiniz fotoğrafın önizlemesi" />}
      {phase === 'error' && <p className={css.alert} role="alert">{error}</p>}
      {phase !== 'error' && phase !== 'review' && <p className={css.look} aria-hidden="true">{look}</p>}
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">{said}</p>
      <div className={css.bar}>
        {phase === 'review' ? (
          <>
            {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
            <Button size="lg" autoFocus icon={<Check aria-hidden="true" />} onClick={() => shot && onCapture(shot.file)}>Kullan</Button>
            <Button size="lg" variant="secondary" icon={<RotateCcw aria-hidden="true" />} onClick={again}>Tekrar çek</Button>
          </>
        ) : (
          <>
            {phase !== 'error' && (
              // eslint-disable-next-line jsx-a11y/no-autofocus
              <button type="button" className={css.shutter} autoFocus aria-label="Fotoğraf çek" onClick={shoot}><Camera aria-hidden="true" /></button>
            )}
            {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
            <Button key={phase === 'error' ? 'back' : 'cancel'} size="lg" variant="secondary" autoFocus={phase === 'error'} icon={<X aria-hidden="true" />} onClick={onCancel}>
              {phase === 'error' ? 'Dosya seçmeye dön' : 'Vazgeç'}
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}

export default function CameraGuide({ isOpen, onCancel, ...rest }: CameraGuideProps) {
  return (
    <ModalOverlay className={css.overlay} isOpen={isOpen} onOpenChange={o => { if (!o) onCancel(); }}>
      <Modal className={css.modal}>
        <CameraSession onCancel={onCancel} {...rest} />
      </Modal>
    </ModalOverlay>
  );
}
