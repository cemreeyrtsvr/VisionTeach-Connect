// Parent settings: mode and look, voice, camera and Braille, notifications and reminders, fingerprint/face unlock, PIN.
import { KeyRound, UserPlus } from 'lucide-react';
import { BackLink, ButtonLink, Card, PageHeader } from '@/components';
import { PATHS } from '@/routes/paths';
import { Biometric } from './settings/Biometric';
import { Notifications } from './settings/Notifications';
import { UseForm } from './settings/UseForm';

export default function ParentSettings() {
  return (
    <div className="narrow">
      <BackLink to={PATHS.parentMore}>Diğer</BackLink>
      <PageHeader title="Ayarlar" />
      <UseForm />
      <Notifications />
      <Biometric />
      <Card title="Güvenlik ve çocuklar" icon={<KeyRound />}>
        <p>PIN kodu, çocuk modundan çıkarken sorulur.</p>
        <div className="actions">
          <ButtonLink to={PATHS.setupPin} variant="secondary" icon={<KeyRound aria-hidden="true" />}>PIN kodunu değiştir</ButtonLink>
          <ButtonLink to={PATHS.setupChild} variant="ghost" icon={<UserPlus aria-hidden="true" />}>Başka çocuk ekle</ButtonLink>
        </div>
      </Card>
    </div>
  );
}
