// Every teacher endpoint except "create class" answers 404-ish until the class exists: show the way there instead.
import { School } from 'lucide-react';
import { ButtonLink, Callout } from '@/components';
import { useMe } from '@/auth/session';
import { PATHS } from '@/routes/paths';

/** True when the teacher has a class; queries of the other pages wait for it. */
export const useHasClass = () => !!useMe('teacher').class;

export function NeedClass() {
  return (
    <Callout tone="info">
      <p>Önce sınıfınızı oluşturun. Sonra öğrenci ekleyip paylaşım yapabilirsiniz.</p>
      <ButtonLink to={PATHS.teacherClass} icon={<School aria-hidden="true" />}>Sınıfı oluştur</ButtonLink>
    </Callout>
  );
}
