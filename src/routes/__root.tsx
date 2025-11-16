// import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouteContext,
} from '@tanstack/react-router';
// import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import * as React from 'react';
import { ConvexBetterAuthProvider } from '@convex-dev/better-auth/react';
import * as Sentry from '@sentry/tanstackstart-react';
import type { QueryClient } from '@tanstack/react-query';
import type { ConvexReactClient } from 'convex/react';
import type { ConvexQueryClient } from '@convex-dev/react-query';
import { ThemeProvider } from '~/lib/theme-provider';
import appCss from '~/styles/app.css?url';
import { authClient } from '~/lib/auth-client';
import { fetchAuth } from '~/lib/auth-utils';
import { Toaster } from '~/components/ui/sonner';
import { AutumnWrapper } from '~/components/autumn-wrapper';

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient;
  convexClient: ConvexReactClient;
  convexQueryClient: ConvexQueryClient;
}>()({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'braiser',
      },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/braiser-favicon.svg',
      },
      { rel: 'manifest', href: '/site.webmanifest', color: '#fffff' },
    ],
  }),
  beforeLoad: async (ctx) => {
    // all queries, mutations and action made with TanStack Query will be
    // authenticated by an identity token.
    const { userId, token } = await fetchAuth();
    // During SSR only (the only time serverHttpClient exists),
    // set the auth token to make HTTP queries with.
    if (token) {
      ctx.context.convexQueryClient.serverHttpClient?.setAuth(token);
    }
    return { userId, token };
  },
  notFoundComponent: () => <div>Route not found</div>,
  component: RootComponent,
});

function RootComponent() {
  const context = useRouteContext({ from: Route.id });
  return (
    <Sentry.ErrorBoundary
      fallback={({ error }) => {
        const errorMessage =
          error instanceof Error ? error.stack : String(error);
        return (
          <div className="min-h-screen flex items-center justify-center p-4">
            <div className="text-center">
              <h1 className="text-2xl font-bold mb-2">Something went wrong</h1>
              <p className="text-muted-foreground">
                Please try refreshing the page
              </p>
              {process.env.NODE_ENV === 'development' && errorMessage && (
                <pre className="mt-4 text-left text-sm bg-muted p-4 rounded overflow-auto">
                  {errorMessage}
                </pre>
              )}
            </div>
          </div>
        );
      }}
      showDialog
    >
      <ConvexBetterAuthProvider
        client={context.convexClient}
        authClient={authClient}
      >
        <AutumnWrapper>
          <RootDocument>
            <Outlet />
          </RootDocument>
        </AutumnWrapper>
      </ConvexBetterAuthProvider>
    </Sentry.ErrorBoundary>
  );
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('theme') || 'system';
                  var systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                  var resolvedTheme = theme === 'system' ? systemTheme : theme;
                  if (resolvedTheme === 'dark') {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                } catch (e) {}
              })();
            `,
          }}
          suppressHydrationWarning
        />
      </head>
      <body>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          storageKey="theme"
        >
          {children}
          {/* <ReactQueryDevtools buttonPosition="top-left" /> */}
          {/* <TanStackRouterDevtools position="bottom-left" /> */}
          <Toaster />
          <Scripts />
        </ThemeProvider>
      </body>
    </html>
  );
}
