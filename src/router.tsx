import { createRouter } from '@tanstack/react-router';
import { QueryClient } from '@tanstack/react-query';
import { routerWithQueryClient } from '@tanstack/react-router-with-query';
import { ConvexQueryClient } from '@convex-dev/react-query';
import { ConvexProvider, ConvexReactClient } from 'convex/react';
import * as Sentry from '@sentry/tanstackstart-react';
import { initSentry } from './lib/sentry';
import { routeTree } from './routeTree.gen';

// Initialize Sentry before creating the router
initSentry();

export function getRouter() {
  const CONVEX_URL = (import.meta as any).env.VITE_CONVEX_URL!;
  if (!CONVEX_URL) {
    throw new Error('Missing required environment variable: VITE_CONVEX_URL');
  }
  const convex = new ConvexReactClient(CONVEX_URL, {
    unsavedChangesWarning: false,
  });
  const convexQueryClient = new ConvexQueryClient(convex);

  const queryClient: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        queryKeyHashFn: convexQueryClient.hashFn(),
        queryFn: convexQueryClient.queryFn(),
        // Garbage collection time: how long inactive query data stays in memory (5 seconds)
        // After this time, unused queries are removed to free up memory
        gcTime: 5000,
      },
    },
  });
  convexQueryClient.connect(queryClient);

  const router = routerWithQueryClient(
    createRouter({
      routeTree,
      defaultPreload: 'intent',
      context: { queryClient, convexClient: convex, convexQueryClient },
      scrollRestoration: true,
      defaultPreloadStaleTime: 0, // Let React Query handle all caching
      defaultErrorComponent: (err) => {
        // Report error to Sentry (only if initialized)
        if (
          import.meta.env.VITE_SENTRY_DSN &&
          import.meta.env.VITE_SENTRY_ENABLED !== 'false'
        ) {
          Sentry.captureException(err.error);
        }

        return (
          <div className="min-h-screen flex items-center justify-center p-4">
            <div className="text-center">
              <h1 className="text-2xl font-bold mb-2">Something went wrong</h1>
              <p className="text-muted-foreground">
                Please try refreshing the page
              </p>
              {process.env.NODE_ENV === 'development' && (
                <pre className="mt-4 text-left text-sm bg-muted p-4 rounded overflow-auto">
                  {err.error.stack}
                </pre>
              )}
            </div>
          </div>
        );
      },
      defaultNotFoundComponent: () => <p>not found</p>,
      Wrap: ({ children }) => (
        <ConvexProvider client={convexQueryClient.convexClient}>
          {children}
        </ConvexProvider>
      ),
    }),
    queryClient,
  );

  return router;
}
