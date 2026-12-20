// Shared by the setup pages: are we inside the first-run flow (show "Adım n / 4") or opened from Settings?
import { useSession } from '@/auth/session';
import { PATHS } from '@/routes/paths';

const ORDER = [PATHS.setupChild, PATHS.setupMode, PATHS.setupPin, PATHS.setupIntro];
export function useSetupStep(path: string) {
  const { gate } = useSession();
  const inFlow = gate === path;
  return { inFlow, eyebrow: inFlow ? `Adım ${ORDER.indexOf(path as (typeof ORDER)[number]) + 1} / 4` : undefined };
}
