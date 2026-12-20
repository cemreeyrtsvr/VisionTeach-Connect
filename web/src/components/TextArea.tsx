import type { TextareaHTMLAttributes } from 'react';
import { Field, type FieldProps } from './Field';

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> & Omit<FieldProps, 'children'>;
/** <TextArea label="Mesajınız" name="body" rows={3} addon={<MicButton … />} /> */
export function TextArea({ label, hint, error, required, addon, className, id, rows = 3, ...rest }: Props) {
  return (
    <Field label={label} hint={hint} error={error} required={required} addon={addon} className={className} id={id}>
      {p => <textarea rows={rows} {...rest} {...p} />}
    </Field>
  );
}
