// Error summary at the top/bottom of a form (role="alert", read at once). With `fields` it lists each
// problem as a link that moves focus to that field. Put a FormError in every form that can fail.
import type { MouseEvent } from 'react';
import { useSpeakOnChange } from '@/a11y/speech';

export type FieldErrorLink = { id: string; message: string };
export function FormError({ message, fields }: { message?: string | null; fields?: FieldErrorLink[] }) {
  const list = fields?.filter(f => f.message) ?? [];
  useSpeakOnChange(message); // field errors are said by their Field
  if (!message && !list.length) return null;
  const go = (e: MouseEvent, id: string) => { e.preventDefault(); document.getElementById(id)?.focus(); };
  return (
    <div className="err form-error" role="alert">
      {message && <p>{message}</p>}
      {list.length > 0 && (
        <ul>{list.map(f => <li key={f.id}><a href={'#' + f.id} onClick={e => go(e, f.id)}>{f.message}</a></li>)}</ul>
      )}
    </div>
  );
}
