/**
 * Utility functions for parsing and formatting error messages
 * to display user-friendly error messages in the UI.
 */

/**
 * Parses an error (string or Error object) and returns a user-friendly message
 * based on the error type.
 */
export function getErrorMessage(error: string | Error): string {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorLower = errorMessage.toLowerCase();

  // Rate limiting errors
  if (
    errorLower.includes('429') ||
    errorLower.includes('rate limit') ||
    errorLower.includes('resource exhausted') ||
    errorLower.includes('quota exceeded')
  ) {
    return '⚠️ The AI service is temporarily busy. Please wait a moment and try again.';
  }

  // Network errors
  if (
    errorLower.includes('network') ||
    errorLower.includes('timeout') ||
    errorLower.includes('econnreset') ||
    errorLower.includes('etimedout') ||
    errorLower.includes('econnrefused') ||
    errorLower.includes('fetch failed')
  ) {
    return '⚠️ Network error. Please check your connection and try again.';
  }

  // Authentication errors
  if (
    errorLower.includes('401') ||
    errorLower.includes('unauthorized') ||
    errorLower.includes('authentication') ||
    errorLower.includes('invalid user session')
  ) {
    return '⚠️ Authentication error. Please refresh the page and try again.';
  }

  // Authorization errors
  if (
    errorLower.includes('403') ||
    errorLower.includes('forbidden') ||
    errorLower.includes('permission denied') ||
    errorLower.includes('insufficient permissions')
  ) {
    return '⚠️ Access denied. You don’t have permission to perform this action.';
  }

  // Service unavailable errors
  if (
    errorLower.includes('503') ||
    errorLower.includes('service unavailable') ||
    errorLower.includes('temporarily unavailable')
  ) {
    return '⚠️ The service is temporarily unavailable. Please try again in a moment.';
  }

  // Recipe limit errors - preserve the actual error message
  if (errorLower.includes('recipe limit')) {
    return errorMessage;
  }

  // Generic error fallback
  return '⚠️ Failed to generate response. Please try again.';
}

/**
 * Checks if an error is transient (can be retried).
 * Transient errors include rate limits, network issues, and service unavailability.
 */
export function isTransientError(error: string | Error): boolean {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorLower = errorMessage.toLowerCase();

  return (
    errorLower.includes('429') ||
    errorLower.includes('rate limit') ||
    errorLower.includes('resource exhausted') ||
    errorLower.includes('quota exceeded') ||
    errorLower.includes('quota') ||
    errorLower.includes('network') ||
    errorLower.includes('timeout') ||
    errorLower.includes('econnreset') ||
    errorLower.includes('etimedout') ||
    errorLower.includes('fetch failed') ||
    errorLower.includes('503') ||
    errorLower.includes('service unavailable') ||
    errorLower.includes('temporarily unavailable')
  );
}

/**
 * Parses an authentication error (sign-in or sign-up) and returns a generic,
 * user-friendly message that does not reveal specific failure reasons.
 * This follows security best practices by not distinguishing between
 * email/password errors or user existence.
 */
export function getAuthErrorMessage(error: unknown): string {
  // Extract error message from various possible error formats
  let errorMessage = '';

  if (error instanceof Error) {
    errorMessage = error.message;
  } else if (typeof error === 'string') {
    errorMessage = error;
  } else if (error && typeof error === 'object') {
    // Handle error objects with message property
    const errorObj = error as Record<string, unknown>;
    if (typeof errorObj.message === 'string') {
      errorMessage = errorObj.message;
    } else if (typeof errorObj.error === 'string') {
      errorMessage = errorObj.error;
    } else {
      errorMessage = String(error);
    }
  } else {
    errorMessage = String(error);
  }

  const errorLower = errorMessage.toLowerCase();

  // Check for FAILED_TO_CREATE_USER error (from email whitelist validation)
  if (error && typeof error === 'object') {
    const errorObj = error as Record<string, unknown>;
    if (errorObj.code === 'FAILED_TO_CREATE_USER') {
      return 'Invalid email. Please contact an administrator.';
    }
  }

  // Network errors - provide specific feedback for connectivity issues
  if (
    errorLower.includes('network') ||
    errorLower.includes('timeout') ||
    errorLower.includes('econnreset') ||
    errorLower.includes('etimedout') ||
    errorLower.includes('econnrefused') ||
    errorLower.includes('fetch failed') ||
    errorLower.includes('failed to fetch')
  ) {
    return 'Network error. Please check your connection and try again.';
  }

  // All authentication failures (sign-in and sign-up) return the same generic message
  // This prevents information disclosure about whether an email exists or which field is wrong
  return 'Invalid email or password. Please try again.';
}
