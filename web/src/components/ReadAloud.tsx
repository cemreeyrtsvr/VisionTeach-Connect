// Text with a "Dinle" / "Durdur" button. Easy-reading mode highlights each word while it is spoken.
// <ReadAloud text={post.body} className="pre" /> — or use useReadAloud() to place the button yourself.
import type { ElementType } from 'react';
import { Square, Volume2 } from 'lucide-react';
import { Button } from './Button';
import { useReadAloud } from '@/a11y/useReadAloud';
import { useSession } from '@/auth/session';

export type ReadAloudProps = { text: string; as?: ElementType; className?: string; id?: string; buttonLabel?: string };

export function ReadAloud({ text, as: Tag = 'p', className, id, buttonLabel = 'Dinle' }: ReadAloudProps) {
  const { isEasy } = useSession();
  const r = useReadAloud(text, { highlight: isEasy });
  return (
    <>
      <Tag id={id} className={className}>{r.content}</Tag>
      <div className="actions tight">
        {/* One button whose name changes keeps focus in place (Dinle ⇄ Durdur). */}
        <Button variant="secondary" icon={r.playing ? <Square aria-hidden="true" /> : <Volume2 aria-hidden="true" />} onClick={r.toggle}>
          {r.playing ? 'Durdur' : buttonLabel}
        </Button>
      </div>
    </>
  );
}
