import { useState } from 'react';
import { BrowserRouter, useHref, useNavigate } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-aria-components';
import { ApiError } from '@/api/client';
import { VoiceProvider } from '@/a11y/VoiceProvider';
import { RouteFocusProvider } from '@/a11y/RouteFocus';
import { SessionProvider } from '@/auth/session';
import { AppRoutes } from '@/routes/AppRoutes';

export const makeQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // 4xx answers are final (and carry a Turkish message); retry only network/server errors.
      retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
    },
    mutations: { retry: false },
  },
});

/** Lets react-aria links/menus (href) navigate with the client router. */
function AriaRouter({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  return <RouterProvider navigate={navigate} useHref={useHref}>{children}</RouterProvider>;
}

export function Providers({ children, client }: { children: React.ReactNode; client: QueryClient }) {
  return (
    <QueryClientProvider client={client}>
      <VoiceProvider>
        <AriaRouter>
          <RouteFocusProvider>
            <SessionProvider>{children}</SessionProvider>
          </RouteFocusProvider>
        </AriaRouter>
      </VoiceProvider>
    </QueryClientProvider>
  );
}

export default function App() {
  const [client] = useState(makeQueryClient);
  return (
    <BrowserRouter>
      <Providers client={client}><AppRoutes /></Providers>
    </BrowserRouter>
  );
}
