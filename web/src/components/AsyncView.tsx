// Loading / error / data for one react-query result. Loading shows a quiet line (aria-busy on the region);
// errors show the server's Turkish message with "Tekrar dene".
import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { Button } from './Button';
import { Callout } from './Callout';
import { errorText } from '@/api/client';
import { useSpeakOnChange } from '@/a11y/speech';

export function Loading({ label = 'Yükleniyor…' }: { label?: string }) {
  useSpeakOnChange(label, 1500); // only a slow load is worth saying
  return <p className="loading" role="status"><span className="spinner" aria-hidden="true" />{label}</p>;
}

export function ErrorNotice({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  useSpeakOnChange(errorText(error));
  return (
    <Callout tone="danger" role="alert">
      <p>{errorText(error)}</p>
      {onRetry && <Button variant="secondary" icon={<RefreshCw aria-hidden="true" />} onClick={onRetry}>Tekrar dene</Button>}
    </Callout>
  );
}

/** <AsyncView query={q}>{data => …}</AsyncView> */
export function AsyncView<T>({ query, children, loading }: { query: UseQueryResult<T>; children: (data: T) => ReactNode; loading?: ReactNode }) {
  if (query.isPending) return <div aria-busy="true">{loading ?? <Loading />}</div>;
  if (query.isError) return <ErrorNotice error={query.error} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}
