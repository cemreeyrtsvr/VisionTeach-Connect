// Field: label + control + hint + error, wired for screen readers.
// The control gets id, aria-describedby (hint, error), aria-invalid and aria-errormessage.
import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { useSpeakOnChange } from '@/a11y/speech';

export type ControlProps = {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  'aria-errormessage'?: string;
  'aria-required'?: true;
};
export type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  /** Error text; makes the control invalid. Keep it short and say how to fix it. */
  error?: string | null;
  required?: boolean;
  /** Extra controls under the input (e.g. <MicButton>). */
  addon?: ReactNode;
  className?: string;
  id?: string;
  children: (props: ControlProps) => ReactNode;
};

export function Field({ label, hint, error, required, addon, className, id: idProp, children }: FieldProps) {
  const auto = useId();
  useSpeakOnChange(error);
  const id = idProp ?? 'f' + auto.replace(/:/g, '');
  const hintId = hint ? id + '-hint' : undefined;
  const errId = error ? id + '-err' : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={'field' + (error ? ' has-error' : '') + (className ? ' ' + className : '')}>
      <label className="label" htmlFor={id}>{label}{required && <span className="req" aria-hidden="true"> *</span>}</label>
      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-errormessage': errId,
        'aria-required': required ? true : undefined,
      })}
      {hint && <p className="hint" id={hintId}>{hint}</p>}
      {error && <p className="field-error" id={errId}>{error}</p>}
      {addon && <div className="field-addon">{addon}</div>}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & Omit<FieldProps, 'children'>;
/** <TextInput label="E-posta" type="email" name="email" error={err} /> */
export function TextInput({ label, hint, error, required, addon, className, id, ...input }: InputProps) {
  return (
    <Field label={label} hint={hint} error={error} required={required} addon={addon} className={className} id={id}>
      {p => <input {...input} {...p} />}
    </Field>
  );
}
