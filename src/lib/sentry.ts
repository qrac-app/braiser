import * as Sentry from '@sentry/tanstackstart-react';

/**
 * Initialize Sentry for the application
 * This should be called once when the app starts
 */
export function initSentry() {
  const dsn = import.meta.env.VITE_SENTRY_DSN;

  // Only initialize if DSN is provided
  if (!dsn) {
    console.warn('Sentry DSN not found. Error tracking will not be active.');
    return;
  }

  try {
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE || 'development',
      // Set tracesSampleRate to 1.0 to capture 100% of the transactions for performance monitoring.
      // We recommend adjusting this value in production
      tracesSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
      // Set profilesSampleRate to 1.0 to profile 100% of sampled transactions.
      // We recommend adjusting this value in production
      profilesSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
      // Capture Replay for 10% of all sessions,
      // plus 100% of sessions with an error
      replaysSessionSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
      replaysOnErrorSampleRate: 1.0,
    });
  } catch (error) {
    console.error('Error initializing Sentry:', error);
  }
}
