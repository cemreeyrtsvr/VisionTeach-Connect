// "Konuşarak git": one mic button in the app frame (side bar ≥1024px, top bar below), on every parent and student page
// (not the teacher panel).
// Say a page ("ödevler", "mesajlar", "geri") and the app goes there. Shortcut Alt+K (Option+K on a Mac) from anywhere,
// so a blind user does not have to find the button first. Hidden when the browser has no speech recognition.
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useAnnounce } from '@/a11y/VoiceProvider';
import { getRecognition } from '@/lib/recognition';
import { PATHS } from '@/routes/paths';
import { MicButton } from './MicButton';

export const VOICE_NAV_ID = 'voice-nav';
type VoiceRole = 'parent' | 'student';

// First match wins: put the more specific words first.
export const VOICE_COMMANDS: Record<VoiceRole, [RegExp, string][]> = {
  parent: [
    [/okuma|kitap|oku/, PATHS.parentReading], [/braille|şifre/, PATHS.parentBraille],
    [/takvim|toplantı|gezi/, PATHS.parentCalendar], [/çocuğum|gelişim|yıldız/, PATHS.parentChild],
    [/ayar/, PATHS.parentSettings], [/belge|form/, PATHS.parentDocument],
    [/ödev/, PATHS.parentHomework], [/mesaj|öğretmen/, PATHS.parentMessages],
    [/etkinlik|oyun|birlikte/, PATHS.parentTogether], [/diğer|daha fazla/, PATHS.parentMore],
    [/bugün|özet|ana sayfa|başa/, PATHS.parentToday],
  ],
  student: [
    [/braille/, PATHS.studentBraille], [/ödev/, PATHS.studentHomework], [/oyun/, PATHS.studentGames],
    [/yıldız/, PATHS.studentStars], [/veli|çıkış/, PATHS.studentExit], [/ana sayfa|başa/, PATHS.studentHomework],
  ],
};

const EXAMPLE: Record<VoiceRole, string> = {
  parent: '“ödevler” ya da “mesajlar”',
  student: '“ödevlerim” ya da “oyunlarım”',
};

/** Alt+K (by key position, so Option+K on a Mac works too). */
const isShortcut = (e: KeyboardEvent) => e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === 'KeyK';

export function VoiceNav({ role }: { role: VoiceRole }) {
  const navigate = useNavigate();
  const announce = useAnnounce();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e) || e.repeat) return;
      e.preventDefault();
      const b = document.getElementById(VOICE_NAV_ID);
      if (b) b.click();
      else announce('Bu tarayıcı konuşarak gitmeyi desteklemiyor.');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [announce]);

  if (!getRecognition()) return null;

  const go = (said: string) => {
    const s = said.toLocaleLowerCase('tr');
    if (/geri/.test(s)) { void navigate(-1); return; }
    const hit = VOICE_COMMANDS[role].find(([re]) => re.test(s));
    if (hit) void navigate(hit[1]);
    else announce(`“${said}” anlaşılamadı. Örneğin ${EXAMPLE[role]} deyin.`);
  };

  return (
    <MicButton id={VOICE_NAV_ID} className="voice-nav" label={<span className="voice-nav-label">Konuşarak Git</span>}
      aria-keyshortcuts="Alt+K" title="Konuşarak Git (Alt+K)" readBack={false} onText={go} />
  );
}
