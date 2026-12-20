// "Braille'e gönder" menu of one post (docs/api/braille.md): read on a Braille display (TXT shown on the page),
// download BRF for an embosser, or print the HTML page. The files come from the API with the auth header.
import { useEffect, useRef, useState } from 'react';
import { Button as AriaButton, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import { ChevronDown, Grip } from 'lucide-react';
import { Button, FormError } from '@/components';
import { errorText } from '@/api/client';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { brailleUrl, fetchBraille, saveBlob, type BrailleFormat } from './braille';
import css from './BrailleMenu.module.css';

const ITEMS: { id: BrailleFormat; label: string }[] = [
  { id: 'txt', label: 'Braille ekranda oku' },
  { id: 'brf', label: 'Braille yazıcı için indir (BRF)' },
  { id: 'html', label: 'Braille metnini yazdır' },
];

export function BrailleMenu({ postId, title }: { postId: number; title: string }) {
  const announce = useAnnounce();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const pre = useRef<HTMLPreElement>(null);
  useEffect(() => { if (text) pre.current?.focus(); }, [text]);

  const run = async (format: BrailleFormat) => {
    if (busy) return;
    setError(null);
    // The print window must open inside the click, before any await, or popup blockers stop it.
    const win = format === 'html' ? window.open('', '_blank') : null;
    if (format === 'html' && !win) { setError('Yeni sekme açılamadı. Bu site için açılır pencerelere izin verin.'); return; }
    setBusy(true);
    announce('Braille dosyası hazırlanıyor…');
    try {
      const { blob, filename } = await fetchBraille(brailleUrl(postId, format), `odev.${format}`);
      if (format === 'txt') {
        setText(await blob.text());
        announce('Braille metni sayfaya eklendi.');
      } else if (format === 'brf') {
        saveBlob(blob, filename);
        announce(`Dosya hazır: ${filename}`);
      } else if (win) {
        const href = URL.createObjectURL(blob);
        win.addEventListener('load', () => win.print());
        win.location.href = href;
        announce('Yazdırma sayfası yeni sekmede açıldı.');
      }
    } catch (e) {
      win?.close();
      setError(errorText(e));
    } finally { setBusy(false); }
  };

  return (
    <div className={css.root}>
      <MenuTrigger>
        <AriaButton className="btn secondary" aria-label={`Braille’e gönder: ${title}`} aria-busy={busy || undefined}>
          <Grip aria-hidden="true" />Braille’e gönder<ChevronDown aria-hidden="true" />
        </AriaButton>
        <Popover className="popover" placement="bottom start">
          <Menu className="menu" aria-label={`Braille seçenekleri: ${title}`} onAction={k => void run(String(k) as BrailleFormat)}>
            {ITEMS.map(i => <MenuItem key={i.id} id={i.id} className="menu-item">{i.label}</MenuItem>)}
          </Menu>
        </Popover>
      </MenuTrigger>
      <FormError message={error} />
      {text && (
        <div className={css.view}>
          <pre ref={pre} lang="und" aria-label="Braille metni" tabIndex={-1} className={css.pre}>{text}</pre>
          <Button variant="ghost" onClick={() => setText(null)}>Braille metnini gizle</Button>
        </div>
      )}
    </div>
  );
}
