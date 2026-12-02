import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';
import { ErrorPage } from './components/error';
import { NotFoundPage } from './components/not-found';
import { PendingPage } from './components/pending';
import { dropUserIfSetupRequired, isSetupRequired } from './lib/auth/gate';
import { routeTree } from './routeTree.gen';

// A 403 "Profile setup required" on any later request (e.g. the profile was reset): go to /setup.
// While a navigation is pending its guard already redirects.
const toSetup = (error: unknown) => {
  if (router.state.status === 'idle' && dropUserIfSetupRequired(queryClient, error))
    router.navigate({ to: '/setup' });
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: toSetup }),
  mutationCache: new MutationCache({ onError: toSetup }),
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      refetchOnWindowFocus: false,
      // a setup 403 never succeeds on retry
      retry: (count, error) => !isSetupRequired(error) && count < 3,
    },
  },
});

export const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPendingComponent: PendingPage,
  defaultNotFoundComponent: NotFoundPage,
  defaultErrorComponent: ErrorPage,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
