// "Gizli şifre": the parent (or the child, in child mode) solves a secret word letter by letter on a 6-dot Braille cell.
// Opened from /parent/together/braille and /student/games/braille (useSession().role). Dots come from shared/braille-tr.js.
// Hint: voice-mode parents only hear it (whisper) because the child may be looking at the screen; everyone else also sees it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Eraser, Headphones, RefreshCw, Star } from 'lucide-react';
import { api } from '@/api/client';
import { qk } from '@/api/queryKeys';
import type { Ok, Stars } from '@/api/types';
import { useSession } from '@/auth/session';
import { useAnnounce, useWhisper } from '@/a11y/VoiceProvider';
import { BackLink, Button, Callout, Card, FormError, PageHeader } from '@/components';
import { PATHS } from '@/routes/paths';
import { translate } from '@shared/braille-tr.js';
import { DOTS, KEY_DOT, dotsOf, dotsText, pickWord, sameDots } from './braille/dots';
import css from './braille/BrailleGame.module.css';

export default function BrailleGame() {
  const { role, isEasy } = useSession();
  const student = role === 'student';
  const qc = useQueryClient();
  const announce = useAnnounce();
  const { whisper, repeat } = useWhisper();
  const [word, setWord] = useState(() => pickWord());
  const [pos, setPos] = useState(0);
  const [pressed, setPressed] = useState<number[]>([]);
  const [earned, setEarned] = useState<boolean | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const solved = pos >= word.length;
  const letter = word[pos] ?? '';
  const hint = solved ? '' : `${pos + 1}. harf: ${dotsText(dotsOf(letter))}.`;
  const showHint = student || isEasy;

  // The server answers {ok} even when the daily cap (5 Braille stars) is reached, so compare the star total before and after.
  const star = useMutation({
    mutationFn: async () => {
      const before = await api<Stars>('/student/stars');
      await api<Ok>('/star', { body: {} });
      return (await api<Stars>('/student/stars')).total > before.total;
    },
    onSuccess: async got => {
      setEarned(got);
      announce(got ? (student ? 'Bir yıldız kazandın!' : 'Bir yıldız kazanıldı.')
        : (student ? 'Bugün 5 Braille yıldızı kazandın. Yarın yine yıldız kazanabilirsin.' : 'Bugünkü Braille yıldızı sınırına ulaşıldı (günde 5). İsterseniz oynamaya devam edebilirsiniz.'));
      await Promise.all([qk.parent.stars, qk.student.stars, qk.parent.today].map(queryKey => qc.invalidateQueries({ queryKey })));
    },
  });

  // Say the dots of the current letter whenever the letter changes (after the page title has been read).
  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => whisper(hint), pos === 0 ? 2500 : 700); // first letter: leave time to read the headphone reminder
    return () => clearTimeout(t);
  }, [hint, pos, whisper]);

  const toggle = useCallback((n: number) => setPressed(p => (p.includes(n) ? p.filter(x => x !== n) : [...p, n].sort())), []);

  const check = useCallback(() => {
    if (solved) return;
    if (!sameDots(pressed, dotsOf(letter))) {
      announce('Olmadı, tekrar dene.');
      setTimeout(() => whisper(hint), 600);
      return;
    }
    setPressed([]);
    if (pos + 1 >= word.length) {
      setPos(pos + 1);
      star.mutate();
      announce('Tebrikler! Gizli kelime: ' + word + '.');
    } else {
      setPos(pos + 1);
      announce('Doğru! Sıradaki harf: ' + (pos + 2) + '.');
    }
  }, [solved, pressed, letter, hint, pos, word, announce, whisper, star]);

  // 6-key Braille keyboard: F D S = dots 1 2 3, J K L = dots 4 5 6, Enter tries the letter, Escape clears.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]')) return;
      const dot = KEY_DOT[e.key.toLowerCase()];
      if (dot) { e.preventDefault(); toggle(dot); }
      else if (e.key === 'Escape') setPressed([]);
      else if (e.key === 'Enter' && !t.closest('button, a')) check();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggle, check]);

  useEffect(() => { if (solved) titleRef.current?.focus(); }, [solved]);

  const again = () => {
    setWord(w => pickWord(w));
    setPos(0);
    setPressed([]);
    setEarned(null);
    star.reset();
    setTimeout(() => titleRef.current?.focus(), 0);
  };

  return (
    <div className="narrow">
      <BackLink to={student ? PATHS.studentGames : PATHS.parentTogether}>{student ? 'Oyunlarım' : 'Birlikte öğren'}</BackLink>
      <PageHeader title="Gizli şifre" eyebrow="Braille oyunu"
        lead={student ? 'Velinin söylediği noktalara dokun, gizli kelimeyi çöz.' : 'Noktaları kulaklığınızdan duyup çocuğunuza söyleyin. Çocuk noktalara dokunur.'} />
      {solved ? (
        <section className={'card success ' + css.win} aria-labelledby="braille-win">
          <h2 id="braille-win" ref={titleRef} tabIndex={-1}>Şifre çözüldü!</h2>
          <p className={css.word}>{word.toLocaleUpperCase('tr')}</p>
          <p className={css.braille} aria-hidden="true">{translate(word).text}</p>
          {star.isPending && <p role="status">Yıldız ekleniyor…</p>}
          {earned === true && <p><Star aria-hidden="true" /> {student ? 'Bir yıldız kazandın!' : 'Bir yıldız kazanıldı.'}</p>}
          {earned === false && <p>{student ? 'Bugün 5 Braille yıldızı kazandın. Yarın yine kazanabilirsin.' : 'Bugünkü Braille yıldızı sınırına ulaşıldı (günde 5).'}</p>}
          <FormError message={star.error?.message} />
          <div className="actions" style={{ justifyContent: 'center' }}>
            <Button size="lg" icon={<RefreshCw aria-hidden="true" />} onClick={again}>Yeni kelime</Button>
          </div>
        </section>
      ) : (
        <>
          {!isEasy && !student && <Callout tone="warn">Kulaklığınızı takın. Harfin noktaları yalnızca size söylenecek.</Callout>}
          <Callout tone="info">
            <p>Sol sütun 1, 2, 3. Sağ sütun 4, 5, 6. Klavyede F D S tuşları 1, 2, 3; J K L tuşları 4, 5, 6. noktadır.</p>
          </Callout>
          <Card>
            <h2 ref={titleRef} tabIndex={-1} className="sr-only">Gizli kelime</h2>
            <p className={css.word} aria-hidden="true">{[...word].map((ch, k) => (k < pos ? ch.toLocaleUpperCase('tr') : '_')).join(' ')}</p>
            <p className="sr-only">Gizli kelime {word.length} harfli, {pos} harfi açıldı. Şimdi {pos + 1}. harf.</p>
            {showHint
              ? <Callout tone="whisper" icon={<Headphones />}><p><strong>İpucu</strong> · {hint}</p></Callout>
              : <Callout tone="whisper">İpucu yalnızca size söylendi. <Button variant="link" onClick={() => repeat()}>Tekrar dinle</Button></Callout>}
            <div className={css.cell} role="group" aria-label="Braille hücresi, 6 nokta">
              {DOTS.map(n => (
                <button key={n} type="button" className={css.dot} aria-pressed={pressed.includes(n)} aria-label={n + '. nokta'} onClick={() => toggle(n)}>{n}</button>
              ))}
            </div>
            <div className="actions" style={{ justifyContent: 'center' }}>
              <Button size="lg" onClick={check}>Harfi dene</Button>
              <Button variant="ghost" icon={<Eraser aria-hidden="true" />} onClick={() => { setPressed([]); announce('Noktalar temizlendi.'); }}>Temizle</Button>            </div>
          </Card>
        </>
      )}
    </div>
  );
}
