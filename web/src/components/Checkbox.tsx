// Checkbox (react-aria) and RadioCards (react-aria RadioGroup): big tappable cards with a title and a sub line.
import type { ReactNode } from 'react';
import { Checkbox as AriaCheckbox, Label, Radio, RadioGroup, Text, type CheckboxProps as AriaCheckboxProps } from 'react-aria-components';

type CheckboxProps = Omit<AriaCheckboxProps, 'children'> & { label: ReactNode; description?: ReactNode };
/** <Checkbox name="meeting" label="Görüşme talebi" description="Öğretmenden görüşme istiyorum." /> */
export function Checkbox({ label, description, className, ...rest }: CheckboxProps) {
  return (
    <AriaCheckbox {...rest} className={'check' + (className ? ' ' + className : '')}>
      <span className="check-box" aria-hidden="true" />
      <span><strong>{label}</strong>{description && <small>{description}</small>}</span>
    </AriaCheckbox>
  );
}

export type RadioCardOption = { value: string; label: ReactNode; description?: ReactNode; icon?: ReactNode };
type RadioCardsProps = {
  label: ReactNode;
  options: RadioCardOption[];
  value?: string; defaultValue?: string;
  onChange?: (v: string) => void;
  name?: string; hint?: ReactNode; error?: string | null; isRequired?: boolean;
};
/** <RadioCards label="Mod" name="mode" options={[{ value: 'voice', label: 'Sesli mod', description: '…' }]} /> */
export function RadioCards({ label, options, hint, error, ...rest }: RadioCardsProps) {
  return (
    <RadioGroup {...rest} isInvalid={!!error} className="radio-cards">
      <Label className="legend">{label}</Label>
      {hint && <Text slot="description" className="hint">{hint}</Text>}
      {options.map(o => (
        <Radio key={o.value} value={o.value} className="check radio">
          <span className="check-box" aria-hidden="true" />
          {o.icon && <span className="card-icon" aria-hidden="true">{o.icon}</span>}
          <span><strong>{o.label}</strong>{o.description && <small>{o.description}</small>}</span>
        </Radio>
      ))}
      {error && <Text slot="errorMessage" className="field-error">{error}</Text>}
    </RadioGroup>
  );
}
