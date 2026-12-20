// On/off setting that applies immediately (react-aria Switch → role="switch").
import type { ReactNode } from 'react';
import { Switch as AriaSwitch, type SwitchProps } from 'react-aria-components';

/** <Switch isSelected={tts} onChange={setTts} label="Uygulama kendi sesiyle de okusun" description="…" /> */
export function Switch({ label, description, className, ...rest }: Omit<SwitchProps, 'children'> & { label: ReactNode; description?: ReactNode }) {
  return (
    <AriaSwitch {...rest} className={'switch' + (className ? ' ' + className : '')}>
      <span><strong>{label}</strong>{description && <small>{description}</small>}</span>
      <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
    </AriaSwitch>
  );
}
