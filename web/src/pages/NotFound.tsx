import { PageHeader } from '@/components/PageHeader';
import { ButtonLink } from '@/components/Button';
import { PATHS } from '@/routes/paths';

export default function NotFound() {
  return (
    <div className="narrow">
      <PageHeader title="Sayfa bulunamadı" lead="Bu adreste bir sayfa yok." />
      <ButtonLink to={PATHS.home}>Ana sayfaya dön</ButtonLink>
    </div>
  );
}
