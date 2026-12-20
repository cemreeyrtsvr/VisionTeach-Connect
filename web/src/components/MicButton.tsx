// "Konuşarak yaz": fills a field from speech (tr-TR). Hidden when the browser has no speech recognition.
// mode: 'text' (as said), 'digits' (PIN/SMS code: "bir iki üç" → "123"), 'spell' (invite code: "ali bir" → "ALI1").
// Order matters for a blind parent: the prompt "Dinliyorum, konuşun." is said first (app voice or live region),
// the mic opens only after the app voice is silent, so it does not transcribe itself.
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Mic } from 'lucide-react';
import { Button, type ButtonVariant } from './Button';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { createRecognition, getRecognition, recognitionError, type Recognition } from '@/lib/recognition';
import { applySpell, type SpellMode } from '@/lib/spell';

export type MicButtonProps = Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'id' | 'className' | 'title' | 'aria-keyshortcuts'> & {
  onText: (text: string) => void;
  mode?: SpellMode;
  label?: ReactNode;
  /** Secret fields (PIN): the result is not read back, only "Alındı." */
  secret?: boolean;
  /** false: onText speaks for itself (e.g. voice navigation), so "Yazıldı: …" is not said. */
  readBack?: boolean;
  /** Field to focus after the text is written. */
  targetId?: string;
  variant?: ButtonVariant;
};

export function MicButton({ onText, mode = 'text', label = 'Konuşarak yaz', secret, readBack = true, targetId, variant = 'secondary', ...rest }: MicButtonProps) {
  const announce = useAnnounce();
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognition | null>(null);
  const want = useRef(false); // pressed and not yet stopped: guards the gap between the prompt and the mic
  useEffect(() => () => {
    want.current = false;
    const r = rec.current;
    if (r) { r.onresult = r.onerror = r.onend = null; r.abort(); }
  }, []);
  if (!getRecognition()) return null;

  const begin = () => {
    if (!want.current) return; // stopped while the prompt was being said
    const r = createRecognition();
    if (!r) return;
    let heard = false;
    r.onresult = e => {
      heard = true;
      const raw = e.results[0]?.[0]?.transcript ?? '';
      const text = applySpell(raw, mode);
      if (text) onText(text);
      if (targetId) document.getElementById(targetId)?.focus();
      if (!text) announce('Ses anlaşılamadı, tekrar deneyin.');
      else if (readBack) announce(secret ? 'Alındı.' : 'Yazıldı: ' + text);
    };
    r.onerror = e => { const m = recognitionError(e.error); if (m) { heard = true; announce(m); } };
    r.onend = () => {
      const byUser = !want.current;
      if (rec.current === r) rec.current = null;
      want.current = false;
      setListening(false);
      if (!heard) announce(byUser ? 'Dinleme durduruldu.' : 'Ses duyulmadı, tekrar deneyin.');
    };
    rec.current = r;
    try { r.start(); }
    catch { rec.current = null; want.current = false; setListening(false); announce('Mikrofon başlatılamadı, tekrar deneyin.'); }
  };

  const toggle = () => {
    if (want.current) {
      // Second press: stop. stop() (not abort) still delivers what was said so far.
      want.current = false;
      setListening(false);
      if (rec.current) rec.current.stop(); else announce('Dinleme durduruldu.', { speak: false });
      return;
    }
    want.current = true;
    setListening(true);
    announce('Dinliyorum, konuşun.', { toast: false, then: begin });
  };

  return (
    <Button {...rest} variant={variant} icon={<Mic aria-hidden="true" />} aria-pressed={listening} onClick={toggle}>
      {label}
    </Button>
  );
}
