// Parent PIN (4–6 digits). One plain password input — split boxes confuse screen readers.
// Includes a MicButton in digits mode ("bir iki üç dört" → 1234); the spoken PIN is never read back.
import { useId } from 'react';
import { Field } from './Field';
import { MicButton } from './MicButton';

export type PinInputProps = {
  label?: string;
  hint?: string;
  error?: string | null;
  value: string;
  onChange: (pin: string) => void;
  /** 'new-password' when setting a PIN, 'off' when entering one. */
  autoComplete?: 'new-password' | 'off';
  name?: string;
  mic?: boolean;
};

export function PinInput({ label = 'PIN kodu', hint, error, value, onChange, autoComplete = 'off', name = 'pin', mic = true }: PinInputProps) {
  const id = 'pin' + useId().replace(/:/g, '');
  return (
    <Field id={id} label={label} hint={hint} error={error} required
      addon={mic && <MicButton mode="digits" secret label="PIN söyle" targetId={id} onText={t => onChange(t.slice(0, 6))} />}>
      {p => (
        <input {...p} className="pin" name={name} type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6}
          autoComplete={autoComplete} value={value} onChange={e => onChange(e.currentTarget.value.replace(/\D/g, '').slice(0, 6))} />
      )}
    </Field>
  );
}
