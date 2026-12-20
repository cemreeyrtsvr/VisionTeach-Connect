// Temporary body of a page that another session will build. Delete the import when you fill the page.
import { Construction } from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { EmptyState } from '@/components/EmptyState';

export function Placeholder({ title, lead }: { title: string; lead?: string }) {
  return (
    <>
      <PageHeader title={title} lead={lead} />
      <EmptyState icon={<Construction />}>Bu sayfa hazırlanıyor.</EmptyState>
    </>
  );
}
