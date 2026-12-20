// Native <select>: the most reliable picker on phones and with screen readers.
import type { SelectHTMLAttributes } from 'react';
import { Field, type FieldProps } from './Field';

export type Option = { value: string; label: string };
type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> & Omit<FieldProps, 'children'> & { options: Option[] };
/** <Select label="Yazı tipi" name="font" options={[{ value: 'lexend', label: 'Lexend' }]} defaultValue="lexend" /> */
export function Select({ label, hint, error, required, addon, className, id, options, ...rest }: Props) {
  return (
    <Field label={label} hint={hint} error={error} required={required} addon={addon} className={className} id={id}>
      {p => <select {...rest} {...p}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
    </Field>
  );
}
